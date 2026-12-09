<?php
declare(strict_types=1);

/**
 * Helper bersama untuk tabel Administrasi Murid (tagihan LKS/Seragam, cicilan,
 * pengaturan harga pasti SPP/LKS/Seragam, serta daftar harga Seragam).
 */
function default_spp_period(): array
{
    $y = (int)date('Y');
    $m = (int)date('n');
    return $m >= 7
        ? [$y . '-07', $y . '-12']
        : [$y . '-01', $y . '-06'];
}

function ensure_administrasi_tables(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $pdo = db();
    try {
        $pdo->query('SELECT 1 FROM tagihan_murid LIMIT 1');
        $pdo->query('SELECT 1 FROM cicilan_murid LIMIT 1');
        $pdo->query('SELECT 1 FROM pengaturan_administrasi LIMIT 1');
        $pdo->query('SELECT 1 FROM harga_seragam LIMIT 1');
        $pdo->query('SELECT 1 FROM harga_lks LIMIT 1');
        $pdo->query('SELECT 1 FROM harga_lainnya LIMIT 1');
    } catch (PDOException $e) {
        if ((string)$e->getCode() !== '42S02' && (int)($e->errorInfo[1] ?? 0) !== 1146) {
            throw $e;
        }
        $pdo->exec("CREATE TABLE IF NOT EXISTS tagihan_murid (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            murid_id INT UNSIGNED NOT NULL,
            kategori ENUM('lks','seragam','lainnya') NOT NULL,
            nama_item VARCHAR(150) NOT NULL,
            ukuran VARCHAR(20) NOT NULL DEFAULT '',
            bagian VARCHAR(30) NOT NULL DEFAULT '',
            tanggal_ambil DATE NOT NULL,
            status_ambil ENUM('Sudah diambil','Belum diambil') NOT NULL DEFAULT 'Sudah diambil',
            total_tagihan DECIMAL(15,2) NOT NULL DEFAULT 0,
            keterangan VARCHAR(255) NOT NULL DEFAULT '',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_murid (murid_id),
            INDEX idx_kategori (kategori),
            INDEX idx_tanggal (tanggal_ambil),
            CONSTRAINT fk_tagihan_murid FOREIGN KEY (murid_id) REFERENCES murid(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB");

        $pdo->exec("CREATE TABLE IF NOT EXISTS cicilan_murid (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            tagihan_id INT UNSIGNED NOT NULL,
            tanggal DATE NOT NULL,
            jumlah DECIMAL(15,2) NOT NULL DEFAULT 0,
            metode ENUM('Tunai','Transfer') NOT NULL DEFAULT 'Tunai',
            keterangan VARCHAR(255) NOT NULL DEFAULT '',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_tagihan (tagihan_id),
            INDEX idx_tanggal (tanggal),
            CONSTRAINT fk_cicilan_tagihan FOREIGN KEY (tagihan_id) REFERENCES tagihan_murid(id) ON DELETE CASCADE
        ) ENGINE=InnoDB");

        $pdo->exec("CREATE TABLE IF NOT EXISTS pengaturan_administrasi (
            id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
            spp_tarif DECIMAL(15,2) NOT NULL DEFAULT 0,
            spp_dari CHAR(7) NOT NULL,
            spp_sampai CHAR(7) NOT NULL,
            lks_nama VARCHAR(150) NOT NULL DEFAULT 'Paket LKS',
            lks_harga DECIMAL(15,2) NOT NULL DEFAULT 0,
            seragam_nama VARCHAR(150) NOT NULL DEFAULT 'Paket Seragam',
            seragam_ukuran VARCHAR(20) NOT NULL DEFAULT 'M',
            seragam_bagian VARCHAR(30) NOT NULL DEFAULT '1 Set',
            seragam_harga DECIMAL(15,2) NOT NULL DEFAULT 0,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB");

        $pdo->exec("CREATE TABLE IF NOT EXISTS harga_seragam (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            nama_seragam VARCHAR(150) NOT NULL,
            ukuran ENUM('S','M','L','XL','XXL') NOT NULL DEFAULT 'M',
            bagian ENUM('1 Set','Atasan Saja','Bawahan Saja') NOT NULL DEFAULT '1 Set',
            harga DECIMAL(15,2) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_seragam (nama_seragam, ukuran, bagian)
        ) ENGINE=InnoDB");

        $pdo->exec("CREATE TABLE IF NOT EXISTS harga_lks (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            nama_lks VARCHAR(150) NOT NULL,
            harga DECIMAL(15,2) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_lks (nama_lks)
        ) ENGINE=InnoDB");

        $pdo->exec("CREATE TABLE IF NOT EXISTS harga_lainnya (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            nama_item VARCHAR(150) NOT NULL,
            harga DECIMAL(15,2) NOT NULL DEFAULT 0,
            otomatis TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_lainnya (nama_item)
        ) ENGINE=InnoDB");
    }

    // Pastikan kolom tambahan & ENUM kategori sudah terbaru pada instalasi lama
    if (!$pdo->query("SHOW COLUMNS FROM tagihan_murid LIKE 'ukuran'")->fetch()) {
        $pdo->exec("ALTER TABLE tagihan_murid ADD COLUMN ukuran VARCHAR(20) NOT NULL DEFAULT '' AFTER nama_item");
    }
    if (!$pdo->query("SHOW COLUMNS FROM tagihan_murid LIKE 'bagian'")->fetch()) {
        $pdo->exec("ALTER TABLE tagihan_murid ADD COLUMN bagian VARCHAR(30) NOT NULL DEFAULT '' AFTER ukuran");
    }
    $colKat = $pdo->query("SHOW COLUMNS FROM tagihan_murid LIKE 'kategori'")->fetch();
    if ($colKat && strpos((string)($colKat['Type'] ?? ''), "'lainnya'") === false) {
        $pdo->exec("ALTER TABLE tagihan_murid MODIFY COLUMN kategori ENUM('lks','seragam','lainnya') NOT NULL");
    }

    $done = true;
}

function get_pengaturan_adm(): array
{
    ensure_administrasi_tables();
    $pdo = db();
    $row = $pdo->query('SELECT * FROM pengaturan_administrasi WHERE id = 1')->fetch();
    if (!$row) {
        [$dari, $sampai] = default_spp_period();
        $st = $pdo->prepare('INSERT IGNORE INTO pengaturan_administrasi (id, spp_tarif, spp_dari, spp_sampai) VALUES (1, 0, ?, ?)');
        $st->execute([$dari, $sampai]);
        $row = $pdo->query('SELECT * FROM pengaturan_administrasi WHERE id = 1')->fetch();
    }
    return $row ?: [
        'id'             => 1,
        'spp_tarif'      => 0,
        'spp_dari'       => default_spp_period()[0],
        'spp_sampai'     => default_spp_period()[1],
        'lks_nama'       => 'Paket LKS',
        'lks_harga'      => 0,
        'seragam_nama'   => 'Paket Seragam',
        'seragam_ukuran' => 'M',
        'seragam_bagian' => '1 Set',
        'seragam_harga'  => 0,
    ];
}

/** @return string[] daftar YYYY-MM dari $dari s.d. $sampai */
function months_between(string $dari, string $sampai): array
{
    if (!preg_match('/^\d{4}-\d{2}$/', $dari) || !preg_match('/^\d{4}-\d{2}$/', $sampai) || $sampai < $dari) {
        return [];
    }
    [$y, $m] = array_map('intval', explode('-', $dari));
    [$y2, $m2] = array_map('intval', explode('-', $sampai));
    $out = [];
    while (($y < $y2 || ($y === $y2 && $m <= $m2)) && count($out) < 60) {
        $out[] = sprintf('%04d-%02d', $y, $m);
        if (++$m > 12) {
            $m = 1;
            $y++;
        }
    }
    return $out;
}

/** Pastikan kolom kategori pada tabel keuangan sudah tersedia (untuk Keuangan Sekolah). */
function ensure_keuangan_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $pdo = db();
    if (!$pdo->query("SHOW COLUMNS FROM keuangan LIKE 'kategori'")->fetch()) {
        $pdo->exec("ALTER TABLE keuangan ADD COLUMN kategori VARCHAR(40) NOT NULL DEFAULT '' AFTER sumber");
        $pdo->exec("UPDATE keuangan SET kategori = 'Lain-lain' WHERE sumber = 'sekolah' AND kategori = ''");
    }
    $done = true;
}
