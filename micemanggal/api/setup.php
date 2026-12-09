<?php
// Membuat / mereset akun admin. Jalankan SEKALI lewat terminal setelah schema.sql diimpor:
//   php database/setup.php admin SandiKuat123
if (PHP_SAPI !== 'cli') { http_response_code(403); exit("Jalankan lewat terminal.\n"); }
require __DIR__ . '/../api/lib.php';
$akun = strtolower($argv[1] ?? ''); $pw = $argv[2] ?? '';
if (!preg_match('/^[a-z0-9._-]{3,50}$/', $akun) || strlen($pw) < 8) exit("Pemakaian: php database/setup.php <username> <sandi min. 8 karakter>\n");
$hash = password_hash($pw, PASSWORD_DEFAULT);
$ada = q1("SELECT id FROM users WHERE akun=? AND role='admin'", [$akun]);
if ($ada) { qx("UPDATE users SET pass_hash=?, aktif=1 WHERE id=?", [$hash, $ada['id']]); echo "Sandi admin '$akun' diperbarui.\n"; }
else { qx("INSERT INTO users (role,akun,nama,pass_hash) VALUES ('admin',?,'Administrator',?)", [$akun, $hash]); echo "Admin '$akun' dibuat.\n"; }
