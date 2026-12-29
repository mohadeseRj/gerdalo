<?php

namespace Modules\Catalog\Services\Orders;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\EditorProjects;
use Mpdf\Mpdf;
use Mpdf\Output\Destination;

/**
 * The PDF handed to the print shop (F-384): what to print, where and how big. It is made from the
 * order lines only, so no name, phone or address of the customer can reach it.
 */
final class PrintBrief
{
    public function __construct(private readonly OrderArtwork $artwork) {}

    public static function path(int $order): string
    {
        return "orders/$order/brief.pdf";
    }

    /** False when it could not be built; the order stays approved and "build again" is offered (F-425). */
    public function build(int $order): bool
    {
        try {
            $this->artwork->freeze($order);
            EditorProjects::disk()->put(self::path($order), $this->pdf($order));
        } catch (\Throwable $error) {
            report($error);
            DB::table('orders')->where('id', $order)->update(['brief_built_at' => null, 'brief_error' => mb_substr($error->getMessage(), 0, 500)]);

            return false;
        }
        DB::table('orders')->where('id', $order)->update(['brief_built_at' => now(), 'brief_error' => null]);

        return true;
    }

    private function pdf(int $order): string
    {
        $disk = EditorProjects::disk();
        $temp = storage_path('framework/cache/mpdf');
        if (!is_dir($temp)) mkdir($temp, 0755, true);
        $pdf = new Mpdf([
            'mode' => 'utf-8', 'format' => 'A4', 'tempDir' => $temp, 'directionality' => 'rtl',
            'default_font' => 'xbriyaz', 'autoScriptToLang' => true, 'autoLangToFont' => true,
        ]);
        $pdf->SetTitle("Gerdalo order $order");
        $html = '<style>body{font-family:xbriyaz;font-size:11pt}h1,h2,h3,p{text-align:right}h1{font-size:16pt}h2{font-size:13pt;border-bottom:1px solid #999}'
            .'td,th{border:1px solid #bbb;padding:5px 8px;text-align:right}table{border-collapse:collapse;width:100%;margin-bottom:8px}</style>'
            ."<h1>بریف چاپ سفارش <span dir=\"ltr\">$order</span></h1>";
        $attached = [];
        // A part that could not be designed is not printed (F-387).
        $dropped = DB::table('design_jobs')->where('order_id', $order)->where('state', 'dropped')->pluck('pack_key')->all();
        $lines = DB::table('order_lines')->where('order_id', $order)->orderBy('id')->get()
            ->reject(fn ($line) => $line->pack_id && in_array(json_decode($line->pricing, true)['pack']['key'] ?? null, $dropped, true))
            ->values();
        foreach ($lines as $index => $line) {
            $label = json_decode($line->label, true)['fa'];
            $model = ProductModel::findOrFail(DB::table('catalog_variants')->where('id', $line->source_variant_id)->value('product_model_id'));
            $category = Category::find($model->category_id);
            $defaults = $category?->model_defaults ?? [];
            if ($index) $html .= '<pagebreak />';
            $html .= '<h2>'.($index + 1).'. '.e($label['name']).'</h2>'
                .'<table><tr><th>رنگ</th><th>سایز</th><th>مدل</th><th>تعداد</th></tr><tr>'
                .'<td>'.e($label['color'] ?? '—').'</td><td>'.e($label['size'] ?? '—').'</td><td>'.e($label['model'] ?? '—').'</td>'
                .'<td>'.(int) $line->quantity.'</td></tr></table>';
            $pages = json_decode($line->print_files ?? '[]', true);
            if (!$pages) $html .= '<p>بدون چاپ</p>';
            foreach ($pages as $page) {
                $name = "order-$order-item-".($index + 1).'-area-'.($page['page'] + 1).'.png';
                $attached[] = ['name' => $name, 'mime' => 'image/png', 'description' => $label['name'].' - '.$page['name'],
                    'AFRelationship' => 'Source', 'path' => $disk->path($page['file'])];
                $html .= '<h3>محل چاپ: '.e($page['name']).'</h3>'
                    .'<p>اندازهٔ محل چاپ: '.$this->size($page['width_cm'], $page['height_cm'])
                    .'<br />نام فایل چاپ پیوست‌شده: <span dir="ltr">'.$name.'</span></p>'
                    .'<table><tr><th>جزء</th><th>فاصلهٔ مرکز از چپ</th><th>فاصلهٔ مرکز از بالا</th><th>اندازه</th><th>چرخش</th></tr>';
                foreach ($page['layers'] as $n => $layer) {
                    $html .= '<tr><td>'.($n + 1).'</td><td>'.$this->cm($layer['x_cm']).'</td><td>'.$this->cm($layer['y_cm']).'</td>'
                        .'<td>'.$this->size($layer['width_cm'], $layer['height_cm']).'</td><td>'.round($layer['angle'], 1).'°</td></tr>';
                }
                $html .= '</table><table><tr><th>پیش‌نمایش روی کالا</th><th>فایل چاپ</th></tr><tr>'
                    .'<td style="text-align:center"><img src="'.$disk->path($page['preview']).'" style="width:75mm" /></td>'
                    .'<td style="text-align:center"><img src="'.$disk->path($page['file']).'" style="max-width:75mm;max-height:100mm" /></td></tr></table>';
            }
            if ($defaults['notes'] ?? null) $html .= '<p><b>توضیحات چاپ:</b> '.nl2br(e($defaults['notes'])).'</p>';
            if ($defaults['guide_id'] ?? null) {
                $link = url('/api/v1/raw-products/'.rawurlencode($model->slug).'/guide/'.$defaults['guide_id']);
                $html .= '<p><b>آموزش چاپ:</b> <a href="'.e($link).'">'.e($link).'</a></p>';
            }
        }
        // The print files travel inside the PDF at full quality.
        if ($attached) $pdf->SetAssociatedFiles($attached);
        $pdf->WriteHTML($html);

        return $pdf->Output('', Destination::STRING_RETURN);
    }

    private function cm(float $value): string
    {
        return rtrim(rtrim(number_format($value, 1), '0'), '.').' سانتی‌متر';
    }

    private function size(float $width, float $height): string
    {
        return 'عرض '.$this->cm($width).' در ارتفاع '.$this->cm($height);
    }
}
