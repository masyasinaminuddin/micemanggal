// toggle
const navbarNav = document.querySelector(".navbar-nav");

document.querySelector("#menu").onclick = () => {
  navbarNav.classList.toggle("active");
};

const menu = document.querySelector("#menu");
document.addEventListener("click", function (e) {
  if (!menu.contains(e.target) && !navbarNav.contains(e.target)) {
    navbarNav.classList.remove("active");
  }
});
// Tutup menu mobile setelah tautan (bukan tombol dropdown) diklik
navbarNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => navbarNav.classList.remove("active"));
});
// Fungsi dropdown pada navbar
document.addEventListener("DOMContentLoaded", () => {
  const dropdowns = document.querySelectorAll(".navbar-nav .nav-dropdown");

  function closeAllDropdowns(except = null) {
    dropdowns.forEach((dropdown) => {
      if (dropdown === except) return;
      dropdown.classList.remove("open");
      const button = dropdown.querySelector(".dropdown-toggle");
      if (button) button.setAttribute("aria-expanded", "false");
    });
  }

  dropdowns.forEach((dropdown) => {
    const button = dropdown.querySelector(".dropdown-toggle");
    if (!button) return;

    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = !dropdown.classList.contains("open");
      closeAllDropdowns(dropdown);
      dropdown.classList.toggle("open", willOpen);
      button.setAttribute("aria-expanded", String(willOpen));
    });
  });

  // Tutup dropdown jika pengguna mengeklik area di luar navbar
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".navbar-nav .nav-dropdown")) {
      closeAllDropdowns();
    }
  });

  // Tutup dropdown dengan tombol Escape
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeAllDropdowns();
    }
  });

  // Tutup setelah salah satu tautan dropdown dipilih
  document.querySelectorAll(".navbar-nav .dropdown-menu a").forEach((link) => {
    link.addEventListener("click", () => closeAllDropdowns());
  });
});
// Search Toggle
const search = document.querySelector("#search");
const searchForm = document.querySelector("#search-form");
const searchBox = document.querySelector("#search-box");
const searchSubmit = document.querySelector("#search-submit");

// Membuka dan menutup search form
search.addEventListener("click", function (e) {
  e.preventDefault();

  searchForm.classList.toggle("active");

  if (searchForm.classList.contains("active")) {
    searchBox.focus();
  }
});

// Menutup ketika klik di luar search form
document.addEventListener("click", function (e) {
  if (!search.contains(e.target) && !searchForm.contains(e.target)) {
    searchForm.classList.remove("active");
  }
});

// Fungsi pencarian konten website
function performSearch() {
  const keyword = searchBox.value.trim().toLowerCase();

  if (!keyword) {
    alert("Masukkan kata kunci pencarian!");
    searchBox.focus();
    return;
  }

  const sections = document.querySelectorAll(
    "section, .navbar-nav a, .dropdown-menu a",
  );

  let found = null;

  sections.forEach(function (element) {
    if (!found && element.textContent.toLowerCase().includes(keyword)) {
      found = element;
    }
  });

  if (found) {
    found.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });

    searchForm.classList.remove("active");
  } else {
    alert("Informasi tidak ditemukan!");
  }
}

/* =========================
   SEARCH NAVBAR
========================= */

document.addEventListener("DOMContentLoaded", function () {
  const searchButton = document.querySelector("#search");
  const navbar = document.querySelector(".navbar");

  // Membuat elemen search box
  const searchForm = document.createElement("form");

  searchForm.className = "search-form";
  searchForm.id = "search-form";

  searchForm.innerHTML = `
        <input
            type="search"
            id="search-box"
            placeholder="Cari informasi..."
            autocomplete="off"
        >

        <button type="submit" aria-label="Cari">
            <i data-feather="search"></i>
        </button>
    `;

  // Memasukkan search box ke navbar
  navbar.appendChild(searchForm);

  // Mengaktifkan Feather Icons
  if (typeof feather !== "undefined") {
    feather.replace();
  }

  const searchInput = document.querySelector("#search-box");

  // Toggle search box melalui ikon navbar
  searchButton.addEventListener("click", function (e) {
    e.preventDefault();

    searchForm.classList.toggle("active");

    if (searchForm.classList.contains("active")) {
      searchInput.focus();
    }
  });

  // Fungsi pencarian
  searchForm.addEventListener("submit", function (e) {
    e.preventDefault();

    const keyword = searchInput.value.trim().toLowerCase();

    if (keyword === "") {
      searchInput.focus();
      return;
    }

    const sections = document.querySelectorAll("section");

    let result = null;

    sections.forEach(function (section) {
      if (
        result === null &&
        section.textContent.toLowerCase().includes(keyword)
      ) {
        result = section;
      }
    });

    if (result) {
      result.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });

      searchForm.classList.remove("active");
      searchInput.value = "";
    } else {
      alert("Informasi tidak ditemukan!");
    }
  });

  // Klik di luar search box untuk menutup
  document.addEventListener("click", function (e) {
    if (!searchButton.contains(e.target) && !searchForm.contains(e.target)) {
      searchForm.classList.remove("active");
    }
  });

  // Tombol Escape untuk menutup
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      searchForm.classList.remove("active");
    }
  });
});
document.addEventListener("DOMContentLoaded", function () {
  const hero = document.querySelector(".hero");

  const heroImages = [
    "assets/img/hero.jpg",
    "assets/img/hero1.jpg",
    "assets/img/hero2.jpeg",
    "assets/img/hero3.jpeg",
    "assets/img/hero4.jpeg",
    "assets/img/hero5.jpeg",
    "assets/img/hero6.jpeg",
    "assets/img/hero7.jpg",
  ];

  let index = 0;

  // Tampilkan gambar pertama
  hero.style.backgroundImage = `url('${heroImages[index]}')`;

  // Ganti gambar setiap 5 detik
  setInterval(function () {
    index = (index + 1) % heroImages.length;

    hero.style.backgroundImage = `url('${heroImages[index]}')`;
  }, 5000);
});
// Get the button:
let mybutton = document.getElementById("myBtn");

// When the user scrolls down 20px from the top of the document, show the button
window.onscroll = function () {
  scrollFunction();
};

function scrollFunction() {
  if (document.body.scrollTop > 20 || document.documentElement.scrollTop > 20) {
    mybutton.style.display = "block";
  } else {
    mybutton.style.display = "none";
  }
}

// When the user clicks on the button, scroll to the top of the document
function topFunction() {
  document.body.scrollTop = 0; // For Safari
  document.documentElement.scrollTop = 0; // For Chrome, Firefox, IE and Opera
}
const tombolAkun = document.querySelector(".navbar-extra #akun");

if (tombolAkun) {
  // Alamat login dihitung dari lokasi script.js, sehingga benar di index.html
  // maupun di halaman dalam folder pages/ (berita, galeri, profil, dll.)
  const loginUrl = new URL("../../auth/login.html", document.currentScript.src)
    .href;

  tombolAkun.addEventListener("click", function (e) {
    e.preventDefault();
    window.location.href = loginUrl;
  });
}
// ================= LIGHTBOX GALERI FULL PAGE =================
function openLightbox(imgSrc, badgeText, titleText) {
  const lightbox = document.getElementById("galeriLightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxBadge = document.getElementById("lightboxBadge");
  const lightboxTitle = document.getElementById("lightboxTitle");

  lightboxImg.src = imgSrc;
  lightboxBadge.textContent = badgeText;
  lightboxTitle.textContent = titleText;

  lightbox.classList.add("active");
  document.body.style.overflow = "hidden"; // Mencegah scroll halaman belakang saat full page
}

function closeLightbox(event, forceClose = false) {
  const lightbox = document.getElementById("galeriLightbox");
  // Tutup jika klik tombol close (X) atau klik area background hitam di luar gambar
  if (forceClose || event.target === lightbox) {
    lightbox.classList.remove("active");
    document.body.style.overflow = "auto";
  }
}

// Tutup modal full page dengan tombol ESC di keyboard
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    const lightbox = document.getElementById("galeriLightbox");
    if (lightbox && lightbox.classList.contains("active")) {
      lightbox.classList.remove("active");
      document.body.style.overflow = "auto";
    }
  }
});

// =========================================
// HALAMAN PROFIL (pages/profil.html)
// Dimuat SETELAH script.js
// =========================================
document.addEventListener("DOMContentLoaded", function () {
  // ---------- 1. Progress baca ----------
  const progress = document.getElementById("readProgress");

  function updateProgress() {
    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - doc.clientHeight;
    const percent = scrollable > 0 ? (doc.scrollTop / scrollable) * 100 : 0;
    if (progress) progress.style.width = percent + "%";
  }

  window.addEventListener("scroll", updateProgress, { passive: true });
  window.addEventListener("resize", updateProgress);
  updateProgress();

  // ---------- 2. Animasi muncul saat scroll ----------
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

    revealItems.forEach((item, i) => {
      // jeda kecil agar item fasilitas muncul bergantian
      if (item.classList.contains("fasilitas-item")) {
        item.style.transitionDelay = (i % 3) * 0.08 + "s";
      }
      observer.observe(item);
    });
  }

  // ---------- 3. Klik gambar → lightbox ----------
  // memakai openLightbox() dari script.js
  document.querySelectorAll(".profil-figure img").forEach((img) => {
    img.addEventListener("click", () => {
      const caption = img.parentElement.querySelector("figcaption");
      if (typeof openLightbox === "function") {
        openLightbox(
          img.getAttribute("src"),
          "PROFIL",
          caption ? caption.textContent : img.alt,
        );
      }
    });
  });
});
// =========================================
// SECTION "KABAR MADRASAH" (index.html)
// Memakai data dari assets/js/berita-data.js
// (harus dimuat SEBELUM file ini)
// =========================================
const SITE_ROOT = new URL("../../", document.currentScript.src).href;
let beritaData = [];
const beritaReady = fetch(SITE_ROOT + "api/public.php?r=berita", {
  cache: "no-store",
})
  .then((r) => r.json())
  .then((j) => {
    beritaData = j.data || [];
  })
  .catch(() => {
    beritaData = [];
  });
document.addEventListener("DOMContentLoaded", async function () {
  const grid = document.getElementById("kabarGrid");
  if (!grid) return;
  await beritaReady;

  const JUMLAH = 3; // jumlah berita terbaru yang ditampilkan

  // Jika data tidak ada, sembunyikan section agar tidak kosong
  if (typeof beritaData === "undefined" || !beritaData.length) {
    const section = document.getElementById("kabar");
    if (section) section.style.display = "none";
    return;
  }

  function esc(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function formatTanggal(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  // ringkasan tanpa penanda "[...]" dan dipotong rapi
  function ringkas(teks, batas = 110) {
    const bersih = teks.replace(/\s*\[\.\.\.\]\s*$/, "").trim();
    if (bersih.length <= batas) return bersih;
    return bersih.slice(0, batas).replace(/\s+\S*$/, "") + "...";
  }

  const terbaru = [...beritaData]
    .sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal))
    .slice(0, JUMLAH);

  grid.innerHTML = terbaru
    .map(
      (item, i) => `
      <a class="kabar-card" href="pages/berita.html?baca=${encodeURIComponent(item.id)}"
         style="animation-delay:${i * 0.12}s">
        <div class="kabar-thumb">
          <span class="kabar-badge">Berita Terkini</span>
          <img src="${esc(item.gambar ? new URL(item.gambar, SITE_ROOT).href : "")}" alt="${esc(item.judul)}" loading="lazy" />
        </div>
        <div class="kabar-body">
          <span class="kabar-date"><i data-feather="calendar"></i>${esc(formatTanggal(item.tanggal))}</span>
          <h3 class="kabar-title">${esc(item.judul)}</h3>
          <p class="kabar-excerpt">${esc(ringkas(item.ringkasan))}</p>
        </div>
      </a>`,
    )
    .join("");

  // Jika gambar gagal dimuat, tampilkan latar hijau pengganti
  grid.querySelectorAll(".kabar-thumb img").forEach((img) => {
    img.addEventListener("error", () => {
      img.parentElement.classList.add("no-img");
    });
  });

  if (typeof feather !== "undefined") feather.replace();
});
// =========================================
// HALAMAN BERITA (pages/berita.html)
// Dimuat SETELAH script.js
//
// Data berita ada di assets/js/berita-data.js
// (harus dimuat SEBELUM file ini)
// =========================================

document.addEventListener("DOMContentLoaded", async function () {
  const PER_PAGE = 5;

  const listEl = document.getElementById("beritaList");
  const emptyEl = document.getElementById("beritaEmpty");
  const countEl = document.getElementById("beritaCount");
  const pagEl = document.getElementById("beritaPagination");
  const searchEl = document.getElementById("beritaSearch");

  const modal = document.getElementById("beritaModal");
  const modalTitle = document.getElementById("modalTitle");
  const modalMeta = document.getElementById("modalMeta");
  const modalContent = document.getElementById("modalContent");
  const modalClose = document.getElementById("modalClose");

  if (!listEl) return;
  await beritaReady;

  // urutkan terbaru di atas
  const semua = [...beritaData].sort(
    (a, b) => new Date(b.tanggal) - new Date(a.tanggal),
  );

  let hasil = semua;
  let halaman = 1;
  let keyword = "";

  // ---------- Helper ----------
  function esc(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function formatTanggal(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function highlight(text) {
    const aman = esc(text);
    if (!keyword) return aman;
    const pola = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return aman.replace(
      new RegExp("(" + pola + ")", "gi"),
      '<mark class="hl">$1</mark>',
    );
  }

  function metaHTML(item) {
    return `
      <span><i data-feather="calendar"></i>${esc(formatTanggal(item.tanggal))}</span>
      <span><i data-feather="user"></i>${esc(item.penulis)}</span>
    `;
  }

  // ---------- Render daftar ----------
  function render() {
    const totalHalaman = Math.max(1, Math.ceil(hasil.length / PER_PAGE));
    if (halaman > totalHalaman) halaman = totalHalaman;

    const mulai = (halaman - 1) * PER_PAGE;
    const tampil = hasil.slice(mulai, mulai + PER_PAGE);

    listEl.innerHTML = tampil
      .map(
        (item) => `
        <article class="berita-card">
          <h2 class="berita-title">
            <a data-id="${semua.indexOf(item)}">${highlight(item.judul)}</a>
          </h2>
          <div class="berita-meta">${metaHTML(item)}</div>
          <p class="berita-excerpt">${highlight(item.ringkasan)}</p>
          <button type="button" class="berita-more" data-id="${semua.indexOf(item)}">
            Baca Selengkapnya <i data-feather="arrow-right"></i>
          </button>
        </article>`,
      )
      .join("");

    emptyEl.style.display = hasil.length === 0 ? "block" : "none";
    countEl.textContent = hasil.length ? `${hasil.length} berita` : "";

    renderPagination(totalHalaman);

    if (typeof feather !== "undefined") feather.replace();
  }

  // ---------- Pagination ----------
  function renderPagination(total) {
    if (total <= 1) {
      pagEl.innerHTML = "";
      return;
    }

    let html = `<button class="page-btn" data-page="${halaman - 1}" ${
      halaman === 1 ? "disabled" : ""
    }>&laquo; Sebelumnya</button>`;

    for (let i = 1; i <= total; i++) {
      html += `<button class="page-btn ${
        i === halaman ? "active" : ""
      }" data-page="${i}">${i}</button>`;
    }

    html += `<button class="page-btn" data-page="${halaman + 1}" ${
      halaman === total ? "disabled" : ""
    }>Berikutnya &raquo;</button>`;

    pagEl.innerHTML = html;
  }

  pagEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".page-btn");
    if (!btn || btn.disabled) return;
    halaman = Number(btn.dataset.page);
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ---------- Pencarian ----------
  function cari() {
    keyword = searchEl.value.trim();
    const k = keyword.toLowerCase();

    hasil = k
      ? semua.filter(
          (b) =>
            b.judul.toLowerCase().includes(k) ||
            b.ringkasan.toLowerCase().includes(k),
        )
      : semua;

    halaman = 1;
    render();
  }

  let timer;
  searchEl.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(cari, 200);
  });

  // dukung ?q=kata dari URL
  const q = new URLSearchParams(window.location.search).get("q");
  if (q) searchEl.value = q;

  // ---------- Modal "Baca Selengkapnya" ----------
  function bukaModal(index) {
    const item = semua[index];
    if (!item) return;

    modalTitle.textContent = item.judul;
    modalMeta.innerHTML = metaHTML(item);
    modalContent.innerHTML = item.isi.map((p) => `<p>${esc(p)}</p>`).join("");

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    if (typeof feather !== "undefined") feather.replace();
  }

  function tutupModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "auto";
  }

  listEl.addEventListener("click", (e) => {
    const target = e.target.closest("[data-id]");
    if (!target) return;
    e.preventDefault();
    bukaModal(Number(target.dataset.id));
  });

  modalClose.addEventListener("click", tutupModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) tutupModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("open")) tutupModal();
  });

  // ---------- Mulai ----------
  q ? cari() : render();

  // dukung ?baca=id dari section "Kabar Madrasah" di beranda
  const baca = new URLSearchParams(window.location.search).get("baca");
  if (baca) {
    const idx = semua.findIndex((b) => b.id === baca);
    if (idx >= 0) bukaModal(idx);
  }
});
// =========================================
// DATA BERITA (dipakai bersama oleh:
//   - index.html        -> section "Kabar Madrasah" (3 terbaru)
//   - pages/berita.html -> halaman arsip berita)
//
// Cara menambah berita: tambahkan objek baru di bawah.
// - id      : unik, tanpa spasi (dipakai di tautan ?baca=id)
// - gambar  : path dari ROOT situs (contoh: assets/img/berita1.jpg)
// - tanggal : format YYYY-MM-DD
// =========================================
