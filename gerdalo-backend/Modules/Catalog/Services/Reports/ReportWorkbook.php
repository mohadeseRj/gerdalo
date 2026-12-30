<?php

namespace Modules\Catalog\Services\Reports;

use ZipArchive;

/** An Excel file with one right-to-left sheet per table. Text is stored as text, never as a formula. */
final class ReportWorkbook
{
    private const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

    private const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    /** @param list<array{title: string, columns: list<string>, rows: list<list<int|string>>}> $tables */
    public function write(array $tables): string
    {
        $path = tempnam(sys_get_temp_dir(), 'report-');
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::OVERWRITE) !== true) throw new \RuntimeException('Workbook unavailable');
        $types = $sheets = $links = '';
        foreach ($tables as $index => $table) {
            $number = $index + 1;
            $types .= '<Override PartName="/xl/worksheets/sheet'.$number.'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
            // Excel allows 31 characters and none of []:*?/\ in a sheet name.
            $name = mb_substr(preg_replace('#[\[\]:*?/\\\\]#u', ' ', $table['title']), 0, 31);
            $sheets .= '<sheet name="'.htmlspecialchars($name, ENT_XML1 | ENT_QUOTES).'" sheetId="'.$number.'" r:id="rId'.$number.'"/>';
            $links .= '<Relationship Id="rId'.$number.'" Type="'.self::RELATIONS.'/worksheet" Target="worksheets/sheet'.$number.'.xml"/>';
            $zip->addFromString("xl/worksheets/sheet$number.xml", $this->sheet([$table['columns'], ...$table['rows']]));
        }
        $zip->addFromString('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .$types.'</Types>');
        $zip->addFromString('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="'.self::RELATIONS.'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
        $zip->addFromString('xl/_rels/workbook.xml.rels',
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'.$links.'</Relationships>');
        $zip->addFromString('xl/workbook.xml', '<workbook xmlns="'.self::MAIN.'" xmlns:r="'.self::RELATIONS.'"><sheets>'.$sheets.'</sheets></workbook>');
        $zip->close();

        return $path;
    }

    private function sheet(array $rows): string
    {
        $xml = new \XMLWriter;
        $xml->openMemory();
        $xml->startDocument('1.0', 'UTF-8');
        $xml->startElement('worksheet');
        $xml->writeAttribute('xmlns', self::MAIN);
        $xml->startElement('sheetViews');
        $xml->startElement('sheetView');
        $xml->writeAttribute('workbookViewId', '0');
        $xml->writeAttribute('rightToLeft', '1');
        $xml->endElement();
        $xml->endElement();
        $xml->startElement('sheetData');
        foreach ($rows as $row) {
            $xml->startElement('row');
            foreach ($row as $value) {
                $xml->startElement('c');
                if (is_int($value)) {
                    $xml->writeElement('v', (string) $value);
                } else {
                    $xml->writeAttribute('t', 'inlineStr');
                    $xml->startElement('is');
                    // Characters XML cannot hold would make the whole file unreadable.
                    $xml->writeElement('t', preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', (string) $value));
                    $xml->endElement();
                }
                $xml->endElement();
            }
            $xml->endElement();
        }
        $xml->endDocument();

        return $xml->outputMemory();
    }
}
