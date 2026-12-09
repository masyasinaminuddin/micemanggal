-- =====================================================
-- MIGRASI: jabatan & kelas yang dipegang guru
-- Aman dijalankan berulang kali dan TIDAK menghapus data lama.
-- phpMyAdmin: pilih database "micemanggal" > Import > pilih file ini > Go
-- =====================================================
USE micemanggal;
SET NAMES utf8mb4;

SET @c1 := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'jabatan');
SET @q1 := IF(@c1 = 0,
  "ALTER TABLE users ADD COLUMN jabatan VARCHAR(255) NOT NULL DEFAULT 'Guru Kelas' AFTER nama",
  "ALTER TABLE users MODIFY COLUMN jabatan VARCHAR(255) NOT NULL DEFAULT 'Guru Kelas'");
PREPARE s1 FROM @q1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @c2 := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'kelas');
SET @q2 := IF(@c2 = 0,
  "ALTER TABLE users ADD COLUMN kelas ENUM('1','2','3','4','5','6') NULL AFTER jabatan",
  'SELECT 1');
PREPARE s2 FROM @q2; EXECUTE s2; DEALLOCATE PREPARE s2;

-- Rapikan akun lama (hanya yang masih berisi nilai bawaan)
UPDATE users SET jabatan = 'Bendahara' WHERE role = 'bendahara' AND jabatan = 'Guru Kelas';
UPDATE users SET jabatan = 'Admin'     WHERE role = 'admin'     AND jabatan = 'Guru Kelas';