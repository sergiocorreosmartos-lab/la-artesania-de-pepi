(function () {
  "use strict";

  const STORAGE_LIKES_LOCAL = "pepi_likes_counts_v1";
  const STORAGE_LIKED_BY_ME = "pepi_liked_by_me_v1";
  const STORAGE_GUESTBOOK_LOCAL = "pepi_guestbook_local_v1";

  const UPCOMING_COPY = {
    costura: {
      icon: "✂️",
      title: "Costura de Pepi · Próximamente",
      text: "Esta sección ya está lista para recibir sus manteles, remates, prendas y labores de costura tradicional hechas a mano.",
    },
    reciclaje: {
      icon: "♻️",
      title: "Reciclaje creativo · Próximamente",
      text: "Muy pronto aquí lucirán los objetos a los que Pepi da una segunda vida con imaginación, hilo y pintura.",
    },
    recetas: {
      icon: "🍲",
      title: "Recetas de la tierra · Próximamente",
      text: "El recetario tradicional de Pepi está preparándose: guisos de siempre, dulces caseros y sabores de nuestra tierra.",
    },
  };

  const DEFAULT_GUESTBOOK = [
    {
      id: 1,
      nombre: "Tu familia",
      ubicacion: "Martos",
      mensaje: "¡Bienvenida a tu rincón en internet, Pepi! Aquí lucen tus manualidades, poemas y creaciones para que todo el mundo disfrute de tu arte y tu ilusión.",
      created_at: "2027-01-01T12:00:00Z",
    },
  ];

  const state = {
    catalog: null,
    activeCategory: "todas",
    activeAlbumFilter: "todos",
    activeSeriesId: null,
    virgenAnoNuevo: false,
    likes: {},
    likedByMe: new Set(),
    apiAvailable: false,
    guestbook: [],
    lightboxList: [],
    lightboxIndex: 0,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  function getSiteURL() {
    return window.location.origin + window.location.pathname;
  }

  function buildWhatsAppURL(text) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function buildFacebookURL(url) {
    return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  }

  function loadLocalStorage() {
    try {
      const liked = JSON.parse(localStorage.getItem(STORAGE_LIKED_BY_ME) || "[]");
      state.likedByMe = new Set(Array.isArray(liked) ? liked : []);
    } catch {}
    try {
      const counts = JSON.parse(localStorage.getItem(STORAGE_LIKES_LOCAL) || "{}");
      if (counts && typeof counts === "object") state.likes = counts;
    } catch {}
    try {
      const gb = JSON.parse(localStorage.getItem(STORAGE_GUESTBOOK_LOCAL) || "null");
      state.guestbook = Array.isArray(gb) && gb.length ? gb : DEFAULT_GUESTBOOK.slice();
    } catch {
      state.guestbook = DEFAULT_GUESTBOOK.slice();
    }
  }

  function saveLocalLikes() {
    try {
      localStorage.setItem(STORAGE_LIKED_BY_ME, JSON.stringify(Array.from(state.likedByMe)));
      localStorage.setItem(STORAGE_LIKES_LOCAL, JSON.stringify(state.likes));
    } catch {}
  }

  async function syncWithAPI() {
    try {
      const [likesRes, gbRes] = await Promise.all([
        fetch("/api/likes", { headers: { Accept: "application/json" } }),
        fetch("/api/guestbook", { headers: { Accept: "application/json" } }),
      ]);
      if (likesRes.ok) {
        const data = await likesRes.json();
        if (data && data.mode === "d1" && data.likes) {
          state.apiAvailable = true;
          state.likes = Object.assign({}, state.likes, data.likes);
          refreshAllLikeButtons();
        }
      }
      if (gbRes.ok) {
        const data = await gbRes.json();
        if (data && data.mode === "d1" && Array.isArray(data.entries)) {
          state.apiAvailable = true;
          state.guestbook = data.entries.length ? data.entries : DEFAULT_GUESTBOOK.slice();
          renderGuestbook();
        }
      }
    } catch {
      // Pure static mode (localhost or GitHub Pages): graceful fallback
    }
  }

  async function handleLike(obraId) {
    if (!obraId) return;
    if (state.likedByMe.has(obraId)) {
      showToast("Ya le diste tu ❤️ a esta obra de Pepi");
      return;
    }
    state.likedByMe.add(obraId);
    state.likes[obraId] = (state.likes[obraId] || 0) + 1;
    saveLocalLikes();
    refreshAllLikeButtons();
    showToast("¡Gracias por tu cariño para Pepi! ❤️");

    if (state.apiAvailable) {
      try {
        const res = await fetch("/api/likes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ obraId }),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.count === "number") {
            state.likes[obraId] = data.count;
            saveLocalLikes();
            refreshAllLikeButtons();
          }
        }
      } catch {}
    }
  }

  function refreshAllLikeButtons() {
    $$("[data-like-id]").forEach((btn) => {
      const id = btn.getAttribute("data-like-id");
      const count = state.likes[id] || 0;
      const liked = state.likedByMe.has(id);
      btn.classList.toggle("is-liked", liked);
      const heart = $(".heart", btn);
      const countEl = $(".like-count", btn);
      if (heart) heart.textContent = liked ? "❤️" : "♡";
      if (countEl) countEl.textContent = String(count);
    });
  }

  function getCategoryInfo(catId) {
    return (state.catalog?.categorias || []).find((c) => c.id === catId) || {
      id: catId,
      nombre: catId,
      subtitulo: "",
      icono: "✨",
    };
  }

  function countForCategory(catId) {
    const obras = state.catalog?.obras || [];
    if (catId === "todas") return obras.length;
    if (catId === "videos") return obras.filter((o) => o.tipo === "video").length;
    return obras.filter((o) => o.categoria === catId).length;
  }

  function renderDisciplinesRibbon() {
    const container = $("#disciplines-ribbon");
    if (!container) return;
    container.innerHTML = state.catalog.categorias
      .map((cat) => {
        const n = countForCategory(cat.id);
        const label = n > 0 ? `${n} ${n === 1 ? "obra" : "obras"}` : "Próximamente";
        return `
          <button class="discipline-tile" type="button" data-jump-cat="${escapeHTML(cat.id)}">
            <span class="discipline-icon" aria-hidden="true">${cat.icono}</span>
            <span>
              <strong>${escapeHTML(cat.nombre)}</strong>
              <span>${escapeHTML(label)}</span>
            </span>
          </button>
        `;
      })
      .join("");

    container.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-cat]");
      if (!btn) return;
      const catId = btn.getAttribute("data-jump-cat");
      if (catId === "poemas") {
        $("#poemas")?.scrollIntoView({ behavior: "smooth" });
        return;
      }
      selectCategory(catId);
      $("#obras")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  function renderFilterBar() {
    const bar = $("#filter-bar");
    if (!bar) return;
    const pills = [
      { id: "todas", nombre: "Todas", icono: "✨" },
      ...state.catalog.categorias,
      { id: "videos", nombre: "Vídeos", icono: "🎬" },
    ];
    bar.innerHTML = pills
      .map((p) => {
        const active = state.activeCategory === p.id;
        const count = countForCategory(p.id);
        return `
          <button class="filter-pill ${active ? "is-active" : ""}" type="button" role="tab" aria-selected="${active}" data-cat="${escapeHTML(p.id)}">
            <span aria-hidden="true">${p.icono}</span>
            <span>${escapeHTML(p.nombre)}</span>
            <span class="pill-count">${count}</span>
          </button>
        `;
      })
      .join("");
  }

  function selectCategory(catId) {
    state.activeCategory = catId;
    renderFilterBar();
    renderWorksGrid();
  }

  function renderWorksGrid() {
    const grid = $("#works-grid");
    const banner = $("#category-banner");
    if (!grid) return;

    const catId = state.activeCategory;
    if (catId !== "todas" && catId !== "videos") {
      const info = getCategoryInfo(catId);
      banner.hidden = false;
      banner.innerHTML = `
        <span class="category-banner-icon" aria-hidden="true">${info.icono}</span>
        <div>
          <strong>${escapeHTML(info.nombre)}</strong>
          <p>${escapeHTML(info.subtitulo)}</p>
        </div>
      `;
    } else {
      banner.hidden = true;
    }

    let items = state.catalog.obras;
    if (catId === "videos") {
      items = items.filter((o) => o.tipo === "video");
    } else if (catId !== "todas") {
      items = items.filter((o) => o.categoria === catId);
    }

    if (!items.length) {
      const info = UPCOMING_COPY[catId] || {
        icon: "✨",
        title: "Sección preparada para nuevas obras",
        text: "Muy pronto Pepi compartirá aquí nuevos trabajos hechos a mano.",
      };
      grid.innerHTML = `
        <div class="upcoming-card">
          <div class="upcoming-icon" aria-hidden="true">${info.icon}</div>
          <h3>${escapeHTML(info.title)}</h3>
          <p>${escapeHTML(info.text)}</p>
          <button class="btn btn-secondary btn-sm" type="button" id="back-all-btn">Ver todas las obras publicadas</button>
        </div>
      `;
      $("#back-all-btn")?.addEventListener("click", () => selectCategory("todas"));
      return;
    }

    grid.innerHTML = items
      .map((obra) => {
        const cat = getCategoryInfo(obra.categoria);
        const isVideo = obra.tipo === "video";
        const typeLabel = isVideo ? "🎬 Vídeo" : obra.tipo === "poema" ? "✍️ Poema" : `${cat.icono} ${cat.nombre}`;
        return `
          <article class="work-card">
            <div class="work-media" data-open-obra="${escapeHTML(obra.id)}" tabindex="0" role="button" aria-label="Abrir ${escapeHTML(obra.titulo)}">
              <img src="${escapeHTML(obra.imagen)}" alt="${escapeHTML(obra.titulo)}" loading="lazy" />
              <span class="type-tag">${escapeHTML(typeLabel)}</span>
              ${isVideo ? `<div class="video-badge"><span class="video-play-circle" aria-hidden="true">▶</span></div>` : ""}
            </div>
            <div class="work-body">
              <div class="work-meta">
                <span>${escapeHTML(cat.nombre)}</span>
                <span>${escapeHTML(obra.fecha)}</span>
              </div>
              <h3>${escapeHTML(obra.titulo)}</h3>
              <p>${escapeHTML(obra.descripcion)}</p>
              <div class="work-footer">
                <button class="btn-like" type="button" data-like-id="${escapeHTML(obra.id)}" aria-label="Me gusta ${escapeHTML(obra.titulo)}">
                  <span class="heart" aria-hidden="true">♡</span>
                  <span class="like-count">0</span>
                </button>
                <div class="work-footer-right">
                  <button class="btn-chip" type="button" data-share-obra="${escapeHTML(obra.id)}" title="Compartir por WhatsApp">📲</button>
                  <button class="btn-chip" type="button" data-open-obra="${escapeHTML(obra.id)}">${isVideo ? "▶ Ver vídeo" : "🔍 Ver"}</button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    refreshAllLikeButtons();
  }

  function renderPoemSection() {
    const poem = state.catalog.poemas?.[0];
    if (!poem) return;
    $("#poem-title").textContent = poem.titulo;
    $("#poem-date").textContent = poem.fecha;

    // Strip title & author lines if already present in txt to avoid duplication
    const lines = poem.texto.split(/\r?\n/);
    const cleanLines = lines.slice(1, lines.length - 2).join("\n").trim();
    const stanzas = cleanLines.split(/\n\s*\n/);
    $("#poem-verses").innerHTML = stanzas
      .map((s) => `<p class="poem-stanza">${escapeHTML(s.trim())}</p>`)
      .join("");

    const audio = $("#poem-audio");
    const playBtn = $("#poem-play-btn");
    const playIcon = $("#poem-play-icon");
    const seek = $("#poem-seek");
    const curEl = $("#poem-time-cur");
    const durEl = $("#poem-time-dur");

    const fmt = (sec) => {
      if (!Number.isFinite(sec)) return "0:00";
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${String(s).padStart(2, "0")}`;
    };

    playBtn?.addEventListener("click", () => {
      if (audio.paused) {
        audio.play().catch(() => showToast("Pulsa de nuevo para escuchar el audio"));
      } else {
        audio.pause();
      }
    });

    audio?.addEventListener("play", () => {
      playIcon.textContent = "❚❚";
      playBtn.setAttribute("aria-label", "Pausar poema");
    });

    audio?.addEventListener("pause", () => {
      playIcon.textContent = "▶";
      playBtn.setAttribute("aria-label", "Reproducir poema en voz alta");
    });

    audio?.addEventListener("loadedmetadata", () => {
      durEl.textContent = fmt(audio.duration);
    });

    audio?.addEventListener("timeupdate", () => {
      curEl.textContent = fmt(audio.currentTime);
      if (audio.duration) {
        seek.value = String(Math.round((audio.currentTime / audio.duration) * 100));
      }
    });

    seek?.addEventListener("input", () => {
      if (audio.duration) {
        audio.currentTime = (Number(seek.value) / 100) * audio.duration;
      }
    });

    $("#poem-share-wa")?.addEventListener("click", () => {
      const msg = `Te comparto el poema «${poem.titulo}» de Pepi (Josefa Fernández Hidalgo) en La artesanía de Pepi: ${getSiteURL()}#poemas`;
      window.open(buildWhatsAppURL(msg), "_blank", "noopener,noreferrer");
    });

    const openPostal = () =>
      openLightbox(
        [
          {
            id: "poema-la-ilusion",
            titulo: `Postal: «${poem.titulo}»`,
            categoria: "Poemas",
            descripcion: "Poema de Josefa Fernández Hidalgo con las flores de su cuadro y su firma.",
            imagen: poem.postal,
            tipo: "foto",
          },
        ],
        0
      );

    $("#poem-postal-zoom")?.addEventListener("click", openPostal);
    $("#poem-postal-figure")?.addEventListener("click", openPostal);
  }

  function renderSeries() {
    const list = state.catalog.series || [];
    if (!list.length) return;
    if (!state.activeSeriesId) state.activeSeriesId = list[0].id;

    const tabs = $("#series-tabs");
    tabs.innerHTML = list
      .map((s) => {
        const active = s.id === state.activeSeriesId;
        return `
          <button class="series-tab ${active ? "is-active" : ""}" type="button" role="tab" aria-selected="${active}" data-series-id="${escapeHTML(s.id)}">
            ${escapeHTML(s.titulo)}
            <small>${s.episodios.length} episodios</small>
          </button>
        `;
      })
      .join("");

    const activeSeries = list.find((s) => s.id === state.activeSeriesId) || list[0];
    const stage = $("#series-stage");
    const useNY = Boolean(activeSeries.tieneVersionAnoNuevo && state.virgenAnoNuevo);

    stage.innerHTML = `
      <div class="series-head-bar">
        <div>
          <h3>${escapeHTML(activeSeries.titulo)}</h3>
          <p>${escapeHTML(activeSeries.descripcion)}</p>
        </div>
        ${
          activeSeries.tieneVersionAnoNuevo
            ? `<div class="version-toggle" role="group" aria-label="Versión de los episodios">
                <button type="button" class="${!useNY ? "is-active" : ""}" data-ny-mode="0">Episodios originales</button>
                <button type="button" class="${useNY ? "is-active" : ""}" data-ny-mode="1">✨ Felicitaciones Año Nuevo</button>
              </div>`
            : ""
        }
      </div>
      <div class="episodes-grid">
        ${activeSeries.episodios
          .map((ep, idx) => {
            const img = useNY && ep.imagenAnoNuevo ? ep.imagenAnoNuevo : ep.imagen;
            return `
              <figure class="episode-card" data-open-ep="${idx}" tabindex="0" role="button">
                <img src="${escapeHTML(img)}" alt="${escapeHTML(ep.titulo)}" loading="lazy" />
                <figcaption class="episode-card-cap">${escapeHTML(ep.titulo)}</figcaption>
              </figure>
            `;
          })
          .join("")}
      </div>
    `;

    $$("[data-ny-mode]", stage).forEach((b) => {
      b.addEventListener("click", () => {
        state.virgenAnoNuevo = b.getAttribute("data-ny-mode") === "1";
        renderSeries();
      });
    });

    $$("[data-open-ep]", stage).forEach((card) => {
      const open = () => {
        const idx = Number(card.getAttribute("data-open-ep"));
        const slides = activeSeries.episodios.map((ep) => ({
          id: `${activeSeries.id}-ep-${ep.numero}`,
          titulo: ep.titulo + (useNY ? " · Feliz Año Nuevo" : ""),
          categoria: activeSeries.titulo,
          descripcion: useNY
            ? "«Que en vuestro Nuevo Año se cumplan vuestros sueños» — Josefa Fernández Hidalgo."
            : activeSeries.descripcion,
          imagen: useNY && ep.imagenAnoNuevo ? ep.imagenAnoNuevo : ep.imagen,
          tipo: "foto",
        }));
        openLightbox(slides, idx);
      };
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function renderTarot() {
    const tarot = state.catalog.tarot;
    if (!tarot) return;
    const grid = $("#tarot-grid");
    grid.innerHTML = tarot.cartas
      .map(
        (c, idx) => `
        <article class="tarot-card" data-tarot-idx="${idx}" tabindex="0" role="button">
          <img src="${escapeHTML(c.imagen)}" alt="Carta de tarot ${escapeHTML(c.titulo)} de Pepi" loading="lazy" />
          <h3>${escapeHTML(c.titulo)}</h3>
          <p>${escapeHTML(c.descripcion)}</p>
        </article>
      `
      )
      .join("");

    const tarotSlides = tarot.cartas.map((c) => ({
      id: c.id,
      titulo: c.titulo,
      categoria: "Tarot de Pepi",
      descripcion: `${c.descripcion} — Deseo de Pepi: «${tarot.deseo}».`,
      imagen: c.imagen,
      tipo: "foto",
    }));

    grid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-tarot-idx]");
      if (!card) return;
      openLightbox(tarotSlides, Number(card.getAttribute("data-tarot-idx")));
    });

    $("#view-four-cards-btn")?.addEventListener("click", () => {
      openLightbox(
        [
          {
            id: "tarot-cuatro-cartas",
            titulo: "Las cuatro cartas de Año Nuevo de Pepi",
            categoria: "Tarot de Pepi",
            descripcion: `«${tarot.deseo}» — Josefa Fernández Hidalgo.`,
            imagen: tarot.laminaCompleta,
            tipo: "foto",
          },
        ],
        0
      );
    });

    $("#draw-tarot-btn")?.addEventListener("click", () => {
      const idx = Math.floor(Math.random() * tarot.cartas.length);
      const card = tarot.cartas[idx];
      const banner = $("#tarot-drawn-banner");
      banner.hidden = false;
      banner.innerHTML = `
        <img src="${escapeHTML(card.imagen)}" alt="${escapeHTML(card.titulo)}" id="drawn-card-img" />
        <div>
          <h3>Tu carta: ${escapeHTML(card.titulo)}</h3>
          <p>${escapeHTML(card.descripcion)}</p>
          <p class="tarot-wish">«${escapeHTML(tarot.deseo)}»</p>
          <div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-top:0.6rem;">
            <button class="btn btn-gold btn-sm" type="button" id="share-drawn-wa">📲 Compartir mi carta por WhatsApp</button>
            <button class="btn btn-ghost-light btn-sm" type="button" id="zoom-drawn-card">🔍 Ver en grande</button>
          </div>
        </div>
      `;
      $("#drawn-card-img")?.addEventListener("click", () => openLightbox(tarotSlides, idx));
      $("#zoom-drawn-card")?.addEventListener("click", () => openLightbox(tarotSlides, idx));
      $("#share-drawn-wa")?.addEventListener("click", () => {
        const msg = `Me ha salido la carta «${card.titulo}» en La artesanía de Pepi ✨ «${tarot.deseo}». Saca la tuya aquí: ${getSiteURL()}#tarot`;
        window.open(buildWhatsAppURL(msg), "_blank", "noopener,noreferrer");
      });
    });
  }

  function renderColoringBook() {
    const pages = state.catalog.colorear || [];
    const grid = $("#coloring-grid");
    grid.innerHTML = pages
      .map(
        (p, idx) => `
        <article class="coloring-card">
          <div class="coloring-thumb" data-open-color="${idx}" tabindex="0" role="button" aria-label="Ampliar lámina ${escapeHTML(p.titulo)}">
            <img src="${escapeHTML(p.imagen)}" alt="Lámina para colorear: ${escapeHTML(p.titulo)}" loading="lazy" />
          </div>
          <h3>${escapeHTML(p.titulo)}</h3>
          <div class="coloring-actions">
            <button class="btn btn-secondary btn-sm" type="button" data-print-color="${idx}">🖨️ Imprimir</button>
            <a class="btn btn-outline btn-sm" href="${escapeHTML(p.imagen)}" download="Colorear-Pepi-${idx + 1}.png">⬇️ Bajar</a>
          </div>
        </article>
      `
      )
      .join("");

    const slides = pages.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      categoria: "Libro para colorear",
      descripcion: "Lámina original de Pepi lista para descargar o imprimir y colorear en casa.",
      imagen: p.imagen,
      tipo: "foto",
      printable: true,
    }));

    grid.addEventListener("click", (e) => {
      const openBtn = e.target.closest("[data-open-color]");
      if (openBtn) {
        openLightbox(slides, Number(openBtn.getAttribute("data-open-color")));
        return;
      }
      const printBtn = e.target.closest("[data-print-color]");
      if (printBtn) {
        const p = pages[Number(printBtn.getAttribute("data-print-color"))];
        if (p) printColoringPage(p);
      }
    });
  }

  function printColoringPage(page) {
    const sheet = $("#print-sheet");
    sheet.innerHTML = `
      <img src="${escapeHTML(page.imagen)}" alt="${escapeHTML(page.titulo)}" />
      <p><strong>${escapeHTML(page.titulo)}</strong> · Libro para colorear de <em>La artesanía de Pepi</em> (Josefa Fernández Hidalgo)</p>
    `;
    const img = $("img", sheet);
    const go = () => window.print();
    if (img.complete) go();
    else img.onload = go;
  }

  function renderAlbum() {
    const all = state.catalog.album || [];
    const bar = $("#album-filter-bar");
    const grid = $("#album-grid");
    if (!bar || !grid) return;

    const fotosCount = all.filter((i) => i.tipo === "foto").length;
    const videosCount = all.filter((i) => i.tipo === "video").length;
    const filters = [
      { id: "todos", label: "Todos", icon: "✨", count: all.length },
      { id: "foto", label: "Fotos", icon: "📷", count: fotosCount },
      { id: "video", label: "Vídeos", icon: "🎬", count: videosCount },
    ];

    bar.innerHTML = filters
      .map((f) => {
        const active = state.activeAlbumFilter === f.id;
        return `
          <button class="filter-pill ${active ? "is-active" : ""}" type="button" role="tab" aria-selected="${active}" data-album-filter="${f.id}">
            <span aria-hidden="true">${f.icon}</span>
            <span>${escapeHTML(f.label)}</span>
            <span class="pill-count">${f.count}</span>
          </button>
        `;
      })
      .join("");

    const items = state.activeAlbumFilter === "todos" ? all : all.filter((i) => i.tipo === state.activeAlbumFilter);

    grid.innerHTML = items
      .map((item, idx) => {
        const isVideo = item.tipo === "video";
        const typeLabel = isVideo ? "🎬 Vídeo" : "📷 Foto";
        return `
          <article class="work-card">
            <div class="work-media album-media" data-open-album="${idx}" tabindex="0" role="button" aria-label="Abrir ${escapeHTML(item.titulo)}">
              <img src="${escapeHTML(item.imagen)}" alt="${escapeHTML(item.titulo)}" loading="lazy" />
              <span class="type-tag">${typeLabel}</span>
              ${isVideo ? `<div class="video-badge"><span class="video-play-circle" aria-hidden="true">▶</span></div>` : ""}
            </div>
            <div class="work-body">
              <div class="work-meta">
                <span>${isVideo ? "Vídeo familiar" : "Álbum fotográfico"}</span>
                <span>${escapeHTML(item.fecha || "")}</span>
              </div>
              <h3>${escapeHTML(item.titulo)}</h3>
              <p>${escapeHTML(item.descripcion)}</p>
              <div class="work-footer">
                <button class="btn-like" type="button" data-like-id="${escapeHTML(item.id)}" aria-label="Me gusta ${escapeHTML(item.titulo)}">
                  <span class="heart" aria-hidden="true">♡</span>
                  <span class="like-count">0</span>
                </button>
                <div class="work-footer-right">
                  <button class="btn-chip" type="button" data-share-album="${idx}" title="Compartir por WhatsApp">📲</button>
                  <button class="btn-chip" type="button" data-open-album="${idx}">${isVideo ? "▶ Ver vídeo" : "🔍 Ver"}</button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    refreshAllLikeButtons();
  }

  function getCurrentVisibleAlbum() {
    const all = state.catalog?.album || [];
    return state.activeAlbumFilter === "todos" ? all : all.filter((i) => i.tipo === state.activeAlbumFilter);
  }

  function renderGuestbook() {
    const listEl = $("#guestbook-list");
    const countEl = $("#gb-count");
    const entries = state.guestbook || [];
    countEl.textContent = `${entries.length} ${entries.length === 1 ? "mensaje" : "mensajes"}`;
    listEl.innerHTML = entries
      .map((entry) => {
        const dateStr = formatDate(entry.created_at);
        const loc = entry.ubicacion ? ` · ${escapeHTML(entry.ubicacion)}` : "";
        return `
          <article class="gb-item">
            <div class="gb-item-head">
              <div>
                <span class="gb-author">${escapeHTML(entry.nombre)}</span>
                <span class="gb-loc">${loc}</span>
              </div>
              <span class="gb-date">${escapeHTML(dateStr)}</span>
            </div>
            <p class="gb-msg">${escapeHTML(entry.mensaje)}</p>
          </article>
        `;
      })
      .join("");
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return "";
    }
  }

  function setupGuestbookForm() {
    const form = $("#guestbook-form");
    const status = $("#gb-status");
    const submitBtn = $("#gb-submit");

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      status.classList.remove("is-error");
      const nombre = $("#gb-nombre").value.trim();
      const ubicacion = $("#gb-ubicacion").value.trim();
      const mensaje = $("#gb-mensaje").value.trim();
      const website = $("#gb-website").value.trim();

      if (nombre.length < 2) {
        status.textContent = "Por favor, escribe tu nombre.";
        status.classList.add("is-error");
        $("#gb-nombre").focus();
        return;
      }
      if (mensaje.length < 3) {
        status.textContent = "Por favor, escribe un mensaje bonito para Pepi.";
        status.classList.add("is-error");
        $("#gb-mensaje").focus();
        return;
      }

      submitBtn.disabled = true;
      status.textContent = "Guardando tu mensaje...";

      let savedEntry = {
        id: Date.now(),
        nombre,
        ubicacion,
        mensaje,
        created_at: new Date().toISOString(),
      };

      if (state.apiAvailable) {
        try {
          const res = await fetch("/api/guestbook", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nombre, ubicacion, mensaje, website }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Error al guardar");
          if (data.entry) savedEntry = data.entry;
        } catch (err) {
          status.textContent = err.message || "No se pudo enviar el mensaje. Inténtalo de nuevo.";
          status.classList.add("is-error");
          submitBtn.disabled = false;
          return;
        }
      } else {
        // Local persistence fallback
        state.guestbook.unshift(savedEntry);
        try {
          localStorage.setItem(STORAGE_GUESTBOOK_LOCAL, JSON.stringify(state.guestbook));
        } catch {}
      }

      if (state.apiAvailable) {
        state.guestbook.unshift(savedEntry);
      }

      renderGuestbook();
      form.reset();
      submitBtn.disabled = false;
      status.textContent = "¡Mensaje publicado! Seguro que a Pepi le hace mucha ilusión.";
      showToast("¡Mensaje añadido al libro de visitas! 💌");
    });
  }

  function setupShareAndQR() {
    const url = getSiteURL();
    const input = $("#site-url-input");
    if (input) input.value = url;

    const waText = `¡Mira qué bonita la página «La artesanía de Pepi»! Bolillos, macramé, bordados, pintura, poemas y más hechos a mano por Josefa Fernández Hidalgo: ${url}`;
    const waMain = $("#share-wa-main");
    const fbMain = $("#share-fb-main");
    if (waMain) waMain.href = buildWhatsAppURL(waText);
    if (fbMain) fbMain.href = buildFacebookURL(url);

    $("#copy-url-btn")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        showToast("Enlace copiado al portapapeles 📋");
      } catch {
        input.select();
        document.execCommand("copy");
        showToast("Enlace copiado 📋");
      }
    });

    const qrBox = $("#qr-container");
    if (qrBox && window.PepiQR) {
      qrBox.innerHTML = window.PepiQR.toSVG(url, "#2A2017", "#FFFFFF");
    }

    $("#download-qr-btn")?.addEventListener("click", () => {
      if (!window.PepiQR) return;
      const dataUrl = window.PepiQR.toDataURL(url, 640);
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "QR-La-artesania-de-Pepi.png";
      a.click();
      showToast("Código QR descargado");
    });

    $("#print-qr-btn")?.addEventListener("click", () => {
      if (!window.PepiQR) return;
      const svg = window.PepiQR.toSVG(url, "#2A2017", "#FFFFFF");
      const sheet = $("#print-sheet");
      sheet.innerHTML = `
        <div class="print-qr-card">
          <h2>La artesanía de Pepi</h2>
          <p>Bolillos · Macramé · Bordados · Costura · Pintura · Reciclaje · Recetas de la tierra · Poemas</p>
          ${svg}
          <p><strong>Apunta con la cámara de tu móvil para ver todas sus obras</strong></p>
          <p style="font-size:10pt;color:#6B5847;word-break:break-all;">${escapeHTML(url)}</p>
        </div>
      `;
      window.print();
    });
  }

  // Lightbox
  function openLightbox(slides, index) {
    state.lightboxList = slides;
    state.lightboxIndex = index || 0;
    const modal = $("#lightbox-modal");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    renderLightboxSlide();
  }

  function closeLightbox() {
    const modal = $("#lightbox-modal");
    const vid = $("video", $("#lb-media-wrap"));
    if (vid) vid.pause();
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function renderLightboxSlide() {
    const item = state.lightboxList[state.lightboxIndex];
    if (!item) return;

    const wrap = $("#lb-media-wrap");
    if (item.tipo === "video" && item.video) {
      wrap.innerHTML = `<video src="${escapeHTML(item.video)}" poster="${escapeHTML(item.imagen || "")}" controls autoplay playsinline></video>`;
    } else {
      wrap.innerHTML = `<img src="${escapeHTML(item.imagen)}" alt="${escapeHTML(item.titulo)}" />`;
    }

    const nav = $("#lb-nav");
    if (state.lightboxList.length > 1) {
      nav.hidden = false;
      $("#lb-counter").textContent = `${state.lightboxIndex + 1} / ${state.lightboxList.length}`;
    } else {
      nav.hidden = true;
    }

    $("#lb-cat").textContent = item.categoria || "";
    $("#lb-title").textContent = item.titulo || "";
    $("#lb-desc").textContent = item.descripcion || "";

    const likeBtn = $("#lb-like-btn");
    likeBtn.setAttribute("data-like-id", item.id);
    refreshAllLikeButtons();

    const waMsg = `Mira «${item.titulo}» en La artesanía de Pepi: ${getSiteURL()}`;
    const dlHref = item.video || item.imagen;
    const actions = $("#lb-actions");
    actions.innerHTML = `
      <a class="btn btn-wa btn-sm" href="${buildWhatsAppURL(waMsg)}" target="_blank" rel="noopener noreferrer">📲 Compartir en WhatsApp</a>
      <a class="btn btn-outline btn-sm" href="${escapeHTML(dlHref)}" download>⬇️ Descargar</a>
      ${item.printable ? `<button class="btn btn-secondary btn-sm" type="button" id="lb-print-btn">🖨️ Imprimir lámina</button>` : ""}
    `;
    $("#lb-print-btn")?.addEventListener("click", () => printColoringPage(item));
  }

  function wireGlobalEvents() {
    // Mobile nav toggle
    const navToggle = $("#nav-toggle");
    const mainNav = $("#main-nav");
    navToggle?.addEventListener("click", () => {
      const open = mainNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
    $$("a", mainNav).forEach((a) =>
      a.addEventListener("click", () => {
        mainNav.classList.remove("is-open");
        navToggle?.setAttribute("aria-expanded", "false");
      })
    );

    // Filter bar clicks
    $("#filter-bar")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (btn) selectCategory(btn.getAttribute("data-cat"));
    });

    // Album filter bar clicks
    $("#album-filter-bar")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-album-filter]");
      if (!btn) return;
      state.activeAlbumFilter = btn.getAttribute("data-album-filter");
      renderAlbum();
    });

    // Series tabs clicks
    $("#series-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-series-id]");
      if (!btn) return;
      state.activeSeriesId = btn.getAttribute("data-series-id");
      renderSeries();
    });

    // Hero frames open lightbox
    $$("[data-open-family]").forEach((el) => {
      el.addEventListener("click", () => {
        openLightbox(
          [
            {
              id: "foto-familia-portada",
              titulo: "Pepi junto a Manolo y Sergio",
              categoria: "La artesanía de Pepi",
              descripcion: "Josefa Fernández Hidalgo (Pepi) junto a su marido Manolo y su hijo Sergio.",
              imagen: "media/fotos/familia-pepi-manolo-sergio.jpg",
              tipo: "foto",
            },
          ],
          0
        );
      });
    });

    $$("[data-open-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-open-id");
        const obra = state.catalog.obras.find((o) => o.id === id);
        if (obra) openLightbox([formatObraSlide(obra)], 0);
      });
    });

    // Delegated clicks for likes, work open, work share
    document.addEventListener("click", (e) => {
      const likeBtn = e.target.closest("[data-like-id]");
      if (likeBtn) {
        handleLike(likeBtn.getAttribute("data-like-id"));
        return;
      }

      const openObra = e.target.closest("[data-open-obra]");
      if (openObra) {
        const id = openObra.getAttribute("data-open-obra");
        const visible = getCurrentVisibleObras();
        const idx = visible.findIndex((o) => o.id === id);
        const slides = visible.map(formatObraSlide);
        openLightbox(slides, idx >= 0 ? idx : 0);
        return;
      }

      const openAlbum = e.target.closest("[data-open-album]");
      if (openAlbum) {
        const idx = Number(openAlbum.getAttribute("data-open-album"));
        const visible = getCurrentVisibleAlbum();
        const slides = visible.map((it) => ({
          id: it.id,
          titulo: it.titulo,
          categoria: it.tipo === "video" ? "Fotos y vídeos · Vídeo" : "Fotos y vídeos · Foto",
          descripcion: it.descripcion,
          imagen: it.imagen,
          video: it.video,
          tipo: it.tipo,
        }));
        openLightbox(slides, idx >= 0 ? idx : 0);
        return;
      }

      const shareAlbum = e.target.closest("[data-share-album]");
      if (shareAlbum) {
        const idx = Number(shareAlbum.getAttribute("data-share-album"));
        const it = getCurrentVisibleAlbum()[idx];
        if (it) {
          const msg = `Mira «${it.titulo}» en el álbum de La artesanía de Pepi ✨: ${getSiteURL()}#album`;
          window.open(buildWhatsAppURL(msg), "_blank", "noopener,noreferrer");
        }
        return;
      }

      const shareObra = e.target.closest("[data-share-obra]");
      if (shareObra) {
        const id = shareObra.getAttribute("data-share-obra");
        const obra = state.catalog.obras.find((o) => o.id === id);
        if (obra) {
          const msg = `Mira «${obra.titulo}» en La artesanía de Pepi ✨: ${getSiteURL()}#obras`;
          window.open(buildWhatsAppURL(msg), "_blank", "noopener,noreferrer");
        }
      }
    });

    // Lightbox controls
    $$("[data-close-modal]").forEach((el) => el.addEventListener("click", closeLightbox));
    $("#lb-prev")?.addEventListener("click", () => {
      state.lightboxIndex = (state.lightboxIndex - 1 + state.lightboxList.length) % state.lightboxList.length;
      renderLightboxSlide();
    });
    $("#lb-next")?.addEventListener("click", () => {
      state.lightboxIndex = (state.lightboxIndex + 1) % state.lightboxList.length;
      renderLightboxSlide();
    });

    // Guide modal
    $("#open-guide-btn")?.addEventListener("click", () => {
      $("#guide-modal").hidden = false;
      document.body.style.overflow = "hidden";
    });
    $$("[data-close-guide]").forEach((el) =>
      el.addEventListener("click", () => {
        $("#guide-modal").hidden = true;
        document.body.style.overflow = "";
      })
    );

    // Keyboard support
    document.addEventListener("keydown", (e) => {
      if (!$("#lightbox-modal").hidden) {
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft" && state.lightboxList.length > 1) {
          state.lightboxIndex = (state.lightboxIndex - 1 + state.lightboxList.length) % state.lightboxList.length;
          renderLightboxSlide();
        }
        if (e.key === "ArrowRight" && state.lightboxList.length > 1) {
          state.lightboxIndex = (state.lightboxIndex + 1) % state.lightboxList.length;
          renderLightboxSlide();
        }
      } else if (!$("#guide-modal").hidden && e.key === "Escape") {
        $("#guide-modal").hidden = true;
        document.body.style.overflow = "";
      }
    });
  }

  function getCurrentVisibleObras() {
    const catId = state.activeCategory;
    if (catId === "videos") return state.catalog.obras.filter((o) => o.tipo === "video");
    if (catId === "todas") return state.catalog.obras;
    return state.catalog.obras.filter((o) => o.categoria === catId);
  }

  function formatObraSlide(obra) {
    const cat = getCategoryInfo(obra.categoria);
    return {
      id: obra.id,
      titulo: obra.titulo,
      categoria: cat.nombre,
      descripcion: obra.descripcion,
      imagen: obra.imagen,
      video: obra.video,
      tipo: obra.tipo,
    };
  }

  async function init() {
    loadLocalStorage();
    try {
      const res = await fetch("data/catalogo.json");
      if (!res.ok) throw new Error("No se pudo cargar el catálogo");
      state.catalog = await res.json();
    } catch (err) {
      console.error(err);
      showToast("Error al cargar el catálogo de obras");
      return;
    }

    renderDisciplinesRibbon();
    renderFilterBar();
    renderWorksGrid();
    renderPoemSection();
    renderSeries();
    renderTarot();
    renderColoringBook();
    renderAlbum();
    renderGuestbook();
    setupGuestbookForm();
    setupShareAndQR();
    wireGlobalEvents();
    refreshAllLikeButtons();

    // Sync with Cloudflare D1 API if available
    syncWithAPI();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
