-- Migrasi: menambahkan kolom kategori pada tabel keuangan untuk Keuangan Sekolah
-- (Koperasi, Pramuka, Amal, Kenang-kenangan, Lain-lain)
-- Catatan: api/index.php juga otomatis menambahkan kolom ini saat diakses.

ALTER TABLE keuangan
  ADD COLUMN IF NOT EXISTS kategori VARCHAR(40) NOT NULL DEFAULT '' AFTER sumber;

UPDATE keuangan
   SET kategori = 'Lain-lain'
 WHERE sumber = 'sekolah' AND kategori = '';
