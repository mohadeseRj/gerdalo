<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Modules\Catalog\Services\CatalogBulkEditor;
use Modules\Catalog\Services\CatalogWorkbook;

final class CatalogBulkController
{
    public function __construct(private CatalogBulkEditor $editor, private CatalogWorkbook $workbook) {}

    public function index()
    {
        return response()->json($this->editor->models()->get(['id', 'name', 'price_ready']));
    }

    public function show(int $id)
    {
        $model = $this->editor->models()->with('variants')->findOrFail($id);
        return response()->json($this->editor->rows($model))->header('Cache-Control', 'no-store');
    }

    public function export(Request $request)
    {
        $input = $request->validate(['models' => 'sometimes|array|max:500', 'models.*' => 'integer|min:1|distinct']);
        $models = $this->editor->models()->with('variants')->when(isset($input['models']), fn ($q) => $q->whereKey($input['models']))->get();
        $rows = $models->flatMap(fn ($model) => $this->editor->rows($model))->all();
        abort_if(!$rows || count($rows) > 5000, 422, 'برای خروجی، مدل‌هایی با حداکثر ۵۰۰۰ ردیف انتخاب کنید.');
        return response()->download($this->workbook->export($rows), 'catalog.xlsx', [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'private, no-store',
        ])->deleteFileAfterSend();
    }

    public function preview(Request $request)
    {
        return $this->process($request, false);
    }

    public function apply(Request $request)
    {
        return $this->process($request, true);
    }

    private function process(Request $request, bool $apply)
    {
        $input = $request->validate([
            'file' => 'required_without:rows|prohibits:rows|file|max:2048|extensions:xlsx',
            'rows' => 'required_without:file|array|list|max:5000',
            'rows.*' => 'array:kind,model_id,variant_id,tier,version,amount',
        ]);
        $rows = isset($input['file']) ? $this->workbook->read($input['file']->getRealPath()) : $input['rows'];
        return response()->json($this->editor->process($rows, $request->user(), $apply));
    }
}
