<?php
declare(strict_types=1);

/*
 * Unduh file administrasi setiap guru dalam format .pdf (untuk jabatan Operator & Admin).
 *   GET api/administrasi_guru_pdf.php?guru_id=<id|all>&jenis=all|prota|promes|modul|lkpd&kelas=&status=&mode=download|inline
 */
require __DIR__ . '/config.php';
require __DIR__ . '/lib_pdf.php';

$u = auth();
if ($u['role'] !== 'admin' && empty($u['is_operator'])) {
    fail('Akses ditolak. Fitur ini hanya tersedia untuk jabatan Operator atau Admin.', 403);
}

ensure_user_jabatan_columns();
$pdo = db();

$rawGuruId = (string)($_GET['guru_id'] ?? 'all');
$guruId    = ($rawGuruId !== '' && $rawGuruId !== 'all' && ctype_digit($rawGuruId)) ? (int)$rawGuruId : 0;

$jenis = (string)($_GET['jenis'] ?? 'all');
if (!in_array($jenis, ['all', 'prota', 'promes', 'modul', 'lkpd'], true)) {
    $jenis = 'all';
}
$kelas = (string)($_GET['kelas'] ?? '');
if (!in_array($kelas, ['', '1', '2', '3', '4', '5', '6'], true)) {
    $kelas = '';
}
$status = (string)($_GET['status'] ?? '');
if (!in_array($status, ['', 'Sudah dikumpulkan', 'Belum dikumpulkan'], true)) {
    $status = '';
}
$mode = ($_GET['mode'] ?? 'download') === 'inline' ? 'inline' : 'attachment';

// Ambil data guru
if ($guruId > 0) {
    $stG = $pdo->prepare("SELECT id, nama, username, jabatan, kelas, rekap FROM users WHERE role = 'guru' AND id = ?");
    $stG->execute([$guruId]);
    $gurus = $stG->fetchAll();
    if (!$gurus) {
        fail('Data guru tidak ditemukan.', 404);
    }
} else {
    $gurus = $pdo->query("SELECT id, nama, username, jabatan, kelas, rekap FROM users WHERE role = 'guru' ORDER BY nama")->fetchAll();
}

// Ambil dokumen administrasi kelas
$dw = ['1=1'];
$dp = [];
if ($guruId > 0) {
    $dw[] = 'guru_id = ?';
    $dp[] = $guruId;
}
if ($jenis !== 'all') {
    $dw[] = 'jenis = ?';
    $dp[] = $jenis;
}
if ($kelas !== '') {
    $dw[] = 'kelas = ?';
    $dp[] = $kelas;
}
if ($status !== '') {
    $dw[] = 'status = ?';
    $dp[] = $status;
}
$stD = $pdo->prepare(
    "SELECT id, jenis, guru_id, kelas, mapel, judul, tanggal, status, file_name
     FROM dokumen_kelas
     WHERE " . implode(' AND ', $dw) . "
     ORDER BY FIELD(jenis, 'prota', 'promes', 'modul', 'lkpd'), kelas, tanggal DESC, id DESC"
);
$stD->execute($dp);
$docsByGuru = [];
foreach ($stD->fetchAll() as $d) {
    $docsByGuru[(int)$d['guru_id']][] = $d;
}

$jenisLabel = [
    'prota'  => 'Program Tahunan',
    'promes' => 'Program Semester',
    'modul'  => 'Modul Ajar',
    'lkpd'   => 'LKPD',
];

$tglId = static function (?string $s): string {
    if (!$s) {
        return '-';
    }
    $bln = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    $p = explode('-', substr($s, 0, 10));
    if (count($p) !== 3) {
        return $s;
    }
    return ((int)$p[2]) . ' ' . ($bln[(int)$p[1]] ?? $p[1]) . ' ' . $p[0];
};

$pdf = new SimplePdf(true); // A4 Landscape (usableW = 277 mm)
$uw  = $pdf->usableW();

$filterStr = 'Jenis: ' . ($jenis === 'all' ? 'Semua' : ($jenisLabel[$jenis] ?? $jenis))
    . '  |  Kelas: ' . ($kelas !== '' ? 'Kelas ' . $kelas : 'Semua')
    . '  |  Status: ' . ($status !== '' ? $status : 'Semua');

$drawBanner = static function (SimplePdf $p, string $subTitle) use ($uw, $filterStr, $u): void {
    $p->setFillColor(0, 80, 0);
    $p->rect($p->margin, $p->y, $uw, 18.0, 'F');
    $p->setFont(true, 12.5);
    $p->setTextColor(255, 255, 255);
    $p->text($p->margin + 4, $p->y + 5.8, 'MI CEMANGGAL - DOKUMEN ADMINISTRASI GURU');
    $p->setFont(false, 8.2);
    $p->setTextColor(220, 252, 231);
    $p->text($p->margin + 4, $p->y + 10.6, $subTitle);
    $p->text($p->margin + 4, $p->y + 14.8, $filterStr . '  |  Dicetak: ' . date('d/m/Y H:i') . ' WIB  |  Oleh: ' . $u['nama']);
    $p->y += 21.5;
};

$widths = [10.0, 36.0, 72.0, 14.0, 38.0, 25.0, 34.0, 48.0]; // total = 277.0 mm
$aligns = ['C', 'L', 'L', 'C', 'L', 'C', 'C', 'L'];
$headers = ['No', 'Jenis Administrasi', 'Judul Dokumen', 'Kelas', 'Mata Pelajaran', 'Tanggal', 'Status', 'Nama Berkas'];

$drawTblHeader = static function (SimplePdf $p) use ($widths, $aligns, $headers): void {
    $p->setFont(true, 7.8);
    $p->setFillColor(0, 80, 0);
    $p->setDrawColor(0, 65, 0);
    $p->setTextColor(255, 255, 255);
    $p->tableRow($widths, $headers, $aligns, 4.0, true, true);
};

if (!$gurus) {
    $drawBanner($pdf, 'Rekap Administrasi Kelas Seluruh Guru');
    $pdf->setFont(false, 9.0);
    $pdf->setFillColor(250, 250, 250);
    $pdf->setDrawColor(220, 226, 222);
    $pdf->setTextColor(100, 116, 139);
    $pdf->textBox($pdf->margin, $pdf->y, $uw, 12.0, 'Belum ada data guru yang terdaftar.', 'C', true, true);
    $pdf->y += 15.0;
} else {
    foreach ($gurus as $gIdx => $g) {
        if ($gIdx > 0) {
            $pdf->addPage();
        }
        $gid = (int)$g['id'];
        $docs = $docsByGuru[$gid] ?? [];

        $drawBanner($pdf, 'Administrasi Kelas Guru: ' . $g['nama'] . ' (' . $g['username'] . ')');

        // Hitung ringkasan dokumen guru
        $cnt = ['prota' => 0, 'promes' => 0, 'modul' => 0, 'lkpd' => 0, 'sudah' => 0, 'belum' => 0];
        foreach ($docs as $d) {
            $j = (string)$d['jenis'];
            if (isset($cnt[$j])) {
                $cnt[$j]++;
            }
            if ($d['status'] === 'Sudah dikumpulkan') {
                $cnt['sudah']++;
            } else {
                $cnt['belum']++;
            }
        }

        // Kotak identitas & rekapan guru
        $rekapText = trim((string)($g['rekap'] ?? ''));
        $pdf->setFont(false, 8.2);
        $rekapLines = $rekapText !== '' ? $pdf->wrapLines('Rekapan Admin: ' . $rekapText, $uw - 8.0) : [];
        $infoH = 16.5 + (count($rekapLines) > 0 ? count($rekapLines) * 4.0 + 2.0 : 0.0);

        $pdf->setFillColor(246, 251, 247);
        $pdf->setDrawColor(198, 224, 206);
        $pdf->rect($pdf->margin, $pdf->y, $uw, $infoH, 'DF');

        $pdf->setFont(true, 9.5);
        $pdf->setTextColor(0, 80, 0);
        $pdf->text($pdf->margin + 4.0, $pdf->y + 5.5, $g['nama']);

        $pdf->setFont(false, 8.2);
        $pdf->setTextColor(55, 65, 81);
        $kelasStr = !empty($g['kelas']) ? 'Kelas ' . $g['kelas'] : 'Semua / Tidak dikhususkan';
        $jabStr   = trim((string)($g['jabatan'] ?? '')) !== '' ? (string)$g['jabatan'] : 'Guru';
        $pdf->text($pdf->margin + 4.0, $pdf->y + 10.2, 'Jabatan: ' . $jabStr . '   |   Kelas Dipegang: ' . $kelasStr);
        $pdf->text(
            $pdf->margin + 4.0,
            $pdf->y + 14.5,
            'Ringkasan: Total ' . count($docs) . ' dokumen  ('
            . 'Prota: ' . $cnt['prota']
            . ', Promes: ' . $cnt['promes']
            . ', Modul Ajar: ' . $cnt['modul']
            . ', LKPD: ' . $cnt['lkpd']
            . ')  |  Sudah: ' . $cnt['sudah'] . '  |  Belum: ' . $cnt['belum']
        );
        if ($rekapLines) {
            $pdf->setTextColor(71, 85, 105);
            foreach ($rekapLines as $li => $ln) {
                $pdf->text($pdf->margin + 4.0, $pdf->y + 18.8 + $li * 4.0, $ln);
            }
        }
        $pdf->y += $infoH + 4.0;

        // Tabel daftar dokumen administrasi guru
        $drawTblHeader($pdf);
        if (!$docs) {
            $pdf->setFont(false, 8.2);
            $pdf->setFillColor(250, 250, 250);
            $pdf->setDrawColor(220, 226, 222);
            $pdf->setTextColor(100, 116, 139);
            $pdf->textBox($pdf->margin, $pdf->y, $uw, 10.0, 'Belum ada dokumen administrasi kelas yang dicatat untuk guru ini.', 'C', true, true);
            $pdf->y += 13.0;
        } else {
            foreach ($docs as $idx => $d) {
                $fill = ($idx % 2 === 1);
                $pdf->setFont(false, 7.8);
                $pdf->setFillColor($fill ? 248 : 255, $fill ? 250 : 255, $fill ? 248 : 255);
                $pdf->setDrawColor(218, 224, 220);
                $pdf->setTextColor(31, 41, 55);

                $isSudah = ($d['status'] === 'Sudah dikumpulkan');
                $colors = [
                    6 => $isSudah ? [21, 128, 61] : [185, 28, 28],
                ];
                $pdf->tableRow(
                    $widths,
                    [
                        (string)($idx + 1),
                        $jenisLabel[$d['jenis']] ?? (string)$d['jenis'],
                        (string)$d['judul'],
                        'Kls ' . (string)$d['kelas'],
                        trim((string)$d['mapel']) !== '' ? (string)$d['mapel'] : '-',
                        $tglId((string)$d['tanggal']),
                        (string)$d['status'],
                        trim((string)($d['file_name'] ?? '')) !== '' ? (string)$d['file_name'] : '(Belum ada berkas)',
                    ],
                    $aligns,
                    4.0,
                    $fill,
                    false,
                    $drawTblHeader,
                    $colors
                );
            }
            $pdf->y += 4.0;
        }
    }
}

// Blok tanda tangan
if ($pdf->needsBreak(28.0)) {
    $pdf->addPage();
}
$pdf->y += 3.0;
$sigX = $pdf->w - $pdf->margin - 72.0;
$pdf->setFont(false, 8.5);
$pdf->setTextColor(31, 41, 55);
$pdf->text($sigX, $pdf->y + 4.0, 'Cemanggal, ' . $tglId(date('Y-m-d')));
$pdf->text($sigX, $pdf->y + 8.5, !empty($u['is_operator']) ? 'Operator MI Cemanggal' : 'Administrator MI Cemanggal');
$pdf->setFont(true, 8.8);
$pdf->text($sigX, $pdf->y + 23.0, $u['nama']);

$bytes = $pdf->build('MI Cemanggal - Berkas Administrasi Guru');
if ($guruId > 0 && isset($gurus[0])) {
    $safeNama = preg_replace('/[^A-Za-z0-9_-]+/', '_', $gurus[0]['nama']);
    $safeNama = trim((string)$safeNama, '_') ?: 'Guru';
    $fname = 'Administrasi_Guru_' . $safeNama . '_' . date('Y-m-d') . '.pdf';
} else {
    $fname = 'Administrasi_Semua_Guru_' . date('Y-m-d') . '.pdf';
}

session_write_close();
header('Content-Type: application/pdf');
header("Content-Disposition: $mode; filename=\"$fname\"");
header('Content-Length: ' . strlen($bytes));
header('Cache-Control: no-store');
echo $bytes;
exit;
