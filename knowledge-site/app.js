/**
 * Dou Dou Knowledge Manager — MAIN tab + swipe galleries + 1–3★ voting
 */

const STORAGE_PREFIX = "dou-km-media-v1";
const RATING_KEY = "dou-km-rating-v1";

function storageKey(blockId) {
  return `${STORAGE_PREFIX}:${blockId}`;
}

function ratingStorageKey(blockId, mediaSrc) {
  return `${blockId}||${mediaSrc}`;
}

function loadRating(blockId, mediaSrc) {
  try {
    const raw = localStorage.getItem(RATING_KEY);
    if (!raw) return 0;
    const all = JSON.parse(raw);
    const v = all[ratingStorageKey(blockId, mediaSrc)];
    return typeof v === "number" && v >= 1 && v <= 3 ? v : 0;
  } catch {
    return 0;
  }
}

function saveRating(blockId, mediaSrc, stars) {
  try {
    const raw = localStorage.getItem(RATING_KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[ratingStorageKey(blockId, mediaSrc)] = stars;
    localStorage.setItem(RATING_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

function loadSlots(blockId) {
  try {
    const raw = localStorage.getItem(storageKey(blockId));
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data.slots) ? data.slots : [];
  } catch {
    return [];
  }
}

function saveSlots(blockId, slots) {
  localStorage.setItem(
    storageKey(blockId),
    JSON.stringify({ slots, updated: Date.now() })
  );
}

function showToast(msg) {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    t.className = "toast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove("show"), 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Скопировано / Kopiert");
  } catch {
    showToast("Clipboard nicht verfügbar");
  }
}

function uid() {
  return `s_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function extractYouTubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
    return u.searchParams.get("v");
  } catch {
    return null;
  }
}

function escapeAttr(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function renderSlotThumb(kind, url) {
  if (kind === "image" && url) {
    return `<img src="${escapeAttr(url)}" alt="" loading="lazy" onerror="this.parentElement.textContent='IMG';" />`;
  }
  if (kind === "video" && url) {
    const y = extractYouTubeId(url);
    if (y) {
      return `<img src="https://img.youtube.com/vi/${escapeAttr(y)}/default.jpg" alt="" loading="lazy" onerror="this.parentElement.textContent='VIDEO';" />`;
    }
    return "VIDEO";
  }
  return "—";
}

/** Build swipe gallery HTML (images only); voting per slide */
function swipeGalleryHtml(blockId, images) {
  if (!images || !images.length) {
    return `<div class="gallery-empty">Keine Bilder / Нет изображений für diesen Block.</div>`;
  }
  const slides = images
    .map(
      (im, i) =>
        `<div class="swipe-slide" data-slide="${i}" data-src="${escapeAttr(im.src)}"${i > 0 ? " hidden" : ""}>
          <img src="${escapeAttr(im.src)}" alt="" loading="${i === 0 ? "eager" : "lazy"}" />
        </div>`
    )
    .join("");
  return `
    <div class="swipe-gallery" data-swipe-root="${escapeAttr(blockId)}">
      <div class="swipe-viewport" tabindex="0">
        <button type="button" class="swipe-nav swipe-prev" aria-label="Zurück">‹</button>
        <div class="swipe-stage">${slides}</div>
        <button type="button" class="swipe-nav swipe-next" aria-label="Weiter">›</button>
      </div>
      <div class="swipe-meta">
        <span class="swipe-counter">1 / ${images.length}</span>
        <div class="star-rating" data-star-rating role="group" aria-label="Bewertung 1 bis 3">
          <button type="button" class="star-btn" data-value="1" aria-label="1 Stern">★</button>
          <button type="button" class="star-btn" data-value="2" aria-label="2 Sterne">★</button>
          <button type="button" class="star-btn" data-value="3" aria-label="3 Sterne">★</button>
        </div>
      </div>
    </div>`;
}

function attachSwipeGallery(rootEl, blockId, images) {
  if (!images || !images.length) return;

  const escSel =
    typeof CSS !== "undefined" && CSS.escape ? CSS.escape(blockId) : blockId.replace(/[^\w-]/g, "_");
  const galleryRoot = rootEl.querySelector(`[data-swipe-root="${escSel}"]`);
  if (!galleryRoot) return;

  const slides = [...galleryRoot.querySelectorAll(".swipe-slide")];
  const stage = galleryRoot.querySelector(".swipe-stage");
  const prevBtn = galleryRoot.querySelector(".swipe-prev");
  const nextBtn = galleryRoot.querySelector(".swipe-next");
  const counter = galleryRoot.querySelector(".swipe-counter");
  const starBtns = [...galleryRoot.querySelectorAll(".star-btn")];
  const viewport = galleryRoot.querySelector(".swipe-viewport");

  let idx = 0;

  function currentSrc() {
    return images[idx]?.src || "";
  }

  function showSlide(i) {
    idx = (i + images.length) % images.length;
    slides.forEach((s, j) => {
      s.hidden = j !== idx;
    });
    if (counter) counter.textContent = `${idx + 1} / ${images.length}`;
    syncStars();
  }

  function syncStars() {
    const src = currentSrc();
    const r = loadRating(blockId, src);
    starBtns.forEach((b) => {
      const v = Number(b.dataset.value);
      b.classList.toggle("is-active", r >= v);
      b.setAttribute("aria-pressed", r >= v ? "true" : "false");
    });
  }

  prevBtn?.addEventListener("click", () => showSlide(idx - 1));
  nextBtn?.addEventListener("click", () => showSlide(idx + 1));

  starBtns.forEach((b) => {
    b.addEventListener("click", () => {
      const v = Number(b.dataset.value);
      const src = currentSrc();
      const cur = loadRating(blockId, src);
      if (cur === v) {
        saveRating(blockId, src, 0);
        showToast("Rating cleared");
      } else {
        saveRating(blockId, src, v);
        showToast(`${v} ★`);
      }
      syncStars();
    });
  });

  let touchStartX = 0;
  viewport?.addEventListener(
    "touchstart",
    (e) => {
      touchStartX = e.changedTouches[0].clientX;
    },
    { passive: true }
  );
  viewport?.addEventListener(
    "touchend",
    (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) < 40) return;
      if (dx < 0) showSlide(idx + 1);
      else showSlide(idx - 1);
    },
    { passive: true }
  );

  showSlide(0);
}

function attachBlockHandlers(root, block) {
  const blockId = block.id;

  root.querySelector(`[data-copy-img="${blockId}"]`)?.addEventListener("click", () => {
    copyText(block.promptImage || "");
  });
  root.querySelector(`[data-copy-vid="${blockId}"]`)?.addEventListener("click", () => {
    copyText(block.promptVideo || "");
  });

  const imgs = block.images || [];
  attachSwipeGallery(root, blockId, imgs);

  const form = root.querySelector(`form[data-slot-form="${blockId}"]`);
  const listEl = root.querySelector(`[data-slots-list="${blockId}"]`);

  function rerenderSlots() {
    const slots = loadSlots(blockId);
    if (!slots.length) {
      listEl.innerHTML =
        '<p class="empty-slots-hint">Нет дополнительных материалов — добавьте URL для будущего голосования клиента.</p>';
      return;
    }
    listEl.innerHTML = slots
      .map(
        (s) => `
      <div class="slot-item" data-slot-id="${escapeAttr(s.id)}">
        <div class="thumb">${renderSlotThumb(s.kind, s.url)}</div>
        <div class="meta"><strong>${escapeAttr(s.kind)}</strong><br />${escapeAttr(s.url || "")}</div>
        <div class="votes" data-votes>${s.votes ?? 0} ♥</div>
        <div>
          <button type="button" class="btn" data-vote="${escapeAttr(s.id)}">+1</button>
          <button type="button" class="btn" data-remove="${escapeAttr(s.id)}">✕</button>
        </div>
      </div>
    `
      )
      .join("");

    listEl.querySelectorAll("[data-vote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-vote");
        const next = loadSlots(blockId).map((x) =>
          x.id === id ? { ...x, votes: (x.votes ?? 0) + 1 } : x
        );
        saveSlots(blockId, next);
        rerenderSlots();
      });
    });
    listEl.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-remove");
        saveSlots(
          blockId,
          loadSlots(blockId).filter((x) => x.id !== id)
        );
        rerenderSlots();
      });
    });
  }

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const url = String(fd.get("url") || "").trim();
    const kind = fd.get("kind") === "video" ? "video" : "image";
    if (!url) return;
    const slots = loadSlots(blockId);
    slots.push({ id: uid(), kind, url, votes: 0 });
    saveSlots(blockId, slots);
    form.reset();
    rerenderSlots();
    showToast("Добавлено");
  });

  rerenderSlots();
}

function renderBlock(block) {
  const videos =
    block.videoRefs && block.videoRefs.length
      ? `<div class="video-refs"><h4>Ссылки / Links</h4><ul>${block.videoRefs
          .map((u) => `<li><a href="${escapeAttr(u)}" target="_blank" rel="noopener">${escapeAttr(u)}</a></li>`)
          .join("")}</ul></div>`
      : "";

  const imgs = block.images || [];
  const gallery =
    imgs.length > 0
      ? `<div class="gallery"><h4>Галерея / Galerie</h4>${swipeGalleryHtml(block.id, imgs)}</div>`
      : "";

  return `
    <article class="semantic-block" id="block-${escapeAttr(block.id)}">
      <div class="block-head">
        <h3>${escapeAttr(block.titleRu)} · ${escapeAttr(block.titleDe)}</h3>
        <span class="block-id">${escapeAttr(block.id)}</span>
      </div>
      <div class="bilingual">
        <div class="col ru">
          <div class="col-label">Русский</div>
          <pre class="body">${escapeAttr(block.bodyRu || "")}</pre>
        </div>
        <div class="col de">
          <div class="col-label">Deutsch</div>
          <pre class="body">${escapeAttr(block.bodyDe || "")}</pre>
        </div>
      </div>
      ${videos}
      ${gallery}
      <div class="prompt-row">
        <div class="prompt-box">
          <label>Промпт изображение / Bild-Prompt</label>
          <textarea readonly>${escapeAttr(block.promptImage || "")}</textarea>
          <div class="btn-row">
            <button type="button" class="btn" data-copy-img="${escapeAttr(block.id)}">Копировать</button>
          </div>
        </div>
        <div class="prompt-box">
          <label>Промпт видео / Video-Prompt</label>
          <textarea readonly>${escapeAttr(block.promptVideo || "")}</textarea>
          <div class="btn-row">
            <button type="button" class="btn" data-copy-vid="${escapeAttr(block.id)}">Копировать</button>
          </div>
        </div>
      </div>
      <div class="future-media">
        <h4>Будущие материалы и голосование / Zukünftige Medien & Voting (локально)</h4>
        <form class="slot-form" data-slot-form="${escapeAttr(block.id)}">
          <input type="url" name="url" placeholder="https://…" required />
          <select name="kind">
            <option value="image">image</option>
            <option value="video">video</option>
          </select>
          <button type="submit" class="btn">Добавить</button>
        </form>
        <div class="slots-list" data-slots-list="${escapeAttr(block.id)}"></div>
      </div>
    </article>
  `;
}

function summarizeKnowledge(knowledge) {
  const products = knowledge.products || [];
  let blocks = 0;
  const lines = [];
  products.forEach((p) => {
    const n = (p.blocks || []).length;
    blocks += n;
    lines.push(
      `<li><strong>${escapeAttr(p.titleDe || p.titleRu)}</strong> — ${n} ${n === 1 ? "Block" : "Blöcke"}</li>`
    );
  });
  return { linesHtml: lines.join(""), blockCount: blocks, productCount: products.length };
}

function renderMainRow(row) {
  const imgs = (row.media || []).map((src) => ({ src }));
  const hasMedia = imgs.length > 0;
  const ref =
    row.refUrl
      ? `<p class="main-ref"><a href="${escapeAttr(row.refUrl)}" target="_blank" rel="noopener">${escapeAttr(
          row.refUrl
        )}</a></p>`
      : "";

  const galleryPart = hasMedia
    ? swipeGalleryHtml(row.id, imgs)
    : `<div class="main-no-media"><span class="typ-pill">${escapeAttr(row.typ)}</span> — ${row.typ.includes("Video") || row.typ === "Video" ? "Video-Referenz / später verlinken" : "Noch kein Bild"}</div>`;

  return `
    <article class="main-row-card" id="main-${escapeAttr(row.id)}">
      <div class="main-row-top">
        <span class="main-nr">Nr. ${escapeAttr(row.nr)}</span>
        <span class="typ-pill">${escapeAttr(row.typ)}</span>
      </div>
      <h4 class="main-scene">${escapeAttr(row.sceneDe).replace(/\n/g, "<br />")}</h4>
      ${
        row.descDe
          ? `<pre class="main-desc">${escapeAttr(row.descDe)}</pre>`
          : ""
      }
      ${ref}
      ${galleryPart}
    </article>
  `;
}

function renderMainView(mainData, knowledge) {
  const summary = summarizeKnowledge(knowledge);
  const deco = (mainData.decorationRows || []).map((r) => renderMainRow(r)).join("");
  const flightIntro = mainData.flightIntroDe
    ? `<p class="main-flight-intro">${escapeAttr(mainData.flightIntroDe)}</p>`
    : "";
  const flights = (mainData.flightRows || []).map((r) => renderMainRow(r)).join("");

  return `
    <section class="product-section main-section" data-product="main">
      <h2>${escapeAttr(mainData.headingDe)}</h2>
      <p class="main-sub">${escapeAttr(mainData.subheadingDe)}</p>

      <div class="main-aggregate">
        <h3>Alle Inhalte aus den anderen Tabs / Все разделы</h3>
        <p class="aggregate-stats">${summary.productCount} Quellen · ${summary.blockCount} semantische Blöcke — dieselben Daten wie in DOCX-, Referenz- und Link-Tabs.</p>
        <ul class="aggregate-list">${summary.linesHtml}</ul>
      </div>

      <div class="main-table-wrap">
        ${deco}
        ${flightIntro}
        ${flights}
      </div>
    </section>
  `;
}

function wireMainGalleries(mainData, rootEl) {
  [...(mainData.decorationRows || []), ...(mainData.flightRows || [])].forEach((row) => {
    const imgs = (row.media || []).map((src) => ({ src }));
    if (!imgs.length) return;
    const escId =
      typeof CSS !== "undefined" && CSS.escape ? CSS.escape(row.id) : row.id.replace(/[^\w-]/g, "_");
    const card = rootEl.querySelector(`#main-${escId}`);
    if (card) attachSwipeGallery(card, row.id, imgs);
  });
}

async function init() {
  const [kRes, mRes] = await Promise.all([
    fetch("data/knowledge.json"),
    fetch("data/main.json"),
  ]);
  if (!kRes.ok) {
    document.body.innerHTML = `<p style="padding:2rem;color:#fff">Не удалось загрузить data/knowledge.json (${kRes.status}). Запустите локальный сервер.</p>`;
    return;
  }
  const knowledge = await kRes.json();
  const mainData = mRes.ok ? await mRes.json() : null;

  const headerNote = document.querySelector("[data-meta-note]");
  if (headerNote && knowledge.meta?.notes) headerNote.textContent = knowledge.meta.notes;

  const nav = document.querySelector("[data-product-nav]");
  const main = document.querySelector("[data-main]");
  if (!nav || !main) return;

  const MAIN_INDEX = knowledge.products.length;

  knowledge.products.forEach((p, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `${p.titleRu}`;
    b.dataset.viewIndex = String(i);
    nav.appendChild(b);
  });

  const mainBtn = document.createElement("button");
  mainBtn.type = "button";
  mainBtn.textContent = "MAIN";
  mainBtn.dataset.viewIndex = String(MAIN_INDEX);
  nav.appendChild(mainBtn);

  function showView(viewIndex) {
    nav.querySelectorAll("button[data-view-index]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.viewIndex === String(viewIndex));
    });

    if (viewIndex === MAIN_INDEX) {
      if (!mainData) {
        main.innerHTML = `<section class="product-section"><p class="gallery-empty">main.json konnte nicht geladen werden.</p></section>`;
        return;
      }
      main.innerHTML = renderMainView(mainData, knowledge);
      wireMainGalleries(mainData, main);
      return;
    }

    const productIndex = viewIndex;
    const p = knowledge.products[productIndex];
    if (!p) return;

    main.innerHTML = `<section class="product-section" data-product="${escapeAttr(p.id)}">
      <h2>${escapeAttr(p.titleRu)}</h2>
      <p style="color:var(--muted);margin-top:-0.5rem">${escapeAttr(p.titleDe)}</p>
      ${p.blocks.map(renderBlock).join("")}
    </section>`;
    p.blocks.forEach((block) => {
      const el = document.getElementById(`block-${block.id}`);
      if (el) attachBlockHandlers(el, block);
    });
  }

  nav.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-view-index]");
    if (!btn) return;
    showView(Number(btn.dataset.viewIndex));
  });

  showView(MAIN_INDEX);
}

document.addEventListener("DOMContentLoaded", init);
