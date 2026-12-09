// =========================================
// HALAMAN PPDB (pages/ppdb.html)
// Dimuat SETELAH script.js
// =========================================

// ---- PENGATURAN: ubah di sini saja ----
const PPDB_CONFIG = {
  tahunAjaran: "2027-2028",
  nomorWA: "6283104486881", // format internasional, tanpa + atau 0 di depan
  nomorTampil: "0831-0448-6881",
  get pesanAwal() {
    return `Assalamu'alaikum, saya ingin menanyakan informasi PPDB MI Cemanggal tahun ajaran ${this.tahunAjaran}.`;
  },
};

document.addEventListener("DOMContentLoaded", function () {
  // ---------- 1. Terapkan pengaturan ----------
  const judul = document.getElementById("ppdbJudul");
  const btnWa = document.getElementById("btnWa");
  const nomorTampil = document.getElementById("nomorTampil");

  if (judul) judul.textContent = "PPDB " + PPDB_CONFIG.tahunAjaran;
  document.title = "PPDB " + PPDB_CONFIG.tahunAjaran + " | MI Cemanggal";

  if (btnWa) {
    btnWa.href =
      "https://wa.me/" +
      PPDB_CONFIG.nomorWA +
      "?text=" +
      encodeURIComponent(PPDB_CONFIG.pesanAwal);
  }
  if (nomorTampil) nomorTampil.textContent = PPDB_CONFIG.nomorTampil;

  // ---------- 2. Salin nomor ----------
  const btnCopy = document.getElementById("btnCopy");

  if (btnCopy) {
    const label = btnCopy.querySelector("span");

    btnCopy.addEventListener("click", async () => {
      const nomor = PPDB_CONFIG.nomorTampil.replace(/-/g, "");

      try {
        await navigator.clipboard.writeText(nomor);
      } catch (err) {
        // cadangan untuk browser lama / tanpa HTTPS
        const temp = document.createElement("input");
        temp.value = nomor;
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        temp.remove();
      }

      btnCopy.classList.add("copied");
      label.textContent = "Tersalin!";

      setTimeout(() => {
        btnCopy.classList.remove("copied");
        label.textContent = "Salin nomor";
      }, 2000);
    });
  }

  // ---------- 3. Accordion syarat ----------
  const accItems = document.querySelectorAll(".acc-item");

  function setOpen(item, open) {
    const head = item.querySelector(".acc-head");
    const body = item.querySelector(".acc-body");

    item.classList.toggle("open", open);
    head.setAttribute("aria-expanded", String(open));
    body.style.maxHeight = open ? body.scrollHeight + "px" : "0px";
  }

  accItems.forEach((item) => {
    // kondisi awal
    setOpen(item, item.classList.contains("open"));

    item.querySelector(".acc-head").addEventListener("click", () => {
      const willOpen = !item.classList.contains("open");
      accItems.forEach((other) => setOpen(other, false)); // satu terbuka saja
      setOpen(item, willOpen);
    });
  });

  // sesuaikan tinggi saat ukuran layar berubah
  window.addEventListener("resize", () => {
    accItems.forEach((item) => {
      if (item.classList.contains("open")) {
        const body = item.querySelector(".acc-body");
        body.style.maxHeight = body.scrollHeight + "px";
      }
    });
  });

  // ---------- 4. Animasi muncul saat scroll ----------
  const revealItems = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window && revealItems.length) {
    document.documentElement.classList.add("js-reveal");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("show");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );

    revealItems.forEach((item) => observer.observe(item));
  }
});
