<?php
declare(strict_types=1);

/*
 * API publik (tanpa login, hanya baca) untuk halaman website:
 *   public.php?r=berita
 *   public.php?r=galeri
 */
require __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    fail('Metode tidak didukung.', 405);
}

switch ((string)($_GET['r'] ?? '')) {
    case 'berita':
        $rows = db()->query('SELECT id, judul, tanggal, penulis, gambar, ringkasan, isi FROM berita ORDER BY tanggal DESC, id DESC')->fetchAll();
        $res = array_map(function (array $b): array {
            $ring = rtrim((string)$b['ringkasan']);
            if (!str_ends_with($ring, '[...]')) {
                $ring .= ' [...]';
            }
            return [
                'id'        => (string)$b['id'],
                'judul'     => $b['judul'],
                'tanggal'   => $b['tanggal'],
                'penulis'   => $b['penulis'],
                'gambar'    => $b['gambar'],
                'ringkasan' => $ring,
                'isi'       => array_values(array_filter(
                    preg_split('/\R+/', (string)$b['isi']) ?: [],
                    fn($p) => trim($p) !== ''
                )),
            ];
        }, $rows);
        out($res);

    case 'galeri':
        out(db()->query('SELECT id, judul, badge, kategori, gambar FROM galeri ORDER BY id DESC')->fetchAll());

    default:
        fail('Sumber data tidak dikenal.', 404);
}
