-- =====================================================
-- DATABASE WEBSITE MI CEMANGGAL (MySQL / MariaDB - XAMPP)
-- Import lewat phpMyAdmin: tab Import > pilih file ini > Go
-- =====================================================
CREATE DATABASE IF NOT EXISTS micemanggal
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE micemanggal;
SET NAMES utf8mb4;

-- Akun login: admin, guru, bendahara (kata sandi disimpan sebagai hash bcrypt)
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  role          ENUM('admin','guru','bendahara') NOT NULL,
  username      VARCHAR(60)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  nama          VARCHAR(150) NOT NULL,
  jabatan       VARCHAR(255) NOT NULL DEFAULT 'Guru Kelas',
  kelas         ENUM('1','2','3','4','5','6') NULL,
  email         VARCHAR(150) NOT NULL DEFAULT '',
  hp            VARCHAR(30)  NOT NULL DEFAULT '',
  rekap         TEXT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_role (role)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS murid (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama       VARCHAR(150) NOT NULL,
  ttl        VARCHAR(150) NOT NULL DEFAULT '',
  alamat     TEXT NULL,
  ortu       VARCHAR(150) NOT NULL DEFAULT '',
  nik        VARCHAR(20)  NOT NULL DEFAULT '',
  nokk       VARCHAR(20)  NOT NULL DEFAULT '',
  kelas      ENUM('1','2','3','4','5','6') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_kelas (kelas)
) ENGINE=InnoDB;

-- Administrasi kelas: Program Tahunan, Program Semester, Modul Ajar, LKPD
CREATE TABLE IF NOT EXISTS dokumen_kelas (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  jenis      ENUM('prota','promes','modul','lkpd') NOT NULL,
  guru_id    INT UNSIGNED NOT NULL,
  kelas      ENUM('1','2','3','4','5','6') NOT NULL,
  mapel      VARCHAR(100) NOT NULL DEFAULT '',
  judul      VARCHAR(200) NOT NULL,
  tanggal    DATE NOT NULL,
  status     ENUM('Sudah dikumpulkan','Belum dikumpulkan') NOT NULL DEFAULT 'Sudah dikumpulkan',
  file_name  VARCHAR(255) NULL,
  file_path  VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_jenis (jenis),
  INDEX idx_guru (guru_id),
  CONSTRAINT fk_dok_guru FOREIGN KEY (guru_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Penilaian murid (diisi guru)
CREATE TABLE IF NOT EXISTS nilai (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  guru_id    INT UNSIGNED NULL,
  murid_id   INT UNSIGNED NOT NULL,
  mapel      VARCHAR(100) NOT NULL,
  jenis      ENUM('Latihan Harian','Asesmen Formatif','Asesmen Sumatif','PTS','PAS') NOT NULL,
  nilai      DECIMAL(5,2) NOT NULL,
  tanggal    DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_guru (guru_id),
  INDEX idx_murid (murid_id),
  CONSTRAINT fk_nilai_guru  FOREIGN KEY (guru_id)  REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_nilai_murid FOREIGN KEY (murid_id) REFERENCES murid(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Konten website
CREATE TABLE IF NOT EXISTS berita (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  judul      VARCHAR(200) NOT NULL,
  tanggal    DATE NOT NULL,
  penulis    VARCHAR(100) NOT NULL DEFAULT 'Admin_MI',
  gambar     VARCHAR(255) NOT NULL DEFAULT '',
  ringkasan  TEXT NOT NULL,
  isi        MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tanggal (tanggal)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS galeri (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  judul      VARCHAR(150) NOT NULL,
  badge      VARCHAR(100) NOT NULL DEFAULT '',
  kategori   ENUM('madrasah','ekstra','lomba') NOT NULL DEFAULT 'madrasah',
  gambar     VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS laporan (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  judul      VARCHAR(200) NOT NULL,
  tanggal    DATE NOT NULL,
  keterangan TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Keuangan: Dana BOS dan Keuangan Sekolah
CREATE TABLE IF NOT EXISTS keuangan (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sumber     ENUM('bos','sekolah') NOT NULL,
  kategori   VARCHAR(40) NOT NULL DEFAULT '',
  tanggal    DATE NOT NULL,
  uraian     VARCHAR(255) NOT NULL,
  jenis      ENUM('Pemasukan','Pengeluaran') NOT NULL,
  jumlah     DECIMAL(15,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sumber (sumber),
  INDEX idx_sumber_kat (sumber, kategori)
) ENGINE=InnoDB;

-- Keuangan SPP: pembayaran SPP murid (dicatat bendahara; nama & kelas dari tabel murid)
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

-- Administrasi Murid (LKS, Seragam & Lain-lain): tagihan & sistem ambil dulu bayar nanti / cicilan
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

-- Riwayat pembayaran / cicilan tagihan LKS & Seragam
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

-- Pengaturan harga pasti & periode tagihan otomatis Administrasi Murid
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

-- Daftar harga pasti Seragam (Ukuran & 1 Set / Atasan Saja / Bawahan Saja)
CREATE TABLE IF NOT EXISTS harga_seragam (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama_seragam VARCHAR(150) NOT NULL,
  ukuran       ENUM('S','M','L','XL','XXL') NOT NULL DEFAULT 'M',
  bagian       ENUM('1 Set','Atasan Saja','Bawahan Saja') NOT NULL DEFAULT '1 Set',
  harga        DECIMAL(15,2) NOT NULL DEFAULT 0,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seragam (nama_seragam, ukuran, bagian)
) ENGINE=InnoDB;

-- Daftar harga & tagihan otomatis Tagihan Lain-lain (selain Kas Kelas)
CREATE TABLE IF NOT EXISTS harga_lainnya (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama_item  VARCHAR(150) NOT NULL,
  harga      DECIMAL(15,2) NOT NULL DEFAULT 0,
  otomatis   TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lainnya (nama_item)
) ENGINE=InnoDB;

-- Pembatas percobaan login
CREATE TABLE IF NOT EXISTS login_attempts (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ip         VARCHAR(45) NOT NULL,
  akun       VARCHAR(60) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cek (ip, akun, created_at)
) ENGINE=InnoDB;
