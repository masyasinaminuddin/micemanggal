<?php
declare(strict_types=1);

/*
 * Definisi sumber data (resource) yang boleh diakses lewat api/index.php?r=<nama>
 *
 * fields : kolom => [tipe, wajib(1/0), argumen, 'admin' (hanya diisi admin)]
 *          tipe: str, text, int, num, date, ym (bulan YYYY-MM), enum, user, path, pass
 * read / write : daftar role yang diizinkan
 * owner  : jika diisi, role "guru" hanya melihat/mengubah barisnya sendiri
 * select_by_role : kolom yang dikirim berbeda per role (membatasi data sensitif)
 */
const KELAS_ENUM  = ['1', '2', '3', '4', '5', '6'];
const STATUS_ENUM = ['Sudah dikumpulkan', 'Belum dikumpulkan'];
const JENIS_NILAI = ['Latihan Harian', 'Asesmen Formatif', 'Asesmen Sumatif', 'PTS', 'PAS'];
const MAPEL_ENUM  = [
    'IPAS',
    'Bahasa Indonesia',
    'Bahasa Jawa',
    'Bahasa Inggris',
    'Bahasa Arab',
    'SKI',
    'Akidah Akhlak',
    "Al-Qur'an Hadits",
    'PJOK',
    'Fikih',
    'Ke-NU-an',
    'Pendidikan Pancasila',
    'Seni',
    'Matematika',
];
const BENDAHARA_ENUM   = ['Bendahara BOS', 'Bendahara SPP', 'Bendahara Sekolah'];
const KATEGORI_SEKOLAH = ['Koperasi', 'Pramuka', 'Amal', 'Kenang-kenangan', 'Lain-lain'];
const JABATAN_ENUM   = ['Kepala Sekolah', 'Wakil Kepala Sekolah', 'Guru Kelas', 'Guru Mapel', 'Bendahara BOS', 'Bendahara SPP', 'Bendahara Sekolah', 'Admin', 'Operator', 'Lainnya'];

$doc = function (string $jenis): array {
    return [
        'table'        => 'dokumen_kelas',
        'from'         => 'dokumen_kelas t LEFT JOIN users g ON g.id = t.guru_id',
        'select'       => 't.id, t.guru_id, g.nama AS guru_nama, t.judul, t.kelas, t.mapel, t.tanggal, t.status, t.file_name',
        'where'        => 't.jenis = ?',
        'where_params' => [$jenis],
        'insert'       => ['jenis' => $jenis],
        'order'        => 't.tanggal DESC, t.id DESC',
        'read'         => ['admin', 'guru'],
        'write'        => ['admin', 'guru'],
        'owner'             => 't.guru_id',
        'owner_col'         => 'guru_id',
        'operator_download' => true,
        'upload'            => ['input' => 'berkas', 'kind' => 'doc', 'name_col' => 'file_name', 'path_col' => 'file_path'],
        'fields'       => [
            'guru_id' => ['int', 1, null, 'admin'],
            'judul'   => ['str', 1, 200],
            'kelas'   => ['enum', 1, KELAS_ENUM],
            'mapel'   => ['str', 0, 100],
            'tanggal' => ['date', 1],
            'status'  => ['enum', 1, STATUS_ENUM],
        ],
    ];
};

$akun = function (string $role, bool $rekap, bool $staf = false): array {
    $f = [
        'nama'     => ['str', 1, 150],
        'username' => ['user', 1],
    ];
    if ($staf) {   // khusus guru: jabatan (bisa lebih dari satu) & kelas yang dipegang
        $f['jabatan'] = ['enums', 1, JABATAN_ENUM];
        $f['kelas']   = ['enum', 0, KELAS_ENUM];
    } else {       // akun bendahara: tugas Bendahara BOS / SPP / Sekolah
        $f['jabatan'] = ['enums', 1, BENDAHARA_ENUM];
    }
    $f['password'] = ['pass', 0];
    if ($rekap) {
        $f['rekap'] = ['text', 0];
    }
    return [
        'table'        => 'users',
        'from'         => 'users t',
        'select'       => 't.id, t.nama, t.username, t.rekap, t.jabatan' . ($staf ? ', t.kelas' : '') . ", (t.password_hash <> '') AS has_pass",
        'where'        => 't.role = ?',
        'where_params' => [$role],
        'insert'       => ['role' => $role],
        'order'        => 't.nama',
        'read'         => ['admin'],
        'write'        => ['admin'],
        'resettable'   => true,
        'fields'       => $f,
    ];
};

$keu = function (string $sumber): array {
    $isSekolah = $sumber === 'sekolah';
    $fields = [
        'tanggal' => ['date', 1],
        'uraian'  => ['str', 1, 255],
        'jenis'   => ['enum', 1, ['Pemasukan', 'Pengeluaran']],
        'jumlah'  => ['num', 1, [0, 999999999999]],
    ];
    if ($isSekolah) {
        $fields = ['kategori' => ['enum', 1, KATEGORI_SEKOLAH]] + $fields;
    }
    return [
        'table'           => 'keuangan',
        'from'            => 'keuangan t',
        'select'          => $isSekolah
            ? "t.id, CASE WHEN t.kategori = '' THEN 'Lain-lain' ELSE t.kategori END AS kategori, t.tanggal, t.uraian, t.jenis, t.jumlah"
            : 't.id, t.tanggal, t.uraian, t.jenis, t.jumlah',
        'where'           => 't.sumber = ?',
        'where_params'    => [$sumber],
        'insert'          => ['sumber' => $sumber],
        'order'           => 't.tanggal DESC, t.id DESC',
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => $sumber,
        'fields'          => $fields,
    ];
};

return [
    'guru'      => $akun('guru', true, true),
    'bendahara' => $akun('bendahara', false),

    'murid' => [
        'table'  => 'murid',
        'from'   => 'murid t',
        'select' => 't.id, t.nama, t.ttl, t.alamat, t.ortu, t.nik, t.nokk, t.kelas',
        // guru & bendahara hanya perlu id, nama, kelas (NIK/No KK/alamat tidak dikirim)
        'select_by_role' => [
            'guru'      => 't.id, t.nama, t.kelas',
            'bendahara' => 't.id, t.nama, t.kelas',
        ],
        'order'  => 't.kelas, t.nama',
        'read'        => ['admin', 'guru', 'bendahara'],   // guru: input nilai, bendahara: pembayaran SPP
        'write'       => ['admin'],                        // data murid tetap hanya dikelola admin
        'kelas_scope' => 't.kelas',   // dipakai bila ?kelas_saya=1 (guru yang memegang kelas)
        'fields'      => [
            'nama'   => ['str', 1, 150],
            'ttl'    => ['str', 0, 150],
            'alamat' => ['text', 0],
            'ortu'   => ['str', 0, 150],
            'nik'    => ['str', 0, 20],
            'nokk'   => ['str', 0, 20],
            'kelas'  => ['enum', 1, KELAS_ENUM],
        ],
    ],

    'prota'  => $doc('prota'),
    'promes' => $doc('promes'),
    'modul'  => $doc('modul'),
    'lkpd'   => $doc('lkpd'),

    'nilai' => [
        'table'     => 'nilai',
        'from'      => 'nilai t JOIN murid m ON m.id = t.murid_id LEFT JOIN users g ON g.id = t.guru_id',
        'select'    => 't.id, t.murid_id, m.nama AS siswa, m.kelas, t.mapel, t.jenis, t.nilai, t.tanggal, g.nama AS guru_nama',
        'order'     => 't.tanggal DESC, t.id DESC',
        'read'      => ['admin', 'guru'],
        'write'     => ['admin', 'guru'],
        'owner'     => 't.guru_id',
        'owner_col' => 'guru_id',
        'fields'    => [
            'murid_id' => ['int', 1],
            'mapel'    => ['enum', 1, MAPEL_ENUM],
            'jenis'    => ['enum', 1, JENIS_NILAI],
            'nilai'    => ['num', 1, [0, 100]],
            'tanggal'  => ['date', 1],
        ],
    ],

    'laporan' => [
        'table'  => 'laporan',
        'from'   => 'laporan t',
        'select' => 't.id, t.judul, t.tanggal, t.keterangan',
        'order'  => 't.tanggal DESC, t.id DESC',
        'read'   => ['admin'],
        'write'  => ['admin'],
        'fields' => [
            'judul'      => ['str', 1, 200],
            'tanggal'    => ['date', 1],
            'keterangan' => ['text', 0],
        ],
    ],

    'berita' => [
        'table'  => 'berita',
        'from'   => 'berita t',
        'select' => 't.id, t.judul, t.tanggal, t.penulis, t.gambar, t.ringkasan, t.isi',
        'order'         => 't.tanggal DESC, t.id DESC',
        'read'          => ['admin'],
        'write'         => ['admin'],
        'allow_jabatan' => ['Admin'],
        'upload'        => ['input' => 'gambar_file', 'kind' => 'img', 'name_col' => null, 'path_col' => 'gambar'],
        'fields' => [
            'judul'     => ['str', 1, 200],
            'tanggal'   => ['date', 1],
            'penulis'   => ['str', 0, 100],
            'gambar'    => ['path', 0],
            'ringkasan' => ['text', 1],
            'isi'       => ['text', 1],
        ],
    ],

    'galeri' => [
        'table'      => 'galeri',
        'from'       => 'galeri t',
        'select'     => 't.id, t.judul, t.badge, t.kategori, t.gambar',
        'order'         => 't.id DESC',
        'read'          => ['admin'],
        'write'         => ['admin'],
        'allow_jabatan' => ['Admin'],
        'need_image'    => true,
        'upload'     => ['input' => 'gambar_file', 'kind' => 'img', 'name_col' => null, 'path_col' => 'gambar'],
        'fields'     => [
            'judul'    => ['str', 1, 150],
            'badge'    => ['str', 0, 100],
            'kategori' => ['enum', 1, ['madrasah', 'ekstra', 'lomba']],
            'gambar'   => ['path', 0],
        ],
    ],

    'bos'     => $keu('bos'),
    'sekolah' => $keu('sekolah'),

    /* Pembayaran SPP murid (nama & kelas diambil dari tabel murid = sama dengan panel admin) */
    'spp' => [
        'table'  => 'spp',
        'from'   => 'spp t JOIN murid m ON m.id = t.murid_id',
        'select' => 't.id, t.murid_id, m.nama AS siswa, m.kelas, t.bulan_dari, t.bulan_sampai, t.tanggal, t.jumlah, t.keterangan',
        'order'           => 't.tanggal DESC, t.id DESC',
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => 'spp',
        'fields'          => [
            'murid_id'     => ['int', 1],
            'bulan_dari'   => ['ym', 1],
            'bulan_sampai' => ['ym', 1],
            'tanggal'      => ['date', 1],
            'jumlah'       => ['num', 1, [0, 999999999999]],
            'keterangan'   => ['str', 0, 255],
        ],
    ],

    /* Tagihan LKS & Seragam murid (ambil dulu bayar nanti & sistem cicilan) */
    'tagihan' => [
        'table'  => 'tagihan_murid',
        'from'   => 'tagihan_murid t JOIN murid m ON m.id = t.murid_id LEFT JOIN (SELECT tagihan_id, COALESCE(SUM(jumlah), 0) AS total_dibayar, COUNT(*) AS jml_cicilan, MAX(tanggal) AS tgl_bayar_terakhir FROM cicilan_murid GROUP BY tagihan_id) c ON c.tagihan_id = t.id',
        'select' => "t.id, t.murid_id, m.nama AS siswa, m.kelas, t.kategori, t.nama_item, t.ukuran, t.bagian, t.tanggal_ambil, t.status_ambil, t.total_tagihan, COALESCE(c.total_dibayar, 0) AS total_dibayar, GREATEST(t.total_tagihan - COALESCE(c.total_dibayar, 0), 0) AS sisa_tagihan, COALESCE(c.jml_cicilan, 0) AS jml_cicilan, c.tgl_bayar_terakhir, CASE WHEN COALESCE(c.total_dibayar, 0) >= t.total_tagihan THEN 'Lunas' WHEN COALESCE(c.total_dibayar, 0) > 0 THEN 'Cicilan' ELSE 'Belum Bayar' END AS status_bayar, t.keterangan",
        'order'           => 't.tanggal_ambil DESC, t.id DESC',
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => 'spp',
        'fields'          => [
            'murid_id'      => ['int', 1],
            'kategori'      => ['enum', 1, ['lks', 'seragam', 'lainnya']],
            'nama_item'     => ['str', 1, 150],
            'ukuran'        => ['str', 0, 20],
            'bagian'        => ['str', 0, 30],
            'tanggal_ambil' => ['date', 1],
            'status_ambil'  => ['enum', 1, ['Sudah diambil', 'Belum diambil']],
            'total_tagihan' => ['num', 1, [0, 999999999999]],
            'keterangan'    => ['str', 0, 255],
        ],
    ],

    /* Riwayat pembayaran / cicilan tagihan LKS & Seragam */
    'cicilan' => [
        'table'  => 'cicilan_murid',
        'from'   => 'cicilan_murid t JOIN tagihan_murid tm ON tm.id = t.tagihan_id JOIN murid m ON m.id = tm.murid_id',
        'select' => 't.id, t.tagihan_id, tm.murid_id, m.nama AS siswa, m.kelas, tm.kategori, tm.nama_item, tm.ukuran, tm.bagian, t.tanggal, t.jumlah, t.metode, t.keterangan',
        'order'           => 't.tanggal DESC, t.id DESC',
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => 'spp',
        'fields'          => [
            'tagihan_id' => ['int', 1],
            'tanggal'    => ['date', 1],
            'jumlah'     => ['num', 1, [0, 999999999999]],
            'metode'     => ['enum', 1, ['Tunai', 'Transfer']],
            'keterangan' => ['str', 0, 255],
        ],
    ],

    /* Daftar harga pasti Seragam (berdasarkan ukuran & 1 Set / Atasan Saja / Bawahan Saja) */
    'harga_seragam' => [
        'table'  => 'harga_seragam',
        'from'   => 'harga_seragam t',
        'select' => 't.id, t.nama_seragam, t.ukuran, t.bagian, t.harga',
        'order'           => "t.nama_seragam, FIELD(t.ukuran, 'S', 'M', 'L', 'XL', 'XXL'), FIELD(t.bagian, '1 Set', 'Atasan Saja', 'Bawahan Saja')",
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => 'spp',
        'fields'          => [
            'nama_seragam' => ['str', 1, 150],
            'ukuran'       => ['enum', 1, ['S', 'M', 'L', 'XL', 'XXL']],
            'bagian'       => ['enum', 1, ['1 Set', 'Atasan Saja', 'Bawahan Saja']],
            'harga'        => ['num', 1, [0, 999999999999]],
        ],
    ],

    /* Daftar harga pasti LKS (item semester TA Sebelumnya & TA Sekarang) */
    'harga_lks' => [
        'table'  => 'harga_lks',
        'from'   => 'harga_lks t',
        'select' => 't.id, t.nama_lks, t.harga',
        'order'           => 't.id ASC',
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => 'spp',
        'fields'          => [
            'nama_lks' => ['str', 1, 150],
            'harga'    => ['num', 1, [0, 999999999999]],
        ],
    ],

    /* Daftar harga & tagihan otomatis Tagihan Lain-lain (selain Kas Kelas) */
    'harga_lainnya' => [
        'table'  => 'harga_lainnya',
        'from'   => 'harga_lainnya t',
        'select' => 't.id, t.nama_item, t.harga, t.otomatis',
        'order'           => 't.id ASC',
        'read'            => ['admin', 'bendahara'],
        'write'           => ['admin', 'bendahara'],
        'bendahara_scope' => 'spp',
        'fields'          => [
            'nama_item' => ['str', 1, 150],
            'harga'     => ['num', 1, [0, 999999999999]],
            'otomatis'  => ['int', 0],
        ],
    ],
];
