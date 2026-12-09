/* =========================================
   LOGIN MI CEMANGGAL (admin, guru, bendahara)
   Verifikasi dilakukan di server (../api/auth.php):
   kata sandi di-hash bcrypt, sesi PHP, batas percobaan login.
   ========================================= */
const AUTH = "../api/auth.php";
const ROLES = {
  admin: {
    lbl: "Username admin",
    ph: "admin",
    hint: "Gunakan username dan kata sandi administrator.",
    btn: "Masuk ke Panel Admin",
  },
  guru: {
    lbl: "Akun guru",
    ph: "nama.guru",
    hint: "Gunakan akun dan kata sandi yang dibuat oleh admin.",
    btn: "Masuk ke Panel Guru",
  },
  bendahara: {
    lbl: "Akun bendahara / guru berjabatan Bendahara",
    ph: "bendahara",
    hint: "Guru berjabatan Bendahara BOS/SPP/Sekolah masuk memakai akun gurunya.",
    btn: "Masuk ke Panel Bendahara",
  },
};

const $ = (s) => document.querySelector(s);
let role = "admin";

const icons = () => window.feather && feather.replace();
function pesan(t, ok) {
  const a = $("#alert");
  a.textContent = t;
  a.hidden = !t;
  a.className = "alert" + (ok ? " ok" : "");
}

/* ---------- Tab peran ---------- */
function setRole(r) {
  role = r;
  const c = ROLES[r];
  document.querySelectorAll(".tab").forEach((t) => {
    const on = t.dataset.role === r;
    t.classList.toggle("on", on);
    t.setAttribute("aria-selected", on);
  });
  $("#lblAkun").textContent = c.lbl;
  $("#akun").placeholder = c.ph;
  $("#hint").textContent = c.hint;
  $("#goTxt").textContent = c.btn;
  $("#loginForm").reset();
  pesan("");
  $("#akun").focus();
}
document
  .querySelectorAll(".tab")
  .forEach((t) => t.addEventListener("click", () => setRole(t.dataset.role)));
$("#eye").addEventListener("click", () => {
  const p = $("#pw"),
    show = p.type === "password";
  p.type = show ? "text" : "password";
  $("#eye").innerHTML = `<i data-feather="${show ? "eye-off" : "eye"}"></i>`;
  icons();
});

/* ---------- Kirim login ---------- */
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const akun = $("#akun").value,
    pw = $("#pw").value;
  if (!akun.trim() || !pw) return pesan("Akun dan kata sandi wajib diisi.");
  $("#go").disabled = true;
  try {
    const res = await fetch(AUTH + "?action=login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, akun, pw }),
    });
    const j = await res.json();
    if (!j.ok) {
      $("#go").disabled = false;
      return pesan(j.error || "Login gagal.");
    }
    pesan("Berhasil masuk. Mengalihkan...", true);
    setTimeout(() => (location.href = j.data.redirect), 600);
  } catch (err) {
    $("#go").disabled = false;
    pesan(
      "Tidak dapat terhubung ke server. Pastikan Apache dan MySQL di XAMPP menyala.",
    );
  }
});

/* ---------- Mulai ---------- */
const awal = (
  new URLSearchParams(location.search).get("role") || location.hash.slice(1)
).toLowerCase();
icons();
if (ROLES[awal]) setRole(awal);
