-- =====================================================
-- MIGRASI: menu Keuangan SPP (panel bendahara)
-- Aman dijalankan berulang kali (IF NOT EXISTS) dan TIDAK menghapus data lama.
-- phpMyAdmin: pilih database "micemanggal" > tab Import > pilih file ini > Go
-- (blok CREATE TABLE yang sama juga ditambahkan ke micemanggal.sql
--  untuk instalasi baru)
-- =====================================================
USE micemanggal;
SET NAMES utf8mb4;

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
