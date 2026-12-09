/* =========================================
   PANEL BENDAHARA MI CEMANGGAL
   Memakai database MySQL yang SAMA dengan panel admin
   (api/index.php?r=bos, ?r=sekolah, ?r=spp, ?r=tagihan, ?r=cicilan dan ?r=murid),
   sehingga setiap perubahan di salah satu panel langsung terlihat di panel lainnya.
   Login memakai sesi PHP (api/auth.php), bukan localStorage.
   Impor/ekspor Excel (.xlsx) memakai pustaka SheetJS.
   Rekap tagihan Administrasi Murid (.pdf) dihasilkan oleh api/rekap_pdf.php.

   Sumber dana:
     - bos          : Dana BOS            (pemasukan & pengeluaran)
     - sekolah      : Keuangan Sekolah    (pemasukan & pengeluaran)
     - administrasi : Administrasi Murid  (pemasukan SPP, LKS & Seragam;
                                           LKS & Seragam mendukung ambil dulu bayar nanti & cicilan;
                                           nama & kelas murid sinkron dari data admin)
   ========================================= */
const LOGIN_URL = "../auth/login.html";
const API = "../api/index.php";
const AUTH = "../api/auth.php";
const PDF_API = "../api/rekap_pdf.php";
const SCHOOL = "MI Cemanggal";
const SYNC_MS = 30000; // cek data terbaru ke database setiap 30 detik
const PER_PAGE = 15;
const MAX_BULAN = 60; // batas rentang bulan SPP (sama dengan server)
let CSRF = "";
let ME = null;

const SRC = {
  bos: {
    title: "Dana BOS",
    sub: "Bantuan Operasional Sekolah",
    icon: "database",
  },
  sekolah: {
    title: "Keuangan Sekolah",
    sub: "Kas operasional madrasah",
    icon: "briefcase",
  },
  administrasi: {
    title: "Administrasi Murid",
    sub: "Pembayaran SPP, LKS & Seragam",
    icon: "users",
  },
};
const KEYS = Object.keys(SRC); // semua sumber dana: bos, sekolah, administrasi
const JENIS = ["Pemasukan", "Pengeluaran"];
const KATEGORI_SEKOLAH = [
  "Koperasi",
  "Pramuka",
  "Amal",
  "Kenang-kenangan",
  "Lain-lain",
];
const katSekolah = (r) =>
  KATEGORI_SEKOLAH.includes(r?.kategori) ? r.kategori : "Lain-lain";
const KELAS = ["1", "2", "3", "4", "5", "6"];
const UKURAN_SERAGAM = ["S", "M", "L", "XL", "XXL"];
const ITEM_SERAGAM = [
  "Seragam Batik 1 Set",
  "Seragam Batik Atasan",
  "Olahraga",
  "Topi",
  "Dasi",
  "-",
];
const ITEM_LKS = [
  "LKS Semester 1 TA Sebelumnya",
  "LKS Semester 2 TA Sebelumnya",
  "LKS Semester 1 TA Sekarang",
  "LKS Semester 2 TA Sekarang",
];
const ITEM_LAINNYA_AUTO = ["Kalender", "Cetak Soal Tes", "Cetak Raport"];
const ITEM_LAINNYA = ["Kas Kelas", ...ITEM_LAINNYA_AUTO];
const isKasKelas = (nama) =>
  String(nama || "")
    .trim()
    .toLowerCase() === "kas kelas";
const seragamBagian = (nama) =>
  nama === "Seragam Batik Atasan" ? "Atasan Saja" : "1 Set";
const BULAN = [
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
const MENU = [
  ["dashboard", "Dashboard", "home"],
  ["bos", "Dana BOS", "database"],
  ["sekolah", "Keuangan Sekolah", "briefcase"],
  ["administrasi", "Administrasi Murid", "users"],
  ["laporan", "Laporan & Rekap", "bar-chart-2"],
  ["profil", "Edit Profil", "user"],
];

const DB = {
  bos: [],
  sekolah: [],
  spp: [],
  tagihan: [],
  cicilan: [],
  murid: [],
  harga_seragam: [],
  harga_lks: [],
  harga_lainnya: [],
  cfg: null,
};
const ERR = { spp: "", tagihan: "", cicilan: "", murid: "", cfg: "" }; // pesan galat bila data gagal dimuat
const state = {
  bos: { q: "", jenis: "", bulan: "", page: 1 },
  sekolah: { q: "", jenis: "", bulan: "", kategori: "", page: 1 },
  administrasi: {
    tab: "spp", // 'spp' | 'lks' | 'seragam' | 'lainnya' | 'rekap' | 'pengaturan'
    spp: { q: "", kelas: "", bulan: "", status: "", page: 1 },
    lks: {
      q: "",
      kelas: "",
      item: "",
      status: "",
      ambil: "",
      sumber: "",
      page: 1,
    },
    seragam: {
      q: "",
      kelas: "",
      item: "",
      ukuran: "",
      status: "",
      ambil: "",
      sumber: "",
      page: 1,
    },
    lainnya: {
      q: "",
      kelas: "",
      item: "",
      status: "",
      ambil: "",
      sumber: "",
      page: 1,
    },
    rekap: {
      q: "",
      kelas: "",
      status: "",
      pdfKat: "all",
      pdfStatus: "",
      page: 1,
    },
  },
  laporan: { src: "all", kategori: "", tahun: new Date().getFullYear() },
  printAll: false,
};
const scopeOf = (k) =>
  k === "bos"
    ? "bos"
    : k === "sekolah"
      ? "sekolah"
      : [
            "spp",
            "tagihan",
            "cicilan",
            "administrasi",
            "harga_seragam",
            "harga_lks",
            "harga_lainnya",
            "pengaturan",
            "pengaturan_adm",
          ].includes(k)
        ? "spp"
        : "";
const canEdit = (k) => {
  const sc = scopeOf(k);
  if (!sc) return true;
  if (!ME || !Array.isArray(ME.akses_bendahara)) return true;
  return ME.akses_bendahara.includes(sc);
};
const tugasLabel = () => {
  const sc = Array.isArray(ME?.akses_bendahara) ? ME.akses_bendahara : [];
  const names = [];
  if (sc.includes("bos")) names.push("Bendahara BOS");
  if (sc.includes("spp")) names.push("Bendahara SPP");
  if (sc.includes("sekolah")) names.push("Bendahara Sekolah");
  if (names.length === 3 && String(ME?.jabatan || "").trim() === "Bendahara")
    return "Bendahara (Semua Bidang)";
  return names.length ? names.join(", ") : ME?.jabatan || "Bendahara";
};
const roBanner = (target) =>
  `<div class="sync-bar ro-bar noprint"><span><i data-feather="lock"></i> <b>Mode Hanya Baca:</b> Tugas Anda (${esc(tugasLabel())}). Pengeditan data ini hanya dapat dilakukan oleh <b>${esc(target)}</b>.</span></div>`;

let lastSig = "";
let impKey = "bos";
let importing = false;
let cur = null;

/* ---------- Helper ---------- */
const $ = (s) => document.querySelector(s);
const esc = (t) => {
  const d = document.createElement("div");
  d.textContent = t ?? "";
  return d.innerHTML;
};
const pad = (n) => String(n).padStart(2, "0");
const num = (v) => Number(v) || 0;
const r2 = (n) => Math.round(n * 100) / 100;
const fmtN = (n) =>
  num(n).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const rp = (n) => (num(n) < 0 ? "-Rp " + fmtN(-num(n)) : "Rp " + fmtN(n));
const tgl = (s) =>
  s
    ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const today = () => {
  const d = new Date();
  return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
};
const ym = (s) => String(s).slice(0, 7);
const ymLabel = (k) => {
  const [y, m] = k.split("-");
  return BULAN[+m - 1] + " " + y;
};
const icons = () => window.feather && feather.replace();
const nowStamp = () =>
  new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
function toast(t, ms = 3200) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), ms);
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

/* ---------- SPP: bentuk data & helper ---------- */
const nBulan = (a, b) => {
  const [y1, m1] = a.split("-").map(Number),
    [y2, m2] = b.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
};
const periode = (r) =>
  r.bulan_dari === r.bulan_sampai
    ? ymLabel(r.bulan_dari)
    : `${ymLabel(r.bulan_dari)} - ${ymLabel(r.bulan_sampai)}`;
function monthsOf(a, b) {
  const out = [];
  let [y, m] = a.split("-").map(Number);
  const [y2, m2] = b.split("-").map(Number);
  while ((y < y2 || (y === y2 && m <= m2)) && out.length < 600) {
    out.push(`${y}-${pad(m)}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
/* Baris SPP & Cicilan LKS/Seragam diubah ke bentuk transaksi umum agar bisa dijumlah bersama BOS & Sekolah */
const sppTx = (r) => ({
  id: "spp-" + r.id,
  tanggal: r.tanggal,
  uraian: `SPP ${r.siswa} (Kelas ${r.kelas}) ${periode(r)}`,
  jenis: "Pemasukan",
  jumlah: r.jumlah,
});
const cicilanTx = (r) => ({
  id: "cicil-" + r.id,
  tanggal: r.tanggal,
  uraian: `${r.kategori === "lainnya" ? "LAIN-LAIN" : String(r.kategori).toUpperCase()} ${r.siswa} (Kelas ${r.kelas}) - ${r.nama_item}`,
  jenis: "Pemasukan",
  jumlah: r.jumlah,
});
const rowsOf = (k) =>
  k === "administrasi"
    ? [...DB.spp.map(sppTx), ...DB.cicilan.map(cicilanTx)]
    : DB[k];

/* ---------- Perhitungan ---------- */
const sum = (rows, j) =>
  r2(rows.filter((r) => r.jenis === j).reduce((a, r) => a + num(r.jumlah), 0));
const saldo = (rows) => r2(sum(rows, "Pemasukan") - sum(rows, "Pengeluaran"));
const asc = (rows) =>
  [...rows].sort((a, b) =>
    a.tanggal === b.tanggal
      ? Number(a.id) - Number(b.id)
      : a.tanggal < b.tanggal
        ? -1
        : 1,
  );
const desc = (rows) => asc(rows).reverse();
function saldoMap(rows) {
  let s = 0;
  const m = {};
  asc(rows).forEach((r) => {
    s = r2(s + (r.jenis === "Pemasukan" ? num(r.jumlah) : -num(r.jumlah)));
    m[r.id] = s;
  });
  return m;
}
const allRows = () =>
  KEYS.flatMap((k) => rowsOf(k).map((r) => ({ ...r, src: k })));
function last6() {
  const d = new Date(),
    out = [];
  for (let i = 5; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${pad(x.getMonth() + 1)}`);
  }
  return out;
}
function rekap(src, tahun, kat = "") {
  let rows = src === "all" ? allRows() : rowsOf(src);
  if (src === "sekolah" && kat) {
    rows = rows.filter((r) => katSekolah(r) === kat);
  }
  let s = r2(
    rows
      .filter((r) => r.tanggal.slice(0, 4) < String(tahun))
      .reduce(
        (a, r) =>
          a + (r.jenis === "Pemasukan" ? num(r.jumlah) : -num(r.jumlah)),
        0,
      ),
  );
  const open = s;
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const k = `${tahun}-${pad(m)}`;
    const rr = rows.filter((r) => ym(r.tanggal) === k);
    const i = sum(rr, "Pemasukan"),
      o = sum(rr, "Pengeluaran");
    s = r2(s + i - o);
    out.push({ k, n: rr.length, i, o, d: r2(i - o), s });
  }
  return {
    open,
    rows: out,
    totalIn: r2(out.reduce((a, x) => a + x.i, 0)),
    totalOut: r2(out.reduce((a, x) => a + x.o, 0)),
    close: s,
  };
}
/* Ringkasan satu sumber dana (dipakai kartu & tabel di dashboard) */
function ringkasSumber(k) {
  const rows = rowsOf(k),
    nowKey = today().slice(0, 7);
  const bln = rows.filter((r) => ym(r.tanggal) === nowKey);
  return {
    k,
    n: rows.length,
    i: sum(rows, "Pemasukan"),
    o: sum(rows, "Pengeluaran"),
    s: saldo(rows),
    bi: sum(bln, "Pemasukan"),
    bo: sum(bln, "Pengeluaran"),
  };
}

/* ---------- Muat data dari database ---------- */
function setSync(err) {
  const el = $("#sync");
  el.classList.toggle("err", !!err);
  el.textContent = err
    ? "Gagal menyinkron"
    : "Tersinkron " +
      new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });
}
async function loadAll() {
  // BOS & Sekolah wajib berhasil. SPP, Tagihan/Cicilan LKS & Seragam, pengaturan harga pasti, serta data murid "lunak":
  // bila gagal, panel tetap jalan dan halaman Administrasi Murid menampilkan penyebabnya.
  const soft = (p) =>
    p.then(
      (d) => ({ d }),
      (e) => ({ e }),
    );
  const [a, b, s, t, c, m, cfg, hs, hl, hln, meFresh] = await Promise.all([
    req(`${API}?r=bos`),
    req(`${API}?r=sekolah`),
    soft(req(`${API}?r=spp`)),
    soft(req(`${API}?r=tagihan`)),
    soft(req(`${API}?r=cicilan`)),
    soft(req(`${API}?r=murid`)),
    soft(req(`${API}?r=pengaturan_adm`)),
    soft(req(`${API}?r=harga_seragam`)),
    soft(req(`${API}?r=harga_lks`)),
    soft(req(`${API}?r=harga_lainnya`)),
    soft(req(`${AUTH}?action=me`)),
  ]);
  let meChanged = false;
  if (meFresh.d) {
    if (!(meFresh.d.akses || []).includes("bendahara")) {
      return location.replace(LOGIN_URL);
    }
    const prevAkses = JSON.stringify([
      ME?.nama,
      ME?.jabatan,
      ME?.akses_bendahara,
    ]);
    ME = meFresh.d;
    CSRF = ME.csrf;
    if (
      prevAkses !== JSON.stringify([ME.nama, ME.jabatan, ME.akses_bendahara])
    ) {
      meChanged = true;
      buildMenu();
      header();
    }
  }
  const sig = JSON.stringify([
    a,
    b,
    s.d || null,
    t.d || null,
    c.d || null,
    m.d || null,
    cfg.d || null,
    hs.d || null,
    hl.d || null,
    hln.d || null,
    s.e ? s.e.message : "",
    t.e ? t.e.message : "",
    c.e ? c.e.message : "",
    m.e ? m.e.message : "",
    cfg.e ? cfg.e.message : "",
  ]);
  const changed = sig !== lastSig || meChanged;
  DB.bos = a;
  DB.sekolah = b;
  DB.spp = s.d || [];
  DB.tagihan = t.d || [];
  DB.cicilan = c.d || [];
  DB.murid = m.d || [];
  DB.cfg = cfg.d || null;
  DB.harga_seragam = hs.d || [];
  DB.harga_lks = hl.d || [];
  DB.harga_lainnya = hln.d || [];
  ERR.spp = s.e ? s.e.message : "";
  ERR.tagihan = t.e ? t.e.message : "";
  ERR.cicilan = c.e ? c.e.message : "";
  ERR.murid = m.e ? m.e.message : "";
  ERR.cfg = cfg.e ? cfg.e.message : "";
  lastSig = sig;
  setSync(false);
  return changed;
}

/* ---------- Sidebar ---------- */
const buildMenu = () => {
  const extra =
    ME.role === "guru"
      ? `<li><a class="it" href="guru.html"><i data-feather="book-open"></i>Panel Guru</a></li>`
      : "";
  $("#menu").innerHTML =
    MENU.map(
      ([id, t, i]) =>
        `<li><a class="it" href="#${id}" data-r="${id}"><i data-feather="${i}"></i>${t}</a></li>`,
    ).join("") + extra;
};
const markActive = (r) =>
  document
    .querySelectorAll("[data-r]")
    .forEach((a) => a.classList.toggle("on", a.dataset.r === r));
const printHead = (judul) =>
  `<div class="print-head"><h2>${esc(SCHOOL.toUpperCase())}</h2><p>${esc(judul)} &middot; dicetak ${esc(nowStamp())}</p></div>`;

/* ---------- Dashboard ---------- */
function dashboard() {
  const all = allRows();
  const nowKey = today().slice(0, 7);
  const bln = all.filter((r) => ym(r.tanggal) === nowKey);
  const R = KEYS.map(ringkasSumber);
  const tot = {
    i: r2(R.reduce((a, x) => a + x.i, 0)),
    o: r2(R.reduce((a, x) => a + x.o, 0)),
    s: r2(R.reduce((a, x) => a + x.s, 0)),
    bi: r2(R.reduce((a, x) => a + x.bi, 0)),
    bo: r2(R.reduce((a, x) => a + x.bo, 0)),
  };
  const months = last6();
  const data = months.map((k) => {
    const rr = all.filter((r) => ym(r.tanggal) === k);
    return { k, i: sum(rr, "Pemasukan"), o: sum(rr, "Pengeluaran") };
  });
  const max = Math.max(...data.flatMap((d) => [d.i, d.o]), 1);
  const h = (v) => (v ? Math.max((v / max) * 100, 2) : 0);
  const stat = (c, i, l, v) =>
    `<div class="stat"><div class="ic ${c}"><i data-feather="${i}"></i></div><div class="tx">${l}<b>${v}</b></div></div>`;
  const recent = desc(all).slice(0, 8);
  const hour = new Date().getHours();
  const salam =
    hour < 11
      ? "Selamat pagi"
      : hour < 15
        ? "Selamat siang"
        : hour < 18
          ? "Selamat sore"
          : "Selamat malam";
  const bulanIni = BULAN[new Date().getMonth()];
  const totalPiutang = r2(
    DB.tagihan.reduce((a, r) => a + num(r.sisa_tagihan), 0),
  );
  const card = (
    x,
  ) => `<div class="src-card ${x.k}"><div class="sc-h"><span class="sc-i"><i data-feather="${SRC[x.k].icon}"></i></span><div><b>${esc(SRC[x.k].title)}</b><small>${esc(SRC[x.k].sub)}</small></div></div>
    ${
      x.k === "administrasi" && ERR.spp && ERR.tagihan
        ? `<p class="sc-err">Data Administrasi Murid belum dapat dimuat. Buka menu Administrasi Murid untuk melihat penyebabnya.</p>`
        : `
    <div class="sc-r"><span>Pemasukan</span><b class="pos">${rp(x.i)}</b></div>
    <div class="sc-r"><span>Pengeluaran</span><b class="neg">${rp(x.o)}</b></div>
    <div class="sc-r tot"><span>Saldo</span><b>${rp(x.s)}</b></div>
    <div class="sc-m">${esc(bulanIni)}: masuk ${rp(x.bi)} &middot; keluar ${rp(x.bo)}${x.k === "administrasi" && totalPiutang > 0 ? ` &middot; piutang LKS/Seragam: <b class="neg">${rp(totalPiutang)}</b>` : ""}</div>`
    }
    <a class="sc-a" href="#${x.k}">Buka ${esc(SRC[x.k].title)} <i data-feather="arrow-right"></i></a></div>`;
  return `${printHead("Ringkasan Keuangan")}<div class="ph"><div><h1 class="pt">Dashboard</h1></div><div class="crumb">Beranda / Dashboard</div></div>
  <div class="hero"><div><h2>${salam}, ${esc(ME.nama)}</h2><div class="big">${rp(tot.s)}</div><small>Total saldo kas (Dana BOS + Keuangan Sekolah + Administrasi Murid)</small></div>
   <div class="acts">${canEdit("bos") ? `<button class="btn hv" data-a="add" data-k="bos"><i data-feather="plus"></i> Transaksi BOS</button>` : ""}${canEdit("sekolah") ? `<button class="btn hv" data-a="add" data-k="sekolah"><i data-feather="plus"></i> Transaksi Sekolah</button>` : ""}${canEdit("spp") ? `<button class="btn hv" data-a="add" data-k="spp"><i data-feather="plus"></i> Bayar SPP</button><button class="btn hv" data-a="add" data-k="tagihan" data-kat="lks"><i data-feather="plus"></i> LKS / Seragam</button>` : ""}<button class="btn w" data-a="exportall"><i data-feather="download"></i> Ekspor Excel</button></div></div>
  <div class="ph sec"><div><h2 class="st">Ringkasan per Sumber Dana</h2></div></div>
  <div class="src-grid">${R.map(card).join("")}</div>
  <div class="box"><div class="bb"><div class="tw"><table><thead><tr><th>Sumber dana</th><th class="r">Transaksi</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Saldo</th><th class="r">Masuk ${esc(bulanIni)}</th><th class="r">Keluar ${esc(bulanIni)}</th></tr></thead><tbody>
   ${R.map((x) => `<tr><td class="b">${esc(SRC[x.k].title)}</td><td class="r">${x.n}</td><td class="r pos">${fmtN(x.i)}</td><td class="r neg">${fmtN(x.o)}</td><td class="r b">${fmtN(x.s)}</td><td class="r pos">${fmtN(x.bi)}</td><td class="r neg">${fmtN(x.bo)}</td></tr>`).join("")}
   </tbody><tfoot><tr><td>Total gabungan</td><td class="r">${R.reduce((a, x) => a + x.n, 0)}</td><td class="r pos">${fmtN(tot.i)}</td><td class="r neg">${fmtN(tot.o)}</td><td class="r">${fmtN(tot.s)}</td><td class="r pos">${fmtN(tot.bi)}</td><td class="r neg">${fmtN(tot.bo)}</td></tr></tfoot></table></div></div></div>
  <div class="stats">${stat("c", "trending-up", `Pemasukan ${bulanIni}`, rp(sum(bln, "Pemasukan")))}${stat("d", "trending-down", `Pengeluaran ${bulanIni}`, rp(sum(bln, "Pengeluaran")))}${stat("a", "repeat", `Transaksi ${bulanIni}`, bln.length)}${stat("b", "users", "Murid terdaftar", ERR.murid ? "-" : DB.murid.length)}</div>
  <div class="row">
   <div class="box"><div class="bh">Arus Kas 6 Bulan Terakhir <small>gabungan BOS + Sekolah + Administrasi Murid</small></div><div class="bb">
    <div class="lg"><span><b style="background:#22c55e"></b>Pemasukan</span><span><b style="background:#ef4444"></b>Pengeluaran</span></div>
    <div class="chart" role="img" aria-label="Grafik pemasukan dan pengeluaran enam bulan terakhir">${data.map((d) => `<div class="cg"><i class="in" style="height:${h(d.i)}%" title="${esc(ymLabel(d.k))}: pemasukan ${rp(d.i)}"></i><i class="out" style="height:${h(d.o)}%" title="${esc(ymLabel(d.k))}: pengeluaran ${rp(d.o)}"></i></div>`).join("")}</div>
    <div class="cl">${data.map((d) => `<span>${BULAN[+d.k.slice(5) - 1].slice(0, 3)}</span>`).join("")}</div></div></div>
   <div class="box"><div class="bh">Menu Cepat</div><div class="bb"><div class="quick">
    <a class="qk" href="#bos"><i data-feather="database"></i>Buku Kas BOS</a>
    <a class="qk" href="#sekolah"><i data-feather="briefcase"></i>Kas Sekolah</a>
    <a class="qk" href="#administrasi"><i data-feather="users"></i>Administrasi Murid</a>
    <a class="qk" href="#laporan"><i data-feather="bar-chart-2"></i>Laporan & Rekap</a>
    ${canEdit("spp") ? `<button class="qk" data-a="add" data-k="spp"><i data-feather="plus-circle"></i>Bayar SPP</button><button class="qk" data-a="add" data-k="tagihan" data-kat="lks"><i data-feather="book-open"></i>Catat LKS/Seragam</button>` : ""}
    <button class="qk" data-a="pdf" data-kat="all"><i data-feather="file"></i>Rekap Tagihan PDF</button>
    <button class="qk" data-a="template"><i data-feather="file-text"></i>Template Excel</button>
   </div></div></div>
  </div>
  <div class="box"><div class="bh">Transaksi Terbaru</div><div class="bb"><div class="tw"><table><thead><tr><th>Tanggal</th><th>Sumber</th><th>Uraian</th><th>Jenis</th><th class="r">Jumlah</th></tr></thead><tbody>
   ${recent.length ? recent.map((r) => `<tr><td>${tgl(r.tanggal)}</td><td>${esc(SRC[r.src].title)}</td><td>${esc(r.uraian)}</td><td><span class="tag ${r.jenis === "Pengeluaran" ? "n" : ""}">${esc(r.jenis)}</span></td><td class="r b ${r.jenis === "Pengeluaran" ? "neg" : "pos"}">${r.jenis === "Pengeluaran" ? "-" : "+"} ${fmtN(r.jumlah)}</td></tr>`).join("") : `<tr><td class="em" colspan="5">Belum ada transaksi. Klik "Transaksi BOS" atau impor dari Excel.</td></tr>`}
   </tbody></table></div></div></div>`;
}

/* ---------- Halaman buku kas (BOS / Sekolah) ---------- */
function filtered(key) {
  const s = state[key],
    q = s.q.trim().toLowerCase();
  return desc(DB[key]).filter(
    (r) =>
      (!q ||
        String(r.uraian).toLowerCase().includes(q) ||
        (key === "sekolah" && katSekolah(r).toLowerCase().includes(q)) ||
        String(r.jumlah).includes(q) ||
        tgl(r.tanggal).toLowerCase().includes(q)) &&
      (key !== "sekolah" || !s.kategori || katSekolah(r) === s.kategori) &&
      (!s.jenis || r.jenis === s.jenis) &&
      (!s.bulan || ym(r.tanggal) === s.bulan),
  );
}
function describeFilter(key) {
  const s = state[key],
    p = [];
  if (key === "sekolah" && s.kategori) p.push("Kategori: " + s.kategori);
  if (s.bulan) p.push("Bulan: " + ymLabel(s.bulan));
  if (s.jenis) p.push("Jenis: " + s.jenis);
  if (s.q.trim()) p.push(`Pencarian: "${s.q.trim()}"`);
  return p.length ? p.join(" | ") : "Semua data";
}
const pager = (s, total, start, pages) => {
  const pgBtn = (p, label, dis, on) =>
    `<button class="pg ${on ? "on" : ""}" data-a="pg" data-p="${p}" ${dis ? "disabled" : ""}>${label}</button>`;
  let nums = "";
  for (let p = Math.max(1, s.page - 2); p <= Math.min(pages, s.page + 2); p++)
    nums += pgBtn(p, p, false, p === s.page);
  return total > PER_PAGE && !state.printAll
    ? `<div class="pager"><span>Menampilkan ${start + 1}-${Math.min(start + PER_PAGE, total)} dari ${total}</span><div>${pgBtn(s.page - 1, "&laquo;", s.page === 1)}${nums}${pgBtn(s.page + 1, "&raquo;", s.page === pages)}</div></div>`
    : "";
};
function crud(key) {
  const c = SRC[key],
    s = state[key],
    rw = canEdit(key),
    isSek = key === "sekolah";
  const baseRows =
    isSek && s.kategori
      ? DB[key].filter((r) => katSekolah(r) === s.kategori)
      : DB[key];
  const f = filtered(key);
  const sm = saldoMap(baseRows);
  const months = [...new Set(baseRows.map((r) => ym(r.tanggal)))]
    .sort()
    .reverse();
  const pages = Math.max(1, Math.ceil(f.length / PER_PAGE));
  if (s.page > pages) s.page = pages;
  const start = state.printAll ? 0 : (s.page - 1) * PER_PAGE;
  const view = state.printAll ? f : f.slice(start, start + PER_PAGE);
  const tin = sum(f, "Pemasukan"),
    tout = sum(f, "Pengeluaran");
  const total = saldo(baseRows);
  const totalAllSek = isSek ? saldo(DB[key]) : total;
  let katTabs = "",
    katSummary = "";
  if (isSek) {
    const katStats = KATEGORI_SEKOLAH.map((k) => {
      const rr = DB.sekolah.filter((r) => katSekolah(r) === k);
      return {
        k,
        n: rr.length,
        i: sum(rr, "Pemasukan"),
        o: sum(rr, "Pengeluaran"),
        s: saldo(rr),
      };
    });
    katTabs = `<div class="tabs sek-tabs noprint" role="tablist" aria-label="Kategori Keuangan Sekolah">
      <button type="button" class="tab ${!s.kategori ? "on" : ""}" data-a="sekat" data-kat="">Semua Kategori <span class="cnt">${DB.sekolah.length}</span></button>
      ${katStats
        .map(
          (x) =>
            `<button type="button" class="tab ${s.kategori === x.k ? "on" : ""}" data-a="sekat" data-kat="${esc(x.k)}">${esc(x.k)} <span class="cnt">${x.n}</span></button>`,
        )
        .join("")}
    </div>`;
    if (!s.kategori) {
      katSummary = `<div class="box"><div class="bh">Ringkasan per Kategori Keuangan Sekolah <small>Total gabungan: ${rp(totalAllSek)}</small></div><div class="bb"><div class="tw"><table><thead><tr><th>Kategori</th><th class="r">Transaksi</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Saldo</th></tr></thead><tbody>
        ${katStats
          .map(
            (x) =>
              `<tr><td><button type="button" class="btn s out" data-a="sekat" data-kat="${esc(x.k)}">${esc(x.k)}</button></td><td class="r">${x.n}</td><td class="r pos">${fmtN(x.i)}</td><td class="r neg">${fmtN(x.o)}</td><td class="r b">${fmtN(x.s)}</td></tr>`,
          )
          .join("")}
        </tbody><tfoot><tr><td>Total Keuangan Sekolah</td><td class="r">${DB.sekolah.length}</td><td class="r pos">${fmtN(sum(DB.sekolah, "Pemasukan"))}</td><td class="r neg">${fmtN(sum(DB.sekolah, "Pengeluaran"))}</td><td class="r">${fmtN(totalAllSek)}</td></tr></tfoot></table></div></div></div>`;
    }
  }
  const addBtn = rw
    ? `<button class="btn" data-a="add" data-k="${key}"><i data-feather="plus"></i> Tambah</button>`
    : "";
  const searchEl = `<input id="q" type="search" placeholder="Cari uraian / jumlah..." value="${esc(s.q)}" aria-label="Cari" />`;
  const jenisEl = `<select id="fj" aria-label="Filter jenis"><option value="">Semua jenis</option>${JENIS.map((j) => `<option ${s.jenis === j ? "selected" : ""}>${j}</option>`).join("")}</select>`;
  const bulanEl = `<select id="fb" aria-label="Filter bulan"><option value="">Semua bulan</option>${months.map((k) => `<option value="${k}" ${s.bulan === k ? "selected" : ""}>${esc(ymLabel(k))}</option>`).join("")}</select>`;
  const impBtn = rw
    ? `<button class="btn out" data-a="impxlsx" data-k="${key}"><i data-feather="upload"></i> Impor Excel</button>`
    : "";
  const expBtn = `<button class="btn gold" data-a="export" data-k="${key}"><i data-feather="download"></i> Ekspor Excel</button>`;
  const tplBtn = `<button class="btn out" data-a="template" data-k="${key}"><i data-feather="file-text"></i> Unduh template</button>`;
  const prtBtn = `<button class="btn out" data-a="print"><i data-feather="printer"></i> Cetak</button>`;
  const toolbarUi = isSek
    ? `<div class="sek-ctrl noprint">
    ${katTabs}
    <div class="tools sek-tools">
     ${addBtn}
     ${searchEl}
     ${jenisEl}
     ${bulanEl}
     ${impBtn}
     ${expBtn}
     ${tplBtn}
     ${prtBtn}
    </div>
   </div>`
    : `<div class="tools">
    ${addBtn}
    ${searchEl}
    ${jenisEl}
    ${bulanEl}
   </div>
   <div class="tools">
    ${impBtn}
    ${expBtn}
    ${tplBtn}
    ${prtBtn}
   </div>`;
  const saldoTitle =
    isSek && s.kategori
      ? `Saldo kas ${s.kategori}`
      : `Saldo kas ${c.title}`;
  return `${printHead(`Buku Kas ${c.title} (${describeFilter(key)})`)}<div class="ph"><div><h1 class="pt">${c.title}${isSek && s.kategori ? ` <small>&rsaquo; ${esc(s.kategori)}</small>` : ""}</h1></div><div class="crumb">Beranda / Keuangan / ${c.title}${isSek && s.kategori ? ` / ${esc(s.kategori)}` : ""}</div></div>
  ${rw ? "" : roBanner(key === "bos" ? "Bendahara BOS" : "Bendahara Sekolah")}
  <div class="mini"><div class="main">${esc(saldoTitle)}<b>${rp(total)}</b></div><div>Pemasukan (tampilan)<b>${rp(tin)}</b></div><div class="neg">Pengeluaran (tampilan)<b>${rp(tout)}</b></div><div>Jumlah transaksi<b>${f.length}</b></div></div>
  <div class="box"><div class="bb">
   ${toolbarUi}
   <p class="hint">Ekspor &amp; cetak mengikuti filter yang sedang tampil. Data tersimpan di database yang sama dengan panel admin, jadi perubahan dari admin ikut muncul di sini.</p>
   <div class="tw"><table><thead><tr><th>No</th><th>Tanggal</th>${isSek ? "<th>Kategori</th>" : ""}<th>Uraian</th><th>Jenis</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Saldo</th><th class="noprint">Aksi</th></tr></thead>
   <tbody>${view.length ? view.map((r, i) => `<tr><td>${start + i + 1}</td><td>${tgl(r.tanggal)}</td>${isSek ? `<td><span class="tag b">${esc(katSekolah(r))}</span></td>` : ""}<td>${esc(r.uraian)}</td><td><span class="tag ${r.jenis === "Pengeluaran" ? "n" : ""}">${esc(r.jenis)}</span></td><td class="r pos">${r.jenis === "Pemasukan" ? fmtN(r.jumlah) : "-"}</td><td class="r neg">${r.jenis === "Pengeluaran" ? fmtN(r.jumlah) : "-"}</td><td class="r b">${fmtN(sm[r.id])}</td><td class="act">${rw ? `<button class="btn s out" data-a="edit" data-k="${key}" data-id="${r.id}"><i data-feather="edit-2"></i> Ubah</button> <button class="btn s r" data-a="del" data-k="${key}" data-id="${r.id}"><i data-feather="trash-2"></i> Hapus</button>` : `<span class="ro-txt">Hanya baca</span>`}</td></tr>`).join("") : `<tr><td class="em" colspan="${isSek ? 9 : 8}">${DB[key].length ? "Tidak ada data yang cocok dengan filter." : "Belum ada transaksi."}</td></tr>`}</tbody>
   ${f.length ? `<tfoot><tr><td colspan="${isSek ? 5 : 4}">Jumlah (${f.length} transaksi)</td><td class="r pos">${fmtN(tin)}</td><td class="r neg">${fmtN(tout)}</td><td class="r">${fmtN(r2(tin - tout))}</td><td class="noprint"></td></tr></tfoot>` : ""}</table></div>
   ${pager(s, f.length, start, pages)}
  </div></div>${katSummary}`;
}

/* ---------- Halaman Administrasi Murid (SPP, LKS, Seragam & Rekap PDF) ---------- */
/* ---------- Helper Pengaturan Harga Pasti & Otomatisasi Tagihan ---------- */
function defaultSppPeriod() {
  const d = new Date(),
    y = d.getFullYear(),
    m = d.getMonth() + 1;
  return m >= 7 ? [`${y}-07`, `${y}-12`] : [`${y}-01`, `${y}-06`];
}
function getCfg() {
  const [dDari, dSampai] = defaultSppPeriod();
  const c = DB.cfg || {};
  const serNama = ITEM_SERAGAM.includes(c.seragam_nama)
    ? c.seragam_nama
    : ITEM_SERAGAM[0];
  return {
    spp_tarif: num(c.spp_tarif),
    spp_dari: c.spp_dari || dDari,
    spp_sampai: c.spp_sampai || dSampai,
    lks_nama: c.lks_nama || "Paket LKS",
    lks_harga: num(c.lks_harga),
    seragam_nama: serNama,
    seragam_ukuran: UKURAN_SERAGAM.includes(c.seragam_ukuran)
      ? c.seragam_ukuran
      : "M",
    seragam_bagian: seragamBagian(serNama),
    seragam_harga: num(c.seragam_harga),
  };
}
const ymShort = (k) => {
  const [y, m] = k.split("-");
  return BULAN[+m - 1].slice(0, 3) + "'" + y.slice(2);
};

/* Hitung status SPP bulanan otomatis + LKS + Seragam + Lain-lain (tercatat & otomatis) untuk seluruh murid */
function computeStudentAdmin() {
  const cfg = getCfg();
  const targetMonths = monthsOf(cfg.spp_dari, cfg.spp_sampai);
  const targetSet = new Set(targetMonths);
  const autoLainItems = DB.harga_lainnya.filter(
    (h) =>
      Number(h.otomatis) === 1 &&
      num(h.harga) > 0 &&
      !isKasKelas(h.nama_item),
  );
  const map = new Map();
  DB.murid.forEach((m) => {
    map.set(String(m.id), {
      id: m.id,
      nama: m.nama,
      kelas: m.kelas,
      sppPaidMap: {},
      sppAll: 0,
      lksRows: [],
      serRows: [],
      lainRows: [],
    });
  });
  DB.spp.forEach((r) => {
    const x = map.get(String(r.murid_id));
    if (!x) return;
    x.sppAll = r2(x.sppAll + num(r.jumlah));
    const ms = monthsOf(r.bulan_dari, r.bulan_sampai);
    const per = ms.length ? num(r.jumlah) / ms.length : 0;
    ms.forEach((ym) => {
      if (targetSet.has(ym))
        x.sppPaidMap[ym] = r2((x.sppPaidMap[ym] || 0) + per);
    });
  });
  DB.tagihan.forEach((r) => {
    const x = map.get(String(r.murid_id));
    if (!x) return;
    if (r.kategori === "lks") x.lksRows.push(r);
    else if (r.kategori === "seragam") x.serRows.push(r);
    else x.lainRows.push(r);
  });

  const rows = [...map.values()]
    .map((x) => {
      const unpaidMonths = targetMonths.filter(
        (ym) => x.sppPaidMap[ym] === undefined,
      );
      const nTarget = targetMonths.length;
      const nSisa = unpaidMonths.length;
      const nPaid = nTarget - nSisa;
      const sppTag = r2(nTarget * cfg.spp_tarif);
      const sppByrPeriode = r2(
        targetMonths.reduce((a, ym) => a + (x.sppPaidMap[ym] || 0), 0),
      );
      const sppSisa = r2(nSisa * cfg.spp_tarif);

      const hasDefaultLks = x.lksRows.some(
        (r) => r.nama_item === cfg.lks_nama || !ITEM_LKS.includes(r.nama_item),
      );
      const lksAutoVal =
        !hasDefaultLks && cfg.lks_harga > 0 ? cfg.lks_harga : 0;
      const lksAuto = x.lksRows.length === 0 && lksAutoVal > 0;
      const lksTag = r2(
        x.lksRows.reduce((a, r) => a + num(r.total_tagihan), 0) + lksAutoVal,
      );
      const lksByr = r2(
        x.lksRows.reduce((a, r) => a + num(r.total_dibayar), 0),
      );
      const lksSisa = r2(
        x.lksRows.reduce((a, r) => a + num(r.sisa_tagihan), 0) + lksAutoVal,
      );

      // Seragam defaultnya tidak ada tagihan otomatis; hanya muncul ketika data diinput
      const serAuto = false;
      const serTag = r2(
        x.serRows.reduce((a, r) => a + num(r.total_tagihan), 0),
      );
      const serByr = r2(
        x.serRows.reduce((a, r) => a + num(r.total_dibayar), 0),
      );
      const serSisa = r2(
        x.serRows.reduce((a, r) => a + num(r.sisa_tagihan), 0),
      );

      // Tagihan Lain-lain: tercatat + item otomatis (selain Kas Kelas) yang belum diinput
      const ownedLain = new Set(
        x.lainRows.map((r) => String(r.nama_item).trim().toLowerCase()),
      );
      const missingAutoLain = autoLainItems.filter(
        (h) => !ownedLain.has(String(h.nama_item).trim().toLowerCase()),
      );
      const lainAutoVal = r2(
        missingAutoLain.reduce((a, h) => a + num(h.harga), 0),
      );
      const lainAuto = missingAutoLain.length > 0;
      const lainTag = r2(
        x.lainRows.reduce((a, r) => a + num(r.total_tagihan), 0) + lainAutoVal,
      );
      const lainByr = r2(
        x.lainRows.reduce((a, r) => a + num(r.total_dibayar), 0),
      );
      const lainSisa = r2(
        x.lainRows.reduce((a, r) => a + num(r.sisa_tagihan), 0) + lainAutoVal,
      );

      const lsTag = r2(lksTag + serTag + lainTag);
      const lsByr = r2(lksByr + serByr + lainByr);
      const lsSisa = r2(lksSisa + serSisa + lainSisa);
      const totSisaAll = r2(sppSisa + lsSisa);

      return {
        ...x,
        nTarget,
        nPaid,
        nSisa,
        unpaidMonths,
        sppTag,
        sppByrPeriode,
        sppSisa,
        lksAuto,
        lksTag,
        lksByr,
        lksSisa,
        serAuto,
        serTag,
        serByr,
        serSisa,
        lainAuto,
        lainTag,
        lainByr,
        lainSisa,
        lsTag,
        lsByr,
        lsSisa,
        totSisaAll,
      };
    })
    .sort((a, b) =>
      a.kelas === b.kelas
        ? String(a.nama).localeCompare(String(b.nama), "id")
        : String(a.kelas).localeCompare(String(b.kelas)),
    );

  return { cfg, targetMonths, rows };
}

function sppFiltered() {
  const s = state.administrasi.spp,
    q = s.q.trim().toLowerCase();
  return [...DB.spp]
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
          String(r.keterangan).toLowerCase().includes(q) ||
          String(r.jumlah).includes(q) ||
          periode(r).toLowerCase().includes(q)) &&
        (!s.kelas || String(r.kelas) === s.kelas) &&
        (!s.bulan || (r.bulan_dari <= s.bulan && s.bulan <= r.bulan_sampai)),
    );
}
function sppMatrixFiltered() {
  const s = state.administrasi.spp,
    q = s.q.trim().toLowerCase();
  const { cfg, targetMonths, rows } = computeStudentAdmin();
  const filtered = rows.filter(
    (x) =>
      (!q || String(x.nama).toLowerCase().includes(q)) &&
      (!s.kelas || String(x.kelas) === s.kelas) &&
      (!s.status || (s.status === "belum_lunas" ? x.nSisa > 0 : x.nSisa === 0)),
  );
  return { cfg, targetMonths, rows: filtered };
}
function describeFilterSpp() {
  const s = state.administrasi.spp,
    p = [];
  if (s.kelas) p.push("Kelas: " + s.kelas);
  if (s.bulan) p.push("Periode mencakup: " + ymLabel(s.bulan));
  if (s.status)
    p.push(
      "Status: " + (s.status === "belum_lunas" ? "Ada Tunggakan" : "Lunas"),
    );
  if (s.q.trim()) p.push(`Pencarian: "${s.q.trim()}"`);
  return p.length ? p.join(" | ") : "Semua data";
}

/* Gabungkan tagihan tercatat + tagihan otomatis (LKS & Tagihan Lain-lain selain Kas Kelas; Seragam hanya muncul saat diinput) */
function tagihanFiltered(kat) {
  const cfg = getCfg();
  const s = state.administrasi[kat],
    q = s.q.trim().toLowerCase();
  const actual = DB.tagihan
    .filter((r) => r.kategori === kat)
    .map((r) => ({ ...r, otomatis: false }));
  const combined = [...actual];
  if (kat === "lks" && cfg.lks_harga > 0) {
    const hasDefaultLks = new Set(
      actual
        .filter(
          (r) =>
            r.nama_item === cfg.lks_nama || !ITEM_LKS.includes(r.nama_item),
        )
        .map((r) => String(r.murid_id)),
    );
    DB.murid.forEach((m) => {
      if (hasDefaultLks.has(String(m.id))) return;
      combined.push({
        id: `auto-lks-${m.id}`,
        murid_id: m.id,
        siswa: m.nama,
        kelas: m.kelas,
        kategori: "lks",
        nama_item: cfg.lks_nama,
        ukuran: "",
        bagian: "",
        tanggal_ambil: "",
        status_ambil: "Belum dicatat",
        total_tagihan: cfg.lks_harga,
        total_dibayar: 0,
        sisa_tagihan: cfg.lks_harga,
        jml_cicilan: 0,
        status_bayar: "Belum Bayar",
        keterangan: "Tagihan otomatis (belum ada input pembayaran)",
        otomatis: true,
      });
    });
  } else if (kat === "lainnya") {
    const autoItems = DB.harga_lainnya.filter(
      (h) =>
        Number(h.otomatis) === 1 &&
        num(h.harga) > 0 &&
        !isKasKelas(h.nama_item),
    );
    if (autoItems.length) {
      const owned = new Set(
        actual.map(
          (r) => `${r.murid_id}|${String(r.nama_item).trim().toLowerCase()}`,
        ),
      );
      DB.murid.forEach((m) => {
        autoItems.forEach((h) => {
          const key = `${m.id}|${String(h.nama_item).trim().toLowerCase()}`;
          if (owned.has(key)) return;
          combined.push({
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
            total_tagihan: num(h.harga),
            total_dibayar: 0,
            sisa_tagihan: num(h.harga),
            jml_cicilan: 0,
            status_bayar: "Belum Bayar",
            keterangan: "Tagihan otomatis (belum ada input pembayaran)",
            otomatis: true,
          });
        });
      });
    }
  }
  return combined
    .sort((a, b) => {
      if (a.otomatis !== b.otomatis) return a.otomatis ? 1 : -1;
      if (!a.otomatis)
        return a.tanggal_ambil === b.tanggal_ambil
          ? Number(b.id) - Number(a.id)
          : a.tanggal_ambil < b.tanggal_ambil
            ? 1
            : -1;
      return a.kelas === b.kelas
        ? String(a.siswa).localeCompare(String(b.siswa), "id")
        : String(a.kelas).localeCompare(String(b.kelas));
    })
    .filter(
      (r) =>
        (!q ||
          String(r.siswa).toLowerCase().includes(q) ||
          String(r.nama_item).toLowerCase().includes(q) ||
          String(r.ukuran || "")
            .toLowerCase()
            .includes(q) ||
          String(r.bagian || "")
            .toLowerCase()
            .includes(q) ||
          String(r.keterangan).toLowerCase().includes(q)) &&
        (!s.kelas || String(r.kelas) === s.kelas) &&
        (!s.item || String(r.nama_item) === s.item) &&
        (kat !== "seragam" || !s.ukuran || String(r.ukuran) === s.ukuran) &&
        (!s.status ||
          (s.status === "belum_lunas"
            ? r.status_bayar !== "Lunas"
            : r.status_bayar === s.status)) &&
        (!s.ambil || r.status_ambil === s.ambil) &&
        (!s.sumber || (s.sumber === "otomatis" ? r.otomatis : !r.otomatis)),
    );
}
function describeFilterTagihan(kat) {
  const s = state.administrasi[kat],
    p = [];
  if (s.kelas) p.push("Kelas: " + s.kelas);
  if (s.item) p.push("Item: " + s.item);
  if (kat === "seragam" && s.ukuran) p.push("Ukuran: " + s.ukuran);
  if (s.status)
    p.push(
      "Status Bayar: " +
        (s.status === "belum_lunas" ? "Belum Lunas" : s.status),
    );
  if (s.ambil) p.push("Pengambilan: " + s.ambil);
  if (s.sumber) p.push("Sumber: " + s.sumber);
  if (s.q.trim()) p.push(`Pencarian: "${s.q.trim()}"`);
  return p.length ? p.join(" | ") : "Semua data";
}
function rekapMuridData() {
  const s = state.administrasi.rekap,
    q = s.q.trim().toLowerCase();
  const { rows } = computeStudentAdmin();
  return rows.filter(
    (x) =>
      (!q || String(x.nama).toLowerCase().includes(q)) &&
      (!s.kelas || String(x.kelas) === s.kelas) &&
      (!s.status ||
        (s.status === "belum_lunas" ? x.totSisaAll > 0 : x.totSisaAll <= 0)),
  );
}
const statusBadge = (st) =>
  `<span class="tag ${st === "Lunas" ? "" : st === "Cicilan" ? "w" : "n"}">${esc(st)}</span>`;
const ambilBadge = (st) =>
  `<span class="tag ${st === "Sudah diambil" ? "b" : st === "Belum dicatat" ? "auto" : "w"}">${esc(st)}</span>`;

function pdfUrl(opts = {}) {
  const p = new URLSearchParams();
  Object.entries(opts).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== "") p.set(k, String(v));
  });
  return `${PDF_API}?${p.toString()}`;
}

function sppTabView() {
  if (ERR.spp) {
    return `<div class="box"><div class="bb"><div class="warnbox"><b>Data SPP belum dapat dimuat.</b><p>${esc(ERR.spp)}</p>
      <p>Pastikan file <code>database/migrasi_spp.sql</code> sudah di-import lewat phpMyAdmin, lalu klik tombol muat ulang di kanan atas.</p></div></div></div>`;
  }
  const s = state.administrasi.spp;
  const { cfg, targetMonths, rows: matRows } = sppMatrixFiltered();
  const mPages = Math.max(1, Math.ceil(matRows.length / PER_PAGE));
  if (s.page > mPages) s.page = mPages;
  const mStart = state.printAll ? 0 : (s.page - 1) * PER_PAGE;
  const mView = state.printAll
    ? matRows
    : matRows.slice(mStart, mStart + PER_PAGE);
  const totSppSisa = r2(matRows.reduce((a, x) => a + x.sppSisa, 0));
  const totSppSisaBln = matRows.reduce((a, x) => a + x.nSisa, 0);
  const showCols = targetMonths.length > 0 && targetMonths.length <= 12;

  const f = sppFiltered();
  const tot = r2(f.reduce((a, r) => a + num(r.jumlah), 0));
  const bulanSet = new Set();
  DB.spp.forEach((r) =>
    monthsOf(r.bulan_dari, r.bulan_sampai).forEach((m) => bulanSet.add(m)),
  );
  const months = [...bulanSet].sort().reverse();

  const rw = canEdit("spp");
  return `<div class="box"><div class="bb">
   ${cfg.spp_tarif <= 0 ? `<div class="warnbox adm-warn noprint"><div><b>Tarif SPP per bulan belum diatur (masih Rp 0).</b><p>Atur tarif dan periode SPP di tab <b>Pengaturan Tagihan</b> agar nominal sisa tagihan terhitung otomatis.</p></div>${rw ? `<button type="button" class="btn s" data-a="tab" data-t="pengaturan"><i data-feather="sliders"></i> Pengaturan Tagihan</button>` : ""}</div>` : ""}
   <div class="adm-bar noprint">
    <div class="tools">
     ${rw ? `<button class="btn" data-a="add" data-k="spp"><i data-feather="plus"></i> Bayar SPP</button>` : ""}
     <input id="q" type="search" placeholder="Cari nama murid..." value="${esc(s.q)}" aria-label="Cari" />
     <select id="sk" aria-label="Filter kelas"><option value="">Semua kelas</option>${KELAS.map((k) => `<option value="${k}" ${s.kelas === k ? "selected" : ""}>Kelas ${k}</option>`).join("")}</select>
     <select id="sst" aria-label="Filter status SPP"><option value="">Semua status SPP</option><option value="belum_lunas" ${s.status === "belum_lunas" ? "selected" : ""}>Ada Tunggakan</option><option value="lunas" ${s.status === "lunas" ? "selected" : ""}>Lunas (${targetMonths.length}/${targetMonths.length})</option></select>
    </div>
    <div class="tools tools-r">
     <button class="btn gold" data-a="export" data-k="administrasi"><i data-feather="download"></i> Ekspor Excel</button>
     <button class="btn pdf" data-a="pdf" data-kat="spp"><i data-feather="file"></i> Rekap SPP (.pdf)</button>
     <button class="btn out" data-a="print"><i data-feather="printer"></i> Cetak</button>
    </div>
   </div>
   <p class="hint"><b>Tagihan SPP Per Bulan Otomatis</b> (${esc(ymLabel(cfg.spp_dari))} &ndash; ${esc(ymLabel(cfg.spp_sampai))}, ${targetMonths.length} bulan @ ${rp(cfg.spp_tarif)}). Klik status <b>Belum</b> pada bulan tertentu atau tombol <b>Bayar Sisa</b> untuk langsung mencatat pembayaran.</p>
   <div class="tw"><table><thead><tr><th>No</th><th>Nama murid</th><th>Kls</th>${showCols ? targetMonths.map((ym) => `<th style="text-align:center">${esc(ymShort(ym))}</th>`).join("") : "<th>Bulan Belum Dibayar</th>"}<th class="r">Bayar</th><th class="r">Sisa</th><th class="r">Nominal Sisa</th><th class="noprint">Aksi</th></tr></thead>
   <tbody>${
     mView.length
       ? mView
           .map(
             (x, i) => `<tr>
     <td>${mStart + i + 1}</td>
     <td class="b">${esc(x.nama)}</td>
     <td>${esc(x.kelas)}</td>
     ${
       showCols
         ? targetMonths
             .map((ym) =>
               x.sppPaidMap[ym] !== undefined
                 ? `<td style="text-align:center"><span class="m-pill ok">Lunas</span></td>`
                 : rw
                   ? `<td style="text-align:center"><button type="button" class="m-pill due" data-a="bayarspp" data-mid="${x.id}" data-m="${ym}" title="Klik untuk bayar bulan ${esc(ymLabel(ym))}">Belum</button></td>`
                   : `<td style="text-align:center"><span class="m-pill due">Belum</span></td>`,
             )
             .join("")
         : `<td>${x.unpaidMonths.length ? esc(x.unpaidMonths.map(ymShort).join(", ")) : `<span class="m-pill ok">Lunas semua</span>`}</td>`
     }
     <td class="r">${x.nPaid}/${x.nTarget}</td>
     <td class="r b ${x.nSisa > 0 ? "neg" : "pos"}">${x.nSisa}x</td>
     <td class="r b ${x.sppSisa > 0 ? "neg" : "pos"}">${fmtN(x.sppSisa)}</td>
     <td class="act">${x.nSisa > 0 ? (rw ? `<button class="btn s" data-a="bayarspp" data-mid="${x.id}"><i data-feather="plus-circle"></i> Bayar Sisa (${x.nSisa}x)</button>` : `<span class="ro-txt">Belum lunas</span>`) : `<span class="tag">Lunas</span>`}</td>
   </tr>`,
           )
           .join("")
       : `<tr><td class="em" colspan="${showCols ? targetMonths.length + 7 : 8}">${DB.murid.length ? "Tidak ada murid yang cocok dengan filter." : "Belum ada data murid di panel admin."}</td></tr>`
   }</tbody>
   ${matRows.length ? `<tfoot><tr><td colspan="${showCols ? targetMonths.length + 4 : 5}">Total Sisa Tagihan SPP (${matRows.length} murid)</td><td class="r neg">${totSppSisaBln}x</td><td class="r neg">${fmtN(totSppSisa)}</td><td class="noprint"></td></tr></tfoot>` : ""}</table></div>
   ${pager(s, matRows.length, mStart, mPages)}
  </div></div>
  <div class="box sec-sep"><div class="bh">Riwayat Transaksi Pembayaran SPP <small>(${f.length} transaksi tercatat)</small></div><div class="bb">
   <div class="tools noprint">
    <select id="sm" aria-label="Filter periode bulan"><option value="">Semua bulan transaksi</option>${months.map((k) => `<option value="${k}" ${s.bulan === k ? "selected" : ""}>Mencakup ${esc(ymLabel(k))}</option>`).join("")}</select>
   </div>
   <div class="tw"><table><thead><tr><th>No</th><th>Tgl bayar</th><th>Nama murid</th><th>Kelas</th><th>Periode SPP</th><th class="r">Bulan</th><th class="r">Jumlah</th><th>Keterangan</th><th class="noprint">Aksi</th></tr></thead>
   <tbody>${f.length ? f.map((r, i) => `<tr><td>${i + 1}</td><td>${tgl(r.tanggal)}</td><td class="b">${esc(r.siswa)}</td><td>${esc(r.kelas)}</td><td>${esc(periode(r))}</td><td class="r">${nBulan(r.bulan_dari, r.bulan_sampai)}</td><td class="r b pos">${fmtN(r.jumlah)}</td><td>${esc(r.keterangan)}</td><td class="act">${rw ? `<button class="btn s out" data-a="edit" data-k="spp" data-id="${r.id}"><i data-feather="edit-2"></i> Ubah</button> <button class="btn s r" data-a="del" data-k="spp" data-id="${r.id}"><i data-feather="trash-2"></i> Hapus</button>` : `<span class="ro-txt">Hanya baca</span>`}</td></tr>`).join("") : `<tr><td class="em" colspan="9">${DB.spp.length ? "Tidak ada transaksi SPP yang cocok dengan filter." : "Belum ada pembayaran SPP."}</td></tr>`}</tbody>
   ${f.length ? `<tfoot><tr><td colspan="6">Jumlah (${f.length} pembayaran)</td><td class="r pos">${fmtN(tot)}</td><td colspan="2" class="noprint"></td></tr></tfoot>` : ""}</table></div>
  </div></div>`;
}

function tagihanTabView(kat) {
  if (ERR.tagihan) {
    return `<div class="box"><div class="bb"><div class="warnbox"><b>Data ${kat === "lainnya" ? "Tagihan Lain-lain" : kat.toUpperCase()} belum dapat dimuat.</b><p>${esc(ERR.tagihan)}</p>
      <p>Pastikan file <code>database/migrasi_administrasi_murid.sql</code> sudah di-import lewat phpMyAdmin, lalu muat ulang halaman.</p></div></div></div>`;
  }
  const label =
      kat === "lks"
        ? "LKS"
        : kat === "seragam"
          ? "Seragam"
          : "Tagihan Lain-lain",
    labelShort =
      kat === "lks" ? "LKS" : kat === "seragam" ? "Seragam" : "Lain-lain",
    rw = canEdit("spp");
  const s = state.administrasi[kat];
  const f = tagihanFiltered(kat);
  const pages = Math.max(1, Math.ceil(f.length / PER_PAGE));
  if (s.page > pages) s.page = pages;
  const start = state.printAll ? 0 : (s.page - 1) * PER_PAGE;
  const view = state.printAll ? f : f.slice(start, start + PER_PAGE);
  const totTag = r2(f.reduce((a, r) => a + num(r.total_tagihan), 0));
  const totByr = r2(f.reduce((a, r) => a + num(r.total_dibayar), 0));
  const totSisa = r2(f.reduce((a, r) => a + num(r.sisa_tagihan), 0));
  const lainItems =
    kat === "lainnya"
      ? [
          ...new Set([
            ...ITEM_LAINNYA,
            ...DB.harga_lainnya.map((h) => h.nama_item),
            ...DB.tagihan
              .filter((r) => r.kategori === "lainnya")
              .map((r) => r.nama_item),
          ]),
        ]
      : [];
  const serBadge = (r) => {
    if (r.kategori !== "seragam") return "";
    if (!r.ukuran && !r.bagian) return "";
    const txt =
      ITEM_SERAGAM.includes(r.nama_item) || !r.bagian
        ? `Ukuran ${r.ukuran}`
        : `${r.ukuran} · ${r.bagian}`;
    return ` <span class="tag b">${esc(txt)}</span>`;
  };

  return `<div class="box"><div class="bb">
   <div class="adm-bar noprint">
    <div class="tools">
     ${rw ? `<button class="btn" data-a="add" data-k="tagihan" data-kat="${kat}"><i data-feather="plus"></i> Catat ${label}</button>${kat === "lks" ? ` <button class="btn out" data-a="add" data-k="tagihan" data-kat="lks" data-extra="1"><i data-feather="file-plus"></i> Tagihan Tambahan</button>` : ""}` : ""}
     <input id="q" type="search" placeholder="Cari murid / item ${labelShort.toLowerCase()}..." value="${esc(s.q)}" aria-label="Cari" />
    </div>
    <div class="tools tools-r">
     <button class="btn gold" data-a="export" data-k="administrasi"><i data-feather="download"></i> Ekspor Excel</button>
     <button class="btn pdf" data-a="pdf" data-kat="${kat}"><i data-feather="file"></i> Rekap ${labelShort} (.pdf)</button>
     <button class="btn out" data-a="print"><i data-feather="printer"></i> Cetak</button>
    </div>
   </div>
   <div class="adm-filters noprint">
    <select id="tk" aria-label="Filter kelas"><option value="">Semua kelas</option>${KELAS.map((k) => `<option value="${k}" ${s.kelas === k ? "selected" : ""}>Kelas ${k}</option>`).join("")}</select>
    ${
      kat === "lks"
        ? `<select id="tl" aria-label="Filter item LKS"><option value="">Semua item LKS</option>${ITEM_LKS.map((it) => `<option value="${esc(it)}" ${s.item === it ? "selected" : ""}>${esc(it)}</option>`).join("")}</select>`
        : kat === "lainnya"
          ? `<select id="tl" aria-label="Filter item lain-lain"><option value="">Semua item lain-lain</option>${lainItems.map((it) => `<option value="${esc(it)}" ${s.item === it ? "selected" : ""}>${esc(it)}</option>`).join("")}</select>`
          : `
      <select id="ti" aria-label="Filter pilihan seragam"><option value="">Semua pilihan seragam</option>${ITEM_SERAGAM.map((it) => `<option value="${esc(it)}" ${s.item === it ? "selected" : ""}>${esc(it)}</option>`).join("")}</select>
      <select id="tu" aria-label="Filter ukuran seragam"><option value="">Semua ukuran</option>${UKURAN_SERAGAM.map((u) => `<option value="${u}" ${s.ukuran === u ? "selected" : ""}>Ukuran ${u}</option>`).join("")}</select>
    `
    }
    <select id="ts" aria-label="Filter status bayar"><option value="">Semua status bayar</option><option value="belum_lunas" ${s.status === "belum_lunas" ? "selected" : ""}>Belum Lunas (Cicilan/Belum)</option><option value="Belum Bayar" ${s.status === "Belum Bayar" ? "selected" : ""}>Belum Bayar</option><option value="Cicilan" ${s.status === "Cicilan" ? "selected" : ""}>Cicilan</option><option value="Lunas" ${s.status === "Lunas" ? "selected" : ""}>Lunas</option></select>
    ${kat === "lks" || kat === "lainnya" ? `<select id="to" aria-label="Filter sumber"><option value="">Tercatat + Otomatis</option><option value="tercatat" ${s.sumber === "tercatat" ? "selected" : ""}>Sudah Dicatat Saja</option><option value="otomatis" ${s.sumber === "otomatis" ? "selected" : ""}>Otomatis (Belum Input)</option></select>` : ""}
    <select id="ta" aria-label="Filter pengambilan"><option value="">Semua pengambilan</option><option value="Sudah diambil" ${s.ambil === "Sudah diambil" ? "selected" : ""}>Sudah diambil</option><option value="Belum diambil" ${s.ambil === "Belum diambil" ? "selected" : ""}>Belum diambil</option></select>
   </div>
   <p class="hint">${
     kat === "lks"
       ? `Mendukung sistem <b>ambil dulu bayar nanti</b>, <b>mencicil</b>, serta <b>Tagihan Tambahan</b> (TA Sebelumnya &amp; TA Sekarang). Harga mengikuti tab <b>Pengaturan Tagihan</b>.`
       : kat === "seragam"
         ? `Tagihan seragam <b>muncul saat data diinput</b> melalui tombol <b>Catat Seragam</b> (defaultnya tidak ada tagihan otomatis). Mendukung sistem ambil dulu bayar nanti dan mencicil.`
         : `Mencakup <b>Kas Kelas</b> (input manual, tidak otomatis), <b>Kalender</b>, <b>Cetak Soal Tes</b>, <b>Cetak Raport</b>, dan item lain-lain. Mendukung ambil dulu bayar nanti, mencicil, serta tagihan otomatis (selain Kas Kelas) dari tab <b>Pengaturan Tagihan</b>.`
   }</p>
   <div class="tw"><table><thead><tr><th>No</th><th>Tgl catat</th><th>Nama murid</th><th>Kelas</th><th>Item ${labelShort}</th><th class="r">Tagihan</th><th class="r">Sudah bayar</th><th class="r">Sisa</th><th>Status</th><th class="noprint">Aksi</th></tr></thead>
   <tbody>${
     view.length
       ? view
           .map(
             (r, i) => `<tr>
     <td>${start + i + 1}</td>
     <td>${r.otomatis ? "-" : tgl(r.tanggal_ambil)}</td>
     <td class="b">${esc(r.siswa)}</td>
     <td>${esc(r.kelas)}</td>
     <td><b>${esc(r.nama_item)}</b>${serBadge(r)}<span class="sub-meta">${ambilBadge(r.status_ambil)}${r.keterangan ? " &middot; " + esc(r.keterangan) : ""}</span></td>
     <td class="r b">${fmtN(r.total_tagihan)}</td>
     <td class="r pos">${fmtN(r.total_dibayar)}${num(r.jml_cicilan) > 0 ? `<span class="sub-meta">${r.jml_cicilan}x bayar</span>` : ""}</td>
     <td class="r b ${num(r.sisa_tagihan) > 0 ? "neg" : "pos"}">${fmtN(r.sisa_tagihan)}</td>
     <td>${statusBadge(r.status_bayar)}</td>
     <td class="act">${
       r.otomatis
         ? rw
           ? `<button class="btn s" data-a="add" data-k="tagihan" data-kat="${kat}" data-mid="${r.murid_id}" data-auto="1" data-item="${esc(r.nama_item)}" data-harga="${num(r.total_tagihan)}"><i data-feather="plus-circle"></i> Catat / Bayar</button>`
           : `<span class="ro-txt">Otomatis</span>`
         : `<button class="btn s${rw ? "" : " out"}" data-a="cicil" data-id="${r.id}"><i data-feather="credit-card"></i> ${rw && num(r.sisa_tagihan) > 0 ? "Bayar / Cicil" : "Riwayat"}</button>${
             rw
               ? ` <button class="btn s out" data-a="edit" data-k="tagihan" data-id="${r.id}"><i data-feather="edit-2"></i> Ubah</button> <button class="btn s r" data-a="del" data-k="tagihan" data-id="${r.id}"><i data-feather="trash-2"></i> Hapus</button>`
               : ""
           }`
     }
     </td></tr>`,
           )
           .join("")
       : `<tr><td class="em" colspan="10">${DB.murid.length ? (kat === "seragam" ? "Belum ada tagihan seragam yang diinput (atau tidak ada yang cocok dengan filter). Klik Catat Seragam untuk mencatat." : "Tidak ada data yang cocok dengan filter (atur harga pasti / tagihan otomatis di tab Pengaturan Tagihan atau klik Catat untuk menambah).") : `Belum ada data murid di panel admin.`}</td></tr>`
   }</tbody>
   ${f.length ? `<tfoot><tr><td colspan="5">Jumlah (${f.length} tagihan ${labelShort})</td><td class="r">${fmtN(totTag)}</td><td class="r pos">${fmtN(totByr)}</td><td class="r ${totSisa > 0 ? "neg" : "pos"}">${fmtN(totSisa)}</td><td colspan="2" class="noprint"></td></tr></tfoot>` : ""}</table></div>
   ${pager(s, f.length, start, pages)}
  </div></div>`;
}

function pengaturanTabView() {
  if (ERR.cfg) {
    return `<div class="box"><div class="bb"><div class="warnbox"><b>Pengaturan tagihan belum dapat dimuat.</b><p>${esc(ERR.cfg)}</p>
      <p>Pastikan file <code>database/migrasi_administrasi_murid.sql</code> sudah di-import lewat phpMyAdmin, lalu muat ulang halaman.</p></div></div></div>`;
  }
  const cfg = getCfg(),
    rw = canEdit("spp"),
    dis = rw ? "" : "disabled";
  const targetMonths = monthsOf(cfg.spp_dari, cfg.spp_sampai);
  const [dy, dm] = cfg.spp_dari.split("-").map(Number);
  const [sy, sm] = cfg.spp_sampai.split("-").map(Number);
  const ny = new Date().getFullYear();
  const years = [...new Set([ny - 2, ny - 1, ny, ny + 1, ny + 2, dy, sy])].sort(
    (a, b) => a - b,
  );
  const monSel = (id, m) =>
    `<select id="${id}" aria-label="Bulan" ${dis}>${BULAN.map((b, i) => `<option value="${i + 1}" ${m === i + 1 ? "selected" : ""}>${b}</option>`).join("")}</select>`;
  const yrSel = (id, y) =>
    `<select id="${id}" aria-label="Tahun" ${dis}>${years.map((v) => `<option ${v === y ? "selected" : ""}>${v}</option>`).join("")}</select>`;

  return `<div class="cfg-grid">
    <div class="box cfg-box">
     <div class="bh"><i data-feather="calendar"></i> Pengaturan Tagihan Pasti SPP <small>${targetMonths.length} bulan aktif</small></div>
     <div class="bb">
      <p class="hint">Otomatis menghitung sisa tagihan per bulan untuk setiap murid (contoh: baru bayar 1x dari ${targetMonths.length} bulan &rarr; sisa ${Math.max(targetMonths.length - 1, 0)}x).</p>
      <div class="cfg-spp-grid">
       <div class="cfg-f"><label for="cfg_spp_tarif">Tarif SPP / Bulan (Rp)</label><input id="cfg_spp_tarif" type="number" min="0" step="any" value="${cfg.spp_tarif}" ${dis} /></div>
       <div class="cfg-f"><label>Periode Dari Bulan</label><div class="pair">${monSel("cfg_spp_dm", dm)}${yrSel("cfg_spp_dy", dy)}</div></div>
       <div class="cfg-f"><label>Sampai Bulan</label><div class="pair">${monSel("cfg_spp_sm", sm)}${yrSel("cfg_spp_sy", sy)}</div></div>
      </div>
      ${
        rw
          ? `<div class="cfg-presets">
       <button type="button" class="btn s out" data-a="presetspp" data-p="sem1">Semester 1 (Jul-Des ${ny})</button>
       <button type="button" class="btn s out" data-a="presetspp" data-p="sem2">Semester 2 (Jan-Jun ${ny})</button>
       <button type="button" class="btn s out" data-a="presetspp" data-p="tahun">1 Tahun Ajaran (Jul ${ny}-Jun ${ny + 1})</button>
      </div>
      <div class="cfg-act">
       <button type="button" class="btn" data-a="savecfg" data-scope="spp"><i data-feather="save"></i> Simpan Harga &amp; Periode SPP</button>
      </div>`
          : ""
      }
     </div>
    </div>

    <div class="box cfg-box">
     <div class="bh"><i data-feather="book-open"></i> Pengaturan Harga Pasti &amp; Tagihan Tambahan LKS</div>
     <div class="bb">
      <p class="hint">Atur tagihan otomatis LKS utama (isi Rp 0 jika tidak ingin otomatis) dan daftar harga pasti untuk <b>Tagihan Tambahan LKS</b> (TA Sebelumnya &amp; TA Sekarang).</p>
      <div class="cfg-row">
       <div class="cfg-f grow"><label for="cfg_lks_nama">Nama Paket LKS (Tagihan Otomatis)</label><input id="cfg_lks_nama" list="lksNamaSaran" maxlength="150" value="${esc(cfg.lks_nama)}" placeholder="mis. LKS Semester 1 TA Sekarang" ${dis} />
        <datalist id="lksNamaSaran">${ITEM_LKS.map((it) => `<option value="${esc(it)}"></option>`).join("")}<option value="Paket LKS"></option></datalist></div>
       <div class="cfg-f"><label for="cfg_lks_harga">Harga Pasti LKS (Rp)</label><input id="cfg_lks_harga" type="number" min="0" step="any" value="${cfg.lks_harga}" ${dis} /></div>
       ${rw ? `<button type="button" class="btn" data-a="savecfg" data-scope="lks"><i data-feather="save"></i> Simpan</button>` : ""}
      </div>
      <div class="cfg-sub">
       ${
         rw
           ? `<div class="cfg-row">
        <div class="cfg-f grow"><label for="hl_nama">Tagihan Tambahan LKS (Item Semester)</label><select id="hl_nama">${ITEM_LKS.map((it) => `<option value="${esc(it)}">${esc(it)}</option>`).join("")}</select></div>
        <div class="cfg-f"><label for="hl_harga">Harga Pasti (Rp)</label><input id="hl_harga" type="number" min="1" step="any" placeholder="mis. 90000" /></div>
        <button type="button" class="btn" data-a="addhl"><i data-feather="plus"></i> Simpan Harga</button>
       </div>`
           : ""
       }
       ${
         DB.harga_lks.length
           ? `<div class="tw price-tw"><table><thead><tr><th>Item LKS</th><th class="r">Harga Pasti</th><th class="noprint">Aksi</th></tr></thead><tbody>
         ${DB.harga_lks.map((h) => `<tr><td class="b">${esc(h.nama_lks)}</td><td class="r b pos">${rp(h.harga)}</td><td class="act">${rw ? `<button type="button" class="btn s out" data-a="defhl" data-id="${h.id}" title="Jadikan tagihan otomatis LKS utama">Jadikan Otomatis</button> <button type="button" class="btn s r" data-a="delhl" data-id="${h.id}"><i data-feather="trash-2"></i></button>` : `<span class="ro-txt">Hanya baca</span>`}</td></tr>`).join("")}
       </tbody></table></div>`
           : `<p class="hint" style="margin:10px 0 0">Belum ada daftar harga item LKS.</p>`
       }
      </div>
     </div>
    </div>

    <div class="box cfg-box">
     <div class="bh"><i data-feather="shopping-bag"></i> Pengaturan Harga Pasti Seragam <small>Pilihan paten &amp; Ukuran S&ndash;XXL</small></div>
     <div class="bb">
      <p class="hint">Atur daftar harga pasti untuk pilihan seragam paten (<b>Seragam Batik 1 Set</b>, <b>Seragam Batik Atasan</b>, <b>Olahraga</b>, <b>Topi</b>, <b>Dasi</b>) dan ukuran (<b>S&ndash;XXL</b>). <b>Defaultnya tidak ada tagihan otomatis</b> &mdash; tagihan seragam muncul saat data diinput di tab Seragam.</p>
      ${
        rw
          ? `<div class="cfg-row">
       <div class="cfg-f grow"><label for="hs_nama">Pilihan Seragam</label><select id="hs_nama">${ITEM_SERAGAM.map((it) => `<option value="${esc(it)}">${esc(it)}</option>`).join("")}</select></div>
       <div class="cfg-f cfg-f-sm"><label for="hs_ukuran">Ukuran</label><select id="hs_ukuran">${UKURAN_SERAGAM.map((u) => `<option ${u === "M" ? "selected" : ""}>${u}</option>`).join("")}</select></div>
       <div class="cfg-f"><label for="hs_harga">Harga Pasti (Rp)</label><input id="hs_harga" type="number" min="1" step="any" placeholder="mis. 150000" /></div>
       <button type="button" class="btn" data-a="addhs"><i data-feather="plus"></i> Simpan Harga</button>
      </div>`
          : ""
      }
      ${
        DB.harga_seragam.length
          ? `<div class="tw price-tw"><table><thead><tr><th>Pilihan Seragam</th><th>Ukuran</th><th class="r">Harga Pasti</th><th class="noprint">Aksi</th></tr></thead><tbody>
        ${DB.harga_seragam.map((h) => `<tr><td class="b">${esc(h.nama_seragam)}</td><td><span class="tag b">${esc(h.ukuran)}</span></td><td class="r b pos">${rp(h.harga)}</td><td class="act">${rw ? `<button type="button" class="btn s r" data-a="delhs" data-id="${h.id}"><i data-feather="trash-2"></i></button>` : `<span class="ro-txt">Hanya baca</span>`}</td></tr>`).join("")}
      </tbody></table></div>`
          : `<p class="hint" style="margin:10px 0 0">Belum ada daftar harga seragam.</p>`
      }
     </div>
    </div>

    <div class="box cfg-box">
     <div class="bh"><i data-feather="layers"></i> Pengaturan Tagihan Otomatis Lain-lain <small>Selain Kas Kelas</small></div>
     <div class="bb">
      <p class="hint">Atur tagihan otomatis &amp; harga pasti untuk <b>Kalender</b>, <b>Cetak Soal Tes</b>, <b>Cetak Raport</b>, dan item lain-lain. <b>Kas Kelas</b> bersifat manual (tidak otomatis).</p>
      ${
        rw
          ? `<div class="cfg-row">
       <div class="cfg-f grow"><label for="hln_pilihan">Pilihan Item (Selain Kas Kelas)</label><select id="hln_pilihan">${ITEM_LAINNYA_AUTO.map((it) => `<option value="${esc(it)}">${esc(it)}</option>`).join("")}<option value="__manual__">Lainnya (ketik manual)...</option></select></div>
       <div class="cfg-f"><label for="hln_harga">Harga Pasti (Rp)</label><input id="hln_harga" type="number" min="1" step="any" placeholder="mis. 25000" /></div>
       <button type="button" class="btn" data-a="addhln"><i data-feather="plus"></i> Simpan</button>
      </div>
      <div class="cfg-row" id="hln_manualWrap" hidden style="margin-top:8px">
       <div class="cfg-f grow"><label for="hln_nama">Nama Item Lain-lain</label><input id="hln_nama" maxlength="150" placeholder="mis. Foto Ijazah, Sampul Raport (selain Kas Kelas)" /></div>
      </div>
      <label class="chk" style="margin:10px 0 0"><input type="checkbox" id="hln_oto" checked /> Jadikan tagihan otomatis untuk semua murid</label>`
          : ""
      }
      ${
        DB.harga_lainnya.length
          ? `<div class="tw price-tw"><table><thead><tr><th>Item Tagihan</th><th class="r">Harga Pasti</th><th>Mode</th><th class="noprint">Aksi</th></tr></thead><tbody>
        ${DB.harga_lainnya
          .map(
            (h) =>
              `<tr><td class="b">${esc(h.nama_item)}</td><td class="r b pos">${rp(h.harga)}</td><td><span class="tag ${Number(h.otomatis) === 1 && !isKasKelas(h.nama_item) ? "" : "w"}">${Number(h.otomatis) === 1 && !isKasKelas(h.nama_item) ? "Otomatis" : "Manual"}</span></td><td class="act">${
                rw
                  ? `${!isKasKelas(h.nama_item) ? `<button type="button" class="btn s out" data-a="toghln" data-id="${h.id}">${Number(h.otomatis) === 1 ? "Matikan Otomatis" : "Jadikan Otomatis"}</button> ` : ""}<button type="button" class="btn s r" data-a="delhln" data-id="${h.id}"><i data-feather="trash-2"></i></button>`
                  : `<span class="ro-txt">Hanya baca</span>`
              }</td></tr>`,
          )
          .join("")}
      </tbody></table></div>`
          : `<p class="hint" style="margin:10px 0 0">Belum ada pengaturan tagihan lain-lain.</p>`
      }
     </div>
    </div>
  </div>`;
}

function rekapTabView() {
  const s = state.administrasi.rekap;
  const f = rekapMuridData();
  const pages = Math.max(1, Math.ceil(f.length / PER_PAGE));
  if (s.page > pages) s.page = pages;
  const start = state.printAll ? 0 : (s.page - 1) * PER_PAGE;
  const view = state.printAll ? f : f.slice(start, start + PER_PAGE);
  const totSppSisa = r2(f.reduce((a, x) => a + x.sppSisa, 0));
  const totLks = r2(f.reduce((a, x) => a + x.lksTag, 0));
  const totSer = r2(f.reduce((a, x) => a + x.serTag, 0));
  const totLain = r2(f.reduce((a, x) => a + x.lainTag, 0));
  const totLsByr = r2(f.reduce((a, x) => a + x.lsByr, 0));
  const totLsSisa = r2(f.reduce((a, x) => a + x.lsSisa, 0));
  const totSisaAll = r2(f.reduce((a, x) => a + x.totSisaAll, 0));
  return `<div class="box"><div class="bb">
   <div class="pdf-bar">
    <label for="pdfKat"><i data-feather="file-text"></i> Rekap PDF:</label>
    <select id="pdfKat" aria-label="Kategori PDF">
      <option value="all" ${s.pdfKat === "all" ? "selected" : ""}>Lengkap (SPP Otomatis, LKS, Seragam, Lain-lain &amp; Rekap Murid)</option>
      <option value="tagihan" ${s.pdfKat === "tagihan" ? "selected" : ""}>Tagihan LKS, Seragam &amp; Lain-lain + Rekap Murid</option>
      <option value="lks" ${s.pdfKat === "lks" ? "selected" : ""}>LKS Saja</option>
      <option value="seragam" ${s.pdfKat === "seragam" ? "selected" : ""}>Seragam Saja</option>
      <option value="lainnya" ${s.pdfKat === "lainnya" ? "selected" : ""}>Tagihan Lain-lain Saja</option>
      <option value="spp" ${s.pdfKat === "spp" ? "selected" : ""}>Tagihan &amp; Pembayaran SPP Saja</option>
      <option value="rekap_murid" ${s.pdfKat === "rekap_murid" ? "selected" : ""}>Ringkasan Tunggakan per Murid</option>
    </select>
    <select id="pdfSt" aria-label="Status tagihan PDF">
      <option value="" ${s.pdfStatus === "" ? "selected" : ""}>Semua status tagihan</option>
      <option value="belum_lunas" ${s.pdfStatus === "belum_lunas" ? "selected" : ""}>Hanya yang belum lunas / ada tunggakan</option>
      <option value="lunas" ${s.pdfStatus === "lunas" ? "selected" : ""}>Hanya yang sudah lunas</option>
    </select>
    <button class="btn pdf" data-a="pdf" data-kat="custom"><i data-feather="download"></i> Unduh Rekap .PDF</button>
    <button class="btn out" data-a="pdf" data-kat="custom" data-mode="inline"><i data-feather="eye"></i> Pratinjau PDF</button>
   </div>
   <div class="tools">
    <input id="q" type="search" placeholder="Cari nama murid..." value="${esc(s.q)}" aria-label="Cari" />
    <select id="rk" aria-label="Filter kelas"><option value="">Semua kelas</option>${KELAS.map((k) => `<option value="${k}" ${s.kelas === k ? "selected" : ""}>Kelas ${k}</option>`).join("")}</select>
    <select id="rs" aria-label="Filter tunggakan"><option value="">Semua murid</option><option value="belum_lunas" ${s.status === "belum_lunas" ? "selected" : ""}>Ada tunggakan (SPP / LKS / Seragam / Lain-lain)</option><option value="lunas" ${s.status === "lunas" ? "selected" : ""}>Lunas semua tagihan</option></select>
    <button class="btn gold" data-a="export" data-k="administrasi"><i data-feather="download"></i> Ekspor Excel</button>
    <button class="btn out" data-a="print"><i data-feather="printer"></i> Cetak</button>
   </div>
   <p class="hint">Rekap otomatis seluruh murid dari Panel Admin: sisa SPP per bulan (berdasarkan tarif &amp; periode SPP), serta tagihan LKS, Seragam, dan Lain-lain (tercatat maupun otomatis jika diatur).</p>
   <div class="tw"><table><thead><tr><th>No</th><th>Nama murid</th><th>Kelas</th><th>SPP (Bayar / Sisa)</th><th class="r">Sisa SPP</th><th class="r">LKS</th><th class="r">Seragam</th><th class="r">Lain-lain</th><th class="r">Sudah Bayar</th><th class="r">Sisa Tagihan</th><th class="r">Total Tunggakan</th><th class="noprint">Aksi</th></tr></thead>
   <tbody>${
     view.length
       ? view
           .map(
             (x, i) => `<tr>
     <td>${start + i + 1}</td>
     <td class="b">${esc(x.nama)}</td>
     <td>${esc(x.kelas)}</td>
     <td><span class="tag ${x.nSisa > 0 ? "w" : ""}">${x.nPaid}/${x.nTarget} bln (Sisa ${x.nSisa}x)</span></td>
     <td class="r b ${x.sppSisa > 0 ? "neg" : "pos"}">${fmtN(x.sppSisa)}</td>
     <td class="r">${fmtN(x.lksTag)}${x.lksAuto ? `<span class="sub-meta">Otomatis</span>` : ""}</td>
     <td class="r">${fmtN(x.serTag)}${x.serAuto ? `<span class="sub-meta">Otomatis</span>` : ""}</td>
     <td class="r">${fmtN(x.lainTag)}${x.lainAuto ? `<span class="sub-meta">Otomatis</span>` : ""}</td>
     <td class="r pos">${fmtN(x.lsByr)}</td>
     <td class="r ${x.lsSisa > 0 ? "neg" : "pos"}">${fmtN(x.lsSisa)}</td>
     <td class="r b ${x.totSisaAll > 0 ? "neg" : "pos"}">${fmtN(x.totSisaAll)}</td>
     <td class="act"><button class="btn s pdf" data-a="pdf" data-kat="all" data-mid="${x.id}" title="Unduh tagihan PDF murid ini"><i data-feather="file"></i> PDF</button></td>
   </tr>`,
           )
           .join("")
       : `<tr><td class="em" colspan="12">${DB.murid.length ? "Tidak ada murid yang cocok dengan filter." : "Belum ada data murid di panel admin."}</td></tr>`
   }</tbody>
   ${f.length ? `<tfoot><tr><td colspan="4">Total (${f.length} murid)</td><td class="r neg">${fmtN(totSppSisa)}</td><td class="r">${fmtN(totLks)}</td><td class="r">${fmtN(totSer)}</td><td class="r">${fmtN(totLain)}</td><td class="r pos">${fmtN(totLsByr)}</td><td class="r ${totLsSisa > 0 ? "neg" : "pos"}">${fmtN(totLsSisa)}</td><td class="r ${totSisaAll > 0 ? "neg" : "pos"}">${fmtN(totSisaAll)}</td><td class="noprint"></td></tr></tfoot>` : ""}</table></div>
   ${pager(s, f.length, start, pages)}
  </div></div>`;
}

function administrasiPage() {
  const tab = state.administrasi.tab;
  const head = `<div class="ph"><div><h1 class="pt">Administrasi Murid</h1></div><div class="crumb">Beranda / Keuangan / Administrasi Murid</div></div>`;
  const { rows: allStu } = computeStudentAdmin();
  const blmSpp = allStu.filter((x) => x.nSisa > 0).length;
  const blmLks = allStu.filter((x) => x.lksSisa > 0).length;
  const blmSer = allStu.filter((x) => x.serSisa > 0).length;
  const blmLain = allStu.filter((x) => x.lainSisa > 0).length;
  const tabDesc =
    tab === "spp"
      ? `Pembayaran SPP (${describeFilterSpp()})`
      : tab === "lks"
        ? `Tagihan & Cicilan LKS (${describeFilterTagihan("lks")})`
        : tab === "seragam"
          ? `Tagihan & Cicilan Seragam (${describeFilterTagihan("seragam")})`
          : tab === "lainnya"
            ? `Tagihan Lain-lain (${describeFilterTagihan("lainnya")})`
            : tab === "pengaturan"
              ? "Pengaturan Harga & Tagihan"
              : "Rekap Tagihan Murid";
  return `${printHead(`Administrasi Murid - ${tabDesc}`)}${head}
  ${canEdit("spp") ? "" : roBanner("Bendahara SPP")}
  ${ERR.murid ? `<div class="warnbox"><b>Data murid belum dapat dimuat.</b><p>${esc(ERR.murid)}</p><p>Pastikan <code>api/resources.php</code> dan <code>api/index.php</code> sudah diperbarui, lalu muat ulang.</p></div>` : `<div class="sync-bar"><span><i data-feather="refresh-cw"></i> Data nama &amp; kelas murid <b>tersinkron otomatis</b> dari Panel Admin (SDM &rsaquo; Murid): <b>${DB.murid.length} murid</b> terdaftar.</span><button class="btn s pdf" data-a="pdf" data-kat="all"><i data-feather="file"></i> Unduh Rekap Tagihan (.pdf)</button></div>`}
  <div class="tabs adm-tabs noprint" role="tablist">
    <button class="tab ${tab === "spp" ? "on" : ""}" data-a="tab" data-t="spp" role="tab"><i data-feather="calendar"></i> Pembayaran SPP ${blmSpp ? `<span class="cnt">${blmSpp}</span>` : ""}</button>
    <button class="tab ${tab === "lks" ? "on" : ""}" data-a="tab" data-t="lks" role="tab"><i data-feather="book-open"></i> LKS ${blmLks ? `<span class="cnt">${blmLks}</span>` : ""}</button>
    <button class="tab ${tab === "seragam" ? "on" : ""}" data-a="tab" data-t="seragam" role="tab"><i data-feather="shopping-bag"></i> Seragam ${blmSer ? `<span class="cnt">${blmSer}</span>` : ""}</button>
    <button class="tab ${tab === "lainnya" ? "on" : ""}" data-a="tab" data-t="lainnya" role="tab"><i data-feather="layers"></i> Tagihan Lain-lain ${blmLain ? `<span class="cnt">${blmLain}</span>` : ""}</button>
    <button class="tab ${tab === "rekap" ? "on" : ""}" data-a="tab" data-t="rekap" role="tab"><i data-feather="file-text"></i> Rekap Tagihan &amp; PDF</button>
    <button class="tab ${tab === "pengaturan" ? "on" : ""}" data-a="tab" data-t="pengaturan" role="tab"><i data-feather="sliders"></i> Pengaturan Tagihan</button>
  </div>
  ${tab === "spp" ? sppTabView() : tab === "lks" ? tagihanTabView("lks") : tab === "seragam" ? tagihanTabView("seragam") : tab === "lainnya" ? tagihanTabView("lainnya") : tab === "pengaturan" ? pengaturanTabView() : rekapTabView()}`;
}

/* ---------- Laporan & rekap ---------- */
function laporan() {
  const s = state.laporan;
  const ys = new Set(allRows().map((r) => +r.tanggal.slice(0, 4)));
  ys.add(new Date().getFullYear());
  ys.add(+s.tahun);
  const years = [...ys].sort((a, b) => b - a);
  const kat = s.src === "sekolah" ? s.kategori : "";
  const R = rekap(s.src, s.tahun, kat);
  const label =
    s.src === "all"
      ? "Gabungan BOS + Sekolah + Administrasi Murid"
      : SRC[s.src].title + (kat ? " - " + kat : "");
  const katBreak =
    s.src === "sekolah" && !kat
      ? `<div class="box"><div class="bh">Rekap per Kategori Keuangan Sekolah Tahun ${s.tahun}</div><div class="bb"><div class="tw"><table><thead><tr><th>Kategori</th><th class="r">Transaksi</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Selisih ${s.tahun}</th><th class="r">Saldo akhir</th></tr></thead><tbody>
      ${KATEGORI_SEKOLAH.map((k) => {
        const rk = rekap("sekolah", s.tahun, k);
        const nTx = rk.rows.reduce((a, x) => a + x.n, 0);
        return `<tr><td class="b">${esc(k)}</td><td class="r">${nTx}</td><td class="r pos">${fmtN(rk.totalIn)}</td><td class="r neg">${fmtN(rk.totalOut)}</td><td class="r ${rk.totalIn - rk.totalOut < 0 ? "neg" : "pos"}">${fmtN(r2(rk.totalIn - rk.totalOut))}</td><td class="r b">${fmtN(rk.close)}</td></tr>`;
      }).join("")}
      </tbody></table></div></div></div>`
      : "";
  return `${printHead(`Rekap Keuangan ${label} Tahun ${s.tahun}`)}<div class="ph"><div><h1 class="pt">Laporan &amp; Rekap</h1></div><div class="crumb">Beranda / Laporan &amp; Rekap</div></div>
  <div class="mini"><div>Saldo awal ${s.tahun}<b>${rp(R.open)}</b></div><div>Total pemasukan<b>${rp(R.totalIn)}</b></div><div class="neg">Total pengeluaran<b>${rp(R.totalOut)}</b></div><div class="main">Saldo akhir<b>${rp(R.close)}</b></div></div>
  <div class="box"><div class="bb">
   <div class="tools">
    <div class="fl"><select id="lsrc" aria-label="Sumber dana"><option value="all" ${s.src === "all" ? "selected" : ""}>Gabungan BOS + Sekolah + Administrasi Murid</option>${KEYS.map((k) => `<option value="${k}" ${s.src === k ? "selected" : ""}>${SRC[k].title}</option>`).join("")}</select>
    ${s.src === "sekolah" ? `<select id="lkat" aria-label="Kategori Sekolah"><option value="">Semua kategori</option>${KATEGORI_SEKOLAH.map((k) => `<option value="${esc(k)}" ${s.kategori === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select>` : ""}
    <select id="lthn" aria-label="Tahun">${years.map((y) => `<option ${+s.tahun === y ? "selected" : ""}>${y}</option>`).join("")}</select></div>
    <button class="btn gold" data-a="exportlap"><i data-feather="download"></i> Ekspor Excel</button>
    <button class="btn pdf" data-a="pdf" data-kat="all"><i data-feather="file"></i> Rekap Tagihan Murid (.pdf)</button>
    <button class="btn out" data-a="print"><i data-feather="printer"></i> Cetak</button>
   </div>
   <p class="hint">File Excel berisi sheet rekap bulanan beserta buku kas lengkap sumber dana yang dipilih.</p>
   <div class="tw"><table><thead><tr><th>Bulan</th><th class="r">Transaksi</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Selisih</th><th class="r">Saldo akhir</th></tr></thead><tbody>
   ${R.rows.map((x) => `<tr><td>${BULAN[+x.k.slice(5) - 1]}</td><td class="r">${x.n}</td><td class="r pos">${fmtN(x.i)}</td><td class="r neg">${fmtN(x.o)}</td><td class="r ${x.d < 0 ? "neg" : "pos"}">${fmtN(x.d)}</td><td class="r b">${fmtN(x.s)}</td></tr>`).join("")}
   </tbody><tfoot><tr><td>Total ${s.tahun}</td><td class="r">${R.rows.reduce((a, x) => a + x.n, 0)}</td><td class="r pos">${fmtN(R.totalIn)}</td><td class="r neg">${fmtN(R.totalOut)}</td><td class="r">${fmtN(r2(R.totalIn - R.totalOut))}</td><td class="r">${fmtN(R.close)}</td></tr></tfoot></table></div>
  </div></div>${katBreak}`;
}

/* ---------- Profil ---------- */
function profil() {
  const p = ME;
  return `<div class="ph"><div><h1 class="pt">Edit Profil</h1></div><div class="crumb">Beranda / Edit Profil</div></div>
  <div class="box" style="max-width:560px"><div class="bb"><form id="pf">
   <div class="fg"><label for="pn">Nama lengkap</label><input id="pn" value="${esc(p.nama)}" required /></div>
   <div class="fg"><label for="pa">Akun (username)</label><input id="pa" value="${esc(p.username)}" readonly title="Akun diatur oleh admin" /></div>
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

/* ---------- Router ---------- */
const curRoute = () => {
  const r = location.hash.slice(1) || "dashboard";
  if (["spp", "lks", "seragam", "lainnya", "rekap", "pengaturan"].includes(r))
    return "administrasi";
  return MENU.some((m) => m[0] === r) ? r : "dashboard";
};
function syncTabFromHash() {
  const r = location.hash.slice(1);
  if (["spp", "lks", "seragam", "lainnya", "rekap", "pengaturan"].includes(r))
    state.administrasi.tab = r;
}
function render() {
  syncTabFromHash();
  const r = curRoute(),
    v = $("#view");
  v.innerHTML =
    r === "profil"
      ? profil()
      : r === "laporan"
        ? laporan()
        : r === "administrasi"
          ? administrasiPage()
          : SRC[r]
            ? crud(r)
            : dashboard();
  markActive(r);
  icons();
}
async function route(scroll = true) {
  const v = $("#view");
  if (!v.innerHTML)
    v.innerHTML = '<p class="hint" style="padding:20px">Memuat data...</p>';
  try {
    if (curRoute() !== "profil") await loadAll();
    render();
  } catch (e) {
    setSync(true);
    v.innerHTML = `<div class="box"><div class="bb em">${esc(e.message)}</div></div>`;
  }
  $("#side").classList.remove("open");
  if (scroll) window.scrollTo(0, 0);
}
function header() {
  $("#uname").textContent = ME.nama;
  $("#avatar").textContent = (ME.nama[0] || "B").toUpperCase();
  const s = document.querySelector(".user small");
  if (s) {
    s.textContent = tugasLabel();
    s.title = s.textContent;
  }
}

/* ---------- Modal tambah / ubah ---------- */
const modalOpen = () => $("#ov").classList.contains("show");
function showModal(title, html, wide) {
  $("#mt").textContent = title;
  $("#form").innerHTML = html;
  $("#md").classList.toggle("wide", !!wide);
  $("#ov").classList.add("show");
}
function closeForm() {
  if (importing) return;
  $("#ov").classList.remove("show");
  cur = null;
}
function openForm(key, id, opts = {}) {
  if (!canEdit(key))
    return toast("Akses edit ditolak. Data ini bukan bagian tugas Bendahara Anda.");
  if (key === "spp") return openSpp(id, opts);
  if (key === "tagihan")
    return openTagihan(
      opts.kat ||
        (state.administrasi.tab === "seragam"
          ? "seragam"
          : state.administrasi.tab === "lainnya"
            ? "lainnya"
            : "lks"),
      id,
      opts,
    );
  const r = id ? DB[key].find((x) => String(x.id) === String(id)) || {} : {};
  cur = { mode: "form", key, id };
  const jenis = r.jenis || "Pemasukan";
  const curKat = id
    ? katSekolah(r)
    : opts.kat && KATEGORI_SEKOLAH.includes(opts.kat)
      ? opts.kat
      : state.sekolah.kategori || KATEGORI_SEKOLAH[0];
  showModal(
    `${id ? "Ubah" : "Tambah"} transaksi - ${SRC[key].title}`,
    `<div class="fg"><label for="f_tanggal">Tanggal</label><input name="tanggal" id="f_tanggal" type="date" value="${esc(r.tanggal || today())}" required /></div>
     ${
       key === "sekolah"
         ? `<div class="fg"><label for="f_kategori">Kategori</label><select name="kategori" id="f_kategori" required>${KATEGORI_SEKOLAH.map((k) => `<option value="${esc(k)}" ${curKat === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></div>`
         : ""
     }
     <div class="fg"><label for="f_uraian">Uraian</label><input name="uraian" id="f_uraian" maxlength="255" value="${esc(r.uraian || "")}" placeholder="${key === "sekolah" ? "mis. Pemasukan koperasi, Pembelian atribut pramuka" : "mis. Pembelian ATK, Penerimaan BOS tahap 2"}" required /></div>
     <div class="fg"><label>Jenis</label><div class="seg"><label><input type="radio" name="jenis" value="Pemasukan" ${jenis === "Pemasukan" ? "checked" : ""} /><span class="in">Pemasukan</span></label><label><input type="radio" name="jenis" value="Pengeluaran" ${jenis === "Pengeluaran" ? "checked" : ""} /><span class="out">Pengeluaran</span></label></div></div>
     <div class="fg"><label for="f_jumlah">Jumlah (Rp)</label><input name="jumlah" id="f_jumlah" type="number" min="0" step="any" value="${r.jumlah !== undefined ? num(r.jumlah) : ""}" required /><small id="jprev">${r.jumlah !== undefined ? rp(r.jumlah) : ""}</small></div>
     <div class="ft"><button type="button" class="btn r" data-a="cancel">Batal</button><button class="btn">Simpan</button></div>`,
  );
  $("#f_uraian").focus();
}

const sortedMurid = () =>
  [...DB.murid].sort((a, b) =>
    a.kelas === b.kelas
      ? String(a.nama).localeCompare(String(b.nama), "id")
      : String(a.kelas).localeCompare(String(b.kelas)),
  );

/* ----- Form pembayaran SPP ----- */
function openSpp(id, pre = {}) {
  if (ERR.spp)
    return toast(
      "Tabel SPP belum siap. Import database/migrasi_spp.sql terlebih dahulu.",
      6000,
    );
  if (ERR.murid)
    return toast(
      "Data murid belum dapat dimuat. Perbarui api/resources.php & api/index.php lalu muat ulang.",
      6000,
    );
  if (!DB.murid.length)
    return toast(
      "Belum ada data murid. Tambahkan murid lewat panel admin (SDM › Murid).",
      6000,
    );
  const cfg = getCfg();
  const r = id ? DB.spp.find((x) => String(x.id) === String(id)) || {} : {};
  cur = { mode: "form", key: "spp", id };
  const now = new Date(),
    ny = now.getFullYear(),
    nm = now.getMonth() + 1;
  const dari = r.bulan_dari || pre.dari || `${ny}-${pad(nm)}`,
    sampai = r.bulan_sampai || pre.sampai || dari;
  const [dy, dm] = dari.split("-").map(Number),
    [sy, sm] = sampai.split("-").map(Number);
  const ys = new Set([ny - 2, ny - 1, ny, ny + 1, ny + 2, dy, sy]);
  const years = [...ys].sort((a, b) => a - b);
  const mon = (id, m) =>
    `<select id="${id}" aria-label="Bulan">${BULAN.map((b, i) => `<option value="${i + 1}" ${m === i + 1 ? "selected" : ""}>${b}</option>`).join("")}</select>`;
  const yr = (id, y) =>
    `<select id="${id}" aria-label="Tahun">${years.map((v) => `<option ${v === y ? "selected" : ""}>${v}</option>`).join("")}</select>`;
  const list = sortedMurid();
  const sel =
    list.find(
      (m) => String(m.id) === String(r.murid_id || pre.murid_id || ""),
    ) || list[0];
  const tarif = r.jumlah
    ? r2(num(r.jumlah) / nBulan(dari, sampai))
    : cfg.spp_tarif > 0
      ? cfg.spp_tarif
      : "";
  showModal(
    `${id ? "Ubah" : "Catat"} pembayaran SPP`,
    `<div class="fg"><label for="f_murid">Nama murid</label><select id="f_murid">${list.map((m) => `<option value="${m.id}" data-kelas="${esc(m.kelas)}" ${String(m.id) === String(sel.id) ? "selected" : ""}>Kelas ${esc(m.kelas)} - ${esc(m.nama)}</option>`).join("")}</select>
      <small>Daftar murid sinkron dengan data murid di panel admin.</small></div>
     <div class="fg"><label for="f_kelasView">Kelas (otomatis)</label><input id="f_kelasView" value="${esc(sel.kelas)}" readonly /></div>
     <div class="fg2">
      <div class="fg"><label for="f_dm">Pembayaran dari bulan</label><div class="pair">${mon("f_dm", dm)}${yr("f_dy", dy)}</div></div>
      <div class="fg"><label for="f_sm">Sampai bulan</label><div class="pair">${mon("f_sm", sm)}${yr("f_sy", sy)}</div></div>
     </div>
     <div class="fg"><label for="f_tarif">SPP per bulan (Rp)</label><input id="f_tarif" type="number" min="1" step="any" value="${tarif}" required /></div>
     <div class="sppprev" id="sppPrev"></div>
     <div class="fg"><label for="f_tanggal">Tanggal pembayaran</label><input id="f_tanggal" type="date" value="${esc(r.tanggal || today())}" required /></div>
     <div class="fg"><label for="f_ket">Keterangan (opsional)</label><input id="f_ket" maxlength="255" value="${esc(r.keterangan || "")}" placeholder="mis. Dibayar tunai oleh orang tua" /></div>
     <div class="ft"><button type="button" class="btn r" data-a="cancel">Batal</button><button class="btn">Simpan</button></div>`,
  );
  sppPreview();
  $("#f_tarif").focus();
}
/* Hitung periode & total dari isian form */
function sppCalc() {
  const g = (id) => ($("#" + id) ? $("#" + id).value : "");
  const dari = `${g("f_dy")}-${pad(g("f_dm"))}`,
    sampai = `${g("f_sy")}-${pad(g("f_sm"))}`;
  const n = nBulan(dari, sampai),
    tarif = num(g("f_tarif"));
  return {
    dari,
    sampai,
    n,
    tarif,
    total: r2(tarif * n),
    okRange: n >= 1 && n <= MAX_BULAN,
  };
}
function sppPreview() {
  const el = $("#sppPrev");
  if (!el) return;
  const c = sppCalc();
  el.classList.toggle("bad", !c.okRange);
  el.innerHTML = !c.okRange
    ? c.n < 1
      ? "Bulan &quot;sampai&quot; tidak boleh lebih awal dari bulan &quot;dari&quot;."
      : `Rentang maksimal ${MAX_BULAN} bulan.`
    : `Periode: <b>${esc(ymLabel(c.dari))}${c.dari === c.sampai ? "" : " - " + esc(ymLabel(c.sampai))}</b> (${c.n} bulan)<br>Total dibayar: <b>${rp(c.total)}</b>`;
}
/* Validasi lalu susun data kiriman SPP; null bila batal */
function sppFormData() {
  const c = sppCalc();
  if (!c.okRange) {
    toast("Periksa rentang bulan pembayaran.");
    return null;
  }
  if (c.tarif <= 0) {
    toast("SPP per bulan harus lebih dari 0.");
    return null;
  }
  const murid = $("#f_murid").value;
  const bentrok = DB.spp.filter(
    (x) =>
      String(x.murid_id) === String(murid) &&
      String(x.id) !== String(cur.id || "") &&
      x.bulan_dari <= c.sampai &&
      c.dari <= x.bulan_sampai,
  );
  if (
    bentrok.length &&
    !confirm(
      `Murid ini sudah punya pembayaran SPP yang periodenya beririsan:\n\n${bentrok.map((x) => "- " + periode(x)).join("\n")}\n\nTetap simpan?`,
    )
  )
    return null;
  const fd = new FormData();
  fd.append("murid_id", murid);
  fd.append("bulan_dari", c.dari);
  fd.append("bulan_sampai", c.sampai);
  fd.append("tanggal", $("#f_tanggal").value);
  fd.append("jumlah", c.total);
  fd.append("keterangan", $("#f_ket").value);
  return fd;
}

/* ----- Form Tagihan LKS & Seragam (ambil dulu bayar nanti / cicilan + harga pasti) ----- */
function findSeragamPrice(nama, ukuran) {
  const n = String(nama || "")
    .trim()
    .toLowerCase();
  const exact = DB.harga_seragam.find(
    (h) =>
      String(h.nama_seragam).trim().toLowerCase() === n && h.ukuran === ukuran,
  );
  return exact ? num(exact.harga) : 0;
}
function findLksPrice(nama) {
  const n = String(nama || "")
    .trim()
    .toLowerCase();
  const exact = DB.harga_lks.find(
    (h) => String(h.nama_lks).trim().toLowerCase() === n,
  );
  if (exact) return num(exact.harga);
  const cfg = getCfg();
  if (
    String(cfg.lks_nama || "")
      .trim()
      .toLowerCase() === n &&
    cfg.lks_harga > 0
  ) {
    return cfg.lks_harga;
  }
  return 0;
}
function findLainnyaPrice(nama) {
  const n = String(nama || "")
    .trim()
    .toLowerCase();
  const exact = DB.harga_lainnya.find(
    (h) => String(h.nama_item).trim().toLowerCase() === n,
  );
  return exact ? num(exact.harga) : 0;
}
function openTagihan(katDefault, id, pre = {}) {
  if (ERR.tagihan)
    return toast(
      "Tabel tagihan belum siap. Import database/migrasi_administrasi_murid.sql.",
      6000,
    );
  if (ERR.murid) return toast("Data murid belum dapat dimuat.", 6000);
  if (!DB.murid.length)
    return toast(
      "Belum ada data murid. Tambahkan murid lewat panel admin (SDM › Murid).",
      6000,
    );
  const cfg = getCfg();
  const r = id ? DB.tagihan.find((x) => String(x.id) === String(id)) || {} : {};
  const kat = r.kategori || katDefault || "lks";
  const isExtra = !!pre.extra;
  cur = { mode: "form", key: "tagihan", id, paid: num(r.total_dibayar) };
  const list = sortedMurid();
  const sel =
    list.find(
      (m) => String(m.id) === String(r.murid_id || pre.murid_id || ""),
    ) || list[0];
  const initLksItem =
    kat === "lks"
      ? r.nama_item || (isExtra ? ITEM_LKS[0] : cfg.lks_nama || ITEM_LKS[2])
      : cfg.lks_nama || ITEM_LKS[2];
  const initLksPreset = ITEM_LKS.includes(initLksItem)
    ? initLksItem
    : "__manual__";
  const initSerItem =
    kat === "seragam"
      ? r.nama_item || cfg.seragam_nama || ITEM_SERAGAM[0]
      : cfg.seragam_nama || ITEM_SERAGAM[0];
  const serOpts = ITEM_SERAGAM.includes(initSerItem)
    ? ITEM_SERAGAM
    : [initSerItem, ...ITEM_SERAGAM];
  const lainOpts = [
    ...new Set([
      ...ITEM_LAINNYA,
      ...DB.harga_lainnya.map((h) => h.nama_item),
    ]),
  ];
  const initLainItem =
    kat === "lainnya"
      ? r.nama_item || pre.item || lainOpts[0]
      : lainOpts[0];
  const initLainPreset = lainOpts.includes(initLainItem)
    ? initLainItem
    : "__manual__";
  const initUk = r.ukuran || cfg.seragam_ukuran || "M";
  const initTot =
    r.total_tagihan !== undefined
      ? num(r.total_tagihan)
      : kat === "lks"
        ? findLksPrice(initLksItem) ||
          (cfg.lks_harga > 0 && !isExtra ? cfg.lks_harga : "")
        : kat === "seragam"
          ? findSeragamPrice(initSerItem, initUk) || ""
          : pre.harga
            ? num(pre.harga)
            : findLainnyaPrice(initLainItem) || "";
  showModal(
    `${id ? "Ubah" : isExtra ? "Catat Tagihan Tambahan" : "Catat"} ${kat === "lks" ? "Tagihan LKS" : kat === "seragam" ? "Tagihan Seragam" : "Tagihan Lain-lain"}`,
    `<div class="fg2">
      <div class="fg"><label for="t_kat">Kategori</label><select id="t_kat"><option value="lks" ${kat === "lks" ? "selected" : ""}>LKS</option><option value="seragam" ${kat === "seragam" ? "selected" : ""}>Seragam</option><option value="lainnya" ${kat === "lainnya" ? "selected" : ""}>Tagihan Lain-lain</option></select></div>
      <div class="fg"><label for="t_ambil">Status barang / dokumen</label><select id="t_ambil"><option value="Sudah diambil" ${(r.status_ambil || "Sudah diambil") === "Sudah diambil" ? "selected" : ""}>Sudah diambil</option><option value="Belum diambil" ${r.status_ambil === "Belum diambil" ? "selected" : ""}>Belum diambil</option></select></div>
     </div>
     <div class="fg"><label for="f_murid">Nama murid</label><select id="f_murid">${list.map((m) => `<option value="${m.id}" data-kelas="${esc(m.kelas)}" ${String(m.id) === String(sel.id) ? "selected" : ""}>Kelas ${esc(m.kelas)} - ${esc(m.nama)}</option>`).join("")}</select>
       <small>Daftar murid sinkron dengan data murid di panel admin.</small></div>
     <div class="fg2">
      <div class="fg"><label for="f_kelasView">Kelas (otomatis)</label><input id="f_kelasView" value="${esc(sel.kelas)}" readonly /></div>
      <div class="fg"><label for="t_tgl">Tanggal pengambilan / catat</label><input id="t_tgl" type="date" value="${esc(r.tanggal_ambil || today())}" required /></div>
     </div>
     <div id="t_serWrap" ${kat === "seragam" ? "" : "hidden"}>
      ${DB.harga_seragam.length ? `<div class="fg"><label for="t_preset">Ambil dari Daftar Harga Pasti Seragam</label><select id="t_preset"><option value="">-- Pilih kombinasi harga (opsional) --</option>${DB.harga_seragam.map((h) => `<option value="${h.id}">${esc(h.nama_seragam)} | Ukuran ${esc(h.ukuran)} (${rp(h.harga)})</option>`).join("")}</select></div>` : ""}
      <div class="fg2">
        <div class="fg"><label for="t_item_ser">Pilihan Seragam</label><select id="t_item_ser">${serOpts.map((it) => `<option value="${esc(it)}" ${initSerItem === it ? "selected" : ""}>${esc(it)}</option>`).join("")}</select></div>
        <div class="fg"><label for="t_ukuran">Ukuran</label><select id="t_ukuran">${UKURAN_SERAGAM.map((u) => `<option ${initUk === u ? "selected" : ""}>${u}</option>`).join("")}</select></div>
      </div>
     </div>
     <div id="t_lksWrap" ${kat === "lks" ? "" : "hidden"}>
      <div class="fg">
        <label for="t_lks_pilihan">Pilihan Item LKS (Tagihan Tambahan / Semester)</label>
        <select id="t_lks_pilihan">${ITEM_LKS.map((it) => `<option value="${esc(it)}" ${initLksPreset === it ? "selected" : ""}>${esc(it)}</option>`).join("")}<option value="__manual__" ${initLksPreset === "__manual__" ? "selected" : ""}>Lainnya (ketik manual)...</option></select>
      </div>
      <div class="fg" id="t_lks_manualWrap" ${initLksPreset === "__manual__" ? "" : "hidden"}>
        <label for="t_item_lks">Nama item LKS</label>
        <input id="t_item_lks" maxlength="150" value="${esc(initLksItem)}" placeholder="mis. Paket LKS Tambahan" ${kat === "lks" ? "required" : ""} />
      </div>
     </div>
     <div id="t_lainWrap" ${kat === "lainnya" ? "" : "hidden"}>
      <div class="fg">
        <label for="t_lain_pilihan">Pilihan Item Tagihan Lain-lain</label>
        <select id="t_lain_pilihan">${lainOpts.map((it) => `<option value="${esc(it)}" ${initLainPreset === it ? "selected" : ""}>${esc(it)}</option>`).join("")}<option value="__manual__" ${initLainPreset === "__manual__" ? "selected" : ""}>Lainnya (ketik manual)...</option></select>
      </div>
      <div class="fg" id="t_lain_manualWrap" ${initLainPreset === "__manual__" ? "" : "hidden"}>
        <label for="t_item_lain">Nama item tagihan lain-lain</label>
        <input id="t_item_lain" maxlength="150" value="${esc(initLainItem)}" placeholder="mis. Foto Ijazah, Kegiatan Classmeeting" ${kat === "lainnya" ? "required" : ""} />
      </div>
     </div>
     <div class="fg"><label for="t_total">Total tagihan (Rp)</label><input id="t_total" type="number" min="1" step="any" value="${initTot}" required /></div>
     ${
       id
         ? `<div class="sppprev">Sudah dibayar: <b>${rp(r.total_dibayar)}</b> &middot; Sisa saat ini: <b>${rp(r.sisa_tagihan)}</b><br><small>Untuk menambah cicilan, gunakan tombol <b>Bayar / Cicil</b> di tabel.</small></div>`
         : `
     <div class="fg"><label>Sistem Pembayaran Awal</label>
       <div class="seg seg3">
         <label><input type="radio" name="t_mode" value="nanti" checked /><span class="warn">Ambil Dulu, Bayar Nanti</span></label>
         <label><input type="radio" name="t_mode" value="cicil" /><span class="in">Cicilan / DP Awal</span></label>
         <label><input type="radio" name="t_mode" value="lunas" /><span class="in">Bayar Lunas</span></label>
       </div>
     </div>
     <div id="t_payWrap" hidden>
       <div class="fg2">
         <div class="fg"><label for="t_awal">Nominal dibayar sekarang (Rp)</label><input id="t_awal" type="number" min="0" step="any" value="0" /></div>
         <div class="fg"><label for="t_tglBayar">Tanggal bayar</label><input id="t_tglBayar" type="date" value="${today()}" /></div>
       </div>
       <div class="fg2">
         <div class="fg"><label for="t_metode">Metode</label><select id="t_metode"><option value="Tunai">Tunai</option><option value="Transfer">Transfer</option></select></div>
         <div class="fg"><label for="t_ketBayar">Catatan pembayaran</label><input id="t_ketBayar" maxlength="255" placeholder="mis. DP awal / Tunai" /></div>
       </div>
     </div>
     <div class="sppprev" id="tgPrev"></div>`
     }
     <div class="fg"><label for="t_ket">Keterangan (opsional)</label><input id="t_ket" maxlength="255" value="${esc(r.keterangan || "")}" placeholder="mis. Dibayar / dicatat oleh wali murid" /></div>
     <div class="ft"><button type="button" class="btn r" data-a="cancel">Batal</button><button class="btn">Simpan</button></div>`,
  );
  tagihanPreview();
  if (kat === "seragam" && $("#t_item_ser")) $("#t_item_ser").focus();
  else if (kat === "lainnya" && $("#t_lain_pilihan")) $("#t_lain_pilihan").focus();
  else if ($("#t_lks_pilihan")) $("#t_lks_pilihan").focus();
}
function tagihanPreview() {
  const el = $("#tgPrev");
  if (!el) return;
  const tot = num($("#t_total")?.value);
  const modeEl = document.querySelector('input[name="t_mode"]:checked');
  const mode = modeEl ? modeEl.value : "nanti";
  const wrap = $("#t_payWrap");
  if (wrap) wrap.hidden = mode === "nanti";
  const awalInp = $("#t_awal");
  if (awalInp) {
    if (mode === "nanti") awalInp.value = 0;
    else if (mode === "lunas") awalInp.value = tot > 0 ? tot : 0;
    awalInp.readOnly = mode === "lunas";
  }
  const awal =
    mode === "nanti" ? 0 : mode === "lunas" ? tot : num(awalInp?.value);
  const sisa = r2(Math.max(tot - awal, 0));
  const bad = tot > 0 && awal > tot;
  el.classList.toggle("bad", bad);
  if (bad) {
    el.innerHTML = "Pembayaran awal tidak boleh melebihi total tagihan.";
    return;
  }
  const st =
    tot <= 0
      ? "-"
      : awal <= 0
        ? "Belum Bayar (Ambil Dulu Bayar Nanti)"
        : sisa <= 0
          ? "Lunas"
          : "Cicilan";
  el.innerHTML = `Total Tagihan: <b>${rp(tot)}</b> &middot; Dibayar Awal: <b>${rp(awal)}</b><br>Sisa Tagihan: <b>${rp(sisa)}</b> &middot; Status: <b>${st}</b>`;
}
function tagihanFormData() {
  const tot = num($("#t_total").value);
  if (tot <= 0) {
    toast("Total tagihan harus lebih dari 0.");
    return null;
  }
  if (cur.id && tot + 0.001 < (cur.paid || 0)) {
    toast(
      `Total tagihan tidak boleh lebih kecil dari jumlah yang sudah dibayar (${rp(cur.paid)}).`,
    );
    return null;
  }
  const kat = $("#t_kat").value;
  const namaItem =
    kat === "seragam"
      ? $("#t_item_ser")?.value || ITEM_SERAGAM[0]
      : kat === "lainnya"
        ? $("#t_item_lain")?.value || ""
        : $("#t_item_lks")?.value || "";
  if (!String(namaItem).trim()) {
    toast("Nama item wajib diisi.");
    return null;
  }
  const fd = new FormData();
  fd.append("murid_id", $("#f_murid").value);
  fd.append("kategori", kat);
  fd.append("nama_item", namaItem);
  fd.append(
    "ukuran",
    kat === "seragam" && $("#t_ukuran") ? $("#t_ukuran").value : "",
  );
  fd.append("bagian", kat === "seragam" ? seragamBagian(namaItem) : "");
  fd.append("tanggal_ambil", $("#t_tgl").value);
  fd.append("status_ambil", $("#t_ambil").value);
  fd.append("total_tagihan", tot);
  fd.append("keterangan", $("#t_ket").value);
  if (!cur.id) {
    const mode =
      document.querySelector('input[name="t_mode"]:checked')?.value || "nanti";
    const awal =
      mode === "nanti" ? 0 : mode === "lunas" ? tot : num($("#t_awal").value);
    if (mode === "cicil" && awal <= 0) {
      toast(
        "Masukkan nominal DP / cicilan awal (> 0) atau pilih Ambil Dulu Bayar Nanti.",
      );
      return null;
    }
    if (awal > tot) {
      toast("Pembayaran awal tidak boleh melebihi total tagihan.");
      return null;
    }
    if (awal > 0) {
      fd.append("bayar_awal", awal);
      fd.append("tanggal_bayar", $("#t_tglBayar").value || $("#t_tgl").value);
      fd.append("metode_bayar", $("#t_metode").value);
      fd.append("keterangan_bayar", $("#t_ketBayar").value);
    }
  }
  return fd;
}

/* ----- Modal Bayar / Cicil & Riwayat Cicilan LKS/Seragam ----- */
function openCicilan(tagihanId) {
  const rw = canEdit("spp");
  const r = DB.tagihan.find((x) => String(x.id) === String(tagihanId));
  if (!r) return toast("Data tagihan tidak ditemukan.");
  const rows = DB.cicilan
    .filter((c) => String(c.tagihan_id) === String(tagihanId))
    .sort((a, b) =>
      a.tanggal === b.tanggal
        ? Number(b.id) - Number(a.id)
        : a.tanggal < b.tanggal
          ? 1
          : -1,
    );
  const sisa = r2(num(r.sisa_tagihan));
  cur = { mode: "cicilan", tagihanId: r.id, sisa };
  showModal(
    `Pembayaran / Cicilan ${String(r.kategori).toUpperCase()} - ${r.siswa}`,
    `<div class="pay-box">
       <div>Total Tagihan<br><b>${rp(r.total_tagihan)}</b><small>Kelas ${esc(r.kelas)} &middot; ${esc(r.nama_item)}</small></div>
       <div>Sudah Dibayar<br><b class="pos">${rp(r.total_dibayar)}</b><small>${rows.length}x pembayaran</small></div>
       <div class="sisa ${sisa <= 0 ? "ok" : ""}">Sisa Tagihan<br><b>${rp(sisa)}</b><small>${esc(r.status_bayar)}</small></div>
     </div>
     <div class="cicil-head"><span>Riwayat Pembayaran</span>${rw && sisa > 0 ? `<button type="button" class="btn s out" data-a="filllunas">Isi Lunas (${rp(sisa)})</button>` : ""}</div>
     <div class="tw cicil-tw"><table><thead><tr><th>No</th><th>Tanggal</th><th>Metode</th><th class="r">Nominal</th><th>Keterangan</th><th class="noprint">Aksi</th></tr></thead>
     <tbody>${rows.length ? rows.map((c, i) => `<tr><td>${i + 1}</td><td>${tgl(c.tanggal)}</td><td>${esc(c.metode)}</td><td class="r b pos">${fmtN(c.jumlah)}</td><td>${esc(c.keterangan || "-")}</td><td class="act">${rw ? `<button type="button" class="btn s r" data-a="delcicil" data-id="${c.id}" data-tid="${r.id}"><i data-feather="trash-2"></i></button>` : `<span class="ro-txt">-</span>`}</td></tr>`).join("") : `<tr><td class="em" colspan="6">Belum ada pembayaran (Ambil dulu, bayar nanti).</td></tr>`}</tbody></table></div>
     ${
       !rw
         ? `<div class="sppprev">Mode hanya baca. Pembayaran cicilan hanya dapat diubah oleh <b>Bendahara SPP</b>.</div><div class="ft"><button type="button" class="btn" data-a="cancel">Tutup</button></div>`
         : sisa > 0
           ? `
     <div class="fg2">
       <div class="fg"><label for="c_jumlah">Nominal bayar / cicil (Rp)</label><input id="c_jumlah" type="number" min="1" max="${sisa}" step="any" required placeholder="maks. ${sisa}" /></div>
       <div class="fg"><label for="c_tanggal">Tanggal bayar</label><input id="c_tanggal" type="date" value="${today()}" required /></div>
     </div>
     <div class="fg2">
       <div class="fg"><label for="c_metode">Metode</label><select id="c_metode"><option value="Tunai">Tunai</option><option value="Transfer">Transfer</option></select></div>
       <div class="fg"><label for="c_ket">Keterangan</label><input id="c_ket" maxlength="255" value="Cicilan ke-${rows.length + 1}" /></div>
     </div>
     <div class="sppprev" id="cPrev">Sisa setelah pembayaran ini: <b>${rp(sisa)}</b></div>
     <div class="ft"><button type="button" class="btn out" data-a="cancel">Tutup</button><button class="btn">Simpan Pembayaran</button></div>`
           : `<div class="sppprev">Tagihan ini sudah <b>LUNAS</b>.</div><div class="ft"><button type="button" class="btn" data-a="cancel">Tutup</button></div>`
     }`,
    true,
  );
  icons();
  if ($("#c_jumlah")) $("#c_jumlah").focus();
}
function cicilanPreview() {
  const el = $("#cPrev");
  if (!el || !cur || cur.mode !== "cicilan") return;
  const j = num($("#c_jumlah")?.value);
  const bad = j > cur.sisa + 0.001;
  el.classList.toggle("bad", bad);
  if (bad) {
    el.innerHTML = `Nominal melebihi sisa tagihan (${rp(cur.sisa)}).`;
    return;
  }
  const baru = r2(Math.max(cur.sisa - j, 0));
  el.innerHTML = `Dibayar sekarang: <b>${rp(j)}</b> &middot; Sisa setelah bayar: <b>${rp(baru)}</b> ${baru <= 0 && j > 0 ? "(<b>LUNAS</b>)" : ""}`;
}

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!cur) return;
  if (cur.mode === "import") {
    if (!canEdit(cur.key))
      return toast("Akses edit ditolak. Data ini bukan bagian tugas Bendahara Anda.");
    return runImport();
  }
  if (cur.mode === "cicilan") {
    if (!canEdit("spp"))
      return toast("Akses edit ditolak. Khusus Bendahara SPP.");
    const jml = num($("#c_jumlah")?.value);
    if (jml <= 0) return toast("Nominal pembayaran harus lebih dari 0.");
    if (jml > cur.sisa + 0.001)
      return toast(`Nominal melebihi sisa tagihan (${rp(cur.sisa)}).`);
    const fd = new FormData();
    fd.append("tagihan_id", cur.tagihanId);
    fd.append("tanggal", $("#c_tanggal").value);
    fd.append("jumlah", jml);
    fd.append("metode", $("#c_metode").value);
    fd.append("keterangan", $("#c_ket").value);
    const btn = e.submitter;
    if (btn) btn.disabled = true;
    try {
      await req(`${API}?r=cicilan`, { method: "POST", form: fd });
      closeForm();
      toast("Pembayaran cicilan tersimpan");
      await route(false);
    } catch (err) {
      toast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
    return;
  }
  if (cur.mode !== "form") return;
  const { key, id } = cur;
  if (!canEdit(key))
    return toast("Akses edit ditolak. Data ini bukan bagian tugas Bendahara Anda.");
  const fd =
    key === "spp"
      ? sppFormData()
      : key === "tagihan"
        ? tagihanFormData()
        : new FormData(e.target);
  if (!fd) return;
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  try {
    await req(`${API}?r=${key}${id ? `&id=${id}` : ""}`, {
      method: "POST",
      form: fd,
    });
    closeForm();
    toast(
      key === "spp"
        ? "Pembayaran SPP tersimpan"
        : key === "tagihan"
          ? "Tagihan tersimpan"
          : "Transaksi tersimpan",
    );
    await route(false);
  } catch (err) {
    toast(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
});

/* =========================================
   PARSER EXCEL (diuji terpisah, tanpa DOM)
   ========================================= */
/* PARSER:START */
const MON = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  mei: 5,
  may: 5,
  jun: 6,
  jul: 7,
  agu: 8,
  aug: 8,
  ags: 8,
  sep: 9,
  okt: 10,
  oct: 10,
  nov: 11,
  des: 12,
  dec: 12,
};
const validYMD = (y, m, d) => {
  const t = new Date(y, m - 1, d);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
};
function parseTanggal(v) {
  if (v === "" || v == null) return null;
  const mk = (y, m, d) =>
    validYMD(y, m, d)
      ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      : null;
  if (v instanceof Date)
    return mk(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === "number") {
    if (v < 20000 || v > 80000) return null;
    const d = XLSX.SSF.parse_date_code(v);
    return d ? mk(d.y, d.m, d.d) : null;
  }
  const s = String(v).trim();
  let m;
  if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/)))
    return mk(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/)))
    return mk(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})/))) {
    const mo = MON[m[2].toLowerCase().slice(0, 3)];
    return mo ? mk(+m[3], mo, +m[1]) : null;
  }
  return null;
}
function parseJumlah(v) {
  if (typeof v === "number") return v;
  let s = String(v ?? "").trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/^rp\.?\s*/i, ""));
  s = s.replace(/rp\.?/gi, "").replace(/[^\d.,]/g, "");
  if (!s) return NaN;
  const ld = s.lastIndexOf("."),
    lc = s.lastIndexOf(",");
  if (ld > -1 && lc > -1) {
    const dec = ld > lc ? "." : ",",
      th = dec === "." ? "," : ".";
    s = s.split(th).join("").replace(dec, ".");
  } else if (lc > -1) {
    const p = s.split(",");
    s = p.length === 2 && p[1].length <= 2 ? p[0] + "." + p[1] : p.join("");
  } else if (ld > -1) {
    const p = s.split(".");
    s = p.length === 2 && p[1].length <= 2 ? s : p.join("");
  }
  const n = Number(s);
  return isNaN(n) ? NaN : neg ? -n : n;
}
function parseJenis(v) {
  const s = String(v ?? "")
    .toLowerCase()
    .trim();
  if (!s) return null;
  if (/(masuk|terima|income|debit|debet|pendapatan)/.test(s))
    return "Pemasukan";
  if (/(eluar|belanja|biaya|expense|kredit|bayar)/.test(s))
    return "Pengeluaran";
  return undefined;
}
const normH = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
function parseKategoriSekolah(v) {
  const s = String(v ?? "")
    .toLowerCase()
    .trim();
  if (!s) return "";
  if (s === "koperasi") return "Koperasi";
  if (s === "pramuka") return "Pramuka";
  if (s === "amal") return "Amal";
  if (/^kenang/.test(s)) return "Kenang-kenangan";
  if (/^lain/.test(s)) return "Lain-lain";
  return null;
}
/* Mengubah isi sheet (array of array) menjadi daftar transaksi + keterangan kesalahan */
function parseAoa(aoa, offset = 0, isSekolah = false) {
  let hi = -1,
    col = {};
  for (let i = 0; i < Math.min(aoa.length, 20); i++) {
    const h = aoa[i].map(normH);
    const f = (re) => h.findIndex((x) => re.test(x));
    const c = {
      tgl: f(/^(tanggal|tgl)/),
      kat: f(/^(kategori|kat)/),
      ur: f(/(uraian|keterangan|deskripsi|perihal)/),
      jenis: f(/^jenis/),
      jml: f(/^(jumlah|nominal|nilai)/),
      inn: f(/^(pemasukan|penerimaan|debit|debet|masuk)/),
      out: f(/^(pengeluaran|kredit|keluar|belanja)/),
    };
    if (c.tgl > -1 && c.ur > -1 && (c.jml > -1 || c.inn > -1 || c.out > -1)) {
      hi = i;
      col = c;
      break;
    }
  }
  if (hi < 0) return null;
  const rows = [];
  for (let j = hi + 1; j < aoa.length; j++) {
    const a = aoa[j];
    if (a.every((x) => x === "" || x == null)) continue;
    const rawT = a[col.tgl],
      ur = String(a[col.ur] ?? "").trim();
    if (
      (rawT === "" || rawT == null) &&
      (!ur || /^(jumlah|total|saldo)/i.test(ur))
    )
      continue; // baris total / kosong
    const katRaw = isSekolah && col.kat > -1 ? parseKategoriSekolah(a[col.kat]) : "";
    const row = {
      n: offset + j + 1,
      tanggal: parseTanggal(rawT),
      kategori: katRaw === null ? "" : katRaw,
      uraian: ur,
      jenis: null,
      jumlah: null,
      err: "",
    };
    let jenis = null,
      jml = null;
    if (isSekolah && col.kat > -1 && katRaw === null) {
      row.err = "Kategori tidak dikenali (pilih: Koperasi, Pramuka, Amal, Kenang-kenangan, Lain-lain)";
    } else if (col.jml > -1 && col.jenis > -1) {
      jml = parseJumlah(a[col.jml]);
      jenis = parseJenis(a[col.jenis]);
      if (jenis === null) row.err = "Jenis kosong";
      else if (jenis === undefined)
        row.err = "Jenis harus Pemasukan atau Pengeluaran";
    } else if (col.inn > -1 || col.out > -1) {
      const i = col.inn > -1 ? parseJumlah(a[col.inn]) : null,
        o = col.out > -1 ? parseJumlah(a[col.out]) : null;
      if ((i || 0) > 0 && (o || 0) > 0)
        row.err = "Isi salah satu: pemasukan atau pengeluaran";
      else if ((i || 0) > 0 || Number.isNaN(i)) {
        jenis = "Pemasukan";
        jml = i;
      } else if ((o || 0) > 0 || Number.isNaN(o)) {
        jenis = "Pengeluaran";
        jml = o;
      } else row.err = "Jumlah kosong";
    } else {
      jml = parseJumlah(a[col.jml]);
      if (typeof jml === "number" && jml < 0) {
        jenis = "Pengeluaran";
        jml = -jml;
      } else row.err = "Tambahkan kolom Jenis (Pemasukan/Pengeluaran)";
    }
    if (!row.err) {
      if (!row.tanggal) row.err = "Tanggal tidak valid";
      else if (!ur) row.err = "Uraian kosong";
      else if (ur.length > 255) row.err = "Uraian maksimal 255 karakter";
      else if (jml === null || Number.isNaN(jml))
        row.err = "Jumlah tidak valid";
      else if (jml <= 0) row.err = "Jumlah harus lebih dari 0";
      else if (jml > 999999999999) row.err = "Jumlah terlalu besar";
    }
    row.jenis = jenis || "";
    row.jumlah =
      typeof jml === "number" && !Number.isNaN(jml)
        ? Math.round(Math.abs(jml) * 100) / 100
        : null;
    rows.push(row);
  }
  return rows;
}
const dupKey = (r, key = "") =>
  `${key === "sekolah" ? (r.kategori || "Lain-lain") + "|" : ""}${r.tanggal}|${String(r.uraian).trim().toLowerCase()}|${r.jenis}|${Math.round(Number(r.jumlah) * 100)}`;
/* PARSER:END */

/* ---------- Impor Excel (BOS & Keuangan Sekolah) ---------- */
const needXLSX = () => {
  if (window.XLSX) return true;
  toast(
    "Pustaka Excel belum termuat. Periksa koneksi internet lalu muat ulang halaman.",
    5000,
  );
  return false;
};
function pickImport(key) {
  if (key === "spp" || key === "administrasi" || key === "tagihan")
    return toast(
      "Impor Excel hanya untuk Dana BOS dan Keuangan Sekolah.",
      5000,
    );
  if (!needXLSX()) return;
  impKey = key;
  $("#impXlsx").click();
}
$("#impXlsx").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (f.size > 8 * 1024 * 1024)
    return toast("Berkas terlalu besar (maks. 8 MB).");
  let wb;
  try {
    wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
  } catch (err) {
    return toast(
      "Berkas Excel tidak dapat dibaca. Pastikan formatnya .xlsx, .xls atau .csv.",
    );
  }
  let rows = null,
    sheet = "";
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws["!ref"]) continue;
    const off = XLSX.utils.decode_range(ws["!ref"]).s.r;
    const aoa = XLSX.utils.sheet_to_json(ws, {
      header: 1,
      raw: true,
      defval: "",
      blankrows: true,
    });
    const p = parseAoa(aoa, off, impKey === "sekolah");
    if (p && p.length) {
      rows = p;
      sheet = name;
      break;
    }
  }
  if (!rows)
    return toast(
      'Format tidak dikenali. Gunakan kolom: Tanggal, Uraian, Jenis, Jumlah (lihat "Unduh template").',
      6000,
    );
  if (rows.length > 2000)
    return toast(
      "Maksimal 2000 baris per impor. Pecah berkas menjadi beberapa bagian.",
      5000,
    );
  const defKat =
    impKey === "sekolah" ? state.sekolah.kategori || "Lain-lain" : "";
  if (impKey === "sekolah") {
    rows.forEach((r) => {
      if (!r.kategori) r.kategori = defKat;
    });
  }
  const exist = new Set(DB[impKey].map((r) => dupKey(r, impKey)));
  rows.forEach((r) => {
    r.dup = !r.err && exist.has(dupKey(r, impKey));
  });
  cur = {
    mode: "import",
    key: impKey,
    file: f.name,
    sheet,
    rows,
    skipDup: true,
    defKat,
  };
  renderImport();
});
function renderImport() {
  const { key, file, sheet, rows } = cur;
  const isSek = key === "sekolah";
  const bad = rows.filter((r) => r.err),
    dup = rows.filter((r) => r.dup),
    good = rows.filter((r) => !r.err);
  const use = cur.skipDup ? good.filter((r) => !r.dup) : good;
  cur.use = use;
  showModal(
    `Impor Excel - ${SRC[key].title}`,
    `<p class="hint">Berkas <b>${esc(file)}</b> &middot; sheet <b>${esc(sheet)}</b></p>
     <div class="imp-sum"><span>${rows.length} baris terbaca</span><span>${good.length} valid</span>${bad.length ? `<span class="e">${bad.length} bermasalah</span>` : ""}${dup.length ? `<span class="d">${dup.length} kemungkinan duplikat</span>` : ""}</div>
     ${
       isSek
         ? `<div class="fg"><label for="impKat">Kategori default (bila kolom Kategori di Excel kosong / tidak ada)</label><select id="impKat">${KATEGORI_SEKOLAH.map((k) => `<option value="${esc(k)}" ${cur.defKat === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></div>`
         : ""
     }
     ${
       bad.length
         ? `<div class="imp-err"><b>Baris ini akan dilewati:</b><ul>${bad
             .slice(0, 8)
             .map((r) => `<li>Baris ${r.n}: ${esc(r.err)}</li>`)
             .join(
               "",
             )}${bad.length > 8 ? `<li>...dan ${bad.length - 8} baris lainnya</li>` : ""}</ul></div>`
         : ""
     }
     ${dup.length ? `<label class="chk"><input type="checkbox" id="skipDup" ${cur.skipDup ? "checked" : ""} /> Lewati data yang sudah ada (tanggal, ${isSek ? "kategori, " : ""}uraian, jenis, dan jumlah sama)</label>` : ""}
     <div class="tw imp-tw"><table><thead><tr><th>Baris</th><th>Tanggal</th>${isSek ? "<th>Kategori</th>" : ""}<th>Uraian</th><th>Jenis</th><th class="r">Jumlah</th><th>Status</th></tr></thead><tbody>
     ${rows
       .slice(0, 12)
       .map(
         (r) =>
           `<tr><td>${r.n}</td><td>${r.tanggal ? tgl(r.tanggal) : "-"}</td>${isSek ? `<td>${esc(r.kategori || cur.defKat)}</td>` : ""}<td>${esc(r.uraian)}</td><td>${esc(r.jenis)}</td><td class="r">${r.jumlah !== null ? fmtN(r.jumlah) : "-"}</td><td>${r.err ? `<span class="tag n">${esc(r.err)}</span>` : r.dup ? '<span class="tag w">Duplikat</span>' : '<span class="tag">Siap</span>'}</td></tr>`,
       )
       .join("")}
     </tbody></table></div>
     ${rows.length > 12 ? `<p class="hint">Menampilkan 12 dari ${rows.length} baris.</p>` : ""}
     <div id="impProg" hidden><div class="bar"><i id="impBar"></i></div><p class="hint" id="impTxt"></p></div>
     <div class="ft"><button type="button" class="btn r" data-a="cancel" id="impCancel">Batal</button><button class="btn" id="impGo" ${use.length ? "" : "disabled"}><i data-feather="upload"></i> Impor ${use.length} data</button></div>`,
    true,
  );
  icons();
}
async function runImport() {
  const { key, use } = cur;
  if (!use.length) return;
  importing = true;
  $("#impGo").disabled = true;
  $("#impCancel").disabled = true;
  $("#impProg").hidden = false;
  let ok = 0;
  const errs = [];
  for (let i = 0; i < use.length; i++) {
    const r = use[i],
      fd = new FormData();
    fd.append("tanggal", r.tanggal);
    if (key === "sekolah") fd.append("kategori", r.kategori || cur.defKat || "Lain-lain");
    fd.append("uraian", r.uraian);
    fd.append("jenis", r.jenis);
    fd.append("jumlah", r.jumlah);
    try {
      await req(`${API}?r=${key}`, { method: "POST", form: fd });
      ok++;
    } catch (err) {
      errs.push(`Baris ${r.n}: ${err.message}`);
    }
    $("#impBar").style.width = Math.round(((i + 1) / use.length) * 100) + "%";
    $("#impTxt").textContent = `Mengimpor ${i + 1} dari ${use.length}...`;
  }
  importing = false;
  closeForm();
  toast(
    `${ok} transaksi berhasil diimpor` +
      (errs.length ? `, ${errs.length} gagal (${errs[0]})` : ""),
    6000,
  );
  await route(false);
}

/* ---------- Ekspor Excel ---------- */
const serial = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000 + 25569;
};
const fileStamp = () => today();
function sheetBukuKas(key, rows, subtitle, baseRows = DB[key]) {
  const isSek = key === "sekolah";
  const sm = saldoMap(baseRows);
  const data = asc(rows),
    n = data.length,
    last = 4 + n;
  const dec = data.some((r) => num(r.jumlah) % 1 !== 0);
  const z = dec ? "#,##0.00" : "#,##0";
  const aoa = isSek
    ? [
        [`BUKU KAS ${SRC[key].title.toUpperCase()} - ${SCHOOL.toUpperCase()}`],
        [subtitle],
        [],
        [
          "No",
          "Tanggal",
          "Kategori",
          "Uraian",
          "Jenis",
          "Pemasukan",
          "Pengeluaran",
          "Saldo",
        ],
        ...data.map((r, i) => [
          i + 1,
          serial(r.tanggal),
          katSekolah(r),
          r.uraian,
          r.jenis,
          r.jenis === "Pemasukan" ? num(r.jumlah) : "",
          r.jenis === "Pengeluaran" ? num(r.jumlah) : "",
          sm[r.id],
        ]),
        [
          "",
          "",
          "",
          "JUMLAH",
          "",
          n ? { t: "n", v: sum(data, "Pemasukan"), f: `SUM(F5:F${last})` } : 0,
          n ? { t: "n", v: sum(data, "Pengeluaran"), f: `SUM(G5:G${last})` } : 0,
          "",
        ],
        [
          "",
          "",
          "",
          "SALDO PERIODE (Pemasukan - Pengeluaran)",
          "",
          "",
          "",
          { t: "n", v: saldo(data), f: `F${last + 1}-G${last + 1}` },
        ],
      ]
    : [
        [`BUKU KAS ${SRC[key].title.toUpperCase()} - ${SCHOOL.toUpperCase()}`],
        [subtitle],
        [],
        ["No", "Tanggal", "Uraian", "Jenis", "Pemasukan", "Pengeluaran", "Saldo"],
        ...data.map((r, i) => [
          i + 1,
          serial(r.tanggal),
          r.uraian,
          r.jenis,
          r.jenis === "Pemasukan" ? num(r.jumlah) : "",
          r.jenis === "Pengeluaran" ? num(r.jumlah) : "",
          sm[r.id],
        ]),
        [
          "",
          "",
          "JUMLAH",
          "",
          n ? { t: "n", v: sum(data, "Pemasukan"), f: `SUM(E5:E${last})` } : 0,
          n ? { t: "n", v: sum(data, "Pengeluaran"), f: `SUM(F5:F${last})` } : 0,
          "",
        ],
        [
          "",
          "",
          "SALDO PERIODE (Pemasukan - Pengeluaran)",
          "",
          "",
          "",
          { t: "n", v: saldo(data), f: `E${last + 1}-F${last + 1}` },
        ],
      ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const numCols = isSek ? [5, 6, 7] : [4, 5, 6];
  const maxCol = isSek ? 7 : 6;
  for (let r = 4; r < aoa.length; r++) {
    for (const c of [1]) {
      const a = ws[XLSX.utils.encode_cell({ r, c })];
      if (a && typeof a.v === "number") a.z = "dd/mm/yyyy";
    }
    for (const c of numCols) {
      const a = ws[XLSX.utils.encode_cell({ r, c })];
      if (a && typeof a.v === "number") a.z = z;
    }
  }
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: maxCol } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: maxCol } },
  ];
  ws["!cols"] = isSek
    ? [
        { wch: 5 },
        { wch: 13 },
        { wch: 18 },
        { wch: 46 },
        { wch: 13 },
        { wch: 17 },
        { wch: 17 },
        { wch: 17 },
      ]
    : [
        { wch: 5 },
        { wch: 13 },
        { wch: 50 },
        { wch: 13 },
        { wch: 17 },
        { wch: 17 },
        { wch: 17 },
      ];
  return ws;
}
/* Sheet pembayaran SPP: satu baris per pembayaran (nama, kelas, periode, jumlah) */
function sheetSPP(rows, subtitle) {
  const data = [...rows].sort((a, b) =>
    a.tanggal === b.tanggal
      ? Number(a.id) - Number(b.id)
      : a.tanggal < b.tanggal
        ? -1
        : 1,
  );
  const n = data.length,
    last = 4 + n;
  const aoa = [
    [`PEMBAYARAN SPP - ${SCHOOL.toUpperCase()}`],
    [subtitle],
    [],
    [
      "No",
      "Tanggal Bayar",
      "Nama Murid",
      "Kelas",
      "Bulan Dari",
      "Bulan Sampai",
      "Jumlah Bulan",
      "Jumlah (Rp)",
      "Keterangan",
    ],
    ...data.map((r, i) => [
      i + 1,
      serial(r.tanggal),
      r.siswa,
      Number(r.kelas),
      ymLabel(r.bulan_dari),
      ymLabel(r.bulan_sampai),
      nBulan(r.bulan_dari, r.bulan_sampai),
      num(r.jumlah),
      r.keterangan || "",
    ]),
    [
      "",
      "",
      "JUMLAH",
      "",
      "",
      "",
      "",
      n
        ? {
            t: "n",
            v: r2(data.reduce((a, r) => a + num(r.jumlah), 0)),
            f: `SUM(H5:H${last})`,
          }
        : 0,
      "",
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const dec = data.some((r) => num(r.jumlah) % 1 !== 0);
  for (let r = 4; r < aoa.length; r++) {
    const d = ws[XLSX.utils.encode_cell({ r, c: 1 })];
    if (d && typeof d.v === "number") d.z = "dd/mm/yyyy";
    const j = ws[XLSX.utils.encode_cell({ r, c: 7 })];
    if (j && typeof j.v === "number") j.z = dec ? "#,##0.00" : "#,##0";
  }
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
  ];
  ws["!cols"] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 32 },
    { wch: 7 },
    { wch: 16 },
    { wch: 16 },
    { wch: 13 },
    { wch: 16 },
    { wch: 32 },
  ];
  return ws;
}
/* Sheet Tagihan LKS / Seragam */
function sheetTagihan(rows, subtitle, title = "TAGIHAN LKS & SERAGAM") {
  const data = [...rows];
  const n = data.length,
    last = 4 + n;
  const aoa = [
    [`${title} - ${SCHOOL.toUpperCase()}`],
    [subtitle],
    [],
    [
      "No",
      "Tanggal Ambil",
      "Nama Murid",
      "Kelas",
      "Kategori",
      "Item / Ukuran & Pilihan",
      "Status Barang",
      "Total Tagihan (Rp)",
      "Sudah Bayar (Rp)",
      "Sisa Tagihan (Rp)",
      "Status Bayar",
      "Keterangan",
    ],
    ...data.map((r, i) => [
      i + 1,
      r.tanggal_ambil ? serial(r.tanggal_ambil) : "-",
      r.siswa,
      Number(r.kelas),
      String(r.kategori === "lainnya" ? "LAIN-LAIN" : String(r.kategori).toUpperCase()),
      r.kategori === "seragam" && r.ukuran
        ? ITEM_SERAGAM.includes(r.nama_item) || !r.bagian
          ? `${r.nama_item} (Ukuran ${r.ukuran})`
          : `${r.nama_item} (${r.ukuran} - ${r.bagian})`
        : r.nama_item,
      r.status_ambil,
      num(r.total_tagihan),
      num(r.total_dibayar),
      num(r.sisa_tagihan),
      r.status_bayar,
      r.keterangan || "",
    ]),
    [
      "",
      "",
      "JUMLAH",
      "",
      "",
      "",
      "",
      n
        ? {
            t: "n",
            v: r2(data.reduce((a, r) => a + num(r.total_tagihan), 0)),
            f: `SUM(H5:H${last})`,
          }
        : 0,
      n
        ? {
            t: "n",
            v: r2(data.reduce((a, r) => a + num(r.total_dibayar), 0)),
            f: `SUM(I5:I${last})`,
          }
        : 0,
      n
        ? {
            t: "n",
            v: r2(data.reduce((a, r) => a + num(r.sisa_tagihan), 0)),
            f: `SUM(J5:J${last})`,
          }
        : 0,
      "",
      "",
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 4; r < aoa.length; r++) {
    const d = ws[XLSX.utils.encode_cell({ r, c: 1 })];
    if (d && typeof d.v === "number") d.z = "dd/mm/yyyy";
    for (const c of [7, 8, 9]) {
      const a = ws[XLSX.utils.encode_cell({ r, c })];
      if (a && typeof a.v === "number") a.z = "#,##0";
    }
  }
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } },
  ];
  ws["!cols"] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 7 },
    { wch: 10 },
    { wch: 34 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 28 },
  ];
  return ws;
}
function sheetSppKontrol(rows, targetMonths, cfg, subtitle) {
  const n = rows.length,
    last = 4 + n;
  const mCols = targetMonths.map(ymShort);
  const cSisaIdx = 4 + mCols.length;
  const cNomIdx = cSisaIdx + 1;
  const colLet = (idx) => XLSX.utils.encode_col(idx);
  const aoa = [
    [`KONTROL TAGIHAN SPP BULANAN - ${SCHOOL.toUpperCase()}`],
    [subtitle],
    [],
    [
      "No",
      "Nama Murid",
      "Kelas",
      ...mCols,
      "Terbayar",
      "Sisa (x)",
      "Sisa Tagihan SPP (Rp)",
    ],
    ...rows.map((x, i) => [
      i + 1,
      x.nama,
      Number(x.kelas),
      ...targetMonths.map((ym) =>
        x.sppPaidMap[ym] !== undefined ? "Lunas" : "Belum",
      ),
      `${x.nPaid}/${x.nTarget}`,
      x.nSisa,
      x.sppSisa,
    ]),
    [
      "",
      "TOTAL",
      "",
      ...mCols.map(() => ""),
      "",
      n
        ? {
            t: "n",
            v: rows.reduce((a, x) => a + x.nSisa, 0),
            f: `SUM(${colLet(cSisaIdx)}5:${colLet(cSisaIdx)}${last})`,
          }
        : 0,
      n
        ? {
            t: "n",
            v: r2(rows.reduce((a, x) => a + x.sppSisa, 0)),
            f: `SUM(${colLet(cNomIdx)}5:${colLet(cNomIdx)}${last})`,
          }
        : 0,
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 4; r < aoa.length; r++) {
    const a = ws[XLSX.utils.encode_cell({ r, c: cNomIdx })];
    if (a && typeof a.v === "number") a.z = "#,##0";
  }
  const endC = cNomIdx;
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: endC } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: endC } },
  ];
  ws["!cols"] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 7 },
    ...mCols.map(() => ({ wch: 9 })),
    { wch: 10 },
    { wch: 9 },
    { wch: 20 },
  ];
  return ws;
}
function sheetCicilan(rows, subtitle) {
  const data = [...rows].sort((a, b) =>
    a.tanggal === b.tanggal
      ? Number(a.id) - Number(b.id)
      : a.tanggal < b.tanggal
        ? -1
        : 1,
  );
  const n = data.length,
    last = 4 + n;
  const aoa = [
    [`PEMBAYARAN / CICILAN LKS & SERAGAM - ${SCHOOL.toUpperCase()}`],
    [subtitle],
    [],
    [
      "No",
      "Tanggal Bayar",
      "Nama Murid",
      "Kelas",
      "Kategori",
      "Item",
      "Metode",
      "Jumlah (Rp)",
      "Keterangan",
    ],
    ...data.map((r, i) => [
      i + 1,
      serial(r.tanggal),
      r.siswa,
      Number(r.kelas),
      String(r.kategori === "lainnya" ? "LAIN-LAIN" : String(r.kategori).toUpperCase()),
      r.nama_item,
      r.metode,
      num(r.jumlah),
      r.keterangan || "",
    ]),
    [
      "",
      "",
      "JUMLAH",
      "",
      "",
      "",
      "",
      n
        ? {
            t: "n",
            v: r2(data.reduce((a, r) => a + num(r.jumlah), 0)),
            f: `SUM(H5:H${last})`,
          }
        : 0,
      "",
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 4; r < aoa.length; r++) {
    const d = ws[XLSX.utils.encode_cell({ r, c: 1 })];
    if (d && typeof d.v === "number") d.z = "dd/mm/yyyy";
    const j = ws[XLSX.utils.encode_cell({ r, c: 7 })];
    if (j && typeof j.v === "number") j.z = "#,##0";
  }
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
  ];
  ws["!cols"] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 7 },
    { wch: 10 },
    { wch: 28 },
    { wch: 11 },
    { wch: 16 },
    { wch: 28 },
  ];
  return ws;
}
function sheetRekapMurid(rows, subtitle) {
  const n = rows.length,
    last = 4 + n;
  const sumF = (k, l) =>
    n
      ? {
          t: "n",
          v: r2(rows.reduce((a, x) => a + num(x[k]), 0)),
          f: `SUM(${l}5:${l}${last})`,
        }
      : 0;
  const aoa = [
    [`REKAPAN TAGIHAN ADMINISTRASI MURID - ${SCHOOL.toUpperCase()}`],
    [subtitle],
    [],
    [
      "No",
      "Nama Murid",
      "Kelas",
      "SPP (Bayar/Target)",
      "Sisa SPP (x)",
      "Sisa SPP (Rp)",
      "Tagihan LKS",
      "Tagihan Seragam",
      "Tagihan Lain-lain",
      "Sudah Bayar",
      "Sisa Tagihan",
      "Total Tunggakan",
    ],
    ...rows.map((x, i) => [
      i + 1,
      x.nama,
      Number(x.kelas),
      `${x.nPaid}/${x.nTarget}`,
      x.nSisa,
      x.sppSisa,
      x.lksTag,
      x.serTag,
      x.lainTag,
      x.lsByr,
      x.lsSisa,
      x.totSisaAll,
    ]),
    [
      "",
      "TOTAL",
      "",
      "",
      sumF("nSisa", "E"),
      sumF("sppSisa", "F"),
      sumF("lksTag", "G"),
      sumF("serTag", "H"),
      sumF("lainTag", "I"),
      sumF("lsByr", "J"),
      sumF("lsSisa", "K"),
      sumF("totSisaAll", "L"),
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 4; r < aoa.length; r++)
    for (let c = 5; c <= 11; c++) {
      const a = ws[XLSX.utils.encode_cell({ r, c })];
      if (a && typeof a.v === "number") a.z = "#,##0";
    }
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } },
  ];
  ws["!cols"] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 7 },
    { wch: 16 },
    { wch: 11 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
    { wch: 17 },
    { wch: 15 },
    { wch: 15 },
    { wch: 18 },
  ];
  return ws;
}
function sheetRekap(src, tahun, kat = "") {
  const R = rekap(src, tahun, kat);
  const label =
    src === "all"
      ? "Gabungan BOS + Sekolah + Administrasi Murid"
      : SRC[src].title + (kat ? " - " + kat : "");
  const aoa = [
    [
      `REKAP KEUANGAN ${label.toUpperCase()} TAHUN ${tahun} - ${SCHOOL.toUpperCase()}`,
    ],
    [`Dicetak: ${nowStamp()}`],
    [],
    ["Saldo awal tahun", "", R.open],
    [],
    [
      "Bulan",
      "Transaksi",
      "Pemasukan",
      "Pengeluaran",
      "Selisih",
      "Saldo akhir",
    ],
    ...R.rows.map((x) => [BULAN[+x.k.slice(5) - 1], x.n, x.i, x.o, x.d, x.s]),
    [
      "TOTAL",
      R.rows.reduce((a, x) => a + x.n, 0),
      R.totalIn,
      R.totalOut,
      r2(R.totalIn - R.totalOut),
      R.close,
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 3; r < aoa.length; r++)
    for (let c = 1; c <= 5; c++) {
      const a = ws[XLSX.utils.encode_cell({ r, c })];
      if (a && typeof a.v === "number" && !(r > 5 && c === 1))
        a.z = "#,##0.##;-#,##0.##";
    }
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];
  ws["!cols"] = [
    { wch: 18 },
    { wch: 11 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
  ];
  return ws;
}
function sheetRingkas() {
  const R = KEYS.map(ringkasSumber),
    last = 4 + R.length;
  const aoa = [
    [`RINGKASAN KEUANGAN - ${SCHOOL.toUpperCase()}`],
    [`Dicetak: ${nowStamp()}`],
    [],
    ["Sumber dana", "Pemasukan", "Pengeluaran", "Saldo"],
    ...R.map((x) => [SRC[x.k].title, x.i, x.o, x.s]),
    [
      "TOTAL",
      { t: "n", v: r2(R.reduce((a, x) => a + x.i, 0)), f: `SUM(B5:B${last})` },
      { t: "n", v: r2(R.reduce((a, x) => a + x.o, 0)), f: `SUM(C5:C${last})` },
      { t: "n", v: r2(R.reduce((a, x) => a + x.s, 0)), f: `SUM(D5:D${last})` },
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 4; r < aoa.length; r++)
    for (let c = 1; c <= 3; c++) {
      const a = ws[XLSX.utils.encode_cell({ r, c })];
      if (a) a.z = "#,##0.##;-#,##0.##";
    }
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];
  ws["!cols"] = [{ wch: 26 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  return ws;
}
function saveWb(wb, name) {
  XLSX.writeFile(wb, name, { compression: true });
  toast("File Excel diunduh: " + name);
}
function addSumberSheet(wb, k, subtitle) {
  if (k === "administrasi") {
    XLSX.utils.book_append_sheet(
      wb,
      sheetSPP(DB.spp, subtitle),
      "Pembayaran SPP",
    );
    XLSX.utils.book_append_sheet(
      wb,
      sheetTagihan(DB.tagihan, subtitle),
      "Tagihan LKS & Seragam",
    );
    XLSX.utils.book_append_sheet(
      wb,
      sheetCicilan(DB.cicilan, subtitle),
      "Cicilan LKS & Seragam",
    );
    return;
  }
  XLSX.utils.book_append_sheet(
    wb,
    sheetBukuKas(k, DB[k], subtitle),
    SRC[k].title,
  );
}
function exportKey(key) {
  if (!needXLSX()) return;
  if (key === "administrasi" || key === "spp") return exportAdministrasi();
  const rows = filtered(key);
  if (!rows.length) return toast("Tidak ada data untuk diekspor.");
  const kat = key === "sekolah" ? state.sekolah.kategori : "";
  const baseRows =
    key === "sekolah" && kat
      ? DB.sekolah.filter((r) => katSekolah(r) === kat)
      : DB[key];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    sheetBukuKas(
      key,
      rows,
      `Dicetak: ${nowStamp()} | Filter: ${describeFilter(key)} | Kolom saldo = saldo berjalan ${kat ? "kategori " + kat : "seluruh data"}`,
      baseRows,
    ),
    kat ? kat.slice(0, 31) : "Buku Kas",
  );
  const suffix = kat ? "_" + kat.replace(/[^A-Za-z0-9_-]+/g, "_") : "";
  saveWb(
    wb,
    `Buku_Kas_${SRC[key].title.replace(/\s+/g, "_")}${suffix}_${fileStamp()}.xlsx`,
  );
}
function exportAdministrasi() {
  const tab = state.administrasi.tab;
  const wb = XLSX.utils.book_new();
  if (tab === "spp") {
    const { cfg, targetMonths, rows: matRows } = sppMatrixFiltered();
    const rows = sppFiltered();
    if (!matRows.length && !rows.length)
      return toast("Tidak ada data SPP untuk diekspor.");
    XLSX.utils.book_append_sheet(
      wb,
      sheetSppKontrol(
        matRows,
        targetMonths,
        cfg,
        `Dicetak: ${nowStamp()} | Periode: ${ymLabel(cfg.spp_dari)} - ${ymLabel(cfg.spp_sampai)}`,
      ),
      "Kontrol Bulanan",
    );
    XLSX.utils.book_append_sheet(
      wb,
      sheetSPP(rows, `Dicetak: ${nowStamp()} | Filter: ${describeFilterSpp()}`),
      "Riwayat SPP",
    );
    return saveWb(wb, `Pembayaran_SPP_${fileStamp()}.xlsx`);
  }
  if (tab === "lks" || tab === "seragam" || tab === "lainnya") {
    const rows = tagihanFiltered(tab);
    if (!rows.length)
      return toast(
        `Tidak ada data ${tab === "lainnya" ? "Tagihan Lain-lain" : tab.toUpperCase()} untuk diekspor.`,
      );
    const lbl =
      tab === "lks"
        ? "LKS"
        : tab === "seragam"
          ? "Seragam"
          : "Lain-lain";
    XLSX.utils.book_append_sheet(
      wb,
      sheetTagihan(
        rows,
        `Dicetak: ${nowStamp()} | Filter: ${describeFilterTagihan(tab)}`,
        `TAGIHAN ${lbl.toUpperCase()}`,
      ),
      lbl,
    );
    return saveWb(
      wb,
      `Tagihan_${lbl.replace(/[^A-Za-z0-9_-]+/g, "_")}_${fileStamp()}.xlsx`,
    );
  }
  const rows = rekapMuridData();
  if (!rows.length) return toast("Tidak ada data rekap untuk diekspor.");
  XLSX.utils.book_append_sheet(
    wb,
    sheetRekapMurid(rows, `Dicetak: ${nowStamp()} | Sinkron Data Murid Admin`),
    "Rekap Murid",
  );
  XLSX.utils.book_append_sheet(
    wb,
    sheetTagihan(DB.tagihan, `Dicetak: ${nowStamp()} | Tagihan tercatat`),
    "Rincian LKS & Seragam",
  );
  XLSX.utils.book_append_sheet(
    wb,
    sheetSPP(DB.spp, `Dicetak: ${nowStamp()} | Semua SPP`),
    "Pembayaran SPP",
  );
  saveWb(wb, `Administrasi_Murid_${fileStamp()}.xlsx`);
}
function exportAll() {
  if (!needXLSX()) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetRingkas(), "Ringkasan");
  KEYS.forEach((k) =>
    addSumberSheet(wb, k, `Dicetak: ${nowStamp()} | Semua data`),
  );
  saveWb(wb, `Keuangan_${SCHOOL.replace(/\s+/g, "_")}_${fileStamp()}.xlsx`);
}
function exportLaporan() {
  if (!needXLSX()) return;
  const { src, kategori, tahun } = state.laporan;
  const kat = src === "sekolah" ? kategori : "";
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    sheetRekap(src, tahun, kat),
    `Rekap ${tahun}`,
  );
  if (src === "sekolah" && kat) {
    const sekRows = DB.sekolah.filter((r) => katSekolah(r) === kat);
    XLSX.utils.book_append_sheet(
      wb,
      sheetBukuKas(
        "sekolah",
        sekRows,
        `Dicetak: ${nowStamp()} | Kategori: ${kat}`,
        sekRows,
      ),
      kat.slice(0, 31),
    );
  } else {
    (src === "all" ? KEYS : [src]).forEach((k) =>
      addSumberSheet(wb, k, `Dicetak: ${nowStamp()} | Semua data`),
    );
  }
  const suffix = kat ? "_" + kat.replace(/[^A-Za-z0-9_-]+/g, "_") : "";
  saveWb(
    wb,
    `Laporan_Keuangan_${src === "all" ? "Gabungan" : SRC[src].title.replace(/\s+/g, "_")}${suffix}_${tahun}.xlsx`,
  );
}
function downloadTemplate(key = "") {
  if (!needXLSX()) return;
  const isSek = key === "sekolah";
  const aoa = isSek
    ? [
        ["Tanggal", "Kategori", "Uraian", "Jenis", "Jumlah"],
        [serial(today()), "Koperasi", "Penjualan seragam dan ATK koperasi", "Pemasukan", 750000],
        [serial(today()), "Pramuka", "Pembelian perlengkapan kegiatan pramuka", "Pengeluaran", 350000],
      ]
    : [
        ["Tanggal", "Uraian", "Jenis", "Jumlah"],
        [serial(today()), "Penerimaan dana BOS tahap 1", "Pemasukan", 15000000],
        [serial(today()), "Pembelian alat tulis kantor", "Pengeluaran", 250000],
      ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  [1, 2].forEach((r) => {
    ws[XLSX.utils.encode_cell({ r, c: 0 })].z = "dd/mm/yyyy";
    ws[XLSX.utils.encode_cell({ r, c: isSek ? 4 : 3 })].z = "#,##0";
  });
  ws["!cols"] = isSek
    ? [{ wch: 14 }, { wch: 18 }, { wch: 44 }, { wch: 14 }, { wch: 16 }]
    : [{ wch: 14 }, { wch: 46 }, { wch: 14 }, { wch: 16 }];
  const info = XLSX.utils.aoa_to_sheet([
    ["PETUNJUK PENGISIAN"],
    [
      "1. Isi data mulai dari baris ke-2 pada sheet Data. Jangan mengubah nama kolom.",
    ],
    [
      "2. Tanggal: format dd/mm/yyyy atau yyyy-mm-dd (boleh juga sel tanggal Excel).",
    ],
    [
      `3. Kategori (khusus Keuangan Sekolah): ${KATEGORI_SEKOLAH.join(", ")}.`,
    ],
    ["4. Jenis: Pemasukan atau Pengeluaran."],
    [
      "5. Jumlah: angka tanpa tanda Rp (contoh 1500000). Format 1.500.000 juga dibaca.",
    ],
    [
      "6. Alternatif: boleh memakai kolom Pemasukan dan Pengeluaran terpisah (sama seperti hasil Ekspor Excel).",
    ],
    [
      "7. Simpan sebagai .xlsx lalu klik Impor Excel pada halaman Dana BOS atau Keuangan Sekolah.",
    ],
    [
      "8. Pembayaran SPP, LKS, dan Seragam dicatat melalui menu Administrasi Murid.",
    ],
  ]);
  info["!cols"] = [{ wch: 100 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.utils.book_append_sheet(wb, info, "Petunjuk");
  saveWb(wb, isSek ? "Template_Impor_Keuangan_Sekolah.xlsx" : "Template_Impor_Keuangan.xlsx");
}

/* ---------- Cetak ---------- */
function doPrint() {
  state.printAll = true;
  render();
  setTimeout(() => window.print(), 80);
}
window.addEventListener("afterprint", () => {
  if (state.printAll) {
    state.printAll = false;
    render();
  }
});

/* ---------- Event ---------- */
const curState = () =>
  curRoute() === "administrasi"
    ? state.administrasi[state.administrasi.tab]
    : state[curRoute()];

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a,
    key = b.dataset.k || curRoute();
  try {
    if (a === "add")
      openForm(key, null, {
        kat: b.dataset.kat,
        murid_id: b.dataset.mid,
        auto: b.dataset.auto,
        extra: b.dataset.extra,
        item: b.dataset.item,
        harga: b.dataset.harga,
      });
    else if (a === "edit") openForm(key, b.dataset.id);
    else if (a === "bayarspp") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const { rows } = computeStudentAdmin();
      const stu = rows.find((x) => String(x.id) === String(b.dataset.mid));
      const m = b.dataset.m;
      const dari = m || (stu && stu.unpaidMonths[0]) || "";
      const sampai =
        m || (stu && stu.unpaidMonths[stu.unpaidMonths.length - 1]) || dari;
      openSpp(null, { murid_id: b.dataset.mid, dari, sampai });
    } else if (a === "savecfg") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const scope = b.dataset.scope;
      let payload = {};
      if (scope === "spp") {
        payload = {
          spp_tarif: num($("#cfg_spp_tarif").value),
          spp_dari: `${$("#cfg_spp_dy").value}-${pad($("#cfg_spp_dm").value)}`,
          spp_sampai: `${$("#cfg_spp_sy").value}-${pad($("#cfg_spp_sm").value)}`,
        };
      } else if (scope === "lks") {
        payload = {
          lks_nama: $("#cfg_lks_nama").value.trim() || "Paket LKS",
          lks_harga: num($("#cfg_lks_harga").value),
        };
      } else if (scope === "seragam") {
        const serNama = $("#cfg_ser_nama").value || ITEM_SERAGAM[0];
        payload = {
          seragam_nama: serNama,
          seragam_ukuran: $("#cfg_ser_ukuran").value,
          seragam_bagian: seragamBagian(serNama),
          seragam_harga: num($("#cfg_ser_harga").value),
        };
      }
      await req(`${API}?r=pengaturan_adm`, { method: "POST", data: payload });
      toast("Pengaturan harga & tagihan disimpan");
      await route(false);
    } else if (a === "presetspp") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const ny = new Date().getFullYear(),
        p = b.dataset.p;
      const [dari, sampai] =
        p === "sem1"
          ? [`${ny}-07`, `${ny}-12`]
          : p === "sem2"
            ? [`${ny}-01`, `${ny}-06`]
            : [`${ny}-07`, `${ny + 1}-06`];
      await req(`${API}?r=pengaturan_adm`, {
        method: "POST",
        data: {
          spp_dari: dari,
          spp_sampai: sampai,
          spp_tarif: num($("#cfg_spp_tarif").value),
        },
      });
      toast(`Periode SPP diatur: ${ymLabel(dari)} - ${ymLabel(sampai)}`);
      await route(false);
    } else if (a === "addhl") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const nama = $("#hl_nama").value.trim(),
        harga = num($("#hl_harga").value);
      if (!nama) return toast("Pilih item LKS terlebih dahulu.");
      if (harga <= 0) return toast("Harga LKS harus lebih dari 0.");
      const exist = DB.harga_lks.find((h) => h.nama_lks === nama);
      const fd = new FormData();
      fd.append("nama_lks", nama);
      fd.append("harga", harga);
      await req(`${API}?r=harga_lks${exist ? `&id=${exist.id}` : ""}`, {
        method: "POST",
        form: fd,
      });
      toast(exist ? "Harga LKS diperbarui" : "Daftar harga LKS ditambahkan");
      await route(false);
    } else if (a === "defhl") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const h = DB.harga_lks.find((x) => String(x.id) === String(b.dataset.id));
      if (!h) return;
      await req(`${API}?r=pengaturan_adm`, {
        method: "POST",
        data: { lks_nama: h.nama_lks, lks_harga: num(h.harga) },
      });
      toast(`Tagihan otomatis LKS diatur: ${h.nama_lks}`);
      await route(false);
    } else if (a === "delhl") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      if (!confirm("Hapus daftar harga LKS ini?")) return;
      await req(`${API}?r=harga_lks&id=${b.dataset.id}`, {
        method: "DELETE",
      });
      toast("Harga LKS dihapus");
      await route(false);
    } else if (a === "addhs") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const nama = $("#hs_nama").value.trim(),
        ukuran = $("#hs_ukuran").value,
        harga = num($("#hs_harga").value);
      if (!nama) return toast("Pilih jenis seragam terlebih dahulu.");
      if (harga <= 0) return toast("Harga seragam harus lebih dari 0.");
      const bagian = seragamBagian(nama);
      const exist = DB.harga_seragam.find(
        (h) =>
          h.nama_seragam === nama && h.ukuran === ukuran && h.bagian === bagian,
      );
      const fd = new FormData();
      fd.append("nama_seragam", nama);
      fd.append("ukuran", ukuran);
      fd.append("bagian", bagian);
      fd.append("harga", harga);
      await req(`${API}?r=harga_seragam${exist ? `&id=${exist.id}` : ""}`, {
        method: "POST",
        form: fd,
      });
      toast(
        exist ? "Harga seragam diperbarui" : "Daftar harga seragam ditambahkan",
      );
      await route(false);
    } else if (a === "delhs") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      if (!confirm("Hapus daftar harga seragam ini?")) return;
      await req(`${API}?r=harga_seragam&id=${b.dataset.id}`, {
        method: "DELETE",
      });
      toast("Harga seragam dihapus");
      await route(false);
    } else if (a === "addhln") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const pil = $("#hln_pilihan")?.value || "";
      const nama =
        pil === "__manual__" ? ($("#hln_nama")?.value || "").trim() : pil;
      const harga = num($("#hln_harga")?.value);
      const oto = $("#hln_oto")?.checked ? 1 : 0;
      if (!nama) return toast("Pilih atau isi nama item tagihan lain-lain.");
      if (isKasKelas(nama) && oto === 1)
        return toast(
          "Kas Kelas bersifat manual dan tidak dapat dijadikan tagihan otomatis.",
        );
      if (harga <= 0) return toast("Harga tagihan harus lebih dari 0.");
      const exist = DB.harga_lainnya.find(
        (h) => String(h.nama_item).trim().toLowerCase() === nama.toLowerCase(),
      );
      const fd = new FormData();
      fd.append("nama_item", nama);
      fd.append("harga", harga);
      fd.append("otomatis", oto);
      await req(`${API}?r=harga_lainnya${exist ? `&id=${exist.id}` : ""}`, {
        method: "POST",
        form: fd,
      });
      toast(
        exist
          ? "Pengaturan tagihan lain-lain diperbarui"
          : "Pengaturan tagihan lain-lain disimpan",
      );
      await route(false);
    } else if (a === "toghln") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      const h = DB.harga_lainnya.find(
        (x) => String(x.id) === String(b.dataset.id),
      );
      if (!h) return;
      const nextOto = Number(h.otomatis) === 1 ? 0 : 1;
      if (isKasKelas(h.nama_item) && nextOto === 1)
        return toast(
          "Kas Kelas bersifat manual dan tidak dapat dijadikan tagihan otomatis.",
        );
      const fd = new FormData();
      fd.append("nama_item", h.nama_item);
      fd.append("harga", num(h.harga));
      fd.append("otomatis", nextOto);
      await req(`${API}?r=harga_lainnya&id=${h.id}`, {
        method: "POST",
        form: fd,
      });
      toast(
        nextOto
          ? `Tagihan otomatis diaktifkan untuk ${h.nama_item}`
          : `Tagihan otomatis dimatikan untuk ${h.nama_item}`,
      );
      await route(false);
    } else if (a === "delhln") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      if (!confirm("Hapus pengaturan item tagihan lain-lain ini?")) return;
      await req(`${API}?r=harga_lainnya&id=${b.dataset.id}`, {
        method: "DELETE",
      });
      toast("Item tagihan lain-lain dihapus");
      await route(false);
    } else if (a === "cicil") openCicilan(b.dataset.id);
    else if (a === "filllunas" && cur && cur.mode === "cicilan") {
      if ($("#c_jumlah")) {
        $("#c_jumlah").value = cur.sisa;
        cicilanPreview();
      }
      if ($("#c_ket") && /^Cicilan ke-/.test($("#c_ket").value))
        $("#c_ket").value = "Pelunasan";
    } else if (a === "delcicil") {
      if (!canEdit("spp"))
        return toast("Akses edit ditolak. Khusus Bendahara SPP.");
      if (!confirm("Hapus riwayat pembayaran cicilan ini?")) return;
      await req(`${API}?r=cicilan&id=${b.dataset.id}`, { method: "DELETE" });
      toast("Pembayaran cicilan dihapus");
      await route(false);
      openCicilan(b.dataset.tid);
    } else if (a === "sekat") {
      state.sekolah.kategori = b.dataset.kat || "";
      state.sekolah.page = 1;
      render();
    } else if (a === "tab") {
      state.administrasi.tab = b.dataset.t;
      render();
    } else if (a === "pdf") {
      const tab = state.administrasi.tab;
      const rs = state.administrasi.rekap;
      let kat = b.dataset.kat || "all";
      let kelas = "",
        status = "",
        q = "";
      if (kat === "custom") {
        kat = rs.pdfKat;
        status = rs.pdfStatus;
        kelas = rs.kelas;
        q = rs.q;
      } else if (curRoute() === "administrasi" && !b.dataset.mid) {
        const ts = state.administrasi[tab] || {};
        kelas = ts.kelas || "";
        status = ts.status || "";
        q = ts.q || "";
      }
      const url = pdfUrl({
        kategori: kat,
        kelas,
        status,
        murid_id: b.dataset.mid || "",
        q,
        mode: b.dataset.mode || "download",
      });
      if (b.dataset.mode === "inline") window.open(url, "_blank");
      else {
        location.href = url;
        toast("Mengunduh rekapan tagihan (.pdf)...");
      }
    } else if (a === "cancel") closeForm();
    else if (a === "export") exportKey(key);
    else if (a === "exportall") exportAll();
    else if (a === "exportlap") exportLaporan();
    else if (a === "template") downloadTemplate(b.dataset.k || curRoute());
    else if (a === "impxlsx") {
      if (!canEdit(key))
        return toast("Akses edit ditolak. Data ini bukan bagian tugas Bendahara Anda.");
      pickImport(key);
    }
    else if (a === "print") doPrint();
    else if (a === "pg") {
      curState().page = Number(b.dataset.p);
      render();
    } else if (a === "del") {
      if (!canEdit(key))
        return toast("Akses edit ditolak. Data ini bukan bagian tugas Bendahara Anda.");
      const raw = DB[key].find((x) => String(x.id) === b.dataset.id);
      const r = raw && key === "spp" ? sppTx(raw) : raw;
      const label =
        key === "spp"
          ? "pembayaran SPP"
          : key === "tagihan"
            ? `tagihan ${raw ? String(raw.kategori).toUpperCase() : ""} (${raw ? raw.siswa + " - " + raw.nama_item : ""})`
            : "transaksi";
      const detail =
        key === "tagihan" && r
          ? `${tgl(r.tanggal_ambil)} - ${r.siswa} (${rp(r.total_tagihan)})`
          : r
            ? `${tgl(r.tanggal)} - ${r.uraian} (${rp(r.jumlah)})`
            : "";
      if (
        !confirm(
          `Hapus ${label} ini?${key === "tagihan" ? "\n(Semua riwayat cicilan tagihan ini juga akan terhapus)" : ""}\n\n${detail}`,
        )
      )
        return;
      await req(`${API}?r=${key}&id=${b.dataset.id}`, { method: "DELETE" });
      toast(
        key === "spp"
          ? "Pembayaran SPP dihapus"
          : key === "tagihan"
            ? "Tagihan dihapus"
            : "Transaksi dihapus",
      );
      await route(false);
    }
  } catch (err) {
    toast(err.message);
  }
});
document.addEventListener("input", (e) => {
  const id = e.target.id;
  if (id === "f_jumlah") {
    const p = $("#jprev");
    if (p) p.textContent = e.target.value ? rp(e.target.value) : "";
    return;
  }
  if (id === "f_tarif") {
    sppPreview();
    return;
  }
  if (id === "t_total" || id === "t_awal") {
    tagihanPreview();
    return;
  }
  if (id === "c_jumlah") {
    cicilanPreview();
    return;
  }
  const st = curState();
  if (id !== "q" || !st) return;
  const pos = e.target.selectionStart;
  st.q = e.target.value;
  st.page = 1;
  render();
  const q = $("#q");
  q.focus();
  q.setSelectionRange(pos, pos);
});
document.addEventListener("change", (e) => {
  const key = curRoute(),
    id = e.target.id;
  if (id === "impKat" && cur && cur.mode === "import") {
    const prevDef = cur.defKat;
    cur.defKat = e.target.value;
    cur.rows.forEach((r) => {
      if (!r.kategori || r.kategori === prevDef) r.kategori = cur.defKat;
    });
    const exist = new Set(DB[cur.key].map((r) => dupKey(r, cur.key)));
    cur.rows.forEach((r) => {
      r.dup = !r.err && exist.has(dupKey(r, cur.key));
    });
    renderImport();
    return;
  }
  if (id === "skipDup" && cur && cur.mode === "import") {
    cur.skipDup = e.target.checked;
    renderImport();
    return;
  }
  if (id === "f_murid") {
    const o = e.target.selectedOptions[0];
    $("#f_kelasView").value = o ? o.dataset.kelas : "";
    return;
  }
  if (["f_dm", "f_dy", "f_sm", "f_sy"].includes(id)) {
    sppPreview();
    return;
  }
  if (id === "t_preset") {
    const h = DB.harga_seragam.find(
      (x) => String(x.id) === String(e.target.value),
    );
    if (h) {
      if ($("#t_item_ser")) $("#t_item_ser").value = h.nama_seragam;
      if ($("#t_ukuran")) $("#t_ukuran").value = h.ukuran;
      if ($("#t_total")) $("#t_total").value = num(h.harga);
      tagihanPreview();
    }
    return;
  }
  if (id === "t_item_ser" || id === "t_ukuran") {
    if ($("#t_kat")?.value === "seragam" && !cur?.id) {
      const nama = $("#t_item_ser")?.value,
        uk = $("#t_ukuran")?.value;
      const p = findSeragamPrice(nama, uk);
      if (p > 0 && $("#t_total")) $("#t_total").value = p;
      tagihanPreview();
    }
    return;
  }
  if (id === "hln_pilihan") {
    const manual = e.target.value === "__manual__";
    if ($("#hln_manualWrap")) $("#hln_manualWrap").hidden = !manual;
    if (manual && $("#hln_nama")) $("#hln_nama").focus();
    return;
  }
  if (id === "t_lks_pilihan") {
    const val = e.target.value;
    const manual = val === "__manual__";
    if ($("#t_lks_manualWrap")) $("#t_lks_manualWrap").hidden = !manual;
    if (!manual && $("#t_item_lks")) {
      $("#t_item_lks").value = val;
      if (!cur?.id) {
        const p = findLksPrice(val);
        if (p > 0 && $("#t_total")) $("#t_total").value = p;
      }
      tagihanPreview();
    } else if (manual && $("#t_item_lks")) {
      $("#t_item_lks").value = "";
      $("#t_item_lks").focus();
    }
    return;
  }
  if (id === "t_lain_pilihan") {
    const val = e.target.value;
    const manual = val === "__manual__";
    if ($("#t_lain_manualWrap")) $("#t_lain_manualWrap").hidden = !manual;
    if (!manual && $("#t_item_lain")) {
      $("#t_item_lain").value = val;
      if (!cur?.id) {
        const p = findLainnyaPrice(val);
        if (p > 0 && $("#t_total")) $("#t_total").value = p;
      }
      tagihanPreview();
    } else if (manual && $("#t_item_lain")) {
      $("#t_item_lain").value = "";
      $("#t_item_lain").focus();
    }
    return;
  }
  if (e.target.name === "t_mode" || id === "t_kat") {
    if (id === "t_kat") {
      const k = e.target.value,
        cfg = getCfg();
      if ($("#t_serWrap")) $("#t_serWrap").hidden = k !== "seragam";
      if ($("#t_lksWrap")) $("#t_lksWrap").hidden = k !== "lks";
      if ($("#t_lainWrap")) $("#t_lainWrap").hidden = k !== "lainnya";
      if ($("#t_item_lks")) $("#t_item_lks").required = k === "lks";
      if ($("#t_item_lain")) $("#t_item_lain").required = k === "lainnya";
      if (!cur?.id) {
        if (k === "lks") {
          const item = $("#t_item_lks")?.value || cfg.lks_nama || ITEM_LKS[2];
          if ($("#t_lks_pilihan"))
            $("#t_lks_pilihan").value = ITEM_LKS.includes(item)
              ? item
              : "__manual__";
          if ($("#t_lks_manualWrap"))
            $("#t_lks_manualWrap").hidden = ITEM_LKS.includes(item);
          if ($("#t_item_lks")) $("#t_item_lks").value = item;
          const p = findLksPrice(item) || cfg.lks_harga;
          if ($("#t_total") && p > 0) $("#t_total").value = p;
        } else if (k === "lainnya") {
          const pil = $("#t_lain_pilihan")?.value;
          const item =
            pil && pil !== "__manual__"
              ? pil
              : $("#t_item_lain")?.value || ITEM_LAINNYA[0];
          if ($("#t_item_lain")) $("#t_item_lain").value = item;
          const p = findLainnyaPrice(item);
          if ($("#t_total")) $("#t_total").value = p > 0 ? p : "";
        } else {
          const item = $("#t_item_ser")?.value || cfg.seragam_nama;
          const uk = $("#t_ukuran")?.value || cfg.seragam_ukuran;
          if ($("#t_item_ser")) $("#t_item_ser").value = item;
          const p = findSeragamPrice(item, uk);
          if ($("#t_total") && p > 0) $("#t_total").value = p;
        }
      }
    }
    tagihanPreview();
    return;
  }
  if (key === "administrasi") {
    const tab = state.administrasi.tab,
      ts = state.administrasi[tab];
    if (tab === "spp" && (id === "sk" || id === "sm" || id === "sst")) {
      ts[id === "sk" ? "kelas" : id === "sm" ? "bulan" : "status"] =
        e.target.value;
      ts.page = 1;
      render();
    } else if (
      (tab === "lks" || tab === "seragam" || tab === "lainnya") &&
      (id === "tk" ||
        id === "tl" ||
        id === "ti" ||
        id === "tu" ||
        id === "ts" ||
        id === "ta" ||
        id === "to")
    ) {
      const fieldMap = {
        tk: "kelas",
        tl: "item",
        ti: "item",
        tu: "ukuran",
        ts: "status",
        ta: "ambil",
        to: "sumber",
      };
      ts[fieldMap[id]] = e.target.value;
      ts.page = 1;
      render();
    } else if (tab === "rekap") {
      if (id === "rk" || id === "rs") {
        ts[id === "rk" ? "kelas" : "status"] = e.target.value;
        ts.page = 1;
        render();
      } else if (id === "pdfKat") ts.pdfKat = e.target.value;
      else if (id === "pdfSt") ts.pdfStatus = e.target.value;
    }
  } else if (SRC[key] && (id === "fj" || id === "fb")) {
    state[key][id === "fj" ? "jenis" : "bulan"] = e.target.value;
    state[key].page = 1;
    render();
  } else if (key === "laporan" && (id === "lsrc" || id === "lkat" || id === "lthn")) {
    if (id === "lsrc") {
      state.laporan.src = e.target.value;
      if (state.laporan.src !== "sekolah") state.laporan.kategori = "";
    } else if (id === "lkat") {
      state.laporan.kategori = e.target.value;
    } else {
      state.laporan.tahun = e.target.value;
    }
    render();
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
$("#refresh").addEventListener("click", async () => {
  const b = $("#refresh");
  b.classList.add("spin");
  await route(false);
  b.classList.remove("spin");
  toast("Data diperbarui dari database");
});
$("#logout").addEventListener("click", async () => {
  if (!confirm("Keluar dari panel bendahara?")) return;
  try {
    await req(`${AUTH}?action=logout`, { method: "POST" });
  } catch (e) {}
  location.href = LOGIN_URL;
});
window.addEventListener("hashchange", () => route());

/* ---------- Sinkron otomatis dengan database (perubahan dari panel admin) ---------- */
async function autoSync() {
  if (document.hidden || modalOpen() || importing || curRoute() === "profil")
    return;
  const ae = document.activeElement;
  if (
    ae &&
    /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) &&
    $("#view").contains(ae)
  )
    return;
  try {
    if (await loadAll()) render();
  } catch (e) {
    setSync(true);
  }
}
setInterval(autoSync, SYNC_MS);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) autoSync();
});
window.addEventListener("focus", autoSync);

/* ---------- Mulai: cek sesi ke server ---------- */
(async () => {
  try {
    ME = await req(`${AUTH}?action=me`);
  } catch (e) {
    return toast(e.message);
  }
  if (!(ME.akses || []).includes("bendahara"))
    return location.replace(LOGIN_URL);
  CSRF = ME.csrf;
  buildMenu();
  header();
  route();
})();
