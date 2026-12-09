-- =====================================================
-- MIGRASI: Menu Administrasi Murid (Pembayaran SPP, LKS, Seragam)
-- Termasuk:
--   1. Sistem ambil dulu bayar nanti & cicilan untuk LKS & Seragam
--   2. Pengaturan harga pasti SPP, LKS, dan Seragam (Ukuran & 1 Set / Atasan / Bawahan)
--   3. Otomatisasi tagihan SPP (per bulan), LKS, dan Seragam pada rekap
-- Aman dijalankan berulang kali dan TIDAK menghapus data lama.
-- phpMyAdmin: pilih database "micemanggal" > tab Import > pilih file ini > Go
-- =====================================================
USE micemanggal;
SET NAMES utf8mb4;

-- Pastikan tabel SPP tersedia
CREATE TABLE IF NOT EXISTS spp (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  murid_id     INT UNSIGNED NOT NULL,
  bulan_dari   CHAR(7)      NOT NULL,            -- format YYYY-MM
  bulan_sampai CHAR(7)      NOT NULL,            -- format YYYY-MM
  tanggal      DATE         NOT NULL,            -- tanggal pembayaran
  jumlah       DECIMAL(15,2) NOT NULL DEFAULT 0, -- total yang dibayar untuk seluruh periode
  keterangan   VARCHAR(255) NOT NULL DEFAULT '',
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_murid (murid_id),
  INDEX idx_tanggal (tanggal),
  CONSTRAINT fk_spp_murid FOREIGN KEY (murid_id) REFERENCES murid(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Tagihan LKS, Seragam & Lain-lain per murid (mendukung ambil dulu bayar nanti)
CREATE TABLE IF NOT EXISTS tagihan_murid (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  murid_id      INT UNSIGNED NOT NULL,
  kategori      ENUM('lks','seragam','lainnya') NOT NULL,
  nama_item     VARCHAR(150) NOT NULL,
  ukuran        VARCHAR(20)  NOT NULL DEFAULT '',
  bagian        VARCHAR(30)  NOT NULL DEFAULT '',
  tanggal_ambil DATE         NOT NULL,
  status_ambil  ENUM('Sudah diambil','Belum diambil') NOT NULL DEFAULT 'Sudah diambil',
  total_tagihan DECIMAL(15,2) NOT NULL DEFAULT 0,
  keterangan    VARCHAR(255) NOT NULL DEFAULT '',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_murid (murid_id),
  INDEX idx_kategori (kategori),
  INDEX idx_tanggal (tanggal_ambil),
  CONSTRAINT fk_tagihan_murid FOREIGN KEY (murid_id) REFERENCES murid(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Tambah kolom ukuran & bagian jika tabel tagihan_murid sudah terlanjur dibuat sebelumnya
SET @col_uk := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tagihan_murid' AND COLUMN_NAME = 'ukuran');
SET @sql_uk := IF(@col_uk = 0, "ALTER TABLE tagihan_murid ADD COLUMN ukuran VARCHAR(20) NOT NULL DEFAULT '' AFTER nama_item", 'SELECT 1');
PREPARE st_uk FROM @sql_uk; EXECUTE st_uk; DEALLOCATE PREPARE st_uk;

SET @col_bg := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tagihan_murid' AND COLUMN_NAME = 'bagian');
SET @sql_bg := IF(@col_bg = 0, "ALTER TABLE tagihan_murid ADD COLUMN bagian VARCHAR(30) NOT NULL DEFAULT '' AFTER ukuran", 'SELECT 1');
PREPARE st_bg FROM @sql_bg; EXECUTE st_bg; DEALLOCATE PREPARE st_bg;

-- Pastikan ENUM kategori mencakup 'lainnya' (Tagihan Lain-lain)
SET @col_kat := (SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tagihan_murid' AND COLUMN_NAME = 'kategori' LIMIT 1);
SET @sql_kat := IF(@col_kat NOT LIKE "%'lainnya'%", "ALTER TABLE tagihan_murid MODIFY COLUMN kategori ENUM('lks','seragam','lainnya') NOT NULL", 'SELECT 1');
PREPARE st_kat FROM @sql_kat; EXECUTE st_kat; DEALLOCATE PREPARE st_kat;

-- Riwayat pembayaran / cicilan untuk tagihan LKS & Seragam
CREATE TABLE IF NOT EXISTS cicilan_murid (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tagihan_id  INT UNSIGNED NOT NULL,
  tanggal     DATE         NOT NULL,
  jumlah      DECIMAL(15,2) NOT NULL DEFAULT 0,
  metode      ENUM('Tunai','Transfer') NOT NULL DEFAULT 'Tunai',
  keterangan  VARCHAR(255) NOT NULL DEFAULT '',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tagihan (tagihan_id),
  INDEX idx_tanggal (tanggal),
  CONSTRAINT fk_cicilan_tagihan FOREIGN KEY (tagihan_id) REFERENCES tagihan_murid(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Pengaturan harga pasti & periode tagihan otomatis Administrasi Murid (1 baris id=1)
CREATE TABLE IF NOT EXISTS pengaturan_administrasi (
  id             TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  spp_tarif      DECIMAL(15,2) NOT NULL DEFAULT 0,
  spp_dari       CHAR(7)       NOT NULL,
  spp_sampai     CHAR(7)       NOT NULL,
  lks_nama       VARCHAR(150)  NOT NULL DEFAULT 'Paket LKS',
  lks_harga      DECIMAL(15,2) NOT NULL DEFAULT 0,
  seragam_nama   VARCHAR(150)  NOT NULL DEFAULT 'Paket Seragam',
  seragam_ukuran VARCHAR(20)   NOT NULL DEFAULT 'M',
  seragam_bagian VARCHAR(30)   NOT NULL DEFAULT '1 Set',
  seragam_harga  DECIMAL(15,2) NOT NULL DEFAULT 0,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Daftar harga pasti Seragam berdasarkan jenis, ukuran, dan pilihan (1 Set / Atasan Saja / Bawahan Saja)
CREATE TABLE IF NOT EXISTS harga_seragam (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama_seragam VARCHAR(150) NOT NULL,
  ukuran       ENUM('S','M','L','XL','XXL') NOT NULL DEFAULT 'M',
  bagian       ENUM('1 Set','Atasan Saja','Bawahan Saja') NOT NULL DEFAULT '1 Set',
  harga        DECIMAL(15,2) NOT NULL DEFAULT 0,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seragam (nama_seragam, ukuran, bagian)
) ENGINE=InnoDB;

-- Daftar harga pasti LKS (item semester TA Sebelumnya & TA Sekarang)
CREATE TABLE IF NOT EXISTS harga_lks (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama_lks   VARCHAR(150) NOT NULL,
  harga      DECIMAL(15,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lks (nama_lks)
) ENGINE=InnoDB;

-- Daftar harga & tagihan otomatis Tagihan Lain-lain (Kalender, Cetak Soal Tes, Cetak Raport, dll; selain Kas Kelas)
CREATE TABLE IF NOT EXISTS harga_lainnya (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama_item  VARCHAR(150) NOT NULL,
  harga      DECIMAL(15,2) NOT NULL DEFAULT 0,
  otomatis   TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lainnya (nama_item)
) ENGINE=InnoDB;
