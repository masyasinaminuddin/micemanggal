/* =========================================
   GALERI DINAMIS (index.html dan pages/galeri.html)
   Mengambil foto dari database lewat api/public.php?r=galeri,
   sehingga perubahan di panel admin (tambah/ubah/hapus) langsung
   tampil di kedua halaman.

   - Boleh dipasang di <head> maupun di akhir <body>.
   - Grid dicari dengan id "galeriGrid" ATAU "galeri-grid".
   - Isi statis di HTML hanya dipakai jika API tidak dapat dihubungi.
   - Butuh openLightbox() dari script.js (dipanggil saat foto diklik).
   ========================================= */
(function () {
  // dibaca sekarang, karena document.currentScript hanya valid saat script dimuat
  const ROOT = new URL("../../", document.currentScript.src).href;

  const esc = (t) =>
    String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const src = (p) => (/^(https?:)?\/\//.test(p) ? p : new URL(p, ROOT).href);

  function init() {
    const grid = document.getElementById("galeriGrid") || document.getElementById("galeri-grid");
    if (!grid) return;

    const limit = parseInt(grid.dataset.limit || "0", 10); // index.html: data-limit="4"
    const emptyMsg = document.getElementById("galeriEmpty"); // hanya ada di galeri.html

    /* Filter kategori (galeri.html). Kartu dicari saat tombol diklik,
       jadi tetap bekerja untuk kartu hasil database. */
    const btns = document.querySelectorAll(".filter-btn");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        btns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const f = btn.dataset.filter;
        let visible = 0;
        grid.querySelectorAll(".galeri-card").forEach((card) => {
          const show = f === "all" || card.dataset.category === f;
          card.classList.toggle("hide", !show);
          if (show) visible++;
        });
        if (emptyMsg) emptyMsg.style.display = visible === 0 ? "block" : "none";
      });
    });

    fetch(ROOT + "api/public.php?r=galeri", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j || !j.ok) return; // API bermasalah: pertahankan isi statis
        let rows = j.data || [];
        if (limit) rows = rows.slice(0, limit);

        if (!rows.length) {
          grid.innerHTML =
            '<p style="grid-column:1/-1;text-align:center;color:#64748b;padding:2rem 0">Belum ada foto galeri.</p>';
          return;
        }

        grid.innerHTML = rows
          .map(
            (g) => `
          <div class="galeri-card" data-category="${esc(g.kategori)}"
               data-img="${esc(src(g.gambar))}" data-badge="${esc(g.badge || g.judul)}" data-title="${esc(g.judul)}">
            <img src="${esc(src(g.gambar))}" alt="${esc(g.judul)}" loading="lazy" />
            <div class="galeri-hover-icon"><i class="fa-solid fa-eye"></i></div>
            <div class="galeri-overlay">
              <span class="galeri-badge">${esc(g.badge || g.judul)}</span>
              <h3>${esc(g.judul)}</h3>
            </div>
          </div>`
          )
          .join("");

        grid.querySelectorAll(".galeri-card").forEach((card) => {
          card.addEventListener("click", () =>
            openLightbox(card.dataset.img, card.dataset.badge, card.dataset.title)
          );
        });

        // terapkan filter yang sedang aktif (jika ada)
        const aktif = document.querySelector(".filter-btn.active");
        if (aktif && aktif.dataset.filter !== "all") aktif.click();
      })
      .catch(() => {}); // server mati: pertahankan isi statis
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
