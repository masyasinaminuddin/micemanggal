<?php
declare(strict_types=1);

/*
 * API CRUD umum.
 *   GET    index.php?r=<resource>[&id=N]            daftar / satu data
 *   GET    index.php?r=<resource>&download=N        unduh berkas dokumen
 *   POST   index.php?r=<resource>                   tambah (multipart/form-data)
 *   POST   index.php?r=<resource>&id=N              ubah
 *   POST   index.php?r=<resource>&id=N&action=reset reset sandi (guru/bendahara)
 *   DELETE index.php?r=<resource>&id=N              hapus
 *   GET    index.php?r=stats                        statistik dashboard admin
 */
require __DIR__ . '/config.php';
require __DIR__ . '/lib_adm.php';
$RES = require __DIR__ . '/resources.php';

$r      = (string)($_GET['r'] ?? '');
$method = $_SERVER['REQUEST_METHOD'];
$id     = (int)($_GET['id'] ?? 0);

/* ---------- Statistik dashboard admin ---------- */
if ($r === 'stats') {
    auth(['admin']);
    $n = fn(string $sql): int => (int)db()->query($sql)->fetchColumn();
    out([
        'guru'      => $n("SELECT COUNT(*) FROM users WHERE role = 'guru'"),
        'murid'     => $n('SELECT COUNT(*) FROM murid'),
        'berita'    => $n('SELECT COUNT(*) FROM berita'),
        'galeri'    => $n('SELECT COUNT(*) FROM galeri'),
        'per_kelas' => db()->query('SELECT kelas, COUNT(*) FROM murid GROUP BY kelas')->fetchAll(PDO::FETCH_KEY_PAIR),
        'belum'     => db()->query("SELECT jenis, COUNT(*) FROM dokumen_kelas WHERE status = 'Belum dikumpulkan' GROUP BY jenis")->fetchAll(PDO::FETCH_KEY_PAIR),
    ]);
}

/* ---------- Ringkasan keuangan per divisi bendahara (hanya baca untuk Kepala Sekolah / Admin / Bendahara) ---------- */
if ($r === 'ringkasan_keuangan') {
    $u = auth();
    if ($u['role'] !== 'admin' && !in_array('bendahara', $u['akses'], true) && empty($u['is_kepsek'])) {
        fail('Anda tidak memiliki akses ke ringkasan keuangan.', 403);
    }
    if ($method !== 'GET') {
        fail('Ringkasan keuangan hanya dapat dibaca dan tidak dapat diedit.', 405);
    }
    $pdo = db();
    ensure_keuangan_schema();
    $ymNow = date('Y-m');

    $keuMap = [];
    $stKeu = $pdo->prepare(
        "SELECT sumber,
                COUNT(*) AS n,
                COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN jumlah ELSE 0 END), 0) AS pemasukan,
                COALESCE(SUM(CASE WHEN jenis = 'Pengeluaran' THEN jumlah ELSE 0 END), 0) AS pengeluaran,
                COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' AND LEFT(tanggal, 7) = ? THEN jumlah ELSE 0 END), 0) AS bulan_masuk,
                COALESCE(SUM(CASE WHEN jenis = 'Pengeluaran' AND LEFT(tanggal, 7) = ? THEN jumlah ELSE 0 END), 0) AS bulan_keluar
         FROM keuangan
         GROUP BY sumber"
    );
    $stKeu->execute([$ymNow, $ymNow]);
    foreach ($stKeu->fetchAll() as $row) {
        $keuMap[(string)$row['sumber']] = $row;
    }

    $mkKeu = static function (string $key, string $divisi, string $sumber) use ($keuMap): array {
        $row = $keuMap[$key] ?? [];
        $in  = round((float)($row['pemasukan'] ?? 0), 2);
        $out = round((float)($row['pengeluaran'] ?? 0), 2);
        return [
            'key'          => $key,
            'divisi'       => $divisi,
            'sumber'       => $sumber,
            'transaksi'    => (int)($row['n'] ?? 0),
            'pemasukan'    => $in,
            'pengeluaran'  => $out,
            'saldo'        => round($in - $out, 2),
            'bulan_masuk'  => round((float)($row['bulan_masuk'] ?? 0), 2),
            'bulan_keluar' => round((float)($row['bulan_keluar'] ?? 0), 2),
        ];
    };

    $bos     = $mkKeu('bos', 'Bendahara BOS', 'Dana BOS');
    $sekolah = $mkKeu('sekolah', 'Bendahara Sekolah', 'Keuangan Sekolah');

    $sppIn = 0.0;
    $sppBln = 0.0;
    $sppN = 0;
    try {
        $stSpp = $pdo->prepare(
            "SELECT COUNT(*) AS n,
                    COALESCE(SUM(jumlah), 0) AS pemasukan,
                    COALESCE(SUM(CASE WHEN LEFT(tanggal, 7) = ? THEN jumlah ELSE 0 END), 0) AS bulan_masuk
             FROM spp"
        );
        $stSpp->execute([$ymNow]);
        $rSpp = $stSpp->fetch() ?: [];
        $sppN   = (int)($rSpp['n'] ?? 0);
        $sppIn  = round((float)($rSpp['pemasukan'] ?? 0), 2);
        $sppBln = round((float)($rSpp['bulan_masuk'] ?? 0), 2);
    } catch (PDOException $e) {
        // tabel spp belum ada pada instalasi lama
    }

    ensure_administrasi_tables();
    $cfg = get_pengaturan_adm();

    $cicMap = [];
    $stCic = $pdo->prepare(
        "SELECT tm.kategori,
                COUNT(*) AS n,
                COALESCE(SUM(c.jumlah), 0) AS pemasukan,
                COALESCE(SUM(CASE WHEN LEFT(c.tanggal, 7) = ? THEN c.jumlah ELSE 0 END), 0) AS bulan_masuk
         FROM cicilan_murid c
         JOIN tagihan_murid tm ON tm.id = c.tagihan_id
         GROUP BY tm.kategori"
    );
    $stCic->execute([$ymNow]);
    foreach ($stCic->fetchAll() as $row) {
        $cicMap[(string)$row['kategori']] = $row;
    }
    $lksIn   = round((float)($cicMap['lks']['pemasukan'] ?? 0), 2);
    $serIn   = round((float)($cicMap['seragam']['pemasukan'] ?? 0), 2);
    $lainIn  = round((float)($cicMap['lainnya']['pemasukan'] ?? 0), 2);
    $lksBln  = round((float)($cicMap['lks']['bulan_masuk'] ?? 0), 2);
    $serBln  = round((float)($cicMap['seragam']['bulan_masuk'] ?? 0), 2);
    $lainBln = round((float)($cicMap['lainnya']['bulan_masuk'] ?? 0), 2);
    $cicN    = (int)($cicMap['lks']['n'] ?? 0) + (int)($cicMap['seragam']['n'] ?? 0) + (int)($cicMap['lainnya']['n'] ?? 0);

    $sisaMap = [];
    $stSisa = $pdo->query(
        "SELECT t.kategori,
                COALESCE(SUM(GREATEST(t.total_tagihan - COALESCE(c.paid, 0), 0)), 0) AS sisa
         FROM tagihan_murid t
         LEFT JOIN (
             SELECT tagihan_id, COALESCE(SUM(jumlah), 0) AS paid
             FROM cicilan_murid
             GROUP BY tagihan_id
         ) c ON c.tagihan_id = t.id
         GROUP BY t.kategori"
    );
    foreach ($stSisa->fetchAll() as $row) {
        $sisaMap[(string)$row['kategori']] = (float)$row['sisa'];
    }
    $sisaLks  = (float)($sisaMap['lks'] ?? 0);
    $sisaSer  = (float)($sisaMap['seragam'] ?? 0);
    $sisaLain = (float)($sisaMap['lainnya'] ?? 0);
    $lksHarga = (float)($cfg['lks_harga'] ?? 0);
    if ($lksHarga > 0) {
        $lksNama = (string)($cfg['lks_nama'] ?: 'Paket LKS');
        $stAuto = $pdo->prepare(
            "SELECT COUNT(*) FROM murid m
             WHERE NOT EXISTS (
                 SELECT 1 FROM tagihan_murid t
                 WHERE t.murid_id = m.id AND t.kategori = 'lks'
                   AND (t.nama_item = ? OR t.nama_item NOT IN ('LKS Semester 1 TA Sebelumnya','LKS Semester 2 TA Sebelumnya','LKS Semester 1 TA Sekarang','LKS Semester 2 TA Sekarang'))
             )"
        );
        $stAuto->execute([$lksNama]);
        $sisaLks += (int)$stAuto->fetchColumn() * $lksHarga;
    }
    $stAutoLainCfg = $pdo->query("SELECT nama_item, harga FROM harga_lainnya WHERE otomatis = 1 AND harga > 0 AND LOWER(TRIM(nama_item)) <> 'kas kelas'");
    $stAutoLainCnt = $pdo->prepare(
        "SELECT COUNT(*) FROM murid m
         WHERE NOT EXISTS (
             SELECT 1 FROM tagihan_murid t
             WHERE t.murid_id = m.id AND t.kategori = 'lainnya'
               AND LOWER(TRIM(t.nama_item)) = LOWER(TRIM(?))
         )"
    );
    foreach ($stAutoLainCfg->fetchAll() as $hl) {
        $stAutoLainCnt->execute([$hl['nama_item']]);
        $sisaLain += (int)$stAutoLainCnt->fetchColumn() * (float)$hl['harga'];
    }

    $admIn  = round($sppIn + $lksIn + $serIn + $lainIn, 2);
    $admBln = round($sppBln + $lksBln + $serBln + $lainBln, 2);
    $adm = [
        'key'          => 'spp',
        'divisi'       => 'Bendahara SPP',
        'sumber'       => 'Administrasi Murid (SPP, LKS, Seragam & Lain-lain)',
        'transaksi'    => $sppN + $cicN,
        'pemasukan'    => $admIn,
        'pengeluaran'  => 0.0,
        'saldo'        => $admIn,
        'bulan_masuk'  => $admBln,
        'bulan_keluar' => 0.0,
        'rincian'      => [
            'spp_masuk'     => $sppIn,
            'lks_masuk'     => $lksIn,
            'seragam_masuk' => $serIn,
            'lainnya_masuk' => $lainIn,
            'sisa_lks'      => round($sisaLks, 2),
            'sisa_seragam'  => round($sisaSer, 2),
            'sisa_lainnya'  => round($sisaLain, 2),
            'piutang'       => round($sisaLks + $sisaSer + $sisaLain, 2),
        ],
    ];

    $divisi = [$bos, $sekolah, $adm];
    $totIn  = round(array_sum(array_column($divisi, 'pemasukan')), 2);
    $totOut = round(array_sum(array_column($divisi, 'pengeluaran')), 2);
    out([
        'bulan'        => $ymNow,
        'divisi'       => $divisi,
        'total_masuk'  => $totIn,
        'total_keluar' => $totOut,
        'total_saldo'  => round($totIn - $totOut, 2),
        'total_tx'     => (int)array_sum(array_column($divisi, 'transaksi')),
        'bulan_masuk'  => round(array_sum(array_column($divisi, 'bulan_masuk')), 2),
        'bulan_keluar' => round(array_sum(array_column($divisi, 'bulan_keluar')), 2),
    ]);
}

/* ---------- Pengaturan harga pasti & periode SPP (Administrasi Murid) ---------- */
if ($r === 'pengaturan_adm') {
    $u = auth(['admin', 'bendahara']);
    csrf_check();
    $curCfg = get_pengaturan_adm();
    if ($method === 'GET') {
        out($curCfg);
    }
    if ($method === 'POST') {
        require_bendahara_scope($u, 'spp');
        $in = body();
        $schema = [
            'spp_tarif'      => ['num', 0, [0, 999999999999]],
            'spp_dari'       => ['ym', 1],
            'spp_sampai'     => ['ym', 1],
            'lks_nama'       => ['str', 1, 150],
            'lks_harga'      => ['num', 0, [0, 999999999999]],
            'seragam_nama'   => ['str', 1, 150],
            'seragam_ukuran' => ['enum', 1, ['S', 'M', 'L', 'XL', 'XXL']],
            'seragam_bagian' => ['enum', 1, ['1 Set', 'Atasan Saja', 'Bawahan Saja']],
            'seragam_harga'  => ['num', 0, [0, 999999999999]],
        ];
        $upd = [];
        foreach ($schema as $col => $rule) {
            if (array_key_exists($col, $in)) {
                $val = clean($col, $rule, $in[$col]);
                $upd[$col] = ($val === null) ? 0 : $val;
            }
        }
        $dari   = (string)($upd['spp_dari'] ?? $curCfg['spp_dari']);
        $sampai = (string)($upd['spp_sampai'] ?? $curCfg['spp_sampai']);
        if ($sampai < $dari) {
            fail('Bulan "sampai" periode SPP tidak boleh lebih awal dari bulan "dari".');
        }
        $nBln = count(months_between($dari, $sampai));
        if ($nBln < 1 || $nBln > 24) {
            fail('Rentang periode tagihan SPP harus antara 1 sampai 24 bulan.');
        }
        if ($upd) {
            $sets = implode(', ', array_map(fn($k) => "`$k` = ?", array_keys($upd)));
            db()->prepare("UPDATE pengaturan_administrasi SET $sets WHERE id = 1")
                ->execute(array_values($upd));
        }
        out(get_pengaturan_adm());
    }
    fail('Metode tidak didukung.', 405);
}

/* ---------- Daftar administrasi setiap guru (hanya baca untuk Operator & Admin) ---------- */
if ($r === 'administrasi_guru') {
    $u = auth();
    if ($u['role'] !== 'admin' && empty($u['is_operator'])) {
        fail('Anda tidak memiliki akses ke administrasi guru.', 403);
    }
    if ($method !== 'GET') {
        fail('Metode tidak didukung.', 405);
    }
    ensure_user_jabatan_columns();
    $pdo = db();
    $gurus = $pdo->query(
        "SELECT id, nama, username, jabatan, kelas, rekap
         FROM users
         WHERE role = 'guru'
         ORDER BY nama"
    )->fetchAll();
    $docs = $pdo->query(
        'SELECT id, jenis, guru_id, kelas, mapel, judul, tanggal, status, file_name
         FROM dokumen_kelas
         ORDER BY tanggal DESC, id DESC'
    )->fetchAll();

    $byGuru = [];
    foreach ($docs as $d) {
        $gid = (int)$d['guru_id'];
        $byGuru[$gid][] = $d;
    }
    $outList = [];
    foreach ($gurus as $g) {
        $gid = (int)$g['id'];
        $list = $byGuru[$gid] ?? [];
        $cnt = ['prota' => 0, 'promes' => 0, 'modul' => 0, 'lkpd' => 0, 'sudah' => 0, 'belum' => 0];
        foreach ($list as $d) {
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
        $g['id'] = $gid;
        $g['dokumen'] = $list;
        $g['ringkasan'] = $cnt + ['total' => count($list)];
        $outList[] = $g;
    }
    out($outList);
}

if (!isset($RES[$r])) {
    fail('Sumber data tidak dikenal.', 404);
}
$c = $RES[$r];
$allowedRoles = $method === 'GET' ? $c['read'] : $c['write'];
$u = auth();
$isOpDownload = ($method === 'GET' && isset($_GET['download']) && !empty($c['operator_download']) && !empty($u['is_operator']));
$hasRole = (bool)array_intersect($allowedRoles, $u['akses']);
$hasJabatan = !empty($c['allow_jabatan']) && (bool)array_intersect($c['allow_jabatan'], parse_jabatan($u['jabatan'] ?? ''));
if (!$hasRole && !$hasJabatan && !$isOpDownload) {
    fail('Anda tidak memiliki akses ke data ini.', 403);
}
csrf_check();
if ($method !== 'GET' && !empty($c['bendahara_scope'])) {
    require_bendahara_scope($u, $c['bendahara_scope']);
}

if (in_array($r, ['guru', 'bendahara'], true)) {
    ensure_user_jabatan_columns();
}
if (in_array($r, ['tagihan', 'cicilan', 'harga_seragam', 'harga_lks', 'harga_lainnya'], true)) {
    ensure_administrasi_tables();
}
if (in_array($r, ['bos', 'sekolah'], true)) {
    ensure_keuangan_schema();
}

/* ---------- Helper ---------- */
/** Kolom yang boleh dibaca oleh role ini (bisa dibatasi lewat 'select_by_role'). */
function sel(array $c, array $u): string
{
    return $c['select_by_role'][$u['role']] ?? $c['select'];
}

function scope(array $c, array $u, array &$p, bool $allOwners = false): string
{
    $w = [$c['where'] ?? '1 = 1'];
    foreach ($c['where_params'] ?? [] as $x) {
        $p[] = $x;
    }
    if (!$allOwners && !empty($c['owner']) && $u['role'] === 'guru') {   // guru hanya melihat miliknya sendiri
        $w[] = $c['owner'] . ' = ?';
        $p[] = $u['id'];
    }
        // Panel guru meminta hanya murid di kelas yang dipegangnya
    if (!empty($c['kelas_scope']) && ($_GET['kelas_saya'] ?? '') === '1' && !empty($u['kelas'])) {
        $w[] = $c['kelas_scope'] . ' = ?';
        $p[] = $u['kelas'];
    }
    return implode(' AND ', $w);
}

function one(array $c, array $u, int $id, ?string $cols = null, bool $allOwners = false): array
{
    $p = [];
    $w = scope($c, $u, $p, $allOwners);
    $st = db()->prepare('SELECT ' . ($cols ?? sel($c, $u)) . ' FROM ' . $c['from'] . " WHERE $w AND t.id = ?");
    $p[] = $id;
    $st->execute($p);
    $row = $st->fetch();
    if (!$row) {
        fail('Data tidak ditemukan.', 404);
    }
    return $row;
}

function clean(string $col, array $s, $v)
{
    $s += [null, 0, null, null];
    [$type, $req, $arg] = $s;
    if ($type === 'enums') {
        $items = is_array($v) ? $v : ($v === null ? [] : explode(',', (string)$v));
        $clean = [];
        foreach ($items as $item) {
            if (!is_scalar($item)) {
                fail("Isi kolom \"$col\" tidak valid.");
            }
            $item = trim((string)$item);
            if ($item === '') {
                continue;
            }
            if (!in_array($item, $arg, true)) {
                fail("Pilihan pada kolom \"$col\" tidak valid.");
            }
            if (!in_array($item, $clean, true)) {
                $clean[] = $item;
            }
        }
        if (!$clean) {
            if ($req) {
                fail("Kolom \"$col\" wajib dipilih minimal satu.");
            }
            return '';
        }
        $ordered = array_values(array_filter($arg, fn($x) => in_array($x, $clean, true)));
        return implode(', ', $ordered);
    }
    if (is_string($v)) {
        $v = trim($v);
    }
    if ($v === null || $v === '') {
        if ($req) {
            fail("Kolom \"$col\" wajib diisi.");
        }
                    return in_array($type, ['int', 'num', 'date', 'enum'], true) ? null : '';
    }
    if (!is_scalar($v)) {
        fail("Isi kolom \"$col\" tidak valid.");
    }
    $v = (string)$v;
    switch ($type) {
        case 'str':
            if (mb_strlen($v) > ($arg ?: 255)) {
                fail("Kolom \"$col\" maksimal " . ($arg ?: 255) . ' karakter.');
            }
            return $v;
        case 'text':
            if (mb_strlen($v) > 60000) {
                fail("Kolom \"$col\" terlalu panjang.");
            }
            return $v;
        case 'int':
            if (!ctype_digit($v)) {
                fail("Kolom \"$col\" harus berupa angka bulat.");
            }
            return (int)$v;
        case 'num':
            if (!is_numeric($v)) {
                fail("Kolom \"$col\" harus berupa angka.");
            }
            $n = (float)$v;
            if (is_array($arg) && ($n < $arg[0] || $n > $arg[1])) {
                fail("Kolom \"$col\" harus antara {$arg[0]} dan {$arg[1]}.");
            }
            return $n;
        case 'date':
            $d = DateTime::createFromFormat('Y-m-d', $v);
            if (!$d || $d->format('Y-m-d') !== $v) {
                fail("Tanggal pada kolom \"$col\" tidak valid.");
            }
            return $v;
        case 'ym':   // bulan: YYYY-MM
            if (!preg_match('/^(19|20)\d{2}-(0[1-9]|1[0-2])$/', $v)) {
                fail("Bulan pada kolom \"$col\" tidak valid (format YYYY-MM).");
            }
            return $v;
        case 'enum':
            if (!in_array($v, $arg, true)) {
                fail("Pilihan pada kolom \"$col\" tidak valid.");
            }
            return $v;
        case 'user':
            if (!preg_match('/^[A-Za-z0-9._-]{3,60}$/', $v)) {
                fail('Username 3-60 karakter: huruf, angka, titik, strip, atau garis bawah.');
            }
            return strtolower($v);
        case 'path':
            if (!preg_match('#^[A-Za-z0-9_./-]{1,255}$#', $v) || str_contains($v, '..') || $v[0] === '/') {
                fail('Path gambar tidak valid.');
            }
            return $v;
    }
    fail("Tipe kolom \"$col\" tidak dikenal.", 500);
}

$newPath = null; // berkas baru yang diunggah (dihapus bila penyimpanan gagal)

try {
    /* ================= GET ================= */
    if ($method === 'GET') {
        if (isset($_GET['download'])) {
            if (($c['upload']['kind'] ?? '') !== 'doc') {
                fail('Sumber data ini tidak memiliki berkas.', 404);
            }
            $row  = one($c, $u, (int)$_GET['download'], 't.file_name, t.file_path', $isOpDownload);
            $path = ROOT_DIR . '/' . (string)$row['file_path'];
            if (empty($row['file_path'])
                || !preg_match('#^uploads/dokumen/[a-f0-9]{24}\.[a-z0-9]+$#', (string)$row['file_path'])
                || !is_file($path)) {
                fail('Berkas tidak ditemukan.', 404);
            }
            session_write_close();
            header('Content-Type: application/octet-stream');
            header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode((string)$row['file_name']));
            header('Content-Length: ' . filesize($path));
            readfile($path);
            exit;
        }
        if ($id) {
            out(one($c, $u, $id));
        }
        $p = [];
        $w = scope($c, $u, $p);
        $st = db()->prepare('SELECT ' . sel($c, $u) . " FROM {$c['from']} WHERE $w ORDER BY {$c['order']}");
        $st->execute($p);
        out($st->fetchAll());
    }

    /* ================= DELETE ================= */
    if ($method === 'DELETE') {
        if (!$id) {
            fail('ID tidak valid.');
        }
        $old = one($c, $u, $id, 't.*');
        if ($r === 'guru') {   // hapus berkas fisik semua dokumen milik guru ini
            $st = db()->prepare('SELECT file_path FROM dokumen_kelas WHERE guru_id = ?');
            $st->execute([$id]);
            foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $f) {
                remove_file($f);
            }
        }
        db()->prepare("DELETE FROM `{$c['table']}` WHERE id = ?")->execute([$id]);
        if (!empty($c['upload'])) {
            remove_file($old[$c['upload']['path_col']] ?? null);
        }
        out(['deleted' => $id]);
    }

    /* ================= POST (tambah / ubah / reset) ================= */
    if ($method === 'POST') {
        if (($_GET['action'] ?? '') === 'reset') {
            if (empty($c['resettable']) || !$id) {
                fail('Aksi tidak dikenal.');
            }
            one($c, $u, $id, 't.id');
            $pw = random_password();
            db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                ->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
            out(['password' => $pw]);
        }

        $in   = body();
        $old  = $id ? one($c, $u, $id, 't.*') : null;
        $data = [];

        foreach ($c['fields'] as $col => $s) {
            $s += [null, 0, null, null];
            if ($s[3] === 'admin' && $u['role'] !== 'admin') {
                continue;
            }
            if ($col === 'password') {
                $pw = (string)($in['password'] ?? '');
                if ($pw === '') {
                    if (!$id) {
                        fail('Kata sandi wajib diisi.');
                    }
                    continue;   // kosong saat ubah = sandi lama dipertahankan
                }
                if (mb_strlen($pw) < 6) {
                    fail('Kata sandi minimal 6 karakter.');
                }
                $data['password_hash'] = password_hash($pw, PASSWORD_DEFAULT);
                continue;
            }
            if ($id && !array_key_exists($col, $in)) {
                continue;
            }
            $data[$col] = clean($col, $s, $in[$col] ?? null);
        }
        /* Aturan khusus Guru: jika memiliki jabatan Guru Kelas wajib memegang kelas */
        if ($r === 'guru') {
            $jab = (string)($data['jabatan'] ?? ($old['jabatan'] ?? ''));
            $kel = array_key_exists('kelas', $data) ? $data['kelas'] : ($old['kelas'] ?? null);
            if (in_array('Guru Kelas', parse_jabatan($jab), true) && ($kel === null || $kel === '')) {
                fail('Guru dengan jabatan Guru Kelas wajib memilih kelas yang dipegang.');
            }
        }

        /* Guru yang memegang kelas hanya boleh menilai murid di kelasnya */
        if ($r === 'nilai' && $u['role'] === 'guru' && !empty($u['kelas']) && isset($data['murid_id'])) {
            $stK = db()->prepare('SELECT kelas FROM murid WHERE id = ?');
            $stK->execute([$data['murid_id']]);
            $kM = $stK->fetchColumn();
            if ($kM === false) {
                fail('Murid tidak ditemukan.', 404);
            }
            if ((string)$kM !== (string)$u['kelas']) {
                fail('Anda hanya dapat menginput nilai murid Kelas ' . $u['kelas'] . '.', 403);
            }
        }

        /* Aturan khusus SPP: rentang bulan harus benar & jumlah > 0 */
        if ($r === 'spp') {
            $dari   = (string)($data['bulan_dari']   ?? ($old['bulan_dari']   ?? ''));
            $sampai = (string)($data['bulan_sampai'] ?? ($old['bulan_sampai'] ?? ''));
            if ($dari !== '' && $sampai !== '') {
                if ($sampai < $dari) {
                    fail('Bulan "sampai" tidak boleh lebih awal dari bulan "dari".');
                }
                $n = ((int)substr($sampai, 0, 4) - (int)substr($dari, 0, 4)) * 12
                   + ((int)substr($sampai, 5, 2) - (int)substr($dari, 5, 2)) + 1;
                if ($n > 60) {
                    fail('Rentang pembayaran SPP maksimal 60 bulan.');
                }
            }
            if (isset($data['jumlah']) && (float)$data['jumlah'] <= 0) {
                fail('Jumlah SPP harus lebih dari 0.');
            }
        }

        /* Aturan khusus Tagihan LKS & Seragam */
        $initBayar = null;
        if ($r === 'tagihan') {
            $totTagihan = (float)($data['total_tagihan'] ?? ($old['total_tagihan'] ?? 0));
            if ($totTagihan <= 0) {
                fail('Total tagihan harus lebih dari 0.');
            }
            if ($id) {
                $stPaid = db()->prepare('SELECT COALESCE(SUM(jumlah), 0) FROM cicilan_murid WHERE tagihan_id = ?');
                $stPaid->execute([$id]);
                $paid = (float)$stPaid->fetchColumn();
                if ($totTagihan + 0.001 < $paid) {
                    fail('Total tagihan tidak boleh lebih kecil dari jumlah yang sudah dibayar (Rp ' . number_format($paid, 0, ',', '.') . ').');
                }
            } else {
                $rawAwal = trim((string)($in['bayar_awal'] ?? ''));
                if ($rawAwal !== '' && (float)$rawAwal > 0) {
                    $bayarAwal = (float)clean('bayar_awal', ['num', 0, [0, 999999999999]], $rawAwal);
                    if ($bayarAwal > $totTagihan + 0.001) {
                        fail('Pembayaran awal tidak boleh melebihi total tagihan.');
                    }
                    $tglBayar = clean('tanggal_bayar', ['date', 1], $in['tanggal_bayar'] ?? $data['tanggal_ambil']);
                    $metode   = clean('metode_bayar', ['enum', 1, ['Tunai', 'Transfer']], $in['metode_bayar'] ?? 'Tunai');
                    $defKet   = abs($bayarAwal - $totTagihan) < 0.01 ? 'Pembayaran lunas' : 'DP / Cicilan awal';
                    $ketBayar = clean('keterangan_bayar', ['str', 0, 255], ($in['keterangan_bayar'] ?? '') !== '' ? $in['keterangan_bayar'] : $defKet);
                    $initBayar = [
                        'tanggal'    => $tglBayar,
                        'jumlah'     => $bayarAwal,
                        'metode'     => $metode,
                        'keterangan' => $ketBayar,
                    ];
                }
            }
        }

        /* Aturan khusus Cicilan LKS & Seragam */
        if ($r === 'cicilan') {
            $jmlCicil = (float)($data['jumlah'] ?? ($old['jumlah'] ?? 0));
            if ($jmlCicil <= 0) {
                fail('Nominal pembayaran harus lebih dari 0.');
            }
            $tgId = (int)($data['tagihan_id'] ?? ($old['tagihan_id'] ?? 0));
            $stTg = db()->prepare('SELECT id, total_tagihan FROM tagihan_murid WHERE id = ?');
            $stTg->execute([$tgId]);
            $tg = $stTg->fetch();
            if (!$tg) {
                fail('Data tagihan tidak ditemukan.', 404);
            }
            $stOther = db()->prepare('SELECT COALESCE(SUM(jumlah), 0) FROM cicilan_murid WHERE tagihan_id = ? AND id <> ?');
            $stOther->execute([$tgId, $id ?: 0]);
            $sudah = (float)$stOther->fetchColumn();
            $sisa  = round((float)$tg['total_tagihan'] - $sudah, 2);
            if ($sisa <= 0) {
                fail('Tagihan ini sudah lunas.');
            }
            if ($jmlCicil > $sisa + 0.001) {
                fail('Nominal pembayaran melebihi sisa tagihan (sisa: Rp ' . number_format($sisa, 0, ',', '.') . ').');
            }
        }

        if (in_array($r, ['harga_seragam', 'harga_lks', 'harga_lainnya'], true) && isset($data['harga']) && (float)$data['harga'] <= 0) {
            fail('Harga harus lebih dari 0.');
        }
        if ($r === 'harga_lainnya') {
            $namaItemLain = strtolower(trim((string)($data['nama_item'] ?? ($old['nama_item'] ?? ''))));
            $otoVal = array_key_exists('otomatis', $data) ? ((int)$data['otomatis'] ? 1 : 0) : ($id ? (int)($old['otomatis'] ?? 1) : 1);
            if ($namaItemLain === 'kas kelas' && $otoVal === 1) {
                fail('Kas Kelas tidak dapat dijadikan tagihan otomatis.');
            }
            $data['otomatis'] = $otoVal;
        }

        if (!empty($c['upload']) && !empty($_FILES[$c['upload']['input']])) {
            $up = store_upload($_FILES[$c['upload']['input']], $c['upload']['kind']);
            if ($up) {
                $newPath = $up['path'];
                if (!empty($c['upload']['name_col'])) {
                    $data[$c['upload']['name_col']] = $up['name'];
                }
                $data[$c['upload']['path_col']] = $up['path'];
            }
        }
        if (!empty($c['need_image']) && trim((string)($data['gambar'] ?? ($old['gambar'] ?? ''))) === '') {
            fail('Gambar wajib diisi (unggah berkas atau isi path).');
        }

        if ($id) {
            if (!$data) {
                fail('Tidak ada perubahan.');
            }
            $sets = implode(', ', array_map(fn($k) => "`$k` = ?", array_keys($data)));
            db()->prepare("UPDATE `{$c['table']}` SET $sets WHERE id = ?")
                ->execute([...array_values($data), $id]);
            if (!empty($c['upload'])) {
                $pc = $c['upload']['path_col'];
                if (isset($data[$pc]) && ($old[$pc] ?? null) !== $data[$pc]) {
                    remove_file($old[$pc] ?? null);   // berkas lama diganti
                }
            }
        } else {
            foreach ($c['insert'] ?? [] as $k => $v) {
                $data[$k] = $v;
            }
            if (!empty($c['owner_col']) && $u['role'] === 'guru') {
                $data[$c['owner_col']] = $u['id'];
            }
            $cols = implode(', ', array_map(fn($k) => "`$k`", array_keys($data)));
            $ph   = implode(', ', array_fill(0, count($data), '?'));
            if ($initBayar !== null) {
                db()->beginTransaction();
                db()->prepare("INSERT INTO `{$c['table']}` ($cols) VALUES ($ph)")->execute(array_values($data));
                $id = (int)db()->lastInsertId();
                db()->prepare('INSERT INTO cicilan_murid (tagihan_id, tanggal, jumlah, metode, keterangan) VALUES (?, ?, ?, ?, ?)')
                    ->execute([$id, $initBayar['tanggal'], $initBayar['jumlah'], $initBayar['metode'], $initBayar['keterangan']]);
                db()->commit();
            } else {
                db()->prepare("INSERT INTO `{$c['table']}` ($cols) VALUES ($ph)")->execute(array_values($data));
                $id = (int)db()->lastInsertId();
            }
        }
        out(one($c, $u, $id));
    }

    fail('Metode tidak didukung.', 405);
} catch (PDOException $e) {
    if (db()->inTransaction()) {
        db()->rollBack();
    }
    remove_file($newPath);
    $code = (int)($e->errorInfo[1] ?? 0);
    if ($code === 1062) {
        fail($r === 'harga_seragam' ? 'Kombinasi nama seragam, ukuran, dan bagian tersebut sudah ada.' : ($r === 'harga_lks' ? 'Nama item LKS tersebut sudah ada.' : ($r === 'harga_lainnya' ? 'Nama item tagihan lain-lain tersebut sudah ada.' : 'Data sudah ada (username atau data ganda).')), 409);
    }
    if (in_array($code, [1451, 1452], true)) {
        fail('Data tidak dapat diproses karena masih terkait dengan data lain (mis. murid yang sudah memiliki nilai, pembayaran SPP, atau tagihan LKS/Seragam).', 409);
    }
    error_log('[MICEMANGGAL] ' . $e->getMessage());
    fail('Kesalahan basis data.', 500);
}
