<?php
declare(strict_types=1);

/*
 * Autentikasi.
 *   POST auth.php?action=login    {role, akun, pw}
 *   GET  auth.php?action=me
 *   POST auth.php?action=logout
 *   POST auth.php?action=profile  {nama, email, hp, username?, password?}
 */
require __DIR__ . '/config.php';

const MAX_GAGAL   = 5;     // percobaan gagal
const KUNCI_MENIT = 15;    // lalu dikunci sekian menit

$a      = (string)($_GET['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'];

$REDIRECT = [
    'admin'     => '../admin/admin.html',
    'guru'      => '../guru/guru.html',
    'bendahara' => '../guru/bendahara.html',
];

try {
    switch ($a) {
        case 'login':
            if ($method !== 'POST') {
                fail('Metode tidak didukung.', 405);
            }
            $in   = body();
            $role = (string)($in['role'] ?? '');
            $akun = strtolower(trim((string)($in['akun'] ?? '')));
            $pw   = (string)($in['pw'] ?? '');
            if (!isset($REDIRECT[$role])) {
                fail('Peran tidak valid.');
            }
            if ($akun === '' || $pw === '') {
                fail('Akun dan kata sandi wajib diisi.');
            }
            $ip  = substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
            $pdo = db();
            ensure_user_jabatan_columns();
            $pdo->exec('DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY)');

            $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND akun = ? AND created_at > (NOW() - INTERVAL ' . KUNCI_MENIT . ' MINUTE)');
            $st->execute([$ip, $akun]);
            if ((int)$st->fetchColumn() >= MAX_GAGAL) {
                fail('Terlalu banyak percobaan gagal. Coba lagi dalam ' . KUNCI_MENIT . ' menit.', 429);
            }

                        $st = $pdo->prepare('SELECT id, role, username, nama, jabatan, password_hash FROM users WHERE username = ?');
            $st->execute([$akun]);
            $user = $st->fetch();

            // boleh masuk bila peran asli cocok, ATAU jabatannya memberi akses ke panel tersebut
            $boleh = $user && in_array($role, akses_user($user), true);

            if ($boleh && $user['password_hash'] === '') {
                fail('Akun ini belum memiliki kata sandi. Hubungi admin untuk mengaturnya.');
            }
            $ok = $boleh && password_verify($pw, $user['password_hash']);
            if (!$ok) {
                $pdo->prepare('INSERT INTO login_attempts (ip, akun) VALUES (?, ?)')->execute([$ip, $akun]);
                fail('Akun atau kata sandi salah.', 401);
            }
            if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
                $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                    ->execute([password_hash($pw, PASSWORD_DEFAULT), $user['id']]);
            }
            $pdo->prepare('DELETE FROM login_attempts WHERE ip = ? AND akun = ?')->execute([$ip, $akun]);

            session_regenerate_id(true);
            $_SESSION['uid']  = (int)$user['id'];
            $_SESSION['exp']  = time() + SESSION_LIFETIME;
            $_SESSION['csrf'] = bin2hex(random_bytes(32));
                        out(['role' => $role, 'nama' => $user['nama'], 'redirect' => $REDIRECT[$role]]);

        case 'me':
            $u = auth();
            if (empty($_SESSION['csrf'])) {
                $_SESSION['csrf'] = bin2hex(random_bytes(32));
            }
            out($u + ['csrf' => $_SESSION['csrf']]);

        case 'logout':
            if ($method !== 'POST') {
                fail('Metode tidak didukung.', 405);
            }
            csrf_check();
            $_SESSION = [];
            if (ini_get('session.use_cookies')) {
                $p = session_get_cookie_params();
                setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'] ?? '', (bool)$p['secure'], (bool)$p['httponly']);
            }
            session_destroy();
            out(['bye' => true]);

        case 'profile':
            if ($method !== 'POST') {
                fail('Metode tidak didukung.', 405);
            }
            $u = auth();
            csrf_check();
            $in    = body();
            $nama  = trim((string)($in['nama'] ?? ''));
            $email = trim((string)($in['email'] ?? ''));
            $hp    = trim((string)($in['hp'] ?? ''));
            if ($nama === '' || mb_strlen($nama) > 150) {
                fail('Nama wajib diisi (maks. 150 karakter).');
            }
            if ($email !== '' && (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 150)) {
                fail('Format email tidak valid.');
            }
            if (mb_strlen($hp) > 30) {
                fail('Nomor HP terlalu panjang.');
            }
            $set = ['nama' => $nama, 'email' => $email, 'hp' => $hp];
            if ($u['role'] === 'admin' && isset($in['username'])) {   // hanya admin boleh mengganti username sendiri
                $un = strtolower(trim((string)$in['username']));
                if (!preg_match('/^[a-z0-9._-]{3,60}$/', $un)) {
                    fail('Username 3-60 karakter: huruf, angka, titik, strip, atau garis bawah.');
                }
                $set['username'] = $un;
            }
            $pw = (string)($in['password'] ?? '');
            if ($pw !== '') {
                if (mb_strlen($pw) < 6) {
                    fail('Kata sandi minimal 6 karakter.');
                }
                $set['password_hash'] = password_hash($pw, PASSWORD_DEFAULT);
            }
            $sets = implode(', ', array_map(fn($k) => "`$k` = ?", array_keys($set)));
            db()->prepare("UPDATE users SET $sets WHERE id = ?")->execute([...array_values($set), $u['id']]);
            $st = db()->prepare('SELECT id, role, username, nama, email, hp, jabatan, kelas FROM users WHERE id = ?');
            $st->execute([$u['id']]);
            $prof = $st->fetch();
            if ($prof) {
                $prof = enrich_user_flags($prof);
            }
            out($prof);

        default:
            fail('Aksi tidak dikenal.', 404);
    }
} catch (PDOException $e) {
    if ((int)($e->errorInfo[1] ?? 0) === 1062) {
        fail('Username sudah dipakai akun lain.', 409);
    }
    error_log('[MICEMANGGAL] ' . $e->getMessage());
    fail('Kesalahan basis data.', 500);
}
