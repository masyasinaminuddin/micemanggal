/* =========================================
   PANEL GURU MI CEMANGGAL
   Data disimpan di database MySQL lewat ../api/index.php
   Guru hanya dapat melihat dan mengubah data miliknya sendiri
   (dijaga di server, bukan hanya di tampilan).
   ========================================= */
const LOGIN_URL = "../auth/login.html";
const API = "../api/index.php";
const AUTH = "../api/auth.php";
let CSRF = "";
let ME = null;

const KELAS = ["1", "2", "3", "4", "5", "6"];
const STATUS = ["Sudah dikumpulkan", "Belum dikumpulkan"];
const JENIS = [
  "Latihan Harian",
  "Asesmen Formatif",
  "Asesmen Sumatif",
  "PTS",
  "PAS",
];
const MAPEL = [
  "IPAS",
  "Bahasa Indonesia",
  "Bahasa Jawa",
  "Bahasa Inggris",
  "Bahasa Arab",
  "SKI",
  "Akidah Akhlak",
  "Al-Qur'an Hadits",
  "PJOK",
  "Fikih",
  "Ke-NU-an",
  "Pendidikan Pancasila",
  "Seni",
  "Matematika",
];
const MAX_BERKAS = 10 * 1024 * 1024; // batas sama dengan server (10 MB)
const MAX_GAMBAR = 3 * 1024 * 1024; // batas sama dengan server (3 MB)
const DOCS = ["prota", "promes", "modul", "lkpd"];
const KONTEN_KEYS = new Set(["berita", "galeri"]);
const KATEGORI_GALERI = ["madrasah", "ekstra", "lomba"];

const F = (k, l, t = "text", o, opt = false, placeholder = "") => ({
  k,
  l,
  t,
  o,
  opt,
  placeholder,
});
const doc = (title) => ({
  title,
  doc: true,
  fields: [
    F("judul", "Judul dokumen"),
    F("kelas", "Kelas", "select", KELAS),
    F("mapel", "Mata pelajaran", "text", undefined, true),
    F("tanggal", "Tanggal", "date"),
    F("status", "Status", "select", STATUS),
  ],
  cols: [
    ["judul", "Judul"],
    ["kelas", "Kelas"],
    ["mapel", "Mapel"],
    ["tanggal", "Tanggal"],
    ["status", "Status"],
    ["file_name", "Berkas"],
  ],
  allow: ["judul", "kelas", "mapel", "tanggal", "status"],
});
const M = {
  prota: doc("Program Tahunan"),
  promes: doc("Program Semester"),
  modul: doc("Modul Ajar"),
  lkpd: doc("LKPD"),
  nilai: {
    title: "Penilaian",
    fields: [
      F("murid_id", "Murid", "murid"),
      F("mapel", "Mata pelajaran", "select", MAPEL, false, "-- Pilih Mata Pelajaran --"),
      F("jenis", "Jenis penilaian", "select", JENIS),
      F("nilai", "Nilai (0-100)", "number"),
      F("tanggal", "Tanggal", "date"),
    ],
    cols: [
      ["siswa", "Nama murid"],
      ["kelas", "Kelas"],
      ["mapel", "Mapel"],
      ["jenis", "Jenis"],
      ["nilai", "Nilai"],
      ["tanggal", "Tanggal"],
    ],
    allow: ["murid_id", "mapel", "jenis", "nilai", "tanggal"],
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
      F("kategori", "Kategori", "select", KATEGORI_GALERI),
      F("gambar", "Gambar", "img", undefined, true),
    ],
    cols: [
      ["judul", "Judul"],
      ["badge", "Label"],
      ["kategori", "Kategori"],
      ["gambar", "Gambar"],
    ],
  },
};
const LABEL = {
  prota: "Program Tahunan",
  promes: "Program Semester",
  modul: "Modul Ajar",
  lkpd: "LKPD",
  nilai: "Penilaian",
  berita: "Berita",
  galeri: "Galeri",
  operator_adm: "Administrasi Guru",
};
const MENU = [
  ["dashboard", "Dashboard", "home"],
  ["prota", "Program Tahunan", "calendar"],
  ["promes", "Program Semester", "calendar"],
  ["modul", "Modul Ajar", "book-open"],
  ["lkpd", "LKPD", "file-text"],
  ["nilai", "Penilaian", "award"],
  ["profil", "Edit Profil", "edit"],
];

/* ---------- Helper ---------- */
const $ = (s) => document.querySelector(s);
const esc = (t) => {
  const d = document.createElement("div");
  d.textContent = t ?? "";
  return d.innerHTML;
};
const tgl = (s) =>
  s
    ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const fmt = (n) =>
  Number(n).toLocaleString("id-ID", { maximumFractionDigits: 1 });
const rp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const BULAN_ID = [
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
const ymLabel = (ym) => {
  const [y, m] = String(ym || "").split("-");
  return (BULAN_ID[+m - 1] || m || "") + (y ? " " + y : "");
};
const avg = (a) =>
  a.length ? a.reduce((x, r) => x + +r.nilai, 0) / a.length : null;
const icons = () => window.feather && feather.replace();
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2800);
}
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
const unduh = (href, name) => {
  const a = Object.assign(document.createElement("a"), {
    href,
    download: name,
  });
  a.click();
};
const getMurid = () =>
  req(`${API}?r=murid${ME && ME.kelas ? "&kelas_saya=1" : ""}`); // data murid dikelola admin (SDM > Murid)

const parseJab = (s) =>
  String(s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const isKepsek = () =>
  !!(ME && (ME.is_kepsek || parseJab(ME.jabatan).includes("Kepala Sekolah")));
const isOperator = () =>
  !!(ME && (ME.is_operator || parseJab(ME.jabatan).includes("Operator")));
const isAdminKonten = () =>
  !!(
    ME &&
    (ME.is_admin_konten ||
      ME.role === "admin" ||
      parseJab(ME.jabatan).includes("Admin"))
  );

/* ---------- Sidebar ---------- */
const buildMenu = () => {
  const opMenu = isOperator()
    ? `<li><a class="it" href="#operator_adm" data-r="operator_adm"><i data-feather="folder"></i>Administrasi Guru</a></li>`
    : "";
  const kontenMenu = isAdminKonten()
    ? `<li class="tv" data-g="Konten Website"><button class="it" type="button"><i data-feather="edit-3"></i>Konten Website<i class="ar" data-feather="chevron-left"></i></button>
       <ul class="sub">
         <li><a class="it" href="#berita" data-r="berita">Berita</a></li>
         <li><a class="it" href="#galeri" data-r="galeri">Galeri</a></li>
       </ul></li>`
    : "";
  const extra = (ME.akses || []).includes("bendahara")
    ? `<li><a class="it" href="bendahara.html"><i data-feather="credit-card"></i>Panel Bendahara</a></li>`
    : "";
  $("#menu").innerHTML =
    MENU.map(
      ([id, t, i]) =>
        `<li><a class="it" href="#${id}" data-r="${id}"><i data-feather="${i}"></i>${t}</a></li>`,
    ).join("") +
    opMenu +
    kontenMenu +
    extra;
  document
    .querySelectorAll("#menu .tv > .it")
    .forEach((b) =>
      b.addEventListener("click", () =>
        b.parentElement.classList.toggle("open"),
      ),
    );
};
const markActive = (r) => {
  document
    .querySelectorAll("[data-r]")
    .forEach((a) => a.classList.toggle("on", a.dataset.r === r));
  document.querySelectorAll("#menu .tv").forEach((t) => {
    if (t.querySelector(".on")) t.classList.add("open");
  });
};

/* ---------- Dashboard ---------- */
function renderKeuSummary(keu) {
  if (!keu) return "";
  if (keu._err) {
    return `<div class="box gr keu-sec"><div class="bh">Ringkasan Keuangan Divisi Bendahara</div><div class="bb em">${esc(keu._err)}</div></div>`;
  }
  const bln = ymLabel(keu.bulan);
  const divs = Array.isArray(keu.divisi) ? keu.divisi : [];
  const sppDiv = divs.find((d) => d.key === "spp");
  const piutang = sppDiv && sppDiv.rincian ? Number(sppDiv.rincian.piutang || 0) : 0;
  return `<section class="keu-sec" aria-label="Ringkasan Keuangan Divisi Bendahara">
   <div class="keu-ro">
    <span><i data-feather="eye"></i> <b>Ringkasan Keuangan Per Divisi Bendahara</b> &middot; Mode Hanya Baca (Kepala Sekolah)</span>
    <button type="button" class="btn s b" data-a="reload_dash"><i data-feather="refresh-cw"></i> Muat Ulang</button>
   </div>
   <div class="keu-cards">
    <div class="keu-card"><small>Total Saldo Kas Gabungan</small><b>${rp(keu.total_saldo)}</b><div class="sub">${keu.total_tx} transaksi di 3 divisi</div></div>
    <div class="keu-card b"><small>Total Pemasukan</small><b class="pos">${rp(keu.total_masuk)}</b><div class="sub">${esc(bln)}: ${rp(keu.bulan_masuk)}</div></div>
    <div class="keu-card r"><small>Total Pengeluaran</small><b class="neg">${rp(keu.total_keluar)}</b><div class="sub">${esc(bln)}: ${rp(keu.bulan_keluar)}</div></div>
    <div class="keu-card y"><small>Sisa Tagihan Administrasi</small><b class="${piutang > 0 ? "neg" : "pos"}">${rp(piutang)}</b><div class="sub">LKS, Seragam &amp; Lain-lain (Bendahara SPP)</div></div>
   </div>
   <div class="keu-divs">
    ${divs
      .map(
        (d) => `<div class="keu-div ${esc(d.key)}">
      <div class="keu-div-h"><b>${esc(d.divisi)}</b><small>${esc(d.sumber)}</small></div>
      <div class="keu-kv"><span>Pemasukan</span><b class="pos">${rp(d.pemasukan)}</b></div>
      <div class="keu-kv"><span>Pengeluaran</span><b class="neg">${rp(d.pengeluaran)}</b></div>
      <div class="keu-kv tot"><span>Saldo Divisi</span><b>${rp(d.saldo)}</b></div>
      <div class="keu-div-meta">${esc(bln)}: masuk ${rp(d.bulan_masuk)} &middot; keluar ${rp(d.bulan_keluar)} (${d.transaksi} transaksi)${
        d.rincian
          ? `<br>SPP: ${rp(d.rincian.spp_masuk)} &middot; LKS: ${rp(d.rincian.lks_masuk)} &middot; Seragam: ${rp(d.rincian.seragam_masuk)} &middot; Lain-lain: ${rp(d.rincian.lainnya_masuk || 0)}`
          : ""
      }</div>
    </div>`,
      )
      .join("")}
   </div>
   <div class="box gr"><div class="bh">Rekap Keuangan Tiap Divisi Bendahara <small>(Hanya Baca &middot; Bulan ${esc(bln)})</small></div><div class="bb"><div class="tw"><table>
    <thead><tr><th>Divisi Bendahara</th><th>Sumber Dana</th><th class="r">Transaksi</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Saldo</th><th class="r">Masuk ${esc(bln)}</th><th class="r">Keluar ${esc(bln)}</th></tr></thead>
    <tbody>${divs
      .map(
        (d) => `<tr><td><span class="tag ${d.key === "sekolah" ? "y" : d.key === "spp" ? "b" : ""}">${esc(d.divisi)}</span></td><td>${esc(d.sumber)}</td><td class="r">${d.transaksi}</td><td class="r pos">${rp(d.pemasukan)}</td><td class="r neg">${rp(d.pengeluaran)}</td><td class="r"><b>${rp(d.saldo)}</b></td><td class="r pos">${rp(d.bulan_masuk)}</td><td class="r neg">${rp(d.bulan_keluar)}</td></tr>`,
      )
      .join("")}</tbody>
    <tfoot><tr><td colspan="2">Total Gabungan</td><td class="r">${keu.total_tx}</td><td class="r pos">${rp(keu.total_masuk)}</td><td class="r neg">${rp(keu.total_keluar)}</td><td class="r">${rp(keu.total_saldo)}</td><td class="r pos">${rp(keu.bulan_masuk)}</td><td class="r neg">${rp(keu.bulan_keluar)}</td></tr></tfoot>
   </table></div></div></div>
  </section>`;
}
async function dashboard() {
  const kepsek = isKepsek();
  const [lists, keu] = await Promise.all([
    Promise.all([...DOCS, "nilai"].map((k) => req(`${API}?r=${k}`))),
    kepsek
      ? req(`${API}?r=ringkasan_keuangan`).catch((e) => ({ _err: e.message }))
      : Promise.resolve(null),
  ]);
  const L = Object.fromEntries([...DOCS, "nilai"].map((k, i) => [k, lists[i]]));
  const stat = (c, i, l, v) =>
    `<div class="stat"><div class="ic ${c}"><i data-feather="${i}"></i></div><div class="tx">${l}<b>${v}</b></div></div>`;
  const per = JENIS.map((j) => avg(L.nilai.filter((r) => r.jenis === j)));
  const belum = DOCS.reduce(
    (a, k) => a + L[k].filter((r) => r.status === STATUS[1]).length,
    0,
  );
  const apps = [
    ["prota", "calendar"],
    ["promes", "calendar"],
    ["modul", "book-open"],
    ["lkpd", "file-text"],
    ["nilai", "award"],
    ...(isOperator() ? [["operator_adm", "folder"]] : []),
    ...(isAdminKonten()
      ? [
          ["berita", "monitor"],
          ["galeri", "image"],
        ]
      : []),
    ["profil", "settings"],
  ];
  return `<h1 class="pt">Dashboard <small>${kepsek ? "Kepala Sekolah" : "Control panel"}</small></h1><div class="crumb">Beranda / Dashboard</div>
  <div class="stats">${stat("c1", "calendar", "Program Tahunan", L.prota.length)}${stat("c2", "book-open", "Modul Ajar", L.modul.length)}${stat("c3", "file-text", "LKPD", L.lkpd.length)}${stat("c4", "award", "Data Nilai", L.nilai.length)}</div>
  ${renderKeuSummary(keu)}
  <div class="row">
   <div class="box"><div class="bh">Menu Cepat</div><div class="bb"><p>Pilih menu di sebelah kiri atau klik ikon di bawah ini untuk mengelola dokumen dan penilaian Anda.${belum ? ` Ada <b>${belum}</b> dokumen yang belum dikumpulkan.` : ""}</p>
    <div class="apps">${apps.map(([k, i]) => `<a class="app" href="#${k}"><i data-feather="${i}"></i>${k === "profil" ? "Profil" : LABEL[k]}</a>`).join("")}</div></div></div>
   <div class="box gr"><div class="bh">Rata-rata Nilai</div><div class="bb">
    <div class="chart">${per.map((v) => `<div style="height:${v ?? 0}%" title="${v === null ? "Belum ada" : fmt(v)}">${v === null ? "" : fmt(v)}</div>`).join("")}</div>
    <div class="legend">${JENIS.map((j) => `<span>${j}</span>`).join("")}</div></div></div>
  </div>`;
}

/* ---------- Halaman Operator: Administrasi Setiap Guru (Unduh PDF) ---------- */
const opState = { q: "", kelas: "", status: "", rows: [] };
function filterOpGurus() {
  const q = opState.q.trim().toLowerCase();
  return opState.rows.filter((g) => {
    if (
      q &&
      !String(g.nama || "").toLowerCase().includes(q) &&
      !String(g.username || "").toLowerCase().includes(q) &&
      !String(g.jabatan || "").toLowerCase().includes(q)
    )
      return false;
    if (opState.kelas && String(g.kelas || "") !== opState.kelas) return false;
    if (opState.status === "belum" && !(g.ringkasan && g.ringkasan.belum > 0))
      return false;
    if (
      opState.status === "sudah" &&
      !(g.ringkasan && g.ringkasan.total > 0 && g.ringkasan.belum === 0)
    )
      return false;
    return true;
  });
}
function opPdfUrl(guruId = "all") {
  const p = new URLSearchParams({ guru_id: String(guruId) });
  if (opState.kelas) p.set("kelas", opState.kelas);
  return `../api/administrasi_guru_pdf.php?${p.toString()}`;
}
function operatorAdmPage() {
  const rows = filterOpGurus();
  const totGuru = opState.rows.length;
  const totDoc = opState.rows.reduce((a, g) => a + (g.ringkasan?.total || 0), 0);
  const totSudah = opState.rows.reduce(
    (a, g) => a + (g.ringkasan?.sudah || 0),
    0,
  );
  const totBelum = opState.rows.reduce(
    (a, g) => a + (g.ringkasan?.belum || 0),
    0,
  );
  const jabTags = (raw) => {
    const list = parseJab(raw);
    return list.length
      ? `<div class="tags">${list.map((j) => `<span class="tag ${j === "Operator" ? "b" : j.startsWith("Bendahara") ? "y" : ""}">${esc(j)}</span>`).join("")}</div>`
      : "-";
  };
  return `<h1 class="pt">Administrasi Guru <small>Jabatan Operator</small></h1><div class="crumb">Beranda / Administrasi Guru</div>
  <div class="keu-cards">
   <div class="keu-card"><small>Total Guru</small><b>${totGuru}</b><div class="sub">Akun guru aktif</div></div>
   <div class="keu-card b"><small>Total Dokumen</small><b>${totDoc}</b><div class="sub">Prota, Promes, Modul, LKPD</div></div>
   <div class="keu-card"><small>Sudah Dikumpulkan</small><b class="pos">${totSudah}</b><div class="sub">Tercatat lengkap</div></div>
   <div class="keu-card r"><small>Belum Dikumpulkan</small><b class="${totBelum > 0 ? "neg" : "pos"}">${totBelum}</b><div class="sub">Perlu tindak lanjut</div></div>
  </div>
  <div class="box gr"><div class="bb">
   <div class="tools">
    <input id="oq" type="search" placeholder="Cari nama guru, akun, jabatan..." value="${esc(opState.q)}" aria-label="Cari guru" />
    <select id="okelas" aria-label="Filter kelas"><option value="">Semua kelas</option>${KELAS.map((k) => `<option value="${k}" ${opState.kelas === k ? "selected" : ""}>Kelas ${k}</option>`).join("")}</select>
    <select id="ostatus" aria-label="Filter status"><option value="">Semua status</option><option value="belum" ${opState.status === "belum" ? "selected" : ""}>Ada yang belum dikumpulkan</option><option value="sudah" ${opState.status === "sudah" ? "selected" : ""}>Sudah lengkap</option></select>
    <a class="btn" href="${opPdfUrl("all")}" target="_blank"><i data-feather="download"></i> Unduh PDF Semua Guru</a>
    <button type="button" class="btn b" data-a="op_reload"><i data-feather="refresh-cw"></i> Muat Ulang</button>
   </div>
   <p class="hint">Klik <b>Unduh PDF</b> pada baris guru untuk mengunduh rekapan file administrasi guru tersebut dalam format PDF, atau klik <b>Detail</b> untuk melihat dan mengunduh berkas satu per satu.</p>
   <div class="tw"><table>
    <thead><tr><th>No</th><th>Nama Guru</th><th>Jabatan</th><th>Kelas</th><th class="r">Prota</th><th class="r">Promes</th><th class="r">Modul</th><th class="r">LKPD</th><th class="r">Belum</th><th>Aksi</th></tr></thead>
    <tbody>${rows.length ? rows.map((g, i) => {
      const rg = g.ringkasan || {};
      return `<tr>
       <td>${i + 1}</td>
       <td><b>${esc(g.nama)}</b><div class="hint" style="margin:0">${esc(g.username)}</div></td>
       <td>${jabTags(g.jabatan)}</td>
       <td>${g.kelas ? "Kelas " + esc(g.kelas) : "-"}</td>
       <td class="r">${rg.prota || 0}</td>
       <td class="r">${rg.promes || 0}</td>
       <td class="r">${rg.modul || 0}</td>
       <td class="r">${rg.lkpd || 0}</td>
       <td class="r">${rg.belum ? `<span class="tag n">${rg.belum}</span>` : `<span class="tag">0</span>`}</td>
       <td class="act">
        <a class="btn s" href="${opPdfUrl(g.id)}" target="_blank"><i data-feather="download"></i> Unduh PDF</a>
        <button type="button" class="btn b s" data-a="op_detail" data-id="${g.id}">Detail</button>
       </td>
      </tr>`;
    }).join("") : `<tr><td class="em" colspan="10">Tidak ada data guru yang sesuai.</td></tr>`}</tbody>
   </table></div>
  </div></div>`;
}
function openOpDetail(id) {
  const g = opState.rows.find((x) => String(x.id) === String(id));
  if (!g) return toast("Data guru tidak ditemukan.");
  cur = { detail: true };
  const docs = Array.isArray(g.dokumen) ? g.dokumen : [];
  const rg = g.ringkasan || {};
  $("#mt").textContent = "Administrasi Guru: " + g.nama;
  $(".md").classList.add("wide");
  $("#form").innerHTML = `
    <div class="op-meta">
      <div><b>Nama:</b> ${esc(g.nama)} (${esc(g.username)}) &middot; <b>Kelas:</b> ${g.kelas ? "Kelas " + esc(g.kelas) : "-"}</div>
      <div><b>Jabatan:</b> ${esc(g.jabatan || "Guru")}</div>
      <div><b>Ringkasan:</b> Total ${rg.total || 0} dokumen (Prota ${rg.prota || 0}, Promes ${rg.promes || 0}, Modul ${rg.modul || 0}, LKPD ${rg.lkpd || 0}) &middot; Sudah: ${rg.sudah || 0} &middot; Belum: ${rg.belum || 0}</div>
      ${g.rekap ? `<div><b>Rekapan Admin:</b> ${esc(g.rekap)}</div>` : ""}
    </div>
    <div class="tw" style="max-height:360px;overflow:auto">
      <table>
        <thead><tr><th>No</th><th>Jenis</th><th>Judul</th><th>Kelas</th><th>Mapel</th><th>Tanggal</th><th>Status</th><th>Berkas</th></tr></thead>
        <tbody>${docs.length ? docs.map((d, i) => `<tr>
          <td>${i + 1}</td>
          <td>${esc(LABEL[d.jenis] || d.jenis)}</td>
          <td>${esc(d.judul)}</td>
          <td>Kelas ${esc(d.kelas)}</td>
          <td>${esc(d.mapel || "-")}</td>
          <td>${tgl(d.tanggal)}</td>
          <td><span class="tag ${d.status === STATUS[1] ? "n" : ""}">${esc(d.status)}</span></td>
          <td class="act">${d.file_name ? `<a class="btn s" href="${API}?r=${encodeURIComponent(d.jenis)}&download=${d.id}">Unduh</a> <span class="hint">${esc(d.file_name)}</span>` : "-"}</td>
        </tr>`).join("") : `<tr><td class="em" colspan="8">Belum ada dokumen administrasi untuk guru ini.</td></tr>`}</tbody>
      </table>
    </div>
    <div class="ft">
      <a class="btn" href="${opPdfUrl(g.id)}" target="_blank"><i data-feather="download"></i> Unduh PDF Guru Ini</a>
      <button type="button" class="btn r" data-a="cancel">Tutup</button>
    </div>`;
  $("#ov").classList.add("show");
  icons();
}

/* ---------- Halaman CRUD ---------- */
const state = {};
function crud(key) {
  const c = M[key];
  const s = state[key];
  const isKonten = KONTEN_KEYS.has(key);
  const fk = key === "nilai" ? "jenis" : key === "galeri" ? "kategori" : "kelas";
  const hasFilter = key === "nilai" || c.doc || key === "galeri";
  const rows = s.rows.filter(
    (r) =>
      (!s.q || JSON.stringify(r).toLowerCase().includes(s.q.toLowerCase())) &&
      (!hasFilter || !s.f || r[fk] === s.f),
  );
  const cell = (r, k) => {
    const v = r[k];
    if (k === "status")
      return `<span class="tag ${v === STATUS[1] ? "n" : ""}">${esc(v)}</span>`;
    if (k === "tanggal") return tgl(v);
    if (k === "file_name")
      return v
        ? `<span class="fn" title="${esc(v)}"><i data-feather="paperclip"></i>${esc(v)}</span>`
        : "-";
    if (k === "nilai") return `<b>${fmt(v)}</b>`;
    if (k === "gambar") return v ? `<span style="color:#3c8dbc">${esc(v)}</span>` : "-";
    return esc(v);
  };
  let sum = "";
  if (key === "nilai") {
    const a = avg(rows);
    sum = `<div class="avg"><div class="all">Rata-rata keseluruhan<b>${a === null ? "-" : fmt(a)}</b></div>${JENIS.map(
      (j) => {
        const x = rows.filter((r) => r.jenis === j),
          v = avg(x);
        return `<div>${j}<b>${v === null ? "-" : fmt(v)}</b>${x.length} nilai</div>`;
      },
    ).join("")}</div>`;
  }
  const filterOpts =
    key === "nilai" ? JENIS : key === "galeri" ? KATEGORI_GALERI : KELAS;
  const filterLabel =
    key === "nilai"
      ? "Semua jenis"
      : key === "galeri"
        ? "Semua kategori"
        : "Semua kelas";
  const opts = filterOpts
    .map(
      (o) =>
        `<option value="${o}" ${s.f === o ? "selected" : ""}>${key === "nilai" || key === "galeri" ? o : "Kelas " + o}</option>`,
    )
    .join("");
  const subLabel = c.group || "Guru";
  const crumb = c.group ? `Beranda / ${c.group} / ${c.title}` : `Beranda / ${c.title}`;
  return `<h1 class="pt">${c.title} <small>${subLabel}</small></h1><div class="crumb">${crumb}</div>
  <div class="box gr"><div class="bb">
   <div class="tools">
    <button class="btn" data-a="add"><i data-feather="plus"></i> Tambah</button>
    ${key === "nilai" ? `<button class="btn b" data-a="bulk"><i data-feather="users"></i> Input Nilai Kelas</button>` : ""}
    <input id="q" type="search" placeholder="Cari data..." value="${esc(s.q)}" aria-label="Cari" />
    ${hasFilter ? `<select id="fk" aria-label="Filter"><option value="">${filterLabel}</option>${opts}</select>` : ""}
    ${c.doc ? `<button class="btn b" data-a="impfiles"><i data-feather="upload"></i> Impor berkas</button>` : ""}
    ${!isKonten ? `<button class="btn b" data-a="impjson"><i data-feather="upload"></i> Impor data</button>` : ""}
    ${key === "nilai" ? `<button class="btn y" data-a="export"><i data-feather="download"></i> Ekspor Excel</button>` : !isKonten ? `<button class="btn y" data-a="export"><i data-feather="download"></i> Ekspor data</button>` : ""}
    ${c.page ? `<a class="btn y" href="../${c.page}" target="_blank"><i data-feather="external-link"></i> Lihat halaman</a>` : ""}
   </div>${c.doc ? `<p class="hint">Impor berkas: pilih satu atau beberapa file dari perangkat (maks. 10 MB per file). Impor/ekspor data memakai format .json.</p>` : ""}${key === "nilai" ? `<p class="hint">${ME.kelas ? `Daftar murid otomatis diambil dari <b>Kelas ${esc(ME.kelas)}</b> (data murid dikelola admin).` : "Daftar murid diambil dari panel admin (SDM › Murid)."} Gunakan <b>Input Nilai Kelas</b> untuk mengisi nilai seluruh murid sekaligus. <b>Ekspor Excel</b> mengunduh file .xlsx sesuai filter yang aktif.</p>` : ""}${isKonten ? `<p class="hint">Anda mengakses menu <b>Konten Website</b> melalui jabatan Admin. Perubahan langsung tampil di halaman publik website.</p>` : ""}${sum}
   <div class="tw"><table><thead><tr><th>No</th>${c.cols.map(([, l]) => `<th>${esc(l)}</th>`).join("")}<th>Aksi</th></tr></thead>
   <tbody>${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td>${c.cols.map(([k]) => `<td>${cell(r, k)}</td>`).join("")}<td class="act">${r.file_name ? `<button class="btn s" data-a="dl" data-id="${r.id}">Unduh</button> ` : ""}<button class="btn b s" data-a="edit" data-id="${r.id}">Ubah</button> <button class="btn r s" data-a="del" data-id="${r.id}">Hapus</button></td></tr>`).join("") : `<tr><td class="em" colspan="${c.cols.length + 2}">Belum ada data. Klik Tambah${!isKonten ? " atau Impor" : ""} untuk mengisi.</td></tr>`}</tbody></table></div>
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
  $(".md").classList.remove("wide");
  let ml = [];
  if (c.fields.some((f) => f.t === "murid")) {
    try {
      ml = await getMurid();
    } catch (e) {
      return toast(e.message);
    }
  }
  const field = (f) => {
    const v = esc(r[f.k] ?? "");
    const rq = f.opt ? "" : "required";
    if (f.t === "murid") {
      if (!ml.length)
        return `<p class="hint">Belum ada data murid. Tambahkan lewat panel admin › SDM › Murid.</p>`;
      const sel = ml.find((m) => String(m.id) === String(r.murid_id)) || ml[0];
      return `<div class="fg"><label for="f_murid_id">Nama murid</label><select name="murid_id" id="f_murid_id">${ml.map((m) => `<option value="${m.id}" data-kelas="${esc(m.kelas)}" ${m.id === sel.id ? "selected" : ""}>${esc(m.nama)} (Kelas ${esc(m.kelas)})</option>`).join("")}</select></div>
        <div class="fg"><label for="f_kelasView">Kelas (otomatis)</label><input id="f_kelasView" value="${esc(sel.kelas)}" readonly /></div>`;
    }
    if (f.t === "textarea") {
      return `<div class="fg"><label for="f_${f.k}">${f.l}</label><textarea name="${f.k}" id="f_${f.k}" ${rq}>${v}</textarea></div>`;
    }
    if (f.t === "img") {
      return `<div class="fg"><label for="f_${f.k}">${f.l}</label>
        <input name="gambar" id="f_gambar" value="${v}" placeholder="mis. assets/img/hero1.jpg, atau unggah berkas di bawah" />
        <input type="file" name="gambar_file" id="f_gambar_file" accept="image/*" style="margin-top:6px" />
        <small>Maks. 3 MB (JPG/PNG/WEBP/GIF). Berkas yang diunggah menggantikan path di atas.</small></div>`;
    }
    const selVal =
      r[f.k] !== undefined && r[f.k] !== null
        ? String(r[f.k])
        : !id && f.k === "kelas" && ME && ME.kelas
          ? String(ME.kelas)
          : "";
    const inp =
      f.t === "select"
        ? `<select name="${f.k}" id="f_${f.k}" ${rq}>${f.placeholder ? `<option value="">${esc(f.placeholder)}</option>` : ""}${f.o.map((o) => `<option value="${esc(o)}" ${selVal === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : `<input name="${f.k}" id="f_${f.k}" type="${f.t}" value="${f.k === "nilai" && r.nilai !== undefined ? Number(r.nilai) : v}" ${f.t === "number" ? 'min="0" max="100" step="any"' : ""} ${rq} />`;
    return `<div class="fg"><label for="f_${f.k}">${f.l}</label>${inp}</div>`;
  };
  $("#mt").textContent = (id ? "Ubah " : "Tambah ") + c.title;
  $("#form").innerHTML =
    c.fields.map(field).join("") +
    (c.doc
      ? `<div class="fg"><label for="f_berkas">Berkas dokumen (opsional)</label><input type="file" name="berkas" id="f_berkas" />${r.file_name ? `<small>Berkas saat ini: ${esc(r.file_name)}. Pilih berkas baru untuk menggantinya.</small>` : ""}</div>`
      : "") +
    `<div class="ft"><button type="button" class="btn r" data-a="cancel">Batal</button><button class="btn">Simpan</button></div>`;
  $("#ov").classList.add("show");
  const first = $("#form input, #form textarea, #form select");
  if (first) first.focus();
}
const closeForm = () => {
  $("#ov").classList.remove("show");
  $(".md").classList.remove("wide");
};
/* ---------- Input nilai satu kelas sekaligus ---------- */
async function openBulk() {
  let ml;
  try { ml = await getMurid(); } catch (e) { return toast(e.message); }
  if (!ml.length) return toast("Belum ada murid untuk kelas Anda. Hubungi admin.");
  const kls = [...new Set(ml.map((m) => m.kelas))];
  cur = { bulk: true, ml };
  $("#mt").textContent = "Input Nilai Satu Kelas";
  $("#form").innerHTML = `
    ${kls.length > 1
      ? `<div class="fg"><label for="b_kelas">Kelas</label><select id="b_kelas">${kls.map((k) => `<option value="${k}">Kelas ${k}</option>`).join("")}</select></div>`
      : `<input type="hidden" id="b_kelas" value="${esc(kls[0])}" /><p class="hint">Kelas ${esc(kls[0])} &middot; ${ml.length} murid</p>`}
    <div class="fg"><label for="b_mapel">Mata pelajaran</label><select id="b_mapel" required><option value="">-- Pilih Mata Pelajaran --</option>${MAPEL.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join("")}</select></div>
    <div class="fg"><label for="b_jenis">Jenis penilaian</label><select id="b_jenis">${JENIS.map((j) => `<option>${j}</option>`).join("")}</select></div>
    <div class="fg"><label for="b_tanggal">Tanggal</label><input id="b_tanggal" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></div>
    <p class="hint">Kosongkan nilai murid yang tidak dinilai. Murid dengan kolom kosong dilewati.</p>
    <div class="tw" style="max-height:320px;overflow:auto"><table><thead><tr><th>No</th><th>Nama murid</th><th>Nilai (0-100)</th></tr></thead><tbody id="b_rows"></tbody></table></div>
    <div class="ft"><button type="button" class="btn r" data-a="cancel">Batal</button><button class="btn">Simpan semua</button></div>`;
  drawBulk();
  $("#ov").classList.add("show");
  $("#b_mapel").focus();
}
function drawBulk() {
  const k = $("#b_kelas").value;
  const list = cur.ml.filter((m) => String(m.kelas) === String(k));
  $("#b_rows").innerHTML = list.map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m.nama)}</td><td><input type="number" data-mid="${m.id}" min="0" max="100" step="any" style="width:90px" aria-label="Nilai ${esc(m.nama)}" /></td></tr>`).join("");
}
async function saveBulk(e) {
  const mapel = $("#b_mapel").value.trim(), jenis = $("#b_jenis").value, tanggal = $("#b_tanggal").value;
  if (!mapel || !tanggal) return toast("Mata pelajaran dan tanggal wajib diisi.");
  const isi = [...document.querySelectorAll("#b_rows input[data-mid]")].filter((i) => i.value !== "");
  if (!isi.length) return toast("Isi minimal satu nilai.");
  if (isi.some((i) => isNaN(+i.value) || +i.value < 0 || +i.value > 100)) return toast("Semua nilai harus antara 0 dan 100.");
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  let ok = 0, gagal = 0, pesan = "";
  for (const i of isi) {
    const fd = new FormData();
    fd.append("murid_id", i.dataset.mid);
    fd.append("mapel", mapel);
    fd.append("jenis", jenis);
    fd.append("nilai", i.value);
    fd.append("tanggal", tanggal);
    try { await req(`${API}?r=nilai`, { method: "POST", form: fd }); ok++; } catch (err) { gagal++; pesan = err.message; }
  }
  if (btn) btn.disabled = false;
  closeForm();
  toast(`${ok} nilai tersimpan` + (gagal ? `, ${gagal} gagal (${pesan})` : ""));
  route();
}

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (cur && cur.detail) return closeForm();
  if (cur && cur.bulk) return saveBulk(e);
  const { key, id } = cur;
  const f = $("#f_berkas") && $("#f_berkas").files[0];
  if (f && f.size > MAX_BERKAS)
    return toast("Berkas terlalu besar (maks. 10 MB).");
  const gf = $("#f_gambar_file") && $("#f_gambar_file").files[0];
  if (gf && gf.size > MAX_GAMBAR)
    return toast("Gambar terlalu besar (maks. 3 MB).");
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

/* ---------- Impor & ekspor ---------- */
$("#impFiles").addEventListener("change", async (e) => {
  const key = location.hash.slice(1);
  const files = [...e.target.files];
  e.target.value = "";
  let ok = 0;
  for (const f of files) {
    if (f.size > MAX_BERKAS) {
      toast(`${f.name} dilewati (lebih dari 10 MB)`);
      continue;
    }
    const fd = new FormData();
    fd.append("judul", f.name.replace(/\.[^.]+$/, ""));
    fd.append("kelas", (ME && ME.kelas) || KELAS[0]);
    fd.append("mapel", "");
    fd.append("tanggal", new Date().toISOString().slice(0, 10));
    fd.append("status", STATUS[0]);
    fd.append("berkas", f);
    try {
      await req(`${API}?r=${key}`, { method: "POST", form: fd });
      ok++;
    } catch (err) {
      toast(`${f.name}: ${err.message}`);
    }
  }
  if (ok) {
    toast(ok + " berkas diimpor. Lengkapi kelas & mapel lewat Ubah.");
    route();
  }
});
$("#impJson").addEventListener("change", async (e) => {
  const key = location.hash.slice(1),
    f = e.target.files[0];
  e.target.value = "";
  if (!f || !M[key]) return;
  let arr;
  try {
    arr = JSON.parse(await f.text());
    if (
      !Array.isArray(arr) ||
      arr.some((r) => typeof r !== "object" || r === null)
    )
      throw 0;
  } catch (err) {
    return toast("Berkas .json tidak valid");
  }
  let ok = 0,
    gagal = 0;
  for (const r of arr) {
    const fd = new FormData();
    M[key].allow.forEach((k) => {
      if (r[k] !== undefined && r[k] !== null) fd.append(k, r[k]);
    });
    try {
      await req(`${API}?r=${key}`, { method: "POST", form: fd });
      ok++;
    } catch (err) {
      gagal++;
    }
  }
  toast(
    `${ok} data diimpor` +
      (gagal ? `, ${gagal} gagal (periksa format kolom)` : ""),
  );
  route();
});
/* Fallback .xlsx murni JS (ZIP Store + OOXML) jika CDN SheetJS sedang offline */
function downloadMinimalXlsx(sheets, filename) {
  const enc = new TextEncoder();
  const xmlEsc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const colName = (n) => {
    let s = "";
    for (let x = n + 1; x > 0; ) {
      const m = (x - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      x = Math.floor((x - m - 1) / 26);
    }
    return s;
  };
  const sheetXml = (aoa) => {
    const rowsXml = aoa
      .map((row, ri) => {
        const cells = (row || [])
          .map((raw, ci) => {
            const val = raw && typeof raw === "object" && "v" in raw ? raw.v : raw;
            if (val === null || val === undefined || val === "") return "";
            const ref = colName(ci) + (ri + 1);
            if (typeof val === "number" && Number.isFinite(val)) {
              return `<c r="${ref}"><v>${val}</v></c>`;
            }
            return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
          })
          .filter(Boolean)
          .join("");
        return `<row r="${ri + 1}">${cells}</row>`;
      })
      .join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;
  };
  const files = [
    {
      name: "[Content_Types].xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
      ),
    },
    {
      name: "_rels/.rels",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      name: "xl/workbook.xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sh, i) => `<sheet name="${xmlEsc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      ),
    },
    {
      name: "xl/styles.xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`,
      ),
    },
    ...sheets.map((sh, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(sheetXml(sh.aoa)),
    })),
  ];
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++)
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const f of files) {
    const nb = enc.encode(f.name);
    const crc = crc32(f.data);
    const sz = f.data.length;
    const lh = new ArrayBuffer(30 + nb.length);
    const dv = new DataView(lh);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(8, 0, true); // STORE
    dv.setUint32(14, crc, true);
    dv.setUint32(18, sz, true);
    dv.setUint32(22, sz, true);
    dv.setUint16(26, nb.length, true);
    new Uint8Array(lh, 30).set(nb);
    localParts.push(new Uint8Array(lh), f.data);

    const ch = new ArrayBuffer(46 + nb.length);
    const cdv = new DataView(ch);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, sz, true);
    cdv.setUint32(24, sz, true);
    cdv.setUint16(28, nb.length, true);
    cdv.setUint32(42, offset, true);
    new Uint8Array(ch, 46).set(nb);
    centralParts.push(new Uint8Array(ch));
    offset += 30 + nb.length + sz;
  }
  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = new ArrayBuffer(22);
  const edv = new DataView(eocd);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, files.length, true);
  edv.setUint16(10, files.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  const blob = new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const u = URL.createObjectURL(blob);
  unduh(u, filename);
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}

function exportNilaiExcel() {
  const s = state.nilai || { q: "", f: "", rows: [] };
  const rows = s.rows.filter(
    (r) =>
      (!s.q || JSON.stringify(r).toLowerCase().includes(s.q.toLowerCase())) &&
      (!s.f || r.jenis === s.f),
  );
  if (!rows.length) return toast("Tidak ada data penilaian untuk diekspor.");

  const today = new Date().toISOString().slice(0, 10);
  const nowStr = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const filterParts = [];
  if (s.f) filterParts.push("Jenis: " + s.f);
  if (s.q) filterParts.push('Cari: "' + s.q + '"');
  const filterInfo = filterParts.length ? filterParts.join(", ") : "Semua data";
  const rataAll = avg(rows);
  const round2 = (n) => Math.round(n * 100) / 100;
  const serial = (d) => {
    const p = String(d || "").split("-").map(Number);
    if (p.length !== 3 || p.some(isNaN)) return d || "";
    return Date.UTC(p[0], p[1] - 1, p[2]) / 86400000 + 25569;
  };
  const safeNama = String(ME?.nama || "Guru")
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const fname = `Penilaian_${safeNama || "Guru"}_${today}.xlsx`;

  const aoaMain = [
    ["REKAP DATA PENILAIAN MURID - MI CEMANGGAL"],
    [`Guru: ${ME?.nama || "-"} | Filter: ${filterInfo} | Diekspor: ${nowStr}`],
    [],
    ["No", "Nama Murid", "Kelas", "Mata Pelajaran", "Jenis Penilaian", "Nilai", "Tanggal"],
    ...rows.map((r, i) => [
      i + 1,
      r.siswa || "",
      r.kelas ? "Kelas " + r.kelas : "",
      r.mapel || "",
      r.jenis || "",
      Number(r.nilai),
      window.XLSX ? serial(r.tanggal) : r.tanggal || "",
    ]),
    [
      "",
      "RATA-RATA NILAI",
      "",
      "",
      "",
      rataAll === null
        ? ""
        : { t: "n", v: round2(rataAll), f: `AVERAGE(F5:F${4 + rows.length})` },
      "",
    ],
  ];

  const aoaRingkas = [
    ["RINGKASAN PENILAIAN PER JENIS - MI CEMANGGAL"],
    [`Guru: ${ME?.nama || "-"} | Filter: ${filterInfo}`],
    [],
    ["Jenis Penilaian", "Jumlah Nilai", "Rata-rata", "Nilai Terendah", "Nilai Tertinggi"],
    ...JENIS.map((j) => {
      const sub = rows.filter((r) => r.jenis === j);
      if (!sub.length) return [j, 0, "-", "-", "-"];
      const vals = sub.map((r) => Number(r.nilai));
      return [
        j,
        sub.length,
        round2(avg(sub)),
        Math.min(...vals),
        Math.max(...vals),
      ];
    }),
    [
      "KESELURUHAN",
      rows.length,
      rataAll === null ? "-" : round2(rataAll),
      Math.min(...rows.map((r) => Number(r.nilai))),
      Math.max(...rows.map((r) => Number(r.nilai))),
    ],
  ];

  if (window.XLSX) {
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet(aoaMain);
    for (let r = 4; r < 4 + rows.length; r++) {
      const dCell = ws1[XLSX.utils.encode_cell({ r, c: 6 })];
      if (dCell && typeof dCell.v === "number") dCell.z = "dd/mm/yyyy";
      const nCell = ws1[XLSX.utils.encode_cell({ r, c: 5 })];
      if (nCell && typeof nCell.v === "number") nCell.z = "0.##";
    }
    const avgCell = ws1[XLSX.utils.encode_cell({ r: 4 + rows.length, c: 5 })];
    if (avgCell && typeof avgCell.v === "number") avgCell.z = "0.##";
    ws1["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
    ];
    ws1["!cols"] = [
      { wch: 5 },
      { wch: 28 },
      { wch: 11 },
      { wch: 24 },
      { wch: 20 },
      { wch: 10 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, ws1, "Penilaian");

    const ws2 = XLSX.utils.aoa_to_sheet(aoaRingkas);
    ws2["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    ];
    ws2["!cols"] = [
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws2, "Ringkasan");
    XLSX.writeFile(wb, fname, { compression: true });
    return toast("File Excel diunduh: " + fname);
  }

  downloadMinimalXlsx(
    [
      { name: "Penilaian", aoa: aoaMain },
      { name: "Ringkasan", aoa: aoaRingkas },
    ],
    fname,
  );
  toast("File Excel diunduh: " + fname);
}

function exportData(key) {
  if (key === "nilai") return exportNilaiExcel();
  const rows = state[key].rows.map((r) =>
    Object.fromEntries(M[key].allow.map((k) => [k, r[k]])),
  );
  const blob = new Blob([JSON.stringify(rows, null, 2)], {
    type: "application/json",
  });
  const u = URL.createObjectURL(blob);
  unduh(u, key + "-" + new Date().toISOString().slice(0, 10) + ".json");
  URL.revokeObjectURL(u);
  toast("Data diekspor");
}

/* ---------- Profil ---------- */
function profil() {
  const p = ME;
  return `<h1 class="pt">Edit Profil <small>Akun guru</small></h1><div class="crumb">Beranda / Edit Profil</div>
  <div class="box gr" style="max-width:560px"><div class="bb"><form id="pf">
   <div class="fg"><label for="pn">Nama lengkap</label><input id="pn" value="${esc(p.nama)}" required /></div>
   <div class="fg"><label for="pa">Akun (username)</label><input id="pa" value="${esc(p.username)}" readonly title="Akun diatur oleh admin" /></div>
   <div class="fg"><label for="pj">Jabatan yang diemban</label><input id="pj" value="${esc(p.jabatan || "Guru")}" readonly title="Jabatan diatur oleh admin" /></div>
   <div class="fg"><label for="pk">Kelas yang dipegang</label><input id="pk" value="${esc(p.kelas ? "Kelas " + p.kelas : "Semua kelas / tidak dikhususkan")}" readonly title="Kelas diatur oleh admin" /></div>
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

/* ---------- Sinkron profil & hak akses dari server ---------- */
let syncingMe = false;
async function syncMe(rerender = false) {
  if (syncingMe) return;
  syncingMe = true;
  try {
    const fresh = await req(`${AUTH}?action=me`);
    if (fresh.role !== "guru") return location.replace(LOGIN_URL);
    const prevSig = ME
      ? `${ME.nama}|${ME.jabatan || ""}|${ME.kelas || ""}|${(ME.akses || []).join(",")}|${ME.is_kepsek ? 1 : 0}|${ME.is_operator ? 1 : 0}|${ME.is_admin_konten ? 1 : 0}`
      : "";
    ME = fresh;
    CSRF = ME.csrf;
    const nextSig = `${ME.nama}|${ME.jabatan || ""}|${ME.kelas || ""}|${(ME.akses || []).join(",")}|${ME.is_kepsek ? 1 : 0}|${ME.is_operator ? 1 : 0}|${ME.is_admin_konten ? 1 : 0}`;
    if (prevSig !== nextSig) {
      buildMenu();
      header();
      const r = location.hash.slice(1) || "dashboard";
      markActive(M[r] || r === "profil" || r === "operator_adm" ? r : "dashboard");
      icons();
      const ae = document.activeElement;
      const typing =
        ae &&
        /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) &&
        $("#view").contains(ae);
      if (rerender && !$("#ov").classList.contains("show") && !typing)
        route(false);
    }
  } catch (e) {
  } finally {
    syncingMe = false;
  }
}

/* ---------- Router ---------- */
async function route(sync = true) {
  const r = location.hash.slice(1) || "dashboard";
  const v = $("#view");
  v.innerHTML = '<p class="hint" style="padding:20px">Memuat data...</p>';
  try {
    if (sync) await syncMe(false);
    if (r === "profil") v.innerHTML = profil();
    else if (r === "operator_adm") {
      if (!isOperator())
        throw new Error("Akses ditolak. Menu ini khusus untuk jabatan Operator.");
      opState.rows = await req(`${API}?r=administrasi_guru`);
      v.innerHTML = operatorAdmPage();
    } else if (M[r]) {
      if (KONTEN_KEYS.has(r) && !isAdminKonten())
        throw new Error("Akses ditolak. Menu Konten Website khusus untuk jabatan Admin.");
      const s = (state[r] ||= { q: "", f: "" });
      s.rows = await req(`${API}?r=${r}`);
      v.innerHTML = crud(r);
    } else v.innerHTML = await dashboard();
  } catch (e) {
    v.innerHTML = `<div class="box"><div class="bb em">${esc(e.message)}</div></div>`;
  }
  markActive(M[r] || r === "profil" || r === "operator_adm" ? r : "dashboard");
  $("#side").classList.remove("open");
  icons();
  window.scrollTo(0, 0);
}
function header() {
  $("#uname").textContent = ME.nama;
  $("#avatar").textContent = (ME.nama[0] || "G").toUpperCase();
  const s = document.querySelector(".user small");
  if (s) {
    s.textContent =
      (ME.jabatan || "Guru") + (ME.kelas ? " · Kelas " + ME.kelas : "");
    s.title = s.textContent;
  }
}

/* ---------- Event ---------- */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const key = location.hash.slice(1),
    a = b.dataset.a;
  try {
    if (a === "add") await openForm(key);
    else if (a === "reload_dash") {
      await route(true);
      toast("Ringkasan keuangan diperbarui");
    } else if (a === "op_reload") {
      opState.rows = await req(`${API}?r=administrasi_guru`);
      $("#view").innerHTML = operatorAdmPage();
      icons();
      toast("Daftar administrasi guru diperbarui");
    } else if (a === "op_detail") openOpDetail(b.dataset.id);
    else if (a === "bulk") await openBulk();
    else if (a === "edit") await openForm(key, b.dataset.id);
    else if (a === "cancel") closeForm();
    else if (a === "export") exportData(key);
    else if (a === "impfiles") $("#impFiles").click();
    else if (a === "impjson") $("#impJson").click();
    else if (a === "dl")
      location.href = `${API}?r=${key}&download=${b.dataset.id}`;
    else if (a === "del") {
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
  if (key === "operator_adm" && e.target.id === "oq") {
    const pos = e.target.selectionStart;
    opState.q = e.target.value;
    $("#view").innerHTML = operatorAdmPage();
    icons();
    const oq = $("#oq");
    if (oq) {
      oq.focus();
      oq.setSelectionRange(pos, pos);
    }
    return;
  }
  if (e.target.id !== "q" || !state[key]) return;
  const pos = e.target.selectionStart;
  state[key].q = e.target.value;
  $("#view").innerHTML = crud(key);
  icons();
  const q = $("#q");
  q.focus();
  q.setSelectionRange(pos, pos);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "b_kelas") return drawBulk();
  if (e.target.id === "f_murid_id") {
    const o = e.target.selectedOptions[0];
    $("#f_kelasView").value = o ? o.dataset.kelas : "";
  }
  const key = location.hash.slice(1);
  if (key === "operator_adm" && (e.target.id === "okelas" || e.target.id === "ostatus")) {
    opState[e.target.id === "okelas" ? "kelas" : "status"] = e.target.value;
    $("#view").innerHTML = operatorAdmPage();
    icons();
    return;
  }
  if (e.target.id === "fk" && state[key]) {
    state[key].f = e.target.value;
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
  if (!confirm("Keluar dari panel guru?")) return;
  try {
    await req(`${AUTH}?action=logout`, { method: "POST" });
  } catch (e) {}
  location.href = LOGIN_URL;
});
window.addEventListener("hashchange", () => route(true));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && ME) syncMe(true);
});
window.addEventListener("focus", () => {
  if (ME) syncMe(true);
});

/* ---------- Mulai: cek sesi ke server ---------- */
(async () => {
  try {
    ME = await req(`${AUTH}?action=me`);
  } catch (e) {
    return toast(e.message);
  }
  if (ME.role !== "guru") return location.replace(LOGIN_URL);
  CSRF = ME.csrf;
  buildMenu();
  header();
  route(false);
})();
