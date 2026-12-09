<?php
declare(strict_types=1);

/**
 * Generator PDF 1.4 murni PHP (tanpa pustaka eksternal / Composer).
 * Mendukung A4 Portrait/Landscape, multi-halaman, pembungkusan teks otomatis,
 * tabel berbingkai, warna isi/teks, serta penomoran halaman otomatis.
 */
final class SimplePdf
{
    private const K = 72.0 / 25.4;

    /** Lebar karakter standar AFM Helvetica (skala 1/1000 em) untuk ASCII 32..126 */
    private const W_REG = [
        32 => 278, 33 => 278, 34 => 355, 35 => 556, 36 => 556, 37 => 889, 38 => 667, 39 => 191,
        40 => 333, 41 => 333, 42 => 389, 43 => 584, 44 => 278, 45 => 333, 46 => 278, 47 => 278,
        48 => 556, 49 => 556, 50 => 556, 51 => 556, 52 => 556, 53 => 556, 54 => 556, 55 => 556,
        56 => 556, 57 => 556, 58 => 278, 59 => 278, 60 => 584, 61 => 584, 62 => 584, 63 => 556,
        64 => 1015, 65 => 667, 66 => 667, 67 => 722, 68 => 722, 69 => 667, 70 => 611, 71 => 778,
        72 => 722, 73 => 278, 74 => 500, 75 => 667, 76 => 556, 77 => 833, 78 => 722, 79 => 778,
        80 => 667, 81 => 778, 82 => 722, 83 => 667, 84 => 611, 85 => 722, 86 => 667, 87 => 944,
        88 => 667, 89 => 667, 90 => 611, 91 => 278, 92 => 278, 93 => 278, 94 => 469, 95 => 556,
        96 => 333, 97 => 556, 98 => 556, 99 => 500, 100 => 556, 101 => 556, 102 => 278, 103 => 556,
        104 => 556, 105 => 222, 106 => 222, 107 => 500, 108 => 222, 109 => 833, 110 => 556, 111 => 556,
        112 => 556, 113 => 556, 114 => 333, 115 => 500, 116 => 278, 117 => 556, 118 => 500, 119 => 722,
        120 => 500, 121 => 500, 122 => 500, 123 => 334, 124 => 260, 125 => 334, 126 => 584,
    ];
    private const W_BOLD = [
        32 => 278, 33 => 333, 34 => 474, 35 => 556, 36 => 556, 37 => 889, 38 => 722, 39 => 238,
        40 => 333, 41 => 333, 42 => 389, 43 => 584, 44 => 278, 45 => 333, 46 => 278, 47 => 278,
        48 => 556, 49 => 556, 50 => 556, 51 => 556, 52 => 556, 53 => 556, 54 => 556, 55 => 556,
        56 => 556, 57 => 556, 58 => 333, 59 => 333, 60 => 584, 61 => 584, 62 => 584, 63 => 611,
        64 => 975, 65 => 722, 66 => 722, 67 => 722, 68 => 722, 69 => 667, 70 => 611, 71 => 778,
        72 => 722, 73 => 278, 74 => 556, 75 => 722, 76 => 611, 77 => 833, 78 => 722, 79 => 778,
        80 => 667, 81 => 778, 82 => 722, 83 => 667, 84 => 611, 85 => 722, 86 => 667, 87 => 944,
        88 => 667, 89 => 667, 90 => 611, 91 => 333, 92 => 278, 93 => 333, 94 => 584, 95 => 556,
        96 => 333, 97 => 556, 98 => 611, 99 => 556, 100 => 611, 101 => 556, 102 => 333, 103 => 611,
        104 => 611, 105 => 278, 106 => 278, 107 => 556, 108 => 278, 109 => 889, 110 => 611, 111 => 611,
        112 => 611, 113 => 611, 114 => 389, 115 => 556, 116 => 333, 117 => 611, 118 => 556, 119 => 778,
        120 => 556, 121 => 556, 122 => 500, 123 => 389, 124 => 280, 125 => 389, 126 => 584,
    ];

    public float $w;
    public float $h;
    public float $margin = 10.0;
    public float $y = 10.0;

    /** @var string[] */
    private array $pages = [];
    private int $cur = -1;
    private bool $bold = false;
    private float $fontSize = 9.0;
    private string $fillColor = '1 1 1 rg';
    private string $drawColor = '0.8 0.8 0.8 RG';
    private string $textColor = '0 0 0 rg';

    public function __construct(bool $landscape = true)
    {
        $this->w = $landscape ? 297.0 : 210.0;
        $this->h = $landscape ? 210.0 : 297.0;
        $this->addPage();
    }

    public function addPage(): void
    {
        $this->pages[] = "0.3 w\n";
        $this->cur = count($this->pages) - 1;
        $this->y = $this->margin;
    }

    public function pageCount(): int
    {
        return count($this->pages);
    }

    public function usableW(): float
    {
        return $this->w - 2.0 * $this->margin;
    }

    public function setFont(bool $bold, float $size): void
    {
        $this->bold = $bold;
        $this->fontSize = $size;
    }

    public function setFillColor(int $r, int $g, int $b): void
    {
        $this->fillColor = sprintf('%.3F %.3F %.3F rg', $r / 255, $g / 255, $b / 255);
    }

    public function setDrawColor(int $r, int $g, int $b): void
    {
        $this->drawColor = sprintf('%.3F %.3F %.3F RG', $r / 255, $g / 255, $b / 255);
    }

    public function setTextColor(int $r, int $g, int $b): void
    {
        $this->textColor = sprintf('%.3F %.3F %.3F rg', $r / 255, $g / 255, $b / 255);
    }

    public function rect(float $x, float $y, float $w, float $h, string $style = 'D'): void
    {
        $op = match ($style) {
            'F'  => 'f',
            'DF' => 'B',
            default => 'S',
        };
        $cmd = '';
        if (str_contains($style, 'F')) {
            $cmd .= $this->fillColor . "\n";
        }
        if (str_contains($style, 'D')) {
            $cmd .= $this->drawColor . "\n";
        }
        $cmd .= sprintf(
            "%.2F %.2F %.2F %.2F re %s\n",
            $x * self::K,
            ($this->h - $y - $h) * self::K,
            $w * self::K,
            $h * self::K,
            $op
        );
        $this->pages[$this->cur] .= $cmd;
    }

    public function line(float $x1, float $y1, float $x2, float $y2, float $lw = 0.3): void
    {
        $this->pages[$this->cur] .= sprintf(
            "%.2F w\n%s\n%.2F %.2F m %.2F %.2F l S\n0.3 w\n",
            $lw,
            $this->drawColor,
            $x1 * self::K,
            ($this->h - $y1) * self::K,
            $x2 * self::K,
            ($this->h - $y2) * self::K
        );
    }

    public function text(float $x, float $y, string $txt): void
    {
        $enc = $this->encode($txt);
        $font = $this->bold ? '/F2' : '/F1';
        $this->pages[$this->cur] .= sprintf(
            "BT %s %.2F Tf %s %.2F %.2F Td (%s) Tj ET\n",
            $font,
            $this->fontSize,
            $this->textColor,
            $x * self::K,
            ($this->h - $y) * self::K,
            $this->escape($enc)
        );
    }

    public function textBox(float $x, float $y, float $w, float $h, string $txt, string $align = 'L', bool $fill = false, bool $border = false): void
    {
        if ($fill && $border) {
            $this->rect($x, $y, $w, $h, 'DF');
        } elseif ($fill) {
            $this->rect($x, $y, $w, $h, 'F');
        } elseif ($border) {
            $this->rect($x, $y, $w, $h, 'D');
        }
        $tw = $this->strWidth($txt);
        $pad = 1.6;
        $tx = match ($align) {
            'R' => $x + $w - $pad - $tw,
            'C' => $x + ($w - $tw) / 2.0,
            default => $x + $pad,
        };
        $ty = $y + ($h / 2.0) + ($this->fontSize * 0.3528 * 0.35);
        $this->text($tx, $ty, $txt);
    }

    public function strWidth(string $txt): float
    {
        $enc = $this->encode($txt);
        $tbl = $this->bold ? self::W_BOLD : self::W_REG;
        $sum = 0;
        $len = strlen($enc);
        for ($i = 0; $i < $len; $i++) {
            $ord = ord($enc[$i]);
            $sum += $tbl[$ord] ?? 556;
        }
        return ($sum * $this->fontSize / 1000.0) / self::K;
    }

    /** @return string[] */
    public function wrapLines(string $txt, float $maxW): array
    {
        $txt = trim((string)preg_replace('/\s+/u', ' ', $txt));
        if ($txt === '') {
            return [''];
        }
        $words = explode(' ', $txt);
        $lines = [];
        $line = '';
        foreach ($words as $word) {
            $cand = $line === '' ? $word : $line . ' ' . $word;
            if ($this->strWidth($cand) <= $maxW) {
                $line = $cand;
                continue;
            }
            if ($line !== '') {
                $lines[] = $line;
                $line = '';
            }
            if ($this->strWidth($word) <= $maxW) {
                $line = $word;
                continue;
            }
            // Pecah kata yang terlalu panjang
            $part = '';
            $chars = preg_split('//u', $word, -1, PREG_SPLIT_NO_EMPTY) ?: [$word];
            foreach ($chars as $ch) {
                if ($this->strWidth($part . $ch) <= $maxW) {
                    $part .= $ch;
                } else {
                    if ($part !== '') {
                        $lines[] = $part;
                    }
                    $part = $ch;
                }
            }
            $line = $part;
        }
        if ($line !== '') {
            $lines[] = $line;
        }
        return $lines ?: [''];
    }

    public function needsBreak(float $neededH, float $footerMargin = 14.0): bool
    {
        return ($this->y + $neededH) > ($this->h - $footerMargin);
    }

    /**
     * Gambar satu baris tabel dengan wrap teks otomatis.
     *
     * @param float[] $widths
     * @param string[] $texts
     * @param string[] $aligns
     * @param callable|null $onBreak dipanggil jika perlu ganti halaman sebelum menggambar baris
     */
    public function tableRow(
        array $widths,
        array $texts,
        array $aligns,
        float $lineH = 4.2,
        bool $fill = false,
        bool $bold = false,
        ?callable $onBreak = null,
        ?array $textColors = null
    ): void {
        $this->setFont($bold, $this->fontSize);
        $wrapped = [];
        $maxLines = 1;
        foreach ($texts as $i => $t) {
            $w = max(2.0, $widths[$i] - 3.2);
            $lines = $this->wrapLines((string)$t, $w);
            $wrapped[] = $lines;
            if (count($lines) > $maxLines) {
                $maxLines = count($lines);
            }
        }
        $rowH = $maxLines * $lineH + 2.8;
        if ($onBreak !== null && $this->needsBreak($rowH)) {
            $this->addPage();
            $onBreak($this);
            $this->setFont($bold, $this->fontSize);
        }
        $x = $this->margin;
        $y = $this->y;
        $defaultColor = $this->textColor;
        foreach ($widths as $i => $cw) {
            $this->rect($x, $y, $cw, $rowH, $fill ? 'DF' : 'D');
            if ($textColors !== null && isset($textColors[$i])) {
                [$cr, $cg, $cb] = $textColors[$i];
                $this->setTextColor($cr, $cg, $cb);
            } else {
                $this->textColor = $defaultColor;
            }
            $lines = $wrapped[$i];
            $align = $aligns[$i] ?? 'L';
            $totalTextH = count($lines) * $lineH;
            $startY = $y + (($rowH - $totalTextH) / 2.0) + ($this->fontSize * 0.3528 * 0.85);
            foreach ($lines as $li => $ln) {
                $tw = $this->strWidth($ln);
                $tx = match ($align) {
                    'R' => $x + $cw - 1.6 - $tw,
                    'C' => $x + ($cw - $tw) / 2.0,
                    default => $x + 1.6,
                };
                $this->text($tx, $startY + $li * $lineH, $ln);
            }
            $x += $cw;
        }
        $this->textColor = $defaultColor;
        $this->y += $rowH;
    }

    public function build(string $footerLeft = ''): string
    {
        $total = count($this->pages);
        $savedCur = $this->cur;
        $savedFont = [$this->bold, $this->fontSize];
        $savedColor = $this->textColor;

        // Tambahkan footer di setiap halaman
        for ($i = 0; $i < $total; $i++) {
            $this->cur = $i;
            $this->setDrawColor(210, 220, 212);
            $this->line($this->margin, $this->h - 11.0, $this->w - $this->margin, $this->h - 11.0, 0.3);
            $this->setFont(false, 7.5);
            $this->setTextColor(100, 116, 139);
            if ($footerLeft !== '') {
                $this->text($this->margin, $this->h - 7.0, $footerLeft);
            }
            $pgLabel = 'Halaman ' . ($i + 1) . ' dari ' . $total;
            $this->text($this->w - $this->margin - $this->strWidth($pgLabel), $this->h - 7.0, $pgLabel);
        }

        $this->cur = $savedCur;
        [$this->bold, $this->fontSize] = $savedFont;
        $this->textColor = $savedColor;

        $objects = [];
        $addObj = static function (string $body) use (&$objects): int {
            $objects[] = $body;
            return count($objects);
        };

        $catalogId = $addObj(''); // 1
        $pagesId   = $addObj(''); // 2
        $f1Id      = $addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
        $f2Id      = $addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

        $pageIds = [];
        $wPt = sprintf('%.2F', $this->w * self::K);
        $hPt = sprintf('%.2F', $this->h * self::K);

        foreach ($this->pages as $stream) {
            $compressed = function_exists('gzcompress') ? gzcompress($stream, 6) : false;
            if ($compressed !== false) {
                $contentId = $addObj("<< /Length " . strlen($compressed) . " /Filter /FlateDecode >>\nstream\n" . $compressed . "\nendstream");
            } else {
                $contentId = $addObj("<< /Length " . strlen($stream) . " >>\nstream\n" . $stream . "\nendstream");
            }
            $pageIds[] = $addObj("<< /Type /Page /Parent $pagesId 0 R /MediaBox [0 0 $wPt $hPt] /Resources << /Font << /F1 $f1Id 0 R /F2 $f2Id 0 R >> >> /Contents $contentId 0 R >>");
        }

        $kids = implode(' ', array_map(fn($id) => "$id 0 R", $pageIds));
        $objects[$catalogId - 1] = "<< /Type /Catalog /Pages $pagesId 0 R >>";
        $objects[$pagesId - 1]   = "<< /Type /Pages /Kids [$kids] /Count " . count($pageIds) . " >>";

        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [0];
        foreach ($objects as $idx => $body) {
            $offsets[] = strlen($pdf);
            $pdf .= ($idx + 1) . " 0 obj\n" . $body . "\nendobj\n";
        }
        $xrefPos = strlen($pdf);
        $pdf .= "xref\n0 " . (count($objects) + 1) . "\n";
        $pdf .= "0000000000 65535 f \n";
        for ($i = 1; $i <= count($objects); $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
        }
        $pdf .= "trailer\n<< /Size " . (count($objects) + 1) . " /Root $catalogId 0 R >>\nstartxref\n$xrefPos\n%%EOF\n";
        return $pdf;
    }

    private function encode(string $s): string
    {
        if (function_exists('iconv')) {
            $out = @iconv('UTF-8', 'CP1252//TRANSLIT//IGNORE', $s);
            if ($out !== false) {
                return $out;
            }
        }
        return preg_replace('/[^\x20-\x7E]/', '?', $s) ?? $s;
    }

    private function escape(string $s): string
    {
        return str_replace(['\\', '(', ')', "\r", "\n"], ['\\\\', '\\(', '\\)', ' ', ' '], $s);
    }
}
