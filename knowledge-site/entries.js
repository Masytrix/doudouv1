const STORAGE_KEY = "dou-entry-manager-v1";
const ENTRY_COUNT = 15;

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function defaultEntry(index) {
  return {
    id: uid(),
    title: `Entry ${index + 1}`,
    sceneDescription: "",
    promptRu: "",
    promptDe: "",
    media: [],
    currentMediaIndex: 0,
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { entries: Array.from({ length: ENTRY_COUNT }, (_, i) => defaultEntry(i)) };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.entries)) throw new Error("bad");
    return parsed;
  } catch {
    return { entries: Array.from({ length: ENTRY_COUNT }, (_, i) => defaultEntry(i)) };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function clampIndex(entry) {
  if (!entry.media.length) {
    entry.currentMediaIndex = 0;
    return;
  }
  if (entry.currentMediaIndex < 0) entry.currentMediaIndex = 0;
  if (entry.currentMediaIndex > entry.media.length - 1) {
    entry.currentMediaIndex = entry.media.length - 1;
  }
}

function isYouTube(url) {
  try {
    const u = new URL(url);
    return u.hostname.includes("youtube.com") || u.hostname.includes("youtu.be");
  } catch {
    return false;
  }
}

function getYouTubeEmbed(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    const v = u.searchParams.get("v");
    return v ? `https://www.youtube.com/embed/${v}` : null;
  } catch {
    return null;
  }
}

function createMediaElement(item) {
  if (item.kind === "video") {
    if (isYouTube(item.url)) {
      const embed = getYouTubeEmbed(item.url);
      if (!embed) {
        const div = document.createElement("div");
        div.className = "placeholder";
        div.textContent = "Invalid YouTube URL";
        return div;
      }
      const iframe = document.createElement("iframe");
      iframe.src = embed;
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      return iframe;
    }
    const video = document.createElement("video");
    video.controls = true;
    video.src = item.url;
    return video;
  }

  const img = document.createElement("img");
  img.src = item.url;
  img.alt = "entry media";
  img.loading = "lazy";
  img.onerror = () => {
    const holder = document.createElement("div");
    holder.className = "placeholder";
    holder.textContent = "Image could not be loaded";
    img.replaceWith(holder);
  };
  return img;
}

function renderEntry(entry, entryIndex, state) {
  const tpl = document.getElementById("entry-template");
  const fragment = tpl.content.cloneNode(true);
  const root = fragment.querySelector(".entry-card");

  const titleEl = root.querySelector(".entry-title");
  const sceneEl = root.querySelector(".scene-description");
  const ruEl = root.querySelector(".prompt-ru");
  const deEl = root.querySelector(".prompt-de");

  titleEl.value = entry.title;
  sceneEl.value = entry.sceneDescription;
  ruEl.value = entry.promptRu;
  deEl.value = entry.promptDe;

  const stage = root.querySelector(".media-stage");
  const commentEl = root.querySelector(".media-comment");
  const counterEl = root.querySelector(".counter");
  const prevBtn = root.querySelector(".prev");
  const nextBtn = root.querySelector(".next");
  const removeMediaBtn = root.querySelector(".remove-media");

  function persist() {
    saveState(state);
  }

  function drawMedia() {
    clampIndex(entry);
    stage.innerHTML = "";
    if (!entry.media.length) {
      const empty = document.createElement("div");
      empty.className = "placeholder";
      empty.textContent = "No media yet. Add image/video URL above.";
      stage.appendChild(empty);
      counterEl.textContent = "0 / 0";
      commentEl.value = "";
      commentEl.disabled = true;
      removeMediaBtn.disabled = true;
      return;
    }

    const current = entry.media[entry.currentMediaIndex];
    stage.appendChild(createMediaElement(current));
    counterEl.textContent = `${entry.currentMediaIndex + 1} / ${entry.media.length}`;
    commentEl.disabled = false;
    removeMediaBtn.disabled = false;
    commentEl.value = current.comment || "";
  }

  function nextMedia(delta) {
    if (!entry.media.length) return;
    entry.currentMediaIndex = (entry.currentMediaIndex + delta + entry.media.length) % entry.media.length;
    drawMedia();
    persist();
  }

  titleEl.addEventListener("input", () => {
    entry.title = titleEl.value;
    persist();
  });
  sceneEl.addEventListener("input", () => {
    entry.sceneDescription = sceneEl.value;
    persist();
  });
  ruEl.addEventListener("input", () => {
    entry.promptRu = ruEl.value;
    persist();
  });
  deEl.addEventListener("input", () => {
    entry.promptDe = deEl.value;
    persist();
  });

  root.querySelector(".add-media").addEventListener("click", () => {
    const urlEl = root.querySelector(".new-media-url");
    const kindEl = root.querySelector(".new-media-kind");
    const url = urlEl.value.trim();
    if (!url) return;
    entry.media.push({ id: uid(), kind: kindEl.value, url, comment: "" });
    entry.currentMediaIndex = entry.media.length - 1;
    urlEl.value = "";
    drawMedia();
    persist();
  });

  removeMediaBtn.addEventListener("click", () => {
    if (!entry.media.length) return;
    entry.media.splice(entry.currentMediaIndex, 1);
    if (entry.currentMediaIndex > entry.media.length - 1) {
      entry.currentMediaIndex = entry.media.length - 1;
    }
    drawMedia();
    persist();
  });

  commentEl.addEventListener("input", () => {
    if (!entry.media.length) return;
    entry.media[entry.currentMediaIndex].comment = commentEl.value;
    persist();
  });

  prevBtn.addEventListener("click", () => nextMedia(-1));
  nextBtn.addEventListener("click", () => nextMedia(1));

  let touchStartX = 0;
  root.querySelector(".gallery-viewer").addEventListener("touchstart", (e) => {
    touchStartX = e.changedTouches[0].clientX;
  });
  root.querySelector(".gallery-viewer").addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) < 35) return;
    if (dx < 0) nextMedia(1);
    if (dx > 0) nextMedia(-1);
  });

  root.querySelector(".remove-entry").addEventListener("click", () => {
    state.entries.splice(entryIndex, 1);
    saveState(state);
    render(state);
  });

  drawMedia();
  return root;
}

function render(state) {
  const wrap = document.getElementById("entries");
  wrap.innerHTML = "";
  state.entries.forEach((entry, index) => {
    wrap.appendChild(renderEntry(entry, index, state));
  });
}

const state = loadState();
render(state);

document.getElementById("add-entry").addEventListener("click", () => {
  state.entries.push(defaultEntry(state.entries.length));
  saveState(state);
  render(state);
});
