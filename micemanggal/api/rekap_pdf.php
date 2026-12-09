<?php
declare(strict_types=1);

/*
 * Rekapan Data Tagihan Administrasi Murid dalam format .pdf
 * Mengotomatiskan tagihan SPP (per bulan), LKS, dan Seragam jika murid belum memiliki input pembayaran.
 *   GET api/rekap_pdf.php?kategori=all|tagihan|lks|seragam|spp|rekap_murid&kelas=&status=&murid_id=&q=&mode=download|inline
 */
require __DIR__ . '/config.php';
require __DIR__ . '/lib_adm.php';
require __DIR__ . '/lib_pdf.php';

$u = auth(['admin', 'bendahara']);
$pdo = db();
$cfg = get_pengaturan_adm();

$kategori = (string)($_GET['kategori'] ?? 'all');
if (!in_array($kategori, ['all', 'tagihan', 'lks', 'seragam', 'lainnya', 'spp', 'rekap_murid'], true)) {
    $kategori = 'all';
}
$kelas = (string)($_GET['kelas'] ?? '');
if (!in_array($kelas, ['', '1', '2', '3', '4', '5', '6'], true)) {
    $kelas = '';
}
$status  = (string)($_GET['status'] ?? '');
$muridId = (int)($_GET['murid_id'] ?? 0);
$q       = trim((string)($_GET['q'] ?? ''));
$mode    = ($_GET['mode'] ?? 'download') === 'inline' ? 'inline' : 'attachment';

$rp = static fn(float $n): string => 'Rp ' . number_format(round($n), 0, ',', '.');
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
$ymShort = static function (string $ym): string {
    $bln = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    $p = explode('-', $ym);
    return count($p) === 2 ? ($bln[(int)$p[1]] ?? $p[1]) . "'" . substr($p[0], 2, 2) : $ym;
};
$ymId = static function (string $ym): string {
    $bln = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    $p = explode('-', $ym);
    return count($p) === 2 ? ($bln[(int)$p[1]] ?? $p[1]) . ' ' . $p[0] : $ym;
};

// Ambil data murid (sinkron dari tabel murid panel admin)
$mw = ['1=1'];
$mp = [];
if ($kelas !== '') {
    $mw[] = 'kelas = ?';
    $mp[] = $kelas;
}
if ($muridId > 0) {
    $mw[] = 'id = ?';
    $mp[] = $muridId;
}
$stM = $pdo->prepare('SELECT id, nama, kelas FROM murid WHERE ' . implode(' AND ', $mw) . ' ORDER BY kelas, nama');
$stM->execute($mp);
$murids = $stM->fetchAll();

// Ambil tagihan LKS, Seragam & Lain-lain aktual
$tw = ['1=1'];
$tp = [];
if (in_array($kategori, ['lks', 'seragam', 'lainnya'], true)) {
    $tw[] = 't.kategori = ?';
    $tp[] = $kategori;
}
if ($kelas !== '') {
    $tw[] = 'm.kelas = ?';
    $tp[] = $kelas;
}
if ($muridId > 0) {
    $tw[] = 't.murid_id = ?';
    $tp[] = $muridId;
}
$sqlTag = "SELECT t.id, t.murid_id, m.nama AS siswa, m.kelas, t.kategori, t.nama_item, t.ukuran, t.bagian,
                  t.tanggal_ambil, t.status_ambil, t.total_tagihan,
                  COALESCE(c.total_dibayar, 0) AS total_dibayar,
                  GREATEST(t.total_tagihan - COALESCE(c.total_dibayar, 0), 0) AS sisa_tagihan,
                  COALESCE(c.jml_cicilan, 0) AS jml_cicilan,
                  CASE WHEN COALESCE(c.total_dibayar, 0) >= t.total_tagihan THEN 'Lunas'
                       WHEN COALESCE(c.total_dibayar, 0) > 0 THEN 'Cicilan'
                       ELSE 'Belum Bayar' END AS status_bayar,
                  t.keterangan
           FROM tagihan_murid t
           JOIN murid m ON m.id = t.murid_id
           LEFT JOIN (
               SELECT tagihan_id, COALESCE(SUM(jumlah), 0) AS total_dibayar, COUNT(*) AS jml_cicilan
               FROM cicilan_murid GROUP BY tagihan_id
           ) c ON c.tagihan_id = t.id
           WHERE " . implode(' AND ', $tw) . "
           ORDER BY m.kelas, m.nama, t.tanggal_ambil DESC, t.id DESC";
$stT = $pdo->prepare($sqlTag);
$stT->execute($tp);
$tagihansActual = $stT->fetchAll();

// Petakan apakah murid sudah punya catatan LKS yang menutupi paket LKS default
$itemLksList = [
    'LKS Semester 1 TA Sebelumnya',
    'LKS Semester 2 TA Sebelumnya',
    'LKS Semester 1 TA Sekarang',
    'LKS Semester 2 TA Sekarang',
];
$hasLks = [];
foreach ($tagihansActual as $r) {
    if ($r['kategori'] === 'lks') {
        $mid = (int)$r['murid_id'];
        if ($r['nama_item'] === (string)$cfg['lks_nama'] || !in_array($r['nama_item'], $itemLksList, true)) {
            $hasLks[$mid] = true;
        }
    }
}

// Petakan item Lain-lain yang sudah dimiliki tiap murid (case-insensitive)
$hasLain = [];
foreach ($tagihansActual as $r) {
    if ($r['kategori'] === 'lainnya') {
        $mid = (int)$r['murid_id'];
        $keyItem = strtolower(trim((string)$r['nama_item']));
        $hasLain[$mid][$keyItem] = true;
    }
}
$autoLainItems = $pdo->query("SELECT nama_item, harga FROM harga_lainnya WHERE otomatis = 1 AND harga > 0 AND LOWER(TRIM(nama_item)) <> 'kas kelas' ORDER BY id ASC")->fetchAll();

// Bangun gabungan tagihan aktual + LKS otomatis + Lain-lain otomatis (Seragam & Kas Kelas hanya muncul jika diinput)
$tagihansAll = $tagihansActual;
$lksHarga = (float)$cfg['lks_harga'];
foreach ($murids as $m) {
    $mid = (int)$m['id'];
    if (in_array($kategori, ['all', 'tagihan', 'lks', 'rekap_murid'], true) && $lksHarga > 0 && empty($hasLks[$mid])) {
        $tagihansAll[] = [
            'id'            => 0,
            'murid_id'      => $mid,
            'siswa'         => $m['nama'],
            'kelas'         => $m['kelas'],
            'kategori'      => 'lks',
            'nama_item'     => (string)$cfg['lks_nama'],
            'ukuran'        => '',
            'bagian'        => '',
            'tanggal_ambil' => '',
            'status_ambil'  => 'Otomatis',
            'total_tagihan' => $lksHarga,
            'total_dibayar' => 0.0,
            'sisa_tagihan'  => $lksHarga,
            'jml_cicilan'   => 0,
            'status_bayar'  => 'Belum Bayar',
            'keterangan'    => 'Tagihan otomatis (belum input)',
            'otomatis'      => true,
        ];
    }
    if (in_array($kategori, ['all', 'tagihan', 'lainnya', 'rekap_murid'], true)) {
        foreach ($autoLainItems as $hl) {
            $keyItem = strtolower(trim((string)$hl['nama_item']));
            if (!empty($hasLain[$mid][$keyItem])) {
                continue;
            }
            $hLain = (float)$hl['harga'];
            $tagihansAll[] = [
                'id'            => 0,
                'murid_id'      => $mid,
                'siswa'         => $m['nama'],
                'kelas'         => $m['kelas'],
                'kategori'      => 'lainnya',
                'nama_item'     => (string)$hl['nama_item'],
                'ukuran'        => '',
                'bagian'        => '',
                'tanggal_ambil' => '',
                'status_ambil'  => 'Otomatis',
                'total_tagihan' => $hLain,
                'total_dibayar' => 0.0,
                'sisa_tagihan'  => $hLain,
                'jml_cicilan'   => 0,
                'status_bayar'  => 'Belum Bayar',
                'keterangan'    => 'Tagihan otomatis (belum input)',
                'otomatis'      => true,
            ];
        }
    }
}
usort($tagihansAll, static function (array $a, array $b): int {
    return [$a['kelas'], $a['siswa'], $a['kategori']] <=> [$b['kelas'], $b['siswa'], $b['kategori']];
});

$tagihans = array_values(array_filter($tagihansAll, static function (array $r) use ($kategori, $status, $q): bool {
    if (in_array($kategori, ['lks', 'seragam', 'lainnya'], true) && $r['kategori'] !== $kategori) {
        return false;
    }
    if ($status === 'belum_lunas' && $r['status_bayar'] === 'Lunas') {
        return false;
    }
    if ($status === 'lunas' && $r['status_bayar'] !== 'Lunas') {
        return false;
    }
    if (in_array($status, ['Belum Bayar', 'Cicilan', 'Lunas'], true) && $r['status_bayar'] !== $status) {
        return false;
    }
    if ($q !== '') {
        $hay = strtolower($r['siswa'] . ' ' . $r['nama_item'] . ' ' . $r['ukuran'] . ' ' . $r['bagian'] . ' ' . $r['keterangan'] . ' ' . $r['kategori']);
        if (!str_contains($hay, strtolower($q))) {
            return false;
        }
    }
    return true;
}));

// Ambil data SPP aktual
$sw = ['1=1'];
$sp = [];
if ($kelas !== '') {
    $sw[] = 'm.kelas = ?';
    $sp[] = $kelas;
}
if ($muridId > 0) {
    $sw[] = 't.murid_id = ?';
    $sp[] = $muridId;
}
$sqlSpp = "SELECT t.id, t.murid_id, m.nama AS siswa, m.kelas, t.bulan_dari, t.bulan_sampai, t.tanggal, t.jumlah, t.keterangan
           FROM spp t
           JOIN murid m ON m.id = t.murid_id
           WHERE " . implode(' AND ', $sw) . "
           ORDER BY t.tanggal DESC, t.id DESC";
$stS = $pdo->prepare($sqlSpp);
$stS->execute($sp);
$sppsRaw = $stS->fetchAll();
$spps = array_values(array_filter($sppsRaw, static function (array $r) use ($q): bool {
    if ($q === '') {
        return true;
    }
    $hay = strtolower($r['siswa'] . ' ' . $r['keterangan'] . ' ' . $r['bulan_dari'] . ' ' . $r['bulan_sampai']);
    return str_contains($hay, strtolower($q));
}));

// Hitung otomatisasi SPP per bulan & rekap gabung per murid
$targetMonths = months_between((string)$cfg['spp_dari'], (string)$cfg['spp_sampai']);
$sppTarif = (float)$cfg['spp_tarif'];
$targetSet = array_flip($targetMonths);

$byMurid = [];
foreach ($murids as $m) {
    $mid = (int)$m['id'];
    $byMurid[$mid] = [
        'nama'          => $m['nama'],
        'kelas'         => $m['kelas'],
        'spp_paid_map'  => [],
        'spp_all'       => 0.0,
        'lks_tagihan'   => 0.0,
        'lks_bayar'     => 0.0,
        'seragam_tag'   => 0.0,
        'seragam_bayar' => 0.0,
        'lain_tag'      => 0.0,
        'lain_bayar'    => 0.0,
    ];
}
foreach ($sppsRaw as $r) {
    $mid = (int)$r['murid_id'];
    if (!isset($byMurid[$mid])) {
        continue;
    }
    $byMurid[$mid]['spp_all'] += (float)$r['jumlah'];
    $ms = months_between($r['bulan_dari'], $r['bulan_sampai']);
    $per = count($ms) > 0 ? (float)$r['jumlah'] / count($ms) : 0.0;
    foreach ($ms as $ym) {
        if (isset($targetSet[$ym])) {
            $byMurid[$mid]['spp_paid_map'][$ym] = ($byMurid[$mid]['spp_paid_map'][$ym] ?? 0.0) + $per;
        }
    }
}
foreach ($tagihansAll as $r) {
    $mid = (int)$r['murid_id'];
    if (!isset($byMurid[$mid])) {
        continue;
    }
    if ($r['kategori'] === 'lks') {
        $byMurid[$mid]['lks_tagihan'] += (float)$r['total_tagihan'];
        $byMurid[$mid]['lks_bayar']   += (float)$r['total_dibayar'];
    } elseif ($r['kategori'] === 'seragam') {
        $byMurid[$mid]['seragam_tag']   += (float)$r['total_tagihan'];
        $byMurid[$mid]['seragam_bayar'] += (float)$r['total_dibayar'];
    } else {
        $byMurid[$mid]['lain_tag']   += (float)$r['total_tagihan'];
        $byMurid[$mid]['lain_bayar'] += (float)$r['total_dibayar'];
    }
}

$rekapMurid = [];
foreach ($byMurid as $mid => $x) {
    $paidMonths = [];
    $unpaidMonths = [];
    $sppPeriodeBayar = 0.0;
    foreach ($targetMonths as $ym) {
        if (isset($x['spp_paid_map'][$ym])) {
            $paidMonths[] = $ym;
            $sppPeriodeBayar += $x['spp_paid_map'][$ym];
        } else {
            $unpaidMonths[] = $ym;
        }
    }
    $nTarget = count($targetMonths);
    $nPaid   = count($paidMonths);
    $nSisa   = count($unpaidMonths);
    $sppTag  = $nTarget * $sppTarif;
    $sppSisa = $nSisa * $sppTarif;

    $lsTag  = $x['lks_tagihan'] + $x['seragam_tag'] + $x['lain_tag'];
    $lsByr  = $x['lks_bayar'] + $x['seragam_bayar'] + $x['lain_bayar'];
    $lsSisa = max($lsTag - $lsByr, 0.0);
    $totSisaAll = $sppSisa + $lsSisa;

    $hasTunggakan = ($nSisa > 0 || $lsSisa > 0);
    if ($status === 'belum_lunas' && !$hasTunggakan) {
        continue;
    }
    if ($status === 'lunas' && $hasTunggakan) {
        continue;
    }
    if ($q !== '' && !str_contains(strtolower($x['nama']), strtolower($q))) {
        continue;
    }
    $rekapMurid[] = [
        'id'            => $mid,
        'nama'          => $x['nama'],
        'kelas'         => $x['kelas'],
        'paid_map'      => $x['spp_paid_map'],
        'n_target'      => $nTarget,
        'n_paid'        => $nPaid,
        'n_sisa'        => $nSisa,
        'unpaid_months' => $unpaidMonths,
        'spp_tag'       => $sppTag,
        'spp_byr'       => $sppPeriodeBayar,
        'spp_sisa'      => $sppSisa,
        'spp_all'       => $x['spp_all'],
        'lks_tag'       => $x['lks_tagihan'],
        'lks_byr'       => $x['lks_bayar'],
        'ser_tag'       => $x['seragam_tag'],
        'ser_byr'       => $x['seragam_bayar'],
        'lain_tag'      => $x['lain_tag'],
        'lain_byr'      => $x['lain_bayar'],
        'ls_sisa'       => $lsSisa,
        'tot_sisa'      => $totSisaAll,
    ];
}

// Hitung ringkasan total
$sumTagihanLS = array_sum(array_map(fn($r) => (float)$r['total_tagihan'], $tagihans));
$sumBayarLS   = array_sum(array_map(fn($r) => (float)$r['total_dibayar'], $tagihans));
$sumSisaLS    = array_sum(array_map(fn($r) => (float)$r['sisa_tagihan'], $tagihans));
$sumSppAll    = array_sum(array_map(fn($r) => (float)$r['jumlah'], $spps));
$sumSppTag    = array_sum(array_map(fn($x) => (float)$x['spp_tag'], $rekapMurid));
$sumSppSisa   = array_sum(array_map(fn($x) => (float)$x['spp_sisa'], $rekapMurid));
$sumSisaTotal = $sumSppSisa + $sumSisaLS;

// Bangun dokumen PDF (A4 Landscape)
$pdf = new SimplePdf(true);
$uw = $pdf->usableW(); // 277 mm

$katLabel = match ($kategori) {
    'lks'         => 'LKS',
    'seragam'     => 'Seragam',
    'lainnya'     => 'Tagihan Lain-lain',
    'spp'         => 'Pembayaran & Tagihan SPP',
    'tagihan'     => 'Tagihan LKS, Seragam & Lain-lain',
    'rekap_murid' => 'Rekap Tagihan per Murid',
    default       => 'Semua Administrasi Murid (SPP, LKS, Seragam, Lain-lain)',
};
$statusLabel = match ($status) {
    'belum_lunas' => 'Belum Lunas / Ada Tunggakan',
    'lunas'       => 'Sudah Lunas',
    ''            => 'Semua Status',
    default       => $status,
};
$sppPerStr = $ymId((string)$cfg['spp_dari']) . ' - ' . $ymId((string)$cfg['spp_sampai'])
    . ' (' . count($targetMonths) . ' bln @ ' . $rp($sppTarif) . ')';
$filterInfo = 'Kategori: ' . $katLabel
    . '  |  Kelas: ' . ($kelas !== '' ? 'Kelas ' . $kelas : 'Semua')
    . '  |  Status: ' . $statusLabel
    . ($q !== '' ? '  |  Cari: "' . $q . '"' : '');

// Header / Kop Dokumen
$pdf->setFillColor(0, 80, 0);
$pdf->rect($pdf->margin, $pdf->y, $uw, 20.0, 'F');
$pdf->setFont(true, 13.0);
$pdf->setTextColor(255, 255, 255);
$pdf->text($pdf->margin + 4, $pdf->y + 6.0, 'MI CEMANGGAL - REKAPAN DATA TAGIHAN ADMINISTRASI MURID');
$pdf->setFont(false, 8.2);
$pdf->setTextColor(220, 252, 231);
$pdf->text($pdf->margin + 4, $pdf->y + 11.0, $filterInfo);
$pdf->text($pdf->margin + 4, $pdf->y + 15.2, 'Periode SPP: ' . $sppPerStr . '  |  Harga LKS (' . $cfg['lks_nama'] . '): ' . $rp($lksHarga) . '  |  Seragam: Sesuai Data Input');
$pdf->text($pdf->margin + 4, $pdf->y + 18.8, 'Dicetak: ' . date('d/m/Y H:i') . ' WIB  |  Petugas: ' . $u['nama'] . '  |  Sinkron Admin: ' . count($murids) . ' murid');
$pdf->y += 23.5;

// Kartu Ringkasan (4 kolom)
$cardW = ($uw - 9.0) / 4.0;
$cards = [
    ['Tagihan SPP (' . count($targetMonths) . ' bln)', $rp($sumSppTag) . ' (sisa ' . $rp($sumSppSisa) . ')', [240, 253, 244], [0, 80, 0]],
    ['Total SPP Diterima', $rp($sumSppAll), [254, 249, 195], [133, 77, 14]],
    ['Tagihan Non-SPP (LKS/Seragam/Lain)', $rp($sumTagihanLS) . ' (bayar ' . $rp($sumBayarLS) . ')', [240, 253, 244], [21, 128, 61]],
    ['Total Sisa Tunggakan', $rp($sumSisaTotal), [254, 242, 242], [185, 28, 28]],
];
foreach ($cards as $i => [$lbl, $val, $bg, $fg]) {
    $cx = $pdf->margin + $i * ($cardW + 3.0);
    $pdf->setFillColor($bg[0], $bg[1], $bg[2]);
    $pdf->setDrawColor(210, 224, 214);
    $pdf->rect($cx, $pdf->y, $cardW, 13.5, 'DF');
    $pdf->setFont(false, 7.3);
    $pdf->setTextColor(80, 90, 100);
    $pdf->text($cx + 3.0, $pdf->y + 4.8, $lbl);
    $pdf->setFont(true, 9.5);
    $pdf->setTextColor($fg[0], $fg[1], $fg[2]);
    $pdf->text($cx + 3.0, $pdf->y + 10.8, $val);
}
$pdf->y += 17.0;

$drawSectionTitle = static function (SimplePdf $p, string $title): void {
    if ($p->needsBreak(20.0)) {
        $p->addPage();
    }
    $p->setFont(true, 10.2);
    $p->setTextColor(0, 80, 0);
    $p->text($p->margin, $p->y + 4.0, $title);
    $p->setDrawColor(234, 179, 8);
    $p->line($p->margin, $p->y + 5.8, $p->w - $p->margin, $p->y + 5.8, 0.8);
    $p->y += 8.0;
};

// A. Kontrol Tagihan SPP Per Bulan (Otomatis)
if (in_array($kategori, ['all', 'spp', 'rekap_murid'], true)) {
    $drawSectionTitle($pdf, 'A. Kontrol Tagihan SPP Per Bulan Otomatis (' . $sppPerStr . ')');
    $nM = count($targetMonths);
    if ($nM > 0 && $nM <= 12) {
        $fixedW = 9 + 46 + 10 + 18 + 18 + 26; // 127 mm; sisa 150 mm dibagi $nM kolom bulan
        $mColW = round((277.0 - $fixedW) / $nM, 2);
        $diff = 277.0 - ($fixedW + $mColW * $nM);
        $wSppM = array_merge([9, 46 + $diff, 10], array_fill(0, $nM, $mColW), [18, 18, 26]);
        $aSppM = array_merge(['C', 'L', 'C'], array_fill(0, $nM, 'C'), ['C', 'C', 'R']);
        $hSppM = array_merge(['No', 'Nama Murid', 'Kls'], array_map($ymShort, $targetMonths), ['Bayar', 'Sisa', 'Sisa Tagihan']);
    } else {
        $wSppM = [10, 56, 12, 22, 22, 123, 32]; // 277
        $aSppM = ['C', 'L', 'C', 'C', 'C', 'L', 'R'];
        $hSppM = ['No', 'Nama Murid', 'Kls', 'Terbayar', 'Sisa', 'Bulan Belum Dibayar', 'Sisa Tagihan'];
    }

    $drawSppMHeader = static function (SimplePdf $p) use ($wSppM, $aSppM, $hSppM): void {
        $p->setFont(true, 7.3);
        $p->setFillColor(0, 80, 0);
        $p->setDrawColor(0, 65, 0);
        $p->setTextColor(255, 255, 255);
        $p->tableRow($wSppM, $hSppM, $aSppM, 3.8, true, true);
    };
    $drawSppMHeader($pdf);

    if (!$rekapMurid) {
        $pdf->setFont(false, 8.0);
        $pdf->setFillColor(250, 250, 250);
        $pdf->setDrawColor(220, 226, 222);
        $pdf->setTextColor(100, 116, 139);
        $pdf->textBox($pdf->margin, $pdf->y, $uw, 9.0, 'Tidak ada data murid yang sesuai dengan filter.', 'C', true, true);
        $pdf->y += 12.0;
    } else {
        foreach ($rekapMurid as $idx => $x) {
            $fill = ($idx % 2 === 1);
            $pdf->setFont(false, 7.2);
            $pdf->setFillColor(246, 250, 247);
            $pdf->setDrawColor(218, 226, 220);
            $pdf->setTextColor(31, 41, 55);
            if ($nM > 0 && $nM <= 12) {
                $cells = [(string)($idx + 1), $x['nama'], $x['kelas']];
                $colors = [];
                foreach ($targetMonths as $mi => $ym) {
                    $ok = isset($x['paid_map'][$ym]);
                    $cells[] = $ok ? 'OK' : 'Belum';
                    $colors[3 + $mi] = $ok ? [21, 128, 61] : [185, 28, 28];
                }
                $cells[] = $x['n_paid'] . '/' . $x['n_target'];
                $cells[] = $x['n_sisa'] . 'x';
                $cells[] = $rp($x['spp_sisa']);
                $colors[3 + $nM + 1] = $x['n_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61];
                $colors[3 + $nM + 2] = $x['spp_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61];
            } else {
                $unp = $x['unpaid_months'] ? implode(', ', array_map($ymShort, $x['unpaid_months'])) : 'Lunas semua';
                $cells = [(string)($idx + 1), $x['nama'], $x['kelas'], $x['n_paid'] . '/' . $x['n_target'], $x['n_sisa'] . 'x', $unp, $rp($x['spp_sisa'])];
                $colors = [4 => $x['n_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61], 6 => $x['spp_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61]];
            }
            $pdf->tableRow($wSppM, $cells, $aSppM, 3.6, $fill, false, $drawSppMHeader, $colors);
        }
        $pdf->setFont(true, 7.8);
        $pdf->setFillColor(220, 252, 231);
        $pdf->setDrawColor(180, 210, 188);
        $pdf->setTextColor(0, 60, 0);
        $totSisaCnt = array_sum(array_map(fn($x) => $x['n_sisa'], $rekapMurid));
        $pdf->tableRow(
            [277.0 - 18 - 26, 18, 26],
            ['TOTAL SISA TAGIHAN SPP (' . count($rekapMurid) . ' murid)', $totSisaCnt . 'x', $rp($sumSppSisa)],
            ['L', 'C', 'R'],
            4.0,
            true,
            true,
            $drawSppMHeader,
            [2 => $sumSppSisa > 0 ? [185, 28, 28] : [21, 128, 61]]
        );
        $pdf->y += 5.0;
    }
}

// B. Tabel Rincian Tagihan LKS, Seragam & Lain-lain (Tercatat + Otomatis)
if (in_array($kategori, ['all', 'tagihan', 'lks', 'seragam', 'lainnya'], true)) {
    $drawSectionTitle($pdf, 'B. Rincian Tagihan LKS, Seragam & Lain-lain (Tercatat & Tagihan Otomatis)');
    $wTag = [9, 44, 10, 17, 52, 22, 18, 26, 26, 26, 27]; // sum = 277
    $aTag = ['C', 'L', 'C', 'C', 'L', 'C', 'C', 'R', 'R', 'R', 'C'];
    $hTag = ['No', 'Nama Murid', 'Kls', 'Kat.', 'Item / Ukuran & Pilihan', 'Tgl Ambil', 'Barang', 'Tagihan', 'Terbayar', 'Sisa', 'Status'];

    $drawTagHeader = static function (SimplePdf $p) use ($wTag, $aTag, $hTag): void {
        $p->setFont(true, 7.6);
        $p->setFillColor(0, 80, 0);
        $p->setDrawColor(0, 65, 0);
        $p->setTextColor(255, 255, 255);
        $p->tableRow($wTag, $hTag, $aTag, 4.0, true, true);
    };
    $drawTagHeader($pdf);

    if (!$tagihans) {
        $pdf->setFont(false, 8.0);
        $pdf->setFillColor(250, 250, 250);
        $pdf->setDrawColor(220, 226, 222);
        $pdf->setTextColor(100, 116, 139);
        $pdf->textBox($pdf->margin, $pdf->y, $uw, 9.0, 'Tidak ada data tagihan LKS / Seragam / Lain-lain yang sesuai dengan filter.', 'C', true, true);
        $pdf->y += 12.0;
    } else {
        foreach ($tagihans as $idx => $r) {
            $sisa = (float)$r['sisa_tagihan'];
            $stColor = match ($r['status_bayar']) {
                'Lunas'   => [21, 128, 61],
                'Cicilan' => [161, 98, 7],
                default   => [185, 28, 28],
            };
            $itemDesc = $r['nama_item'];
            $itemSeragam = ['Seragam Batik 1 Set', 'Seragam Batik Atasan', 'Olahraga', 'Topi', 'Dasi'];
            if ($r['kategori'] === 'seragam' && ($r['ukuran'] !== '' || $r['bagian'] !== '')) {
                $itemDesc .= in_array($r['nama_item'], $itemSeragam, true) || $r['bagian'] === ''
                    ? ' [Ukuran ' . $r['ukuran'] . ']'
                    : ' [' . trim($r['ukuran'] . ' - ' . $r['bagian'], ' -') . ']';
            }
            if (!empty($r['otomatis'])) {
                $itemDesc .= ' (Otomatis)';
            } elseif ($r['keterangan'] !== '') {
                $itemDesc .= ' (' . $r['keterangan'] . ')';
            }
            $fill = ($idx % 2 === 1);
            $pdf->setFont(false, 7.5);
            $pdf->setFillColor(246, 250, 247);
            $pdf->setDrawColor(218, 226, 220);
            $pdf->setTextColor(31, 41, 55);
            $pdf->tableRow(
                $wTag,
                [
                    (string)($idx + 1),
                    $r['siswa'],
                    $r['kelas'],
                    $r['kategori'] === 'lainnya' ? 'LAIN' : strtoupper($r['kategori']),
                    $itemDesc,
                    !empty($r['otomatis']) ? '-' : $tglId($r['tanggal_ambil']),
                    !empty($r['otomatis']) ? 'Otomatis' : ($r['status_ambil'] === 'Sudah diambil' ? 'Diambil' : 'Belum'),
                    $rp((float)$r['total_tagihan']),
                    $rp((float)$r['total_dibayar']),
                    $rp($sisa),
                    $r['status_bayar'],
                ],
                $aTag,
                3.6,
                $fill,
                false,
                $drawTagHeader,
                [9 => $sisa > 0 ? [185, 28, 28] : [21, 128, 61], 10 => $stColor]
            );
        }
        $pdf->setFont(true, 7.8);
        $pdf->setFillColor(220, 252, 231);
        $pdf->setDrawColor(180, 210, 188);
        $pdf->setTextColor(0, 60, 0);
        $pdf->tableRow(
            [$wTag[0] + $wTag[1] + $wTag[2] + $wTag[3] + $wTag[4] + $wTag[5] + $wTag[6], $wTag[7], $wTag[8], $wTag[9], $wTag[10]],
            ['TOTAL (' . count($tagihans) . ' tagihan)', $rp($sumTagihanLS), $rp($sumBayarLS), $rp($sumSisaLS), ''],
            ['L', 'R', 'R', 'R', 'C'],
            4.0,
            true,
            true,
            $drawTagHeader,
            [3 => $sumSisaLS > 0 ? [185, 28, 28] : [21, 128, 61]]
        );
        $pdf->y += 5.0;
    }
}

// C. Rekapan Gabungan per Murid (SPP + LKS + Seragam + Lain-lain)
if (in_array($kategori, ['all', 'rekap_murid', 'tagihan'], true)) {
    $drawSectionTitle($pdf, 'C. Rekapan Tagihan Gabungan per Murid (SPP + LKS + Seragam + Lain-lain)');
    $wRk = [9, 48, 10, 22, 26, 24, 24, 24, 24, 25, 41]; // sum = 277
    $aRk = ['C', 'L', 'C', 'C', 'R', 'R', 'R', 'R', 'R', 'R', 'R'];
    $hRk = ['No', 'Nama Murid', 'Kls', 'SPP (Byr/Sisa)', 'Sisa SPP', 'LKS', 'Seragam', 'Lain-lain', 'Sudah Bayar', 'Sisa Tagihan', 'Total Sisa Tunggakan'];

    $drawRkHeader = static function (SimplePdf $p) use ($wRk, $aRk, $hRk): void {
        $p->setFont(true, 7.2);
        $p->setFillColor(0, 80, 0);
        $p->setDrawColor(0, 65, 0);
        $p->setTextColor(255, 255, 255);
        $p->tableRow($wRk, $hRk, $aRk, 3.8, true, true);
    };
    $drawRkHeader($pdf);

    if (!$rekapMurid) {
        $pdf->setFont(false, 8.0);
        $pdf->setFillColor(250, 250, 250);
        $pdf->setDrawColor(220, 226, 222);
        $pdf->setTextColor(100, 116, 139);
        $pdf->textBox($pdf->margin, $pdf->y, $uw, 9.0, 'Tidak ada data murid yang sesuai dengan filter.', 'C', true, true);
        $pdf->y += 12.0;
    } else {
        $tLks = 0.0;
        $tSer = 0.0;
        $tLain = 0.0;
        $tLsByr = 0.0;
        $tLsSis = 0.0;
        $tSppSis = 0.0;
        $tTotSis = 0.0;
        foreach ($rekapMurid as $idx => $m) {
            $lsByr = $m['lks_byr'] + $m['ser_byr'] + $m['lain_byr'];
            $tLks += $m['lks_tag'];
            $tSer += $m['ser_tag'];
            $tLain += $m['lain_tag'];
            $tLsByr += $lsByr;
            $tLsSis += $m['ls_sisa'];
            $tSppSis += $m['spp_sisa'];
            $tTotSis += $m['tot_sisa'];
            $fill = ($idx % 2 === 1);
            $pdf->setFont(false, 7.2);
            $pdf->setFillColor(246, 250, 247);
            $pdf->setDrawColor(218, 226, 220);
            $pdf->setTextColor(31, 41, 55);
            $pdf->tableRow(
                $wRk,
                [
                    (string)($idx + 1),
                    $m['nama'],
                    $m['kelas'],
                    $m['n_paid'] . 'x / ' . $m['n_sisa'] . 'x',
                    $rp($m['spp_sisa']),
                    $rp($m['lks_tag']),
                    $rp($m['ser_tag']),
                    $rp($m['lain_tag']),
                    $rp($lsByr),
                    $rp($m['ls_sisa']),
                    $rp($m['tot_sisa']),
                ],
                $aRk,
                3.6,
                $fill,
                false,
                $drawRkHeader,
                [
                    4  => $m['spp_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61],
                    9  => $m['ls_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61],
                    10 => $m['tot_sisa'] > 0 ? [185, 28, 28] : [21, 128, 61],
                ]
            );
        }
        $pdf->setFont(true, 7.4);
        $pdf->setFillColor(220, 252, 231);
        $pdf->setDrawColor(180, 210, 188);
        $pdf->setTextColor(0, 60, 0);
        $pdf->tableRow(
            [$wRk[0] + $wRk[1] + $wRk[2] + $wRk[3], $wRk[4], $wRk[5], $wRk[6], $wRk[7], $wRk[8], $wRk[9], $wRk[10]],
            ['TOTAL (' . count($rekapMurid) . ' murid)', $rp($tSppSis), $rp($tLks), $rp($tSer), $rp($tLain), $rp($tLsByr), $rp($tLsSis), $rp($tTotSis)],
            ['L', 'R', 'R', 'R', 'R', 'R', 'R', 'R'],
            4.0,
            true,
            true,
            $drawRkHeader,
            [7 => $tTotSis > 0 ? [185, 28, 28] : [21, 128, 61]]
        );
        $pdf->y += 5.0;
    }
}

// D. Riwayat Transaksi Pembayaran SPP
if (in_array($kategori, ['all', 'spp'], true)) {
    $drawSectionTitle($pdf, 'D. Riwayat Transaksi Pembayaran SPP');
    $wSpp = [10, 28, 62, 15, 54, 18, 35, 55]; // sum = 277
    $aSpp = ['C', 'C', 'L', 'C', 'L', 'C', 'R', 'L'];
    $hSpp = ['No', 'Tgl Bayar', 'Nama Murid', 'Kelas', 'Periode SPP', 'Bulan', 'Jumlah (Rp)', 'Keterangan'];

    $drawSppHeader = static function (SimplePdf $p) use ($wSpp, $aSpp, $hSpp): void {
        $p->setFont(true, 7.6);
        $p->setFillColor(0, 80, 0);
        $p->setDrawColor(0, 65, 0);
        $p->setTextColor(255, 255, 255);
        $p->tableRow($wSpp, $hSpp, $aSpp, 4.0, true, true);
    };
    $drawSppHeader($pdf);

    if (!$spps) {
        $pdf->setFont(false, 8.0);
        $pdf->setFillColor(250, 250, 250);
        $pdf->setDrawColor(220, 226, 222);
        $pdf->setTextColor(100, 116, 139);
        $pdf->textBox($pdf->margin, $pdf->y, $uw, 9.0, 'Belum ada transaksi pembayaran SPP yang sesuai dengan filter.', 'C', true, true);
        $pdf->y += 12.0;
    } else {
        foreach ($spps as $idx => $r) {
            [$y1, $m1] = array_map('intval', explode('-', $r['bulan_dari']));
            [$y2, $m2] = array_map('intval', explode('-', $r['bulan_sampai']));
            $nBln = ($y2 - $y1) * 12 + ($m2 - $m1) + 1;
            $per = $r['bulan_dari'] === $r['bulan_sampai']
                ? $ymId($r['bulan_dari'])
                : $ymId($r['bulan_dari']) . ' - ' . $ymId($r['bulan_sampai']);
            $fill = ($idx % 2 === 1);
            $pdf->setFont(false, 7.6);
            $pdf->setFillColor(246, 250, 247);
            $pdf->setDrawColor(218, 226, 220);
            $pdf->setTextColor(31, 41, 55);
            $pdf->tableRow(
                $wSpp,
                [
                    (string)($idx + 1),
                    $tglId($r['tanggal']),
                    $r['siswa'],
                    $r['kelas'],
                    $per,
                    (string)$nBln,
                    $rp((float)$r['jumlah']),
                    $r['keterangan'] !== '' ? $r['keterangan'] : '-',
                ],
                $aSpp,
                3.6,
                $fill,
                false,
                $drawSppHeader
            );
        }
        $pdf->setFont(true, 7.8);
        $pdf->setFillColor(220, 252, 231);
        $pdf->setDrawColor(180, 210, 188);
        $pdf->setTextColor(0, 60, 0);
        $pdf->tableRow(
            [$wSpp[0] + $wSpp[1] + $wSpp[2] + $wSpp[3] + $wSpp[4] + $wSpp[5], $wSpp[6], $wSpp[7]],
            ['TOTAL TRANSAKSI SPP (' . count($spps) . ' transaksi)', $rp($sumSppAll), ''],
            ['L', 'R', 'L'],
            4.0,
            true,
            true,
            $drawSppHeader
        );
        $pdf->y += 5.0;
    }
}

// Blok tanda tangan
if ($pdf->needsBreak(30.0)) {
    $pdf->addPage();
}
$pdf->y += 4.0;
$sigX = $pdf->w - $pdf->margin - 70.0;
$pdf->setFont(false, 8.5);
$pdf->setTextColor(31, 41, 55);
$pdf->text($sigX, $pdf->y + 4.0, 'Cemanggal, ' . $tglId(date('Y-m-d')));
$pdf->text($sigX, $pdf->y + 8.5, 'Bendahara MI Cemanggal');
$pdf->setFont(true, 8.8);
$pdf->text($sigX, $pdf->y + 24.0, $u['nama']);

$bytes = $pdf->build('MI Cemanggal - Administrasi Murid (SPP, LKS, Seragam, Lain-lain)');
$fname = 'Rekap_Tagihan_Administrasi_Murid_' . date('Y-m-d') . '.pdf';

session_write_close();
header('Content-Type: application/pdf');
header("Content-Disposition: $mode; filename=\"$fname\"");
header('Content-Length: ' . strlen($bytes));
header('Cache-Control: no-store');
echo $bytes;
exit;
