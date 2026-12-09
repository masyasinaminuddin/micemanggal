<?php
declare(strict_types=1);

/* ===== PENGATURAN (sesuaikan bila perlu) ===== */
const DB_HOST = '127.0.0.1';
const DB_NAME = 'micemanggal';
const DB_USER = 'root';
const DB_PASS = '';               // bawaan XAMPP: kosong
const SESSION_LIFETIME = 28800;   // sesi login 8 jam
const MAX_FILE = 10 * 1024 * 1024; // dokumen guru maks 10 MB
const MAX_IMG  = 3 * 1024 * 1024;  // gambar maks 3 MB
const DOC_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'jpg', 'jpeg', 'png'];
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const JABATAN_AKSES = [
    'Bendahara'         => 'bendahara', // kompatibilitas akun lama
    'Bendahara BOS'     => 'bendahara',
    'Bendahara SPP'     => 'bendahara',
    'Bendahara Sekolah' => 'bendahara',
];
const BENDAHARA_AKSES = [
    'Bendahara BOS'     => 'bos',
    'Bendahara SPP'     => 'spp',
    'Bendahara Sekolah' => 'sekolah',
];

define('ROOT_DIR', dirname(__DIR__));
define('UPLOAD_DOC', ROOT_DIR . '/uploads/dokumen');
define('UPLOAD_IMG', ROOT_DIR . '/uploads/img');

ini_set('display_errors', '0');
mb_internal_encoding('UTF-8');
date_default_timezone_set('Asia/Jakarta');
header('X-Content-Type-Options: nosniff');

session_name('MICSESS');
session_set_cookie_params([
    'lifetime' => SESSION_LIFETIME,
    'path'     => '/',
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

/* ---------- Respons JSON ---------- */
function out($data = null, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}

function fail(string $msg, int $code = 400): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

set_exception_handler(function (Throwable $e): void {
    error_log('[MICEMANGGAL] ' . $e->getMessage());
    fail('Terjadi kesalahan pada server.', 500);
});

/* ---------- Database ---------- */
function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        try {
            $pdo = new PDO(
                'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
                DB_USER,
                DB_PASS,
                [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES   => false,
                ]
            );
        } catch (PDOException $e) {
            fail('Koneksi database gagal. Pastikan MySQL di XAMPP menyala dan database "' . DB_NAME . '" sudah di-import.', 500);
        }
    }
    return $pdo;
}

/* ---------- Input ---------- */
function body(): array
{
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    if (stripos($ct, 'application/json') !== false) {
        $j = json_decode((string)file_get_contents('php://input'), true);
        return is_array($j) ? $j : [];
    }
    return $_POST;
}

/* ---------- Sesi & hak akses ---------- */
/** Pastikan kolom jabatan & kelas pada tabel users sudah tersedia (migrasi otomatis bila belum). */
function ensure_user_jabatan_columns(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $pdo = db();
    $cols = [];
    foreach ($pdo->query("SHOW COLUMNS FROM users WHERE Field IN ('jabatan', 'kelas')") as $row) {
        $cols[(string)$row['Field']] = (string)$row['Type'];
    }
    if (!isset($cols['jabatan'])) {
        $pdo->exec("ALTER TABLE users ADD COLUMN jabatan VARCHAR(255) NOT NULL DEFAULT 'Guru Kelas' AFTER nama");
        $pdo->exec("UPDATE users SET jabatan = 'Bendahara' WHERE role = 'bendahara' AND jabatan = 'Guru Kelas'");
        $pdo->exec("UPDATE users SET jabatan = 'Admin' WHERE role = 'admin' AND jabatan = 'Guru Kelas'");
    } elseif (preg_match('/varchar\((\d+)\)/i', $cols['jabatan'], $m) && (int)$m[1] < 255) {
        $pdo->exec("ALTER TABLE users MODIFY COLUMN jabatan VARCHAR(255) NOT NULL DEFAULT 'Guru Kelas'");
    }
    if (!isset($cols['kelas'])) {
        $pdo->exec("ALTER TABLE users ADD COLUMN kelas ENUM('1','2','3','4','5','6') NULL AFTER jabatan");
    }
    $done = true;
}

/** Memecah daftar jabatan (dipisahkan koma) menjadi array bersih. */
function parse_jabatan(?string $raw): array
{
    if ($raw === null || trim($raw) === '') {
        return [];
    }
    $out = [];
    foreach (explode(',', $raw) as $part) {
        $p = trim($part);
        if ($p !== '' && !in_array($p, $out, true)) {
            $out[] = $p;
        }
    }
    return $out;
}

/** Daftar panel yang boleh dibuka akun ini (peran asli + akses dari jabatan). */
function akses_user(array $u): array
{
    $a = [$u['role']];
    if ($u['role'] === 'guru') {
        foreach (parse_jabatan($u['jabatan'] ?? '') as $jab) {
            $extra = JABATAN_AKSES[$jab] ?? null;
            if ($extra !== null && !in_array($extra, $a, true)) {
                $a[] = $extra;
            }
        }
    }
    return $a;
}

/** Daftar bidang tugas Bendahara yang boleh diedit akun ini ('bos', 'spp', 'sekolah'). */
function akses_bendahara(array $u): array
{
    if (($u['role'] ?? '') === 'admin') {
        return ['bos', 'spp', 'sekolah'];
    }
    $jabs = parse_jabatan($u['jabatan'] ?? '');
    if (in_array('Bendahara', $jabs, true)) {
        return ['bos', 'spp', 'sekolah'];
    }
    $out = [];
    foreach ($jabs as $jab) {
        $scope = BENDAHARA_AKSES[$jab] ?? null;
        if ($scope !== null && !in_array($scope, $out, true)) {
            $out[] = $scope;
        }
    }
    if (($u['role'] ?? '') === 'bendahara' && !$jabs) {
        return ['bos', 'spp', 'sekolah'];
    }
    return $out;
}

/** Apakah akun ini menjabat Kepala Sekolah. */
function is_kepsek(array $u): bool
{
    return in_array('Kepala Sekolah', parse_jabatan($u['jabatan'] ?? ''), true);
}

/** Apakah akun ini menjabat Operator (akses baca & unduh PDF administrasi semua guru). */
function is_operator(array $u): bool
{
    return in_array('Operator', parse_jabatan($u['jabatan'] ?? ''), true);
}

/** Apakah akun ini berhak mengelola Konten Website (role admin atau jabatan Admin). */
function is_admin_konten(array $u): bool
{
    return ($u['role'] ?? '') === 'admin' || in_array('Admin', parse_jabatan($u['jabatan'] ?? ''), true);
}

/** Lengkapi data user dengan daftar akses & penanda jabatan. */
function enrich_user_flags(array $u): array
{
    $u['akses']           = akses_user($u);
    $u['akses_bendahara'] = akses_bendahara($u);
    $u['is_kepsek']       = is_kepsek($u);
    $u['is_operator']     = is_operator($u);
    $u['is_admin_konten'] = is_admin_konten($u);
    return $u;
}

/** Pastikan user berhak mengedit data pada bidang Bendahara tertentu. */
function require_bendahara_scope(array $u, string $scope): void
{
    if (in_array($scope, akses_bendahara($u), true)) {
        return;
    }
    $names = [
        'bos'     => 'Bendahara BOS',
        'spp'     => 'Bendahara SPP',
        'sekolah' => 'Bendahara Sekolah',
    ];
    $target = $names[$scope] ?? 'Bendahara terkait';
    fail("Akses edit ditolak. Data ini hanya dapat diubah oleh {$target}.", 403);
}

function me(): ?array
{
    static $u = false;
    if ($u !== false) {
        return $u;
    }
    $u = null;
    if (!empty($_SESSION['uid']) && ($_SESSION['exp'] ?? 0) > time()) {
        ensure_user_jabatan_columns();
        $st = db()->prepare('SELECT id, role, username, nama, email, hp, jabatan, kelas FROM users WHERE id = ?');
        $st->execute([$_SESSION['uid']]);
        $u = $st->fetch() ?: null;
        if ($u) {
            $u = enrich_user_flags($u);
        }
    }
    return $u;
}

function auth(array $roles = []): array
{
    $u = me();
    if (!$u) {
        fail('Silakan login terlebih dahulu.', 401);
    }
    if ($roles && !array_intersect($roles, $u['akses'])) {
        fail('Anda tidak memiliki akses ke data ini.', 403);
    }
    return $u;
}

function csrf_check(): void
{
    if (in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    $t = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (empty($_SESSION['csrf']) || !hash_equals((string)$_SESSION['csrf'], (string)$t)) {
        fail('Sesi tidak valid. Muat ulang halaman lalu coba lagi.', 419);
    }
}

function random_password(int $n = 8): string
{
    $s = 'abcdefghjkmnpqrstuvwxyz23456789';
    $o = '';
    for ($i = 0; $i < $n; $i++) {
        $o .= $s[random_int(0, strlen($s) - 1)];
    }
    return $o;
}

/* ---------- Unggah berkas ---------- */
function store_upload(array $f, string $kind): array
{
    if (($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return [];
    }
    if ($f['error'] !== UPLOAD_ERR_OK) {
        fail('Unggah berkas gagal (kode ' . $f['error'] . '). Periksa ukuran berkas.');
    }
    $max = $kind === 'img' ? MAX_IMG : MAX_FILE;
    if ($f['size'] > $max) {
        fail('Ukuran berkas maksimal ' . round($max / 1048576) . ' MB.');
    }
    $ext = strtolower(pathinfo((string)$f['name'], PATHINFO_EXTENSION));
    $allowed = $kind === 'img' ? IMG_EXT : DOC_EXT;
    if (!in_array($ext, $allowed, true)) {
        fail('Jenis berkas .' . $ext . ' tidak diizinkan.');
    }
    if ($kind === 'img' && @getimagesize($f['tmp_name']) === false) {
        fail('Berkas bukan gambar yang valid.');
    }
    $dir = $kind === 'img' ? UPLOAD_IMG : UPLOAD_DOC;
    if (!is_dir($dir) && !mkdir($dir, 0775, true)) {
        fail('Folder uploads tidak dapat dibuat.', 500);
    }
    $name = bin2hex(random_bytes(12)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], $dir . '/' . $name)) {
        fail('Berkas tidak dapat disimpan.', 500);
    }
    $orig = preg_replace('/[^\w.\- ]+/u', '_', basename((string)$f['name']));
    return [
        'name' => mb_substr((string)$orig, 0, 200),
        'path' => ($kind === 'img' ? 'uploads/img/' : 'uploads/dokumen/') . $name,
    ];
}

/** Hanya menghapus berkas hasil unggahan (bukan aset situs seperti assets/img/...). */
function remove_file(?string $rel): void
{
    if (!$rel || !preg_match('#^uploads/(dokumen|img)/[a-f0-9]{24}\.[a-z0-9]+$#', $rel)) {
        return;
    }
    $p = ROOT_DIR . '/' . $rel;
    if (is_file($p)) {
        @unlink($p);
    }
}
