/* =========================================
   PANEL ADMIN MI CEMANGGAL
   Data disimpan di database MySQL lewat ../api/index.php
   Sesi login memakai sesi PHP (cookie), bukan localStorage.
   ========================================= */
const LOGIN_URL = "../auth/login.html";
const API = "../api/index.php";
const AUTH = "../api/auth.php";
let CSRF = "";
let ME = null;

const KELAS = ["1", "2", "3", "4", "5", "6"];
const STATUS = ["Sudah dikumpulkan", "Belum dikumpulkan"];
const DOCS = ["prota", "promes", "modul", "lkpd"];
const BENDAHARA_JABATAN = [
  "Bendahara BOS",
  "Bendahara SPP",
  "Bendahara Sekolah",
];
const JABATAN = [
  "Kepala Sekolah",
  "Wakil Kepala Sekolah",
  "Guru Kelas",
  "Guru Mapel",
  ...BENDAHARA_JABATAN,
  "Admin",
  "Operator",
  "Lainnya",
];

const F = (k, l, t = "text", o, opt = false) => ({ k, l, t, o, opt });

const adm = (title) => ({
  title,
  group: "Administrasi Kelas",
  doc: true,
  fields: [
    F("guru_id", "Nama guru", "guru"),
    F("judul", "Judul / nama dokumen"),
    F("kelas", "Kelas", "select", KELAS),
    F("mapel", "Mata pelajaran", "text", undefined, true),
    F("tanggal", "Tanggal unggah", "date"),
    F("status", "Status", "select", STATUS),
    F("berkas", "Berkas dokumen (opsional)", "file"),
  ],
  cols: [
    ["guru_nama", "Guru"],
    ["judul", "Dokumen"],
    ["kelas", "Kelas"],
    ["mapel", "Mapel"],
    ["tanggal", "Tanggal"],
    ["status", "Status"],
    ["file_name", "Berkas"],
  ],
});
const KATEGORI_SEKOLAH = [
  "Koperasi",
  "Pramuka",
  "Amal",
  "Kenang-kenangan",
  "Lain-lain",
];
const kKatSekolah = (r) =>
  KATEGORI_SEKOLAH.includes(r?.kategori) ? r.kategori : "Lain-lain";
const keu = (title, withKat = false) => ({
  title,
  group: "Keuangan",
  money: true,
  fields: [
    ...(withKat ? [F("kategori", "Kategori", "select", KATEGORI_SEKOLAH)] : []),
    F("tanggal", "Tanggal", "date"),
    F("uraian", "Uraian"),
    F("jenis", "Jenis", "select", ["Pemasukan", "Pengeluaran"]),
    F("jumlah", "Jumlah (Rp)", "number"),
  ],
  cols: [
    ["tanggal", "Tanggal"],
    ...(withKat ? [["kategori", "Kategori"]] : []),
    ["uraian", "Uraian"],
    ["jenis", "Jenis"],
    ["jumlah", "Jumlah"],
  ],
});

const M = {
  guru: {
    title: "Data Guru",
    group: "SDM",
    reset: true,
    fields: [
      F("nama", "Nama lengkap"),
      F("username", "Akun guru (username)"),
      F(
        "jabatan",
        "Jabatan (bisa pilih lebih dari 1; pilih Bendahara BOS/SPP/Sekolah untuk akses Panel Bendahara)",
        "checks",
        JABATAN,
      ),
      F(
        "kelas",
        "Kelas yang dipegang (kosongkan jika tidak mengajar satu kelas)",
        "select",
        KELAS,
        true,
      ),
      F(
        "rekap",
        "Rekapan data administrasi kelas",
        "textarea",
        undefined,
        true,
      ),
      F("password", "Kata sandi", "password"),
    ],
    cols: [
      ["nama", "Nama"],
      ["username", "Akun"],
      ["jabatan", "Jabatan"],
      ["kelas", "Kelas"],
      ["rekap", "Rekapan"],
      ["has_pass", "Kata sandi"],
    ],
  },
  bendahara: {
    title: "Data Bendahara",
    group: "SDM",
    reset: true,
    fields: [
      F("nama", "Nama lengkap"),
      F("username", "Akun bendahara (username)"),
      F(
        "jabatan",
        "Tugas Bendahara (bisa pilih lebih dari 1)",
        "checks",
        BENDAHARA_JABATAN,
      ),
      F("password", "Kata sandi", "password"),
    ],
    cols: [
      ["nama", "Nama"],
      ["username", "Akun"],
      ["jabatan", "Tugas Bendahara"],
      ["has_pass", "Kata sandi"],
    ],
  },
  murid: {
    title: "Data Murid",
    group: "SDM",
    fields: [
      F("nama", "Nama"),
      F("ttl", "Tempat, tanggal lahir"),
      F("alamat", "Alamat", "textarea"),
      F("ortu", "Nama orang tua"),
      F("nik", "NIK"),
      F("nokk", "No KK"),
      F("kelas", "Kelas", "select", KELAS),
    ],
    cols: [
      ["nama", "Nama"],
      ["ttl", "Tempat, tanggal lahir"],
      ["ortu", "Orang tua"],
      ["nik", "NIK"],
      ["nokk", "No KK"],
      ["kelas", "Kelas"],
    ],
  },
  prota: adm("Program Tahunan"),
  promes: adm("Program Semester"),
  modul: adm("Modul Ajar"),
  lkpd: adm("LKPD"),
  laporan: {
    title: "Laporan",
    group: "Administrasi Sekolah",
    fields: [
      F("judul", "Judul laporan"),
      F("tanggal", "Tanggal", "date"),
      F("keterangan", "Keterangan", "textarea", undefined, true),
    ],
    cols: [
      ["judul", "Judul"],
      ["tanggal", "Tanggal"],
      ["keterangan", "Keterangan"],
    ],
  },
  berita: {
    title: "Berita",
    group: "Konten Website",
    page: "pages/berita.html",
    fields: [
      F("judul", "Judul"),
      F("tanggal", "Tanggal", "date"),
      F("penulis", "Penulis", "text", undefined, true),
      F("gambar", "Gambar", "img", undefined, true),
      F("ringkasan", "Ringkasan", "textarea"),
      F(
        "isi",
        "Isi berita (pisahkan paragraf dengan baris kosong)",
        "textarea",
      ),
    ],
    cols: [
      ["judul", "Judul"],
      ["tanggal", "Tanggal"],
      ["penulis", "Penulis"],
    ],
  },
  galeri: {
    title: "Galeri",
    group: "Konten Website",
    page: "pages/galeri.html",
    fields: [
      F("judul", "Judul foto"),
      F("badge", "Label (mis. EKSTRA PMR)", "text", undefined, true),
      F("kategori", "Kategori", "select", ["madrasah", "ekstra", "lomba"]),
      F("gambar", "Gambar", "img", undefined, true),
    ],
    cols: [
      ["judul", "Judul"],
      ["badge", "Label"],
      ["kategori", "Kategori"],
      ["gambar", "Gambar"],
    ],
  },
  bos: keu("Dana BOS"),
  sekolah: keu("Keuangan Sekolah", true),
};

const MENU = [
  { id: "dashboard", t: "Dashboard", i: "home" },
  { t: "SDM", i: "users", s: ["guru", "bendahara", "murid"] },
  {
    t: "Administrasi Kelas",
    i: "folder",
    s: ["prota", "promes", "modul", "lkpd"],
  },
  { t: "Administrasi Sekolah", i: "briefcase", s: ["laporan"] },
  { t: "Konten Website", i: "edit-3", s: ["berita", "galeri"] },
  {
    t: "Keuangan",
    i: "dollar-sign",
    s: ["keuangan_ringkasan", "bos", "sekolah", "keuangan_adm"],
  },
  { id: "profil", t: "Edit Profil", i: "edit" },
];
const LABEL = {
  guru: "Guru",
  bendahara: "Bendahara",
  murid: "Murid",
  prota: "Program Tahunan",
  promes: "Program Semester",
  modul: "Modul Ajar",
  lkpd: "LKPD",
  laporan: "Laporan",
  berita: "Berita",
  galeri: "Galeri",
  keuangan_ringkasan: "Ringkasan Keuangan",
  bos: "Dana BOS",
  sekolah: "Keuangan Sekolah",
  keuangan_adm: "Administrasi Murid",
};

/* ---------- Helper ---------- */
const $ = (s) => document.querySelector(s);
const parseJab = (s) =>
  String(s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const expandJab = (s) =>
  parseJab(s).flatMap((j) => (j === "Bendahara" ? BENDAHARA_JABATAN : [j]));
const esc = (t) => {
  const d = document.createElement("div");
  d.textContent = t ?? "";
  return d.innerHTML;
};
const rp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const tgl = (s) =>
  s
    ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const icons = () => window.feather && feather.replace();
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2600);
}

/* ---------- Permintaan ke server ---------- */
async function req(url, { method = "GET", data, form } = {}) {
  const o = {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "X-CSRF-Token": CSRF },
  };
  if (form) o.body = form;
  else if (data) {
    o.headers["Content-Type"] = "application/json";
    o.body = JSON.stringify(data);
  }
  let res, j;
  try {
    res = await fetch(url, o);
    j = await res.json();
  } catch (e) {
    throw new Error(
      "Tidak dapat terhubung ke server. Pastikan Apache dan MySQL di XAMPP menyala.",
    );
  }
  if (res.status === 401) {
    location.replace(LOGIN_URL);
    throw new Error("Sesi berakhir. Silakan login kembali.");
  }
  if (!j.ok) throw new Error(j.error || "Terjadi kesalahan.");
  return j.data;
}

/* ---------- Sidebar ---------- */
function buildMenu() {
  $("#menu").innerHTML = MENU.map((m) =>
    m.s
      ? `<li class="tv" data-g="${m.t}"><button class="it" type="button"><i data-feather="${m.i}"></i>${m.t}<i class="ar" data-feather="chevron-left"></i></button>
         <ul class="sub">${m.s.map((k) => `<li><a class="it" href="#${k}" data-r="${k}">${LABEL[k]}</a></li>`).join("")}</ul></li>`
      : `<li><a class="it" href="#${m.id}" data-r="${m.id}"><i data-feather="${m.i}"></i>${m.t}</a></li>`,
  ).join("");
  document
    .querySelectorAll(".tv > .it")
    .forEach((b) =>
      b.addEventListener("click", () =>
        b.parentElement.classList.toggle("open"),
      ),
    );
}
function markActive(r) {
  document
    .querySelectorAll("[data-r]")
    .forEach((a) => a.classList.toggle("on", a.dataset.r === r));
  document.querySelectorAll(".tv").forEach((t) => {
    if (t.querySelector(".on")) t.classList.add("open");
  });
}

/* ---------- Dashboard ---------- */
async function dashboard() {
  const st = await req(`${API}?r=stats`);
  const per = KELAS.map((k) => +(st.per_kelas[k] || 0));
  const max = Math.max(...per, 1);
  const belum = st.belum || {};
  const stat = (c, i, l, v) =>
    `<div class="stat"><div class="ic ${c}"><i data-feather="${i}"></i></div><div class="tx">${l}<b>${v}</b></div></div>`;
  const apps = [
    ["guru", "user-check"],
    ["bendahara", "user"],
    ["murid", "users"],
    ["prota", "calendar"],
    ["promes", "calendar"],
    ["modul", "book-open"],
    ["lkpd", "file-text"],
    ["laporan", "clipboard"],
    ["berita", "monitor"],
    ["galeri", "image"],
    ["keuangan_ringkasan", "bar-chart-2"],
    ["bos", "dollar-sign"],
    ["sekolah", "credit-card"],
    ["keuangan_adm", "layers"],
    ["profil", "settings"],
  ];
  return `<h1 class="pt">Dashboard <small>Control panel</small></h1><div class="crumb">Beranda / Dashboard</div>
  <div class="stats">${stat("c1", "book", "Guru", st.guru)}${stat("c2", "users", "Murid", st.murid)}${stat("c3", "monitor", "Berita", st.berita)}${stat("c4", "image", "Galeri", st.galeri)}</div>
  <div class="row">
   <div class="box"><div class="bh">Menu Cepat</div><div class="bb"><p>Pilih menu di sebelah kiri atau klik ikon di bawah ini untuk mengelola data madrasah.</p>
    <div class="apps">${apps.map(([k, i]) => `<a class="app" href="#${k}"><i data-feather="${i}"></i>${k === "profil" ? "Profil" : LABEL[k]}${DOCS.includes(k) && belum[k] ? `<i>${belum[k]}</i>` : ""}</a>`).join("")}</div></div></div>
   <div class="box gr"><div class="bh">Murid per Kelas</div><div class="bb">
    <div class="chart">${per.map((v) => `<div style="height:${(v / max) * 100}%" title="${v} murid">${v || ""}</div>`).join("")}</div>
    <div class="legend">${KELAS.map((k) => `<span>Kelas ${k}</span>`).join("")}</div></div></div>
  </div>`;
}

/* ---------- Halaman Keuangan (tersinkron dengan Panel Bendahara) ---------- */
const KEU_ROUTES = new Set([
  "keuangan_ringkasan",
  "bos",
  "sekolah",
  "keuangan_adm",
]);
const KEU_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const KEU_ITEM_LKS = [
  "LKS Semester 1 TA Sebelumnya",
  "LKS Semester 2 TA Sebelumnya",
  "LKS Semester 1 TA Sekarang",
  "LKS Semester 2 TA Sekarang",
];
const KEU_DB = {
  bos: [],
  sekolah: [],
  spp: [],
  tagihan: [],
  cicilan: [],
  murid: [],
  harga_lainnya: [],
  cfg: null,
  sig: "",
  stamp: "",
};
const keuState = {
  ringkasan: { q: "", src: "", jenis: "" },
  bos: { q: "", jenis: "", bulan: "" },
  sekolah: { q: "", jenis: "", bulan: "", kategori: "" },
  adm: { tab: "semua", q: "", kelas: "", status: "" },
};
const kNum = (v) => Number(v) || 0;
const kR2 = (n) => Math.round(n * 100) / 100;
const kYm = (s) => String(s || "").slice(0, 7);
const kToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const kYmLabel = (k) => {
  const [y, m] = String(k || "").split("-");
  return (KEU_BULAN[+m - 1] || m || "") + (y ? " " + y : "");
};
const kPeriode = (r) =>
  r.bulan_dari === r.bulan_sampai
    ? kYmLabel(r.bulan_dari)
    : `${kYmLabel(r.bulan_dari)} - ${kYmLabel(r.bulan_sampai)}`;
const kSum = (rows, j) =>
  kR2(
    rows.filter((r) => r.jenis === j).reduce((a, r) => a + kNum(r.jumlah), 0),
  );
const kSaldoMap = (rows) => {
  let s = 0;
  const m = {};
  [...rows]
    .sort((a, b) =>
      a.tanggal === b.tanggal
        ? Number(a.id) - Number(b.id)
        : a.tanggal < b.tanggal
          ? -1
          : 1,
    )
    .forEach((r) => {
      s = kR2(s + (r.jenis === "Pemasukan" ? kNum(r.jumlah) : -kNum(r.jumlah)));
      m[r.id] = s;
    });
  return m;
};
const kAdmTxAll = () => [
  ...KEU_DB.spp.map((r) => ({
    id: "spp-" + r.id,
    tanggal: r.tanggal,
    sumber: "Administrasi (SPP)",
    sumberKey: "spp",
    siswa: r.siswa,
    kelas: r.kelas,
    uraian: `SPP ${r.siswa} (Kelas ${r.kelas}) ${kPeriode(r)}`,
    jenis: "Pemasukan",
    jumlah: kNum(r.jumlah),
    metode: "SPP",
    keterangan: r.keterangan || "",
  })),
  ...KEU_DB.cicilan.map((r) => ({
    id: "cicil-" + r.id,
    tanggal: r.tanggal,
    sumber: `Administrasi (${String(r.kategori).toUpperCase()})`,
    sumberKey: r.kategori,
    siswa: r.siswa,
    kelas: r.kelas,
    uraian: `${String(r.kategori).toUpperCase()} ${r.siswa} (Kelas ${r.kelas}) - ${r.nama_item}`,
    jenis: "Pemasukan",
    jumlah: kNum(r.jumlah),
    metode: r.metode || "Tunai",
    keterangan: r.keterangan || "",
  })),
];
async function loadKeuangan() {
  const soft = (p) =>
    p.then(
      (d) => d,
      () => null,
    );
  const [bos, sek, spp, tag, cic, mur, cfg, hln] = await Promise.all([
    req(`${API}?r=bos`),
    req(`${API}?r=sekolah`),
    soft(req(`${API}?r=spp`)),
    soft(req(`${API}?r=tagihan`)),
    soft(req(`${API}?r=cicilan`)),
    soft(req(`${API}?r=murid`)),
    soft(req(`${API}?r=pengaturan_adm`)),
    soft(req(`${API}?r=harga_lainnya`)),
  ]);
  const sig = JSON.stringify([bos, sek, spp, tag, cic, mur, cfg, hln]);
  const changed = sig !== KEU_DB.sig;
  KEU_DB.bos = bos || [];
  KEU_DB.sekolah = sek || [];
  KEU_DB.spp = spp || [];
  KEU_DB.tagihan = tag || [];
  KEU_DB.cicilan = cic || [];
  KEU_DB.murid = mur || [];
  KEU_DB.cfg = cfg || null;
  KEU_DB.harga_lainnya = hln || [];
  KEU_DB.sig = sig;
  KEU_DB.stamp = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
  state.bos = { ...(state.bos || { q: "", f: "" }), rows: KEU_DB.bos };
  state.sekolah = {
    ...(state.sekolah || { q: "", f: "" }),
    rows: KEU_DB.sekolah,
  };
  return changed;
}
function keuSyncBar(extra = "") {
  return `<div class="keu-sync">
    <span><i data-feather="refresh-cw"></i> Data keuangan <b>tersinkron otomatis dengan Panel Bendahara</b> &middot; Terakhir sinkron: ${esc(KEU_DB.stamp || "-")}</span>
    <div class="keu-sync-r">${extra}<button type="button" class="btn s b" data-a="keu_sync"><i data-feather="refresh-cw"></i> Muat Ulang</button></div>
  </div>`;
}
function keuMainTabs(active) {
  const items = [
    ["keuangan_ringkasan", "Ringkasan Keuangan", "bar-chart-2", ""],
    ["bos", "Dana BOS", "database", KEU_DB.bos.length],
    ["sekolah", "Keuangan Sekolah", "briefcase", KEU_DB.sekolah.length],
    [
      "keuangan_adm",
      "Administrasi Murid",
      "users",
      KEU_DB.spp.length + KEU_DB.cicilan.length,
    ],
  ];
  return `<div class="keu-tabs-bar" role="tablist">
    ${items.map(([id, lbl, ic, cnt]) => `<a class="keu-tab-pill ${active === id ? "on" : ""}" href="#${id}" role="tab"><i data-feather="${ic}"></i> ${esc(lbl)}${cnt !== "" && cnt > 0 ? `<span class="cnt">${cnt}</span>` : ""}</a>`).join("")}
  </div>`;
}
function keuCombinedRows() {
  const admRows = kAdmTxAll().map((r) => ({
    ...r,
    srcKey: "administrasi",
    srcLabel: r.sumber,
  }));
  return [
    ...KEU_DB.bos.map((r) => ({ ...r, srcKey: "bos", srcLabel: "Dana BOS" })),
    ...KEU_DB.sekolah.map((r) => ({
      ...r,
      srcKey: "sekolah",
      srcLabel: "Keuangan Sekolah",
    })),
    ...admRows,
  ].sort((a, b) =>
    a.tanggal === b.tanggal
      ? String(b.id).localeCompare(String(a.id))
      : a.tanggal < b.tanggal
        ? 1
        : -1,
  );
}
function keuRingkasanView() {
  const nowKey = kToday().slice(0, 7);
  const admAll = kAdmTxAll();
  const sources = [
    { k: "bos", label: "Dana BOS", hash: "bos", rows: KEU_DB.bos },
    {
      k: "sekolah",
      label: "Keuangan Sekolah",
      hash: "sekolah",
      rows: KEU_DB.sekolah,
    },
    {
      k: "administrasi",
      label: "Administrasi Murid (SPP, LKS & Seragam)",
      hash: "keuangan_adm",
      rows: admAll,
    },
  ].map((x) => {
    const i = kSum(x.rows, "Pemasukan"),
      o = kSum(x.rows, "Pengeluaran"),
      bln = x.rows.filter((r) => kYm(r.tanggal) === nowKey);
    return {
      ...x,
      n: x.rows.length,
      i,
      o,
      s: kR2(i - o),
      bi: kSum(bln, "Pemasukan"),
      bo: kSum(bln, "Pengeluaran"),
    };
  });
  const totIn = kR2(sources.reduce((a, x) => a + x.i, 0));
  const totOut = kR2(sources.reduce((a, x) => a + x.o, 0));
  const totSaldo = kR2(totIn - totOut);
  const totBi = kR2(sources.reduce((a, x) => a + x.bi, 0));
  const totBo = kR2(sources.reduce((a, x) => a + x.bo, 0));
  const st = keuState.ringkasan,
    q = st.q.trim().toLowerCase();
  const hist = keuCombinedRows().filter(
    (r) =>
      (!q ||
        String(r.uraian).toLowerCase().includes(q) ||
        String(r.srcLabel).toLowerCase().includes(q) ||
        String(r.jumlah).includes(q)) &&
      (!st.src || r.srcKey === st.src) &&
      (!st.jenis || r.jenis === st.jenis),
  );
  const bulanIni = KEU_BULAN[new Date().getMonth()];
  return `<h1 class="pt">Ringkasan Keuangan <small>Keuangan</small></h1><div class="crumb">Beranda / Keuangan / Ringkasan Keuangan</div>
  ${keuSyncBar(`<a class="btn s" href="../api/rekap_pdf.php?kategori=all" target="_blank"><i data-feather="file-text"></i> Rekap Murid (.pdf)</a>`)}
  ${keuMainTabs("keuangan_ringkasan")}
  <div class="keu-cards">
    <div class="keu-card"><small>Total Saldo Kas Gabungan</small><b>${rp(totSaldo)}</b><div class="sub">BOS + Sekolah + Administrasi Murid</div></div>
    <div class="keu-card b"><small>Total Pemasukan</small><b class="pos">${rp(totIn)}</b><div class="sub">${bulanIni}: ${rp(totBi)}</div></div>
    <div class="keu-card r"><small>Total Pengeluaran</small><b class="neg">${rp(totOut)}</b><div class="sub">${bulanIni}: ${rp(totBo)}</div></div>
    <div class="keu-card y"><small>Total Transaksi Tercatat</small><b>${sources.reduce((a, x) => a + x.n, 0)}</b><div class="sub">Tersinkron dengan Bendahara</div></div>
  </div>
  <div class="box gr"><div class="bh">Ringkasan per Sumber Dana</div><div class="bb"><div class="tw"><table>
    <thead><tr><th>Sumber Dana</th><th class="r">Transaksi</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Saldo</th><th class="r">Masuk ${esc(bulanIni)}</th><th class="r">Keluar ${esc(bulanIni)}</th><th>Aksi</th></tr></thead>
    <tbody>${sources.map((x) => `<tr><td class="b">${esc(x.label)}</td><td class="r">${x.n}</td><td class="r pos">${rp(x.i)}</td><td class="r neg">${rp(x.o)}</td><td class="r"><b>${rp(x.s)}</b></td><td class="r pos">${rp(x.bi)}</td><td class="r neg">${rp(x.bo)}</td><td><a class="btn s b" href="#${x.hash}">Lihat Rincian</a></td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Total Gabungan</td><td class="r">${sources.reduce((a, x) => a + x.n, 0)}</td><td class="r pos">${rp(totIn)}</td><td class="r neg">${rp(totOut)}</td><td class="r">${rp(totSaldo)}</td><td class="r pos">${rp(totBi)}</td><td class="r neg">${rp(totBo)}</td><td></td></tr></tfoot>
  </table></div></div></div>
  <div class="box gr"><div class="bh">Riwayat Transaksi Keuangan Gabungan <small>(${hist.length} transaksi)</small></div><div class="bb">
    <div class="tools">
      <input id="kq" type="search" placeholder="Cari uraian / sumber / nominal..." value="${esc(st.q)}" aria-label="Cari transaksi" />
      <select id="ksrc" aria-label="Filter sumber"><option value="">Semua sumber dana</option><option value="bos" ${st.src === "bos" ? "selected" : ""}>Dana BOS</option><option value="sekolah" ${st.src === "sekolah" ? "selected" : ""}>Keuangan Sekolah</option><option value="administrasi" ${st.src === "administrasi" ? "selected" : ""}>Administrasi Murid</option></select>
      <select id="kjen" aria-label="Filter jenis"><option value="">Semua jenis</option><option value="Pemasukan" ${st.jenis === "Pemasukan" ? "selected" : ""}>Pemasukan</option><option value="Pengeluaran" ${st.jenis === "Pengeluaran" ? "selected" : ""}>Pengeluaran</option></select>
    </div>
    <div class="tw"><table><thead><tr><th>No</th><th>Tanggal</th><th>Sumber Dana</th><th>Uraian</th><th>Jenis</th><th class="r">Jumlah</th></tr></thead>
    <tbody>${
      hist.length
        ? hist
            .slice(0, 100)
            .map(
              (r, i) =>
                `<tr><td>${i + 1}</td><td>${tgl(r.tanggal)}</td><td><span class="tag b">${esc(r.srcLabel)}</span></td><td>${esc(r.uraian)}</td><td><span class="tag ${r.jenis === "Pengeluaran" ? "n" : ""}">${esc(r.jenis)}</span></td><td class="r ${r.jenis === "Pengeluaran" ? "neg" : "pos"}">${r.jenis === "Pengeluaran" ? "-" : "+"} ${rp(r.jumlah)}</td></tr>`,
            )
            .join("")
        : `<tr><td class="em" colspan="6">Belum ada riwayat transaksi yang cocok.</td></tr>`
    }</tbody>
    </table></div>
    ${hist.length > 100 ? `<p class="hint" style="margin-top:8px">Menampilkan 100 transaksi terbaru dari total ${hist.length} transaksi.</p>` : ""}
  </div></div>`;
}
function keuCrudView(key) {
  const c = M[key],
    isSek = key === "sekolah",
    rowsAll = state[key]?.rows || [],
    st = keuState[key];
  const baseRows =
    isSek && st.kategori
      ? rowsAll.filter((r) => kKatSekolah(r) === st.kategori)
      : rowsAll;
  const sm = kSaldoMap(baseRows);
  const nowKey = kToday().slice(0, 7);
  const bulanIni = KEU_BULAN[new Date().getMonth()];
  const blnRows = baseRows.filter((r) => kYm(r.tanggal) === nowKey);
  const totIn = kSum(baseRows, "Pemasukan"),
    totOut = kSum(baseRows, "Pengeluaran"),
    totSaldo = kR2(totIn - totOut);
  const months = [...new Set(baseRows.map((r) => kYm(r.tanggal)))]
    .filter(Boolean)
    .sort()
    .reverse();
  const q = st.q.trim().toLowerCase();
  const rows = [...baseRows]
    .sort((a, b) =>
      a.tanggal === b.tanggal
        ? Number(b.id) - Number(a.id)
        : a.tanggal < b.tanggal
          ? 1
          : -1,
    )
    .filter(
      (r) =>
        (!q ||
          String(r.uraian).toLowerCase().includes(q) ||
          (isSek && kKatSekolah(r).toLowerCase().includes(q)) ||
          String(r.jumlah).includes(q)) &&
        (!st.jenis || r.jenis === st.jenis) &&
        (!st.bulan || kYm(r.tanggal) === st.bulan),
    );
  const fIn = kSum(rows, "Pemasukan"),
    fOut = kSum(rows, "Pengeluaran");
  return `<h1 class="pt">${c.title} <small>${c.group}</small></h1><div class="crumb">Beranda / Keuangan / ${c.title}</div>
  ${keuSyncBar()}
  ${keuMainTabs(key)}
  <div class="keu-cards">
    <div class="keu-card"><small>Saldo Kas ${esc(isSek && st.kategori ? st.kategori : c.title)}</small><b>${rp(totSaldo)}</b><div class="sub">${baseRows.length} transaksi tercatat</div></div>
    <div class="keu-card b"><small>Total Pemasukan</small><b class="pos">${rp(totIn)}</b><div class="sub">${bulanIni}: ${rp(kSum(blnRows, "Pemasukan"))}</div></div>
    <div class="keu-card r"><small>Total Pengeluaran</small><b class="neg">${rp(totOut)}</b><div class="sub">${bulanIni}: ${rp(kSum(blnRows, "Pengeluaran"))}</div></div>
    <div class="keu-card y"><small>Tampilan Filter</small><b>${rows.length} transaksi</b><div class="sub">Selisih: ${rp(kR2(fIn - fOut))}</div></div>
  </div>
  <div class="box gr"><div class="bh">Riwayat Transaksi ${esc(c.title)}</div><div class="bb">
   <div class="tools">
    <button class="btn" data-a="add"><i data-feather="plus"></i> Tambah</button>
    <input id="kq" type="search" placeholder="Cari uraian / jumlah..." value="${esc(st.q)}" aria-label="Cari" />
    ${isSek ? `<select id="kkat" aria-label="Filter kategori"><option value="">Semua kategori</option>${KATEGORI_SEKOLAH.map((k) => `<option value="${esc(k)}" ${st.kategori === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select>` : ""}
    <select id="kjen" aria-label="Filter jenis"><option value="">Semua jenis</option><option value="Pemasukan" ${st.jenis === "Pemasukan" ? "selected" : ""}>Pemasukan</option><option value="Pengeluaran" ${st.jenis === "Pengeluaran" ? "selected" : ""}>Pengeluaran</option></select>
    <select id="kbln" aria-label="Filter bulan"><option value="">Semua bulan</option>${months.map((m) => `<option value="${m}" ${st.bulan === m ? "selected" : ""}>${esc(kYmLabel(m))}</option>`).join("")}</select>
   </div>
   <div class="tw"><table><thead><tr><th>No</th><th>Tanggal</th>${isSek ? "<th>Kategori</th>" : ""}<th>Uraian</th><th>Jenis</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Saldo</th><th>Aksi</th></tr></thead>
   <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${tgl(r.tanggal)}</td>${isSek ? `<td><span class="tag">${esc(kKatSekolah(r))}</span></td>` : ""}<td>${esc(r.uraian)}</td><td><span class="tag ${r.jenis === "Pengeluaran" ? "n" : ""}">${esc(r.jenis)}</span></td><td class="r pos">${r.jenis === "Pemasukan" ? rp(r.jumlah) : "-"}</td><td class="r neg">${r.jenis === "Pengeluaran" ? rp(r.jumlah) : "-"}</td><td class="r"><b>${rp(sm[r.id])}</b></td><td class="act"><button class="btn b s" data-a="edit" data-id="${r.id}">Ubah</button> <button class="btn r s" data-a="del" data-id="${r.id}">Hapus</button></td></tr>`).join("") : `<tr><td class="em" colspan="${isSek ? 9 : 8}">Belum ada data transaksi yang cocok.</td></tr>`}</tbody>
   ${rows.length ? `<tfoot><tr><td colspan="${isSek ? 5 : 4}">Jumlah (${rows.length} transaksi)</td><td class="r pos">${rp(fIn)}</td><td class="r neg">${rp(fOut)}</td><td class="r">${rp(kR2(fIn - fOut))}</td><td></td></tr></tfoot>` : ""}
   </table></div>
  </div></div>`;
}
function keuAdmTagihanRows(kat) {
  const cfg = KEU_DB.cfg || {};
  const actual = KEU_DB.tagihan
    .filter((r) => r.kategori === kat)
    .map((r) => ({ ...r, otomatis: false }));
  const out = [...actual];
  if (kat === "lks" && kNum(cfg.lks_harga) > 0) {
    const lksNama = cfg.lks_nama || "Paket LKS";
    const hasDef = new Set(
      actual
        .filter(
          (r) => r.nama_item === lksNama || !KEU_ITEM_LKS.includes(r.nama_item),
        )
        .map((r) => String(r.murid_id)),
    );
    KEU_DB.murid.forEach((m) => {
      if (hasDef.has(String(m.id))) return;
      out.push({
        id: `auto-lks-${m.id}`,
        murid_id: m.id,
        siswa: m.nama,
        kelas: m.kelas,
        kategori: "lks",
        nama_item: lksNama,
        ukuran: "",
        bagian: "",
        tanggal_ambil: "",
        status_ambil: "Belum dicatat",
        total_tagihan: kNum(cfg.lks_harga),
        total_dibayar: 0,
        sisa_tagihan: kNum(cfg.lks_harga),
        jml_cicilan: 0,
        status_bayar: "Belum Bayar",
        keterangan: "Tagihan otomatis",
        otomatis: true,
      });
    });
  } else if (kat === "lainnya") {
    const autoItems = (KEU_DB.harga_lainnya || []).filter(
      (h) =>
        Number(h.otomatis) === 1 &&
        kNum(h.harga) > 0 &&
        String(h.nama_item || "")
          .trim()
          .toLowerCase() !== "kas kelas",
    );
    if (autoItems.length) {
      const owned = new Set(
        actual.map(
          (r) => `${r.murid_id}|${String(r.nama_item).trim().toLowerCase()}`,
        ),
      );
      KEU_DB.murid.forEach((m) => {
        autoItems.forEach((h) => {
          const key = `${m.id}|${String(h.nama_item).trim().toLowerCase()}`;
          if (owned.has(key)) return;
          out.push({
            id: `auto-lain-${h.id}-${m.id}`,
            murid_id: m.id,
            siswa: m.nama,
            kelas: m.kelas,
            kategori: "lainnya",
            nama_item: h.nama_item,
            ukuran: "",
            bagian: "",
            tanggal_ambil: "",
            status_ambil: "Belum dicatat",
            total_tagihan: kNum(h.harga),
            total_dibayar: 0,
            sisa_tagihan: kNum(h.harga),
            jml_cicilan: 0,
            status_bayar: "Belum Bayar",
            keterangan: "Tagihan otomatis",
            otomatis: true,
          });
        });
      });
    }
  }
  return out;
}
function keuAdmView() {
  const st = keuState.adm,
    tab = st.tab,
    q = st.q.trim().toLowerCase();
  const sppIn = kR2(KEU_DB.spp.reduce((a, r) => a + kNum(r.jumlah), 0));
  const lksIn = kR2(
    KEU_DB.cicilan
      .filter((c) => c.kategori === "lks")
      .reduce((a, r) => a + kNum(r.jumlah), 0),
  );
  const serIn = kR2(
    KEU_DB.cicilan
      .filter((c) => c.kategori === "seragam")
      .reduce((a, r) => a + kNum(r.jumlah), 0),
  );
  const lainIn = kR2(
    KEU_DB.cicilan
      .filter((c) => c.kategori === "lainnya")
      .reduce((a, r) => a + kNum(r.jumlah), 0),
  );
  const totIn = kR2(sppIn + lksIn + serIn + lainIn);
  const lksRowsAll = keuAdmTagihanRows("lks");
  const serRowsAll = keuAdmTagihanRows("seragam");
  const lainRowsAll = keuAdmTagihanRows("lainnya");
  const sisaLks = kR2(lksRowsAll.reduce((a, r) => a + kNum(r.sisa_tagihan), 0));
  const sisaSer = kR2(serRowsAll.reduce((a, r) => a + kNum(r.sisa_tagihan), 0));
  const sisaLain = kR2(
    lainRowsAll.reduce((a, r) => a + kNum(r.sisa_tagihan), 0),
  );

  let bodyHtml = "";
  if (tab === "semua") {
    const rows = kAdmTxAll()
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? String(b.id).localeCompare(String(a.id))
          : a.tanggal < b.tanggal
            ? 1
            : -1,
      )
      .filter(
        (r) =>
          (!q ||
            String(r.uraian).toLowerCase().includes(q) ||
            String(r.siswa).toLowerCase().includes(q)) &&
          (!st.kelas || String(r.kelas) === st.kelas),
      );
    const subTot = kR2(rows.reduce((a, r) => a + kNum(r.jumlah), 0));
    bodyHtml = `<div class="sum"><span>Riwayat ditampilkan: ${rows.length} transaksi</span><span>Total Pemasukan (tampilan): ${rp(subTot)}</span></div>
    <div class="tw"><table><thead><tr><th>No</th><th>Tanggal</th><th>Kategori</th><th>Nama Murid</th><th>Kelas</th><th>Uraian / Periode</th><th>Metode</th><th class="r">Jumlah</th></tr></thead>
    <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${tgl(r.tanggal)}</td><td><span class="tag ${r.sumberKey === "spp" ? "" : r.sumberKey === "lks" ? "b" : "y"}">${esc(r.sumberKey.toUpperCase())}</span></td><td><b>${esc(r.siswa)}</b></td><td>${esc(r.kelas)}</td><td>${esc(r.uraian)}${r.keterangan ? `<span class="sub-meta">${esc(r.keterangan)}</span>` : ""}</td><td>${esc(r.metode)}</td><td class="r pos">${rp(r.jumlah)}</td></tr>`).join("") : `<tr><td class="em" colspan="8">Belum ada riwayat pemasukan administrasi murid.</td></tr>`}</tbody>
    ${rows.length ? `<tfoot><tr><td colspan="7">Total (${rows.length} transaksi)</td><td class="r pos">${rp(subTot)}</td></tr></tfoot>` : ""}</table></div>`;
  } else if (tab === "spp") {
    const rows = [...KEU_DB.spp]
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? Number(b.id) - Number(a.id)
          : a.tanggal < b.tanggal
            ? 1
            : -1,
      )
      .filter(
        (r) =>
          (!q ||
            String(r.siswa).toLowerCase().includes(q) ||
            kPeriode(r).toLowerCase().includes(q) ||
            String(r.keterangan).toLowerCase().includes(q)) &&
          (!st.kelas || String(r.kelas) === st.kelas),
      );
    const subTot = kR2(rows.reduce((a, r) => a + kNum(r.jumlah), 0));
    bodyHtml = `<div class="sum"><span>Transaksi SPP: ${rows.length}</span><span>Total SPP Diterima: ${rp(subTot)}</span></div>
    <div class="tw"><table><thead><tr><th>No</th><th>Tanggal Bayar</th><th>Nama Murid</th><th>Kelas</th><th>Periode SPP</th><th class="r">Jumlah</th><th>Keterangan</th></tr></thead>
    <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${tgl(r.tanggal)}</td><td><b>${esc(r.siswa)}</b></td><td>${esc(r.kelas)}</td><td>${esc(kPeriode(r))}</td><td class="r pos">${rp(r.jumlah)}</td><td>${esc(r.keterangan || "-")}</td></tr>`).join("") : `<tr><td class="em" colspan="7">Belum ada riwayat pembayaran SPP.</td></tr>`}</tbody>
    ${rows.length ? `<tfoot><tr><td colspan="5">Jumlah (${rows.length} pembayaran)</td><td class="r pos">${rp(subTot)}</td><td></td></tr></tfoot>` : ""}</table></div>`;
  } else if (tab === "lks" || tab === "seragam" || tab === "lainnya") {
    const src =
      tab === "lks"
        ? lksRowsAll
        : tab === "seragam"
          ? serRowsAll
          : lainRowsAll;
    const rows = src.filter(
      (r) =>
        (!q ||
          String(r.siswa).toLowerCase().includes(q) ||
          String(r.nama_item).toLowerCase().includes(q)) &&
        (!st.kelas || String(r.kelas) === st.kelas) &&
        (!st.status ||
          (st.status === "belum_lunas"
            ? r.status_bayar !== "Lunas"
            : r.status_bayar === st.status)),
    );
    const tTag = kR2(rows.reduce((a, r) => a + kNum(r.total_tagihan), 0));
    const tByr = kR2(rows.reduce((a, r) => a + kNum(r.total_dibayar), 0));
    const tSis = kR2(rows.reduce((a, r) => a + kNum(r.sisa_tagihan), 0));
    bodyHtml = `<div class="sum"><span>Tagihan: ${rp(tTag)}</span><span>Sudah Dibayar: ${rp(tByr)}</span><span>Sisa: ${rp(tSis)}</span></div>
    <div class="tw"><table><thead><tr><th>No</th><th>Tgl Ambil</th><th>Nama Murid</th><th>Kelas</th><th>Item</th><th class="r">Tagihan</th><th class="r">Dibayar</th><th class="r">Sisa</th><th>Status</th></tr></thead>
    <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${r.otomatis ? "-" : tgl(r.tanggal_ambil)}</td><td><b>${esc(r.siswa)}</b></td><td>${esc(r.kelas)}</td><td>${esc(r.nama_item)}${r.kategori === "seragam" && r.ukuran ? ` <span class="tag b">Ukuran ${esc(r.ukuran)}</span>` : ""}<span class="sub-meta">${esc(r.status_ambil)}${r.keterangan ? " · " + esc(r.keterangan) : ""}</span></td><td class="r">${rp(r.total_tagihan)}</td><td class="r pos">${rp(r.total_dibayar)}</td><td class="r ${kNum(r.sisa_tagihan) > 0 ? "neg" : "pos"}">${rp(r.sisa_tagihan)}</td><td><span class="tag ${r.status_bayar === "Lunas" ? "" : r.status_bayar === "Cicilan" ? "y" : "n"}">${esc(r.status_bayar)}</span></td></tr>`).join("") : `<tr><td class="em" colspan="9">Belum ada data tagihan ${tab.toUpperCase()}.</td></tr>`}</tbody>
    ${rows.length ? `<tfoot><tr><td colspan="5">Total (${rows.length} tagihan)</td><td class="r">${rp(tTag)}</td><td class="r pos">${rp(tByr)}</td><td class="r ${tSis > 0 ? "neg" : "pos"}">${rp(tSis)}</td><td></td></tr></tfoot>` : ""}</table></div>`;
  } else {
    const rows = [...KEU_DB.cicilan]
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? Number(b.id) - Number(a.id)
          : a.tanggal < b.tanggal
            ? 1
            : -1,
      )
      .filter(
        (r) =>
          (!q ||
            String(r.siswa).toLowerCase().includes(q) ||
            String(r.nama_item).toLowerCase().includes(q)) &&
          (!st.kelas || String(r.kelas) === st.kelas),
      );
    const subTot = kR2(rows.reduce((a, r) => a + kNum(r.jumlah), 0));
    bodyHtml = `<div class="sum"><span>Riwayat Cicilan: ${rows.length}</span><span>Total Diterima: ${rp(subTot)}</span></div>
    <div class="tw"><table><thead><tr><th>No</th><th>Tanggal</th><th>Kategori</th><th>Nama Murid</th><th>Kelas</th><th>Item</th><th>Metode</th><th class="r">Nominal</th><th>Keterangan</th></tr></thead>
    <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${tgl(r.tanggal)}</td><td><span class="tag ${r.kategori === "lks" ? "b" : "y"}">${esc(String(r.kategori).toUpperCase())}</span></td><td><b>${esc(r.siswa)}</b></td><td>${esc(r.kelas)}</td><td>${esc(r.nama_item)}${r.ukuran ? ` (${esc(r.ukuran)})` : ""}</td><td>${esc(r.metode)}</td><td class="r pos">${rp(r.jumlah)}</td><td>${esc(r.keterangan || "-")}</td></tr>`).join("") : `<tr><td class="em" colspan="9">Belum ada riwayat pembayaran cicilan LKS/Seragam.</td></tr>`}</tbody>
    ${rows.length ? `<tfoot><tr><td colspan="7">Total (${rows.length} pembayaran)</td><td class="r pos">${rp(subTot)}</td><td></td></tr></tfoot>` : ""}</table></div>`;
  }

  const blmLks = lksRowsAll.filter((r) => r.status_bayar !== "Lunas").length;
  const blmSer = serRowsAll.filter((r) => r.status_bayar !== "Lunas").length;
  const blmLain = lainRowsAll.filter((r) => r.status_bayar !== "Lunas").length;
  return `<h1 class="pt">Administrasi Murid <small>Keuangan</small></h1><div class="crumb">Beranda / Keuangan / Administrasi Murid</div>
  ${keuSyncBar(`<a class="btn s" href="../api/rekap_pdf.php?kategori=all" target="_blank"><i data-feather="file-text"></i> Rekap PDF</a>`)}
  ${keuMainTabs("keuangan_adm")}
  <div class="keu-cards">
    <div class="keu-card"><small>Total Pemasukan Administrasi</small><b>${rp(totIn)}</b><div class="sub">SPP + LKS + Seragam + Lain-lain</div></div>
    <div class="keu-card b"><small>Total SPP Diterima</small><b class="pos">${rp(sppIn)}</b><div class="sub">${KEU_DB.spp.length} transaksi SPP</div></div>
    <div class="keu-card y"><small>Pembayaran Non-SPP</small><b class="pos">${rp(kR2(lksIn + serIn + lainIn))}</b><div class="sub">LKS: ${rp(lksIn)} &middot; Seragam: ${rp(serIn)} &middot; Lain: ${rp(lainIn)}</div></div>
    <div class="keu-card r"><small>Sisa Tagihan Non-SPP</small><b class="${sisaLks + sisaSer + sisaLain > 0 ? "neg" : "pos"}">${rp(kR2(sisaLks + sisaSer + sisaLain))}</b><div class="sub">LKS: ${rp(sisaLks)} &middot; Seragam: ${rp(sisaSer)} &middot; Lain: ${rp(sisaLain)}</div></div>
  </div>
  <div class="box gr"><div class="bh">Ringkasan &amp; Riwayat Transaksi Administrasi Murid</div><div class="bb">
    <div class="keu-tabs" role="tablist">
      <button type="button" class="keu-tab ${tab === "semua" ? "on" : ""}" data-a="keu_tab" data-t="semua" role="tab"><i data-feather="layers"></i> Semua Pemasukan</button>
      <button type="button" class="keu-tab ${tab === "spp" ? "on" : ""}" data-a="keu_tab" data-t="spp" role="tab"><i data-feather="calendar"></i> Pembayaran SPP ${KEU_DB.spp.length ? `<span class="cnt">${KEU_DB.spp.length}</span>` : ""}</button>
      <button type="button" class="keu-tab ${tab === "lks" ? "on" : ""}" data-a="keu_tab" data-t="lks" role="tab"><i data-feather="book-open"></i> Tagihan LKS ${blmLks ? `<span class="cnt">${blmLks}</span>` : ""}</button>
      <button type="button" class="keu-tab ${tab === "seragam" ? "on" : ""}" data-a="keu_tab" data-t="seragam" role="tab"><i data-feather="shopping-bag"></i> Tagihan Seragam ${blmSer ? `<span class="cnt">${blmSer}</span>` : ""}</button>
      <button type="button" class="keu-tab ${tab === "lainnya" ? "on" : ""}" data-a="keu_tab" data-t="lainnya" role="tab"><i data-feather="layers"></i> Tagihan Lain-lain ${blmLain ? `<span class="cnt">${blmLain}</span>` : ""}</button>
      <button type="button" class="keu-tab ${tab === "cicilan" ? "on" : ""}" data-a="keu_tab" data-t="cicilan" role="tab"><i data-feather="credit-card"></i> Riwayat Cicilan ${KEU_DB.cicilan.length ? `<span class="cnt">${KEU_DB.cicilan.length}</span>` : ""}</button>
    </div>
    <div class="tools">
      <input id="kq" type="search" placeholder="Cari nama murid / item..." value="${esc(st.q)}" aria-label="Cari" />
      <select id="kcls" aria-label="Filter kelas"><option value="">Semua kelas</option>${KELAS.map((k) => `<option value="${k}" ${st.kelas === k ? "selected" : ""}>Kelas ${k}</option>`).join("")}</select>
      ${tab === "lks" || tab === "seragam" || tab === "lainnya" ? `<select id="kst" aria-label="Filter status"><option value="">Semua status</option><option value="belum_lunas" ${st.status === "belum_lunas" ? "selected" : ""}>Belum Lunas</option><option value="Belum Bayar" ${st.status === "Belum Bayar" ? "selected" : ""}>Belum Bayar</option><option value="Cicilan" ${st.status === "Cicilan" ? "selected" : ""}>Cicilan</option><option value="Lunas" ${st.status === "Lunas" ? "selected" : ""}>Lunas</option></select>` : ""}
    </div>
    ${bodyHtml}
  </div></div>`;
}
function renderKeuPage(r) {
  $("#view").innerHTML =
    r === "keuangan_ringkasan"
      ? keuRingkasanView()
      : r === "keuangan_adm"
        ? keuAdmView()
        : keuCrudView(r);
  icons();
}

/* ---------- Halaman CRUD ---------- */
const state = {};
function crud(key) {
  const c = M[key];
  const s = state[key];
  const rows = s.rows.filter(
    (r) =>
      (!s.q || JSON.stringify(r).toLowerCase().includes(s.q.toLowerCase())) &&
      (!s.f || String(r.kelas || "") === s.f) &&
      (!s.j || expandJab(r.jabatan).includes(s.j)),
  );
  const cell = (r, k) => {
    const v = r[k];
    if (k === "status")
      return `<span class="tag ${v === STATUS[1] ? "n" : ""}">${esc(v)}</span>`;
    if (k === "jenis")
      return `<span class="tag ${v === "Pengeluaran" ? "n" : ""}">${esc(v)}</span>`;
    if (k === "jabatan") {
      const list = parseJab(v);
      return list.length
        ? `<div class="tags">${list.map((j) => `<span class="tag ${j === "Bendahara" || BENDAHARA_JABATAN.includes(j) ? "y" : j === "Guru Kelas" ? "" : "b"}">${esc(j)}</span>`).join("")}</div>`
        : "-";
    }
    if (k === "has_pass")
      return +v ? "••••••••" : '<span style="color:#999">Belum diatur</span>';
    if (k === "kelas" && (v === null || v === "")) return "-";
    if (k === "jumlah") return rp(v);
    if (k === "tanggal") return tgl(v);
    if (k === "file_name")
      return v ? `<span style="color:#3c8dbc">${esc(v)}</span>` : "-";
    return esc(v);
  };
  let sum = "";
  if (c.money) {
    const m = s.rows
      .filter((r) => r.jenis === "Pemasukan")
      .reduce((a, r) => a + +r.jumlah, 0);
    const k = s.rows
      .filter((r) => r.jenis === "Pengeluaran")
      .reduce((a, r) => a + +r.jumlah, 0);
    sum = `<div class="sum"><span>Pemasukan: ${rp(m)}</span><span>Pengeluaran: ${rp(k)}</span><span>Saldo: ${rp(m - k)}</span></div>`;
  }
  const hasKelas = c.fields.some((f) => f.k === "kelas");
  const jabOpts =
    key === "guru" ? JABATAN : key === "bendahara" ? BENDAHARA_JABATAN : null;
  return `<h1 class="pt">${c.title} <small>${c.group}</small></h1><div class="crumb">Beranda / ${c.group} / ${c.title}</div>
  <div class="box gr"><div class="bb">
   <div class="tools">
    <button class="btn" data-a="add"><i data-feather="plus"></i> Tambah</button>
    <input id="q" type="search" placeholder="Cari data..." value="${esc(s.q)}" aria-label="Cari" />
    ${jabOpts ? `<select id="fjab" aria-label="Filter jabatan"><option value="">Semua ${key === "bendahara" ? "tugas" : "jabatan"}</option>${jabOpts.map((j) => `<option ${s.j === j ? "selected" : ""} value="${esc(j)}">${esc(j)}</option>`).join("")}</select>` : ""}
    ${hasKelas ? `<select id="fk" aria-label="Filter kelas"><option value="">Semua kelas</option>${KELAS.map((k) => `<option ${s.f === k ? "selected" : ""} value="${k}">Kelas ${k}</option>`).join("")}</select>` : ""}
    ${key === "guru" ? `<a class="btn" href="../api/administrasi_guru_pdf.php?guru_id=all" target="_blank"><i data-feather="download"></i> PDF Administrasi Guru</a>` : ""}
    ${c.page ? `<a class="btn y" href="../${c.page}" target="_blank"><i data-feather="external-link"></i> Lihat halaman</a>` : ""}
   </div>${sum}
   <div class="tw"><table><thead><tr><th>No</th>${c.cols.map(([, l]) => `<th>${esc(l)}</th>`).join("")}<th>Aksi</th></tr></thead>
   <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td>${c.cols.map(([k]) => `<td>${cell(r, k)}</td>`).join("")}<td class="act">${r.file_name ? `<button class="btn s" data-a="dl" data-id="${r.id}">Unduh</button> ` : ""}${key === "guru" ? `<a class="btn s" href="../api/administrasi_guru_pdf.php?guru_id=${r.id}" target="_blank">PDF Adm.</a> ` : ""}<button class="btn b s" data-a="edit" data-id="${r.id}">Ubah</button> ${c.reset ? `<button class="btn y s" data-a="reset" data-id="${r.id}">Reset sandi</button> ` : ""}<button class="btn r s" data-a="del" data-id="${r.id}">Hapus</button></td></tr>`).join("") : `<tr><td class="em" colspan="${c.cols.length + 2}">Belum ada data. Klik Tambah untuk mengisi.</td></tr>`}</tbody></table></div>
  </div></div>`;
}

/* ---------- Modal ---------- */
let cur = null;
async function openForm(key, id) {
  const c = M[key];
  const r = id
    ? state[key].rows.find((x) => String(x.id) === String(id)) || {}
    : {};
  cur = { key, id };
  let gl = [];
  if (c.fields.some((f) => f.t === "guru")) {
    try {
      gl = await req(`${API}?r=guru`);
    } catch (e) {
      return toast(e.message);
    }
  }
  const inp = (f) => {
    const v = esc(r[f.k] ?? "");
    const rq = f.opt ? "" : "required";
    switch (f.t) {
      case "textarea":
        return `<textarea name="${f.k}" id="f_${f.k}" ${rq}>${v}</textarea>`;
      case "checks": {
        const picked = new Set(
          r[f.k] !== undefined && r[f.k] !== null
            ? expandJab(r[f.k])
            : key === "guru" && f.k === "jabatan" && !id
              ? ["Guru Kelas"]
              : [],
        );
        return `<input type="hidden" name="${f.k}[]" value="" /><div class="chk-grid" id="f_${f.k}">${f.o
          .map(
            (o) =>
              `<label class="chk-it"><input type="checkbox" name="${f.k}[]" value="${esc(o)}" ${picked.has(o) ? "checked" : ""} /><span>${esc(o)}</span></label>`,
          )
          .join("")}</div>`;
      }
      case "select": {
        const curVal =
          r[f.k] !== undefined && r[f.k] !== null
            ? String(r[f.k])
            : key === "guru" && f.k === "jabatan" && !id
              ? "Guru Kelas"
              : key === "sekolah" && f.k === "kategori" && !id
                ? keuState.sekolah.kategori || KATEGORI_SEKOLAH[0]
                : "";
        return `<select name="${f.k}" id="f_${f.k}">${f.opt ? '<option value="">-- Tidak ada --</option>' : ""}${f.o.map((o) => `<option ${curVal === o ? "selected" : ""}>${o}</option>`).join("")}</select>`;
      }
      case "guru":
        return gl.length
          ? `<select name="guru_id" id="f_guru_id" required>${gl.map((g) => `<option value="${g.id}" ${String(r.guru_id) === String(g.id) ? "selected" : ""}>${esc(g.nama)}</option>`).join("")}</select>`
          : `<p class="hint">Belum ada data guru. Tambahkan dulu di menu SDM › Data Guru.</p>`;
      case "password":
        return `<input name="password" id="f_password" type="password" autocomplete="new-password" minlength="6" ${id ? 'placeholder="Kosongkan jika tidak diubah"' : "required"} />`;
      case "file":
        return `<input type="file" name="berkas" id="f_berkas" />${r.file_name ? `<small>Berkas saat ini: ${esc(r.file_name)}. Pilih berkas baru untuk menggantinya.</small>` : ""}`;
      case "img":
        return `<input name="gambar" id="f_gambar" value="${v}" placeholder="mis. assets/img/hero1.jpg, atau unggah berkas di bawah" />
          <input type="file" name="gambar_file" accept="image/*" style="margin-top:6px" />
          <small>Maks. 3 MB (JPG/PNG/WEBP/GIF). Berkas yang diunggah menggantikan path di atas.</small>`;
      default:
        return `<input name="${f.k}" id="f_${f.k}" type="${f.t}" value="${v}" ${f.t === "number" ? 'min="0" step="any"' : ""} ${rq} />`;
    }
  };
  $("#mt").textContent = (id ? "Ubah " : "Tambah ") + c.title;
  $("#form").innerHTML =
    c.fields
      .map(
        (f) =>
          `<div class="fg"><label for="f_${f.k}">${f.l}</label>${inp(f)}</div>`,
      )
      .join("") +
    `<div class="ft"><button type="button" class="btn r" data-a="cancel">Batal</button><button class="btn">Simpan</button></div>`;
  $("#ov").classList.add("show");
  if (key === "guru") {
    const kf = $("#f_kelas");
    const jbs = [...document.querySelectorAll('#form input[name="jabatan[]"]')];
    if (kf && jbs.length) {
      const syncKelasReq = () => {
        kf.required = jbs.some((cb) => cb.value === "Guru Kelas" && cb.checked);
      };
      syncKelasReq();
      jbs.forEach((cb) => cb.addEventListener("change", syncKelasReq));
    }
  }
  const first = $("#form input, #form textarea, #form select");
  if (first) first.focus();
}
const closeForm = () => $("#ov").classList.remove("show");

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { key, id } = cur;
  if (
    (key === "guru" || key === "bendahara") &&
    !document.querySelector('#form input[name="jabatan[]"]:checked')
  ) {
    return toast(
      key === "bendahara"
        ? "Pilih minimal satu tugas Bendahara."
        : "Pilih minimal satu jabatan.",
    );
  }
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  try {
    await req(`${API}?r=${key}${id ? `&id=${id}` : ""}`, {
      method: "POST",
      form: new FormData(e.target),
    });
    closeForm();
    toast("Data tersimpan");
    route();
  } catch (err) {
    toast(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
});

/* ---------- Profil ---------- */
function profil() {
  const p = ME;
  return `<h1 class="pt">Edit Profil <small>Akun administrator</small></h1><div class="crumb">Beranda / Edit Profil</div>
  <div class="box gr" style="max-width:560px"><div class="bb"><form id="pf">
   <div class="fg"><label for="pn">Nama lengkap</label><input id="pn" value="${esc(p.nama)}" required /></div>
   <div class="fg"><label for="pu">Username (untuk login)</label><input id="pu" value="${esc(p.username)}" required autocomplete="username" /></div>
   <div class="fg"><label for="pe">Email</label><input id="pe" type="email" value="${esc(p.email)}" /></div>
   <div class="fg"><label for="ph">No. HP / WhatsApp</label><input id="ph" value="${esc(p.hp)}" /></div>
   <div class="fg"><label for="pp">Kata sandi baru</label><input id="pp" type="password" minlength="6" autocomplete="new-password" placeholder="Kosongkan jika tidak diganti" /></div>
   <div class="ft"><button class="btn">Simpan perubahan</button></div></form></div></div>`;
}
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "pf") return;
  e.preventDefault();
  try {
    const u = await req(`${AUTH}?action=profile`, {
      method: "POST",
      data: {
        nama: $("#pn").value,
        username: $("#pu").value,
        email: $("#pe").value,
        hp: $("#ph").value,
        password: $("#pp").value,
      },
    });
    ME = { ...ME, ...u };
    $("#pp").value = "";
    header();
    toast("Profil diperbarui");
  } catch (err) {
    toast(err.message);
  }
});

/* ---------- Router ---------- */
async function route() {
  const r = location.hash.slice(1) || "dashboard";
  const v = $("#view");
  v.innerHTML = '<p class="hint" style="padding:20px">Memuat data...</p>';
  try {
    if (r === "profil") v.innerHTML = profil();
    else if (KEU_ROUTES.has(r)) {
      await loadKeuangan();
      renderKeuPage(r);
    } else if (M[r]) {
      const s = (state[r] ||= { q: "", f: "", j: "" });
      s.rows = await req(`${API}?r=${r}`);
      v.innerHTML = crud(r);
    } else v.innerHTML = await dashboard();
  } catch (e) {
    v.innerHTML = `<div class="box"><div class="bb em">${esc(e.message)}</div></div>`;
  }
  markActive(KEU_ROUTES.has(r) || M[r] || r === "profil" ? r : "dashboard");
  $("#side").classList.remove("open");
  icons();
  window.scrollTo(0, 0);
}
function header() {
  $("#uname").textContent = ME.nama;
  $("#avatar").textContent = (ME.nama[0] || "A").toUpperCase();
}

/* ---------- Event ---------- */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const key = location.hash.slice(1);
  const a = b.dataset.a;
  try {
    if (a === "add") await openForm(key);
    else if (a === "edit") await openForm(key, b.dataset.id);
    else if (a === "keu_sync") {
      await loadKeuangan();
      renderKeuPage(key);
      toast("Data keuangan disinkronkan dengan database");
    } else if (a === "keu_tab") {
      keuState.adm.tab = b.dataset.t;
      renderKeuPage("keuangan_adm");
    } else if (a === "cancel") closeForm();
    else if (a === "dl")
      location.href = `${API}?r=${key}&download=${b.dataset.id}`;
    else if (a === "reset") {
      const row = state[key].rows.find((x) => String(x.id) === b.dataset.id);
      if (!confirm("Reset kata sandi " + (row ? row.nama : "") + "?")) return;
      const d = await req(`${API}?r=${key}&id=${b.dataset.id}&action=reset`, {
        method: "POST",
      });
      route();
      prompt(
        "Kata sandi baru (salin dan berikan ke yang bersangkutan, tidak akan ditampilkan lagi):",
        d.password,
      );
    } else if (a === "del") {
      if (!confirm("Hapus data ini?")) return;
      await req(`${API}?r=${key}&id=${b.dataset.id}`, { method: "DELETE" });
      toast("Data dihapus");
      route();
    }
  } catch (err) {
    toast(err.message);
  }
});
document.addEventListener("input", (e) => {
  const key = location.hash.slice(1);
  if (e.target.id === "kq" && KEU_ROUTES.has(key)) {
    const st =
      key === "keuangan_ringkasan"
        ? keuState.ringkasan
        : key === "keuangan_adm"
          ? keuState.adm
          : keuState[key];
    if (!st) return;
    st.q = e.target.value;
    const pos = e.target.selectionStart;
    renderKeuPage(key);
    const kq = $("#kq");
    if (kq) {
      kq.focus();
      kq.setSelectionRange(pos, pos);
    }
    return;
  }
  if (e.target.id === "q" && state[key]) {
    state[key].q = e.target.value;
    const pos = e.target.selectionStart;
    $("#view").innerHTML = crud(key);
    icons();
    const q = $("#q");
    q.focus();
    q.setSelectionRange(pos, pos);
  }
});
document.addEventListener("change", (e) => {
  const key = location.hash.slice(1),
    id = e.target.id;
  if (KEU_ROUTES.has(key)) {
    if (key === "keuangan_ringkasan" && (id === "ksrc" || id === "kjen")) {
      keuState.ringkasan[id === "ksrc" ? "src" : "jenis"] = e.target.value;
      renderKeuPage(key);
    } else if (
      (key === "bos" || key === "sekolah") &&
      (id === "kjen" || id === "kbln" || id === "kkat")
    ) {
      keuState[key][id === "kjen" ? "jenis" : id === "kkat" ? "kategori" : "bulan"] =
        e.target.value;
      renderKeuPage(key);
    } else if (key === "keuangan_adm" && (id === "kcls" || id === "kst")) {
      keuState.adm[id === "kcls" ? "kelas" : "status"] = e.target.value;
      renderKeuPage(key);
    }
    return;
  }
  if (id === "fk" && state[key]) {
    state[key].f = e.target.value;
    $("#view").innerHTML = crud(key);
    icons();
  } else if (id === "fjab" && state[key]) {
    state[key].j = e.target.value;
    $("#view").innerHTML = crud(key);
    icons();
  }
});
$("#ov").addEventListener("click", (e) => {
  if (e.target.id === "ov") closeForm();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeForm();
});
$("#toggle").addEventListener("click", () =>
  $("#side").classList.toggle("open"),
);
$("#logout").addEventListener("click", async () => {
  if (!confirm("Keluar dari panel admin?")) return;
  try {
    await req(`${AUTH}?action=logout`, { method: "POST" });
  } catch (e) {}
  location.href = LOGIN_URL;
});
window.addEventListener("hashchange", route);

/* ---------- Sinkron otomatis halaman Keuangan dengan Panel Bendahara ---------- */
async function autoSyncKeu() {
  const r = location.hash.slice(1) || "dashboard";
  if (
    document.hidden ||
    !KEU_ROUTES.has(r) ||
    $("#ov").classList.contains("show")
  )
    return;
  const ae = document.activeElement;
  if (
    ae &&
    /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) &&
    $("#view").contains(ae)
  )
    return;
  try {
    if (await loadKeuangan()) renderKeuPage(r);
  } catch (e) {}
}
setInterval(autoSyncKeu, 30000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) autoSyncKeu();
});
window.addEventListener("focus", autoSyncKeu);

/* ---------- Mulai: cek sesi ke server ---------- */
(async () => {
  try {
    ME = await req(`${AUTH}?action=me`);
  } catch (e) {
    return toast(e.message); // 401 otomatis diarahkan ke halaman login
  }
  if (ME.role !== "admin") return location.replace(LOGIN_URL);
  CSRF = ME.csrf;
  buildMenu();
  header();
  route();
})();
