const BASE_PATH = "Setlist/";
const JSON_URL = BASE_PATH + "Setlist.json";
const PINNED_URL = BASE_PATH + "Pinned.json";
const INITIAL_VISIBLE_LIMIT = 10;

let tracks = [];
let downloadItems = [];
let isTracksExpanded = false;
let isDownloadsExpanded = false;

const audio = document.getElementById("audio-engine");
const pinnedSectionEl = document.getElementById("pinned-section");
const pinnedListEl = document.getElementById("pinned-list");
const trackListEl = document.getElementById("track-list");
const btnShowMoreTracks = document.getElementById("btn-show-more-tracks");
const downloadListEl = document.getElementById("download-list");
const btnShowMoreDownloads = document.getElementById("btn-show-more-downloads");

const btnPlay = document.getElementById("btn-play");
const iconPlay = document.getElementById("icon-play");
const iconPause = document.getElementById("icon-pause");
const btnStop = document.getElementById("btn-stop");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const btnShuffle = document.getElementById("btn-shuffle");
const btnRepeat = document.getElementById("btn-repeat");
const repeatBadge = document.getElementById("repeat-badge");

const seekBar = document.getElementById("seek-bar");
const volumeBar = document.getElementById("volume-bar");
const timeCurrent = document.getElementById("time-current");
const timeDuration = document.getElementById("time-duration");
const currentTitle = document.getElementById("current-title");
const trackIndexEl = document.getElementById("track-index");

const canvas = document.getElementById("visualizer");
const ctx = canvas.getContext("2d");

let currentIndex = 0;
let isShuffle = false;
let repeatMode = 0; // 0 = off, 1 = repeat all, 2 = repeat one
let isTransitioning = false;
let isSeeking = false;
let audioCtx, analyser, source, dataArray;

const SVG_PLAY = `<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const SVG_PAUSE = `<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

function encodePath(filename) {
  return BASE_PATH + encodeURIComponent(filename);
}

function formatTime(sec) {
  if (!isFinite(sec)) return "00:00";
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function updatePlayIcons(isPlaying) {
  if (isPlaying) {
    iconPlay.classList.add("hidden");
    iconPause.classList.remove("hidden");
  } else {
    iconPlay.classList.remove("hidden");
    iconPause.classList.add("hidden");
  }
  renderSetlist();
}

function renderSetlist() {
  if (!tracks.length) return;
  const isPlaying = !audio.paused;

  const pinnedItems = tracks
    .map((t, i) => ({ ...t, index: i }))
    .filter((t) => t.isPinned);

  const regularItems = tracks
    .map((t, i) => ({ ...t, index: i }))
    .filter((t) => !t.isPinned);

  if (pinnedItems.length > 0) {
    pinnedSectionEl.classList.remove("hidden");
    pinnedListEl.innerHTML = pinnedItems
      .map((t) => {
        const active = t.index === currentIndex;
        const btnIcon = active && isPlaying ? SVG_PAUSE : SVG_PLAY;
        return `
          <div class="pinned-card track-row ${active ? "active" : ""}" role="option" aria-selected="${active}" data-index="${t.index}">
            <button class="row-play-btn" aria-label="Play ${t.title}">${btnIcon}</button>
            <div class="track-info">
              <div class="name-group">
                <div class="t-title">${t.title}</div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  } else {
    pinnedSectionEl.classList.add("hidden");
    pinnedListEl.innerHTML = "";
  }

  const activeRegularPos = regularItems.findIndex((t) => t.index === currentIndex);
  if (activeRegularPos >= INITIAL_VISIBLE_LIMIT) {
    isTracksExpanded = true;
  }

  const visibleRegular = isTracksExpanded
    ? regularItems
    : regularItems.slice(0, INITIAL_VISIBLE_LIMIT);

  trackListEl.innerHTML = visibleRegular
    .map((t, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      const active = t.index === currentIndex;
      const btnIcon = active && isPlaying ? SVG_PAUSE : SVG_PLAY;
      return `
        <li class="track-item track-row ${active ? "active" : ""}" role="option" aria-selected="${active}" data-index="${t.index}">
          <button class="row-play-btn" aria-label="Play ${t.title}">${btnIcon}</button>
          <div class="track-info">
            <span class="num">${num}</span>
            <div class="name-group">
              <div class="t-title">${t.title}</div>
            </div>
          </div>
        </li>
      `;
    })
    .join("");

  if (regularItems.length <= INITIAL_VISIBLE_LIMIT) {
    btnShowMoreTracks.classList.add("hidden");
  } else {
    btnShowMoreTracks.classList.remove("hidden");
    btnShowMoreTracks.classList.toggle("expanded", isTracksExpanded);
    const extraCount = regularItems.length - INITIAL_VISIBLE_LIMIT;
    btnShowMoreTracks.querySelector("span").textContent = isTracksExpanded
      ? "SHOW LESS"
      : `SHOW MORE (${extraCount})`;
  }
}

function renderDownloads() {
  const totalItems = downloadItems.length;
  if (totalItems === 0) {
    downloadListEl.innerHTML = "";
    btnShowMoreDownloads.classList.add("hidden");
    return;
  }

  const visibleItems = isDownloadsExpanded
    ? downloadItems
    : downloadItems.slice(0, INITIAL_VISIBLE_LIMIT);

  downloadListEl.innerHTML = visibleItems
    .map((item, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      return `
        <a class="dl-card" href="${encodePath(item.file)}" download="${item.file}" title="Download ${item.file}">
          <div class="dl-meta">
            <div class="dl-name">[${num}] ${item.title}</div>
          </div>
        </a>
      `;
    })
    .join("");

  if (totalItems <= INITIAL_VISIBLE_LIMIT) {
    btnShowMoreDownloads.classList.add("hidden");
    return;
  }

  btnShowMoreDownloads.classList.remove("hidden");
  btnShowMoreDownloads.classList.toggle("expanded", isDownloadsExpanded);
  const extraCount = totalItems - INITIAL_VISIBLE_LIMIT;
  btnShowMoreDownloads.querySelector("span").textContent = isDownloadsExpanded
    ? "SHOW LESS"
    : `SHOW MORE (${extraCount})`;
}

function loadTrack(index, autoplay = false) {
  if (!tracks.length) return;
  isTransitioning = true;
  currentIndex = index;
  const track = tracks[currentIndex];

  currentTitle.textContent = track.title;
  trackIndexEl.textContent = `[${String(currentIndex + 1).padStart(2, "0")}/${String(tracks.length).padStart(2, "0")}]`;

  seekBar.value = 0;
  timeCurrent.textContent = "00:00";
  timeDuration.textContent = "00:00";

  audio.pause();
  audio.src = encodePath(track.audio);
  audio.currentTime = 0;

  if (autoplay) {
    playAudio();
  } else {
    updatePlayIcons(false);
    isTransitioning = false;
  }
}

function initVisualizer() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64;
    source = audioCtx.createMediaElementSource(audio);
    source.connect(analyser);
    analyser.connect(audioCtx.destination);
    dataArray = new Uint8Array(analyser.frequencyBinCount);
    drawVisualizer();
  } catch (e) {
    console.warn("Visualizer bypassed:", e);
  }
}

function drawVisualizer() {
  requestAnimationFrame(drawVisualizer);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!analyser || audio.paused) {
    ctx.fillStyle = "#232834";
    for (let i = 0; i < 16; i++) {
      ctx.fillRect(i * 9, canvas.height - 3, 5, 3);
    }
    return;
  }

  analyser.getByteFrequencyData(dataArray);
  for (let i = 0; i < 16; i++) {
    const val = dataArray[i] || 0;
    const barHeight = Math.max(3, (val / 255) * canvas.height);
    ctx.fillStyle = val > 180 ? "#ffffff" : "#00e5ff";
    ctx.fillRect(i * 9, canvas.height - barHeight, 5, barHeight);
  }
}

async function playAudio() {
  if (!tracks.length) return;
  try {
    initVisualizer();
    if (audioCtx && audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    await audio.play();
    updatePlayIcons(true);
  } catch (err) {
    console.warn("Playback error:", err);
    updatePlayIcons(false);
  } finally {
    setTimeout(() => {
      isTransitioning = false;
    }, 300);
  }
}

function togglePlay() {
  if (!tracks.length) return;
  if (audio.paused) {
    playAudio();
  } else {
    audio.pause();
    updatePlayIcons(false);
  }
}

function stopAudio() {
  audio.pause();
  audio.currentTime = 0;
  seekBar.value = 0;
  timeCurrent.textContent = "00:00";
  updatePlayIcons(false);
}

function getNextIndex() {
  if (!tracks.length) return 0;
  if (isShuffle && tracks.length > 1) {
    let rand;
    do {
      rand = Math.floor(Math.random() * tracks.length);
    } while (rand === currentIndex);
    return rand;
  }
  const next = currentIndex + 1;
  return next < tracks.length ? next : 0;
}

function handleTrackComplete() {
  if (isTransitioning) return;

  if (repeatMode === 2) {
    isTransitioning = true;
    seekBar.value = 0;
    timeCurrent.textContent = "00:00";
    audio.pause();
    audio.currentTime = 0;
    playAudio();
    return;
  }

  const isLastTrack = currentIndex === tracks.length - 1;
  if (repeatMode === 0 && !isShuffle && isLastTrack) {
    stopAudio();
    return;
  }

  loadTrack(getNextIndex(), true);
}

async function initSetlist() {
  try {
    const res = await fetch(`${JSON_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const rawTracks = Array.isArray(data) ? data : (Array.isArray(data.tracks) ? data.tracks : []);
    const rars = Array.isArray(data.rars) ? data.rars : [];
    const txts = Array.isArray(data.txts) ? data.txts : [];

    downloadItems = [...rars, ...txts];

    let pinnedTitles = [];
    try {
      const pinRes = await fetch(`${PINNED_URL}?t=${Date.now()}`);
      if (pinRes.ok) {
        const pinData = await pinRes.json();
        if (Array.isArray(pinData)) {
          pinnedTitles = pinData.map((s) => String(s).trim().toLowerCase());
        }
      }
    } catch (_) {}

    const pinnedGroup = [];
    pinnedTitles.forEach((pinnedTitle) => {
      const found = rawTracks.find(
        (t) => t.title.trim().toLowerCase() === pinnedTitle
      );
      if (found) {
        pinnedGroup.push({ ...found, isPinned: true });
      }
    });

    const regularGroup = rawTracks
      .filter((t) => !pinnedTitles.includes(t.title.trim().toLowerCase()))
      .map((t) => ({ ...t, isPinned: false }));

    tracks = [...pinnedGroup, ...regularGroup];

    renderDownloads();

    if (tracks.length > 0) {
      renderSetlist();
      loadTrack(0, false);
    } else {
      currentTitle.textContent = "No audio files found in Setlist.json";
    }
  } catch (err) {
    currentTitle.textContent = "Run Setlist/Json.bat to generate Setlist.json";
    console.error("Failed to load Setlist/Setlist.json:", err);
  }
}

function handleTrackRowClick(e) {
  const item = e.target.closest(".track-row");
  if (!item) return;
  const idx = Number(item.dataset.index);
  if (idx === currentIndex) {
    togglePlay();
  } else {
    loadTrack(idx, true);
  }
}

// Transport Events
btnPlay.addEventListener("click", togglePlay);
btnStop.addEventListener("click", stopAudio);

btnPrev.addEventListener("click", () => {
  if (!tracks.length) return;
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const prev = (currentIndex - 1 + tracks.length) % tracks.length;
  loadTrack(prev, true);
});

btnNext.addEventListener("click", () => {
  if (!tracks.length) return;
  loadTrack(getNextIndex(), true);
});

btnShuffle.addEventListener("click", () => {
  isShuffle = !isShuffle;
  btnShuffle.classList.toggle("active", isShuffle);
});

btnRepeat.addEventListener("click", () => {
  repeatMode = (repeatMode + 1) % 3;
  btnRepeat.classList.toggle("active", repeatMode > 0);
  repeatBadge.classList.toggle("hidden", repeatMode !== 2);
});

// Listbox & Pinned Clicks
pinnedListEl.addEventListener("click", handleTrackRowClick);
trackListEl.addEventListener("click", handleTrackRowClick);

// Show More / Show Less Toggles
btnShowMoreTracks.addEventListener("click", () => {
  isTracksExpanded = !isTracksExpanded;
  renderSetlist();
});

btnShowMoreDownloads.addEventListener("click", () => {
  isDownloadsExpanded = !isDownloadsExpanded;
  renderDownloads();
});

// Audio Engine Events
audio.addEventListener("loadedmetadata", () => {
  timeDuration.textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
  if (!audio.duration || isSeeking || isTransitioning) return;
  seekBar.value = (audio.currentTime / audio.duration) * 100;
  timeCurrent.textContent = formatTime(audio.currentTime);
});

audio.addEventListener("ended", () => {
  if (isSeeking) return;
  handleTrackComplete();
});

audio.addEventListener("error", () => {
  if (!audio.getAttribute("src")) return;
  const badTrack = tracks[currentIndex];
  console.error("Audio failed to load:", badTrack ? badTrack.audio : "unknown");
  currentTitle.textContent = `ERROR LOADING: ${badTrack ? badTrack.audio : "TRACK"}`;
});

// Unified Slider Scrubbing
seekBar.addEventListener("pointerdown", () => {
  isSeeking = true;
});

seekBar.addEventListener("input", () => {
  if (!audio.duration || isTransitioning) return;
  const pct = Number(seekBar.value);
  const targetTime = (pct / 100) * audio.duration;
  timeCurrent.textContent = formatTime(targetTime);
  if (pct < 99.5) {
    audio.currentTime = targetTime;
  }
});

function finishScrub() {
  if (!isSeeking) return;
  isSeeking = false;
  if (!audio.duration || isTransitioning) return;

  if (Number(seekBar.value) >= 99.5) {
    handleTrackComplete();
  } else {
    audio.currentTime = (Number(seekBar.value) / 100) * audio.duration;
  }
}

seekBar.addEventListener("pointerup", finishScrub);
window.addEventListener("pointerup", finishScrub);

volumeBar.addEventListener("input", () => {
  audio.volume = volumeBar.value;
});

// Init
document.addEventListener("DOMContentLoaded", () => {
  audio.volume = volumeBar.value;
  initSetlist();
});
