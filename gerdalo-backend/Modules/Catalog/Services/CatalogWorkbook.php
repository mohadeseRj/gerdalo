<?php

namespace Modules\Catalog\Services;

use Illuminate\Validation\ValidationException;
use ZipArchive;

final class CatalogWorkbook
{
    private const HEADERS = ['kind', 'model_id', 'variant_id', 'tier', 'version', 'amount'];
    private const SHEET = 'xl/worksheets/sheet1.xml';

    public function export(array $entries): string
    {
        $path = tempnam(sys_get_temp_dir(), 'catalog-');
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::OVERWRITE) !== true) throw new \RuntimeException('Workbook unavailable');
        $zip->addFromString('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
            <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
            <Default Extension="xml" ContentType="application/xml"/>
            <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
            <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
        </Types>');
        $zip->addFromString('_rels/.rels', $this->relation('officeDocument', 'xl/workbook.xml'));
        $zip->addFromString('xl/_rels/workbook.xml.rels', $this->relation('worksheet', 'worksheets/sheet1.xml'));
        $zip->addFromString('xl/workbook.xml', '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
            <sheets><sheet name="Catalog" sheetId="1" r:id="rId1"/></sheets></workbook>');
        $xml = new \XMLWriter;
        $xml->openMemory();
        $xml->startDocument('1.0', 'UTF-8');
        $xml->startElement('worksheet');
        $xml->writeAttribute('xmlns', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
        $xml->startElement('sheetData');
        foreach ([self::HEADERS, ...$entries] as $i => $entry) {
            $xml->startElement('row');
            $xml->writeAttribute('r', (string) ($i + 1));
            foreach (self::HEADERS as $j => $field) {
                $value = $i ? $entry[$field] : $field;
                if ($value === null) continue;
                $xml->startElement('c');
                $xml->writeAttribute('r', chr(65 + $j).($i + 1));
                if (is_int($value)) {
                    $xml->writeElement('v', (string) $value);
                } else {
                    $xml->writeAttribute('t', 'inlineStr');
                    $xml->startElement('is');
                    $xml->writeElement('t', (string) $value);
                    $xml->endElement();
                }
                $xml->endElement();
            }
            $xml->endElement();
        }
        $xml->endDocument();
        $zip->addFromString(self::SHEET, $xml->outputMemory());
        $zip->close();
        return $path;
    }

    private function relation(string $type, string $target): string
    {
        return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
            <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'.$type.'" Target="'.$target.'"/>
        </Relationships>';
    }

    public function read(string $path): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::RDONLY) !== true) $this->invalid();
        try {
            $sheet = $this->xml($zip, self::SHEET);
            $strings = [];
            if ($zip->locateName('xl/sharedStrings.xml') !== false) {
                foreach ($this->xml($zip, 'xl/sharedStrings.xml')->si as $item) $strings[] = (string) $item->t;
            }
            $rows = [];
            $header = false;
            foreach ($sheet->sheetData->row as $row) {
                $number = (int) $row['r'];
                $values = array_fill_keys(self::HEADERS, null);
                foreach ($row->c as $cell) {
                    $reference = (string) $cell['r'];
                    if (!preg_match('/^([A-F])([1-9][0-9]*)$/D', $reference, $match) || (int) $match[2] !== $number || isset($cell->f)) {
                        $this->invalid();
                    }
                    $field = self::HEADERS[ord($match[1]) - 65];
                    if ($values[$field] !== null) $this->invalid();
                    $values[$field] = match ((string) $cell['t']) {
                        'inlineStr' => (string) $cell->is->t,
                        's' => $strings[(int) $cell->v] ?? $this->invalid(),
                        'n', '' => (string) $cell->v,
                        default => $this->invalid(),
                    };
                }
                if ($number === 1 && !$header && array_values($values) === self::HEADERS) {
                    $header = true;
                    continue;
                }
                if (!$header || $number < 2 || isset($rows[$number]) || count($rows) >= 5000) $this->invalid();
                if (array_filter($values, fn ($v) => $v !== null && $v !== '') !== []) {
                    $rows[$number] = $values;
                }
            }
            if (!$header || !$rows) $this->invalid();
            return $rows;
        } finally {
            $zip->close();
        }
    }

    private function xml(ZipArchive $zip, string $name): \SimpleXMLElement
    {
        $info = $zip->statName($name);
        if (!$info || $info['size'] > 5000000) $this->invalid();
        $source = $zip->getFromName($name);
        if ($source === false || str_contains($source, '<!DOCTYPE')) $this->invalid();
        $xml = simplexml_load_string($source, \SimpleXMLElement::class, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        if ($xml === false) $this->invalid();
        return $xml;
    }

    private function invalid(): never
    {
        throw ValidationException::withMessages(['file' => 'فایل اکسل معتبر نیست. از خروجی همین جدول استفاده کنید و فرمول وارد نکنید.']);
    }
}
