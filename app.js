const BASE_PATH = "Setlist/";
const JSON_URL = BASE_PATH + "Setlist.json";
const PINNED_URL = BASE_PATH + "Pinned.json";
const INITIAL_VISIBLE_LIMIT = 10;
const VIDEO_EXTS = [".mp4", ".webm", ".mkv", ".mov"];

let tracks = [];
let downloadItems = [];
let trackDurations = {};
let isTracksExpanded = false;
let isDownloadsExpanded = false;

const playerDeck = document.getElementById("player-deck");
const btnMinimizePlayer = document.getElementById("btn-minimize-player");
const miniPlayer = document.getElementById("mini-player");
const miniProgressBar = document.getElementById("mini-progress-bar");
const miniExpandArea = document.getElementById("mini-expand-area");
const miniCoverImg = document.getElementById("mini-cover");
const miniFallbackIcon = document.getElementById("mini-fallback-icon");
const miniTitle = document.getElementById("mini-title");
const miniSubtitle = document.getElementById("mini-subtitle");
const miniBtnPlay = document.getElementById("mini-btn-play");
const miniIconPlay = document.getElementById("mini-icon-play");
const miniIconPause = document.getElementById("mini-icon-pause");
const miniBtnNext = document.getElementById("mini-btn-next");

const media = document.getElementById("media-engine");
const mediaStage = document.getElementById("player-media-stage");
const playerCoverImg = document.getElementById("player-cover");
const btnFullscreen = document.getElementById("btn-fullscreen");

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
const currentArtist = document.getElementById("current-artist");
const trackIndexEl = document.getElementById("track-index");

const canvas = document.getElementById("visualizer");
const ctx = canvas.getContext("2d");

let currentIndex = 0;
let isShuffle = false;
let repeatMode = 0;
let isTransitioning = false;
let isSeeking = false;
let audioCtx, analyser, source, dataArray;

const SVG_PLAY = `<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const SVG_PAUSE = `<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

function encodePath(filename) {
  return BASE_PATH + encodeURIComponent(filename);
}

function getMediaFile(track) {
  return track.file || track.audio || "";
}

function parseTrackMeta(rawTitle) {
  const str = String(rawTitle || "").trim();
  const sepIdx = str.indexOf(" - ");
  if (sepIdx !== -1) {
    return {
      artist: str.slice(0, sepIdx).trim(),
      songTitle: str.slice(sepIdx + 3).trim()
    };
  }
  return {
    artist: "COVENANT ARC",
    songTitle: str
  };
}

function isVideoTrack(track) {
  if (!track) return false;
  if (track.type === "video") return true;
  const fname = getMediaFile(track).toLowerCase();
  return VIDEO_EXTS.some((ext) => fname.endsWith(ext));
}

function formatTime(sec) {
  if (!isFinite(sec)) return "00:00";
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function setMobilePlayerExpanded(expand) {
  if (expand) {
    playerDeck.classList.add("expanded");
    document.body.classList.add("player-expanded");
  } else {
    playerDeck.classList.remove("expanded");
    document.body.classList.remove("player-expanded");
  }
}

function updateSeekFill(customPlayedPct = null) {
  const playedPct =
    customPlayedPct !== null
      ? customPlayedPct
      : media.duration
      ? (media.currentTime / media.duration) * 100
      : 0;

  let bufferedPct = playedPct;
  if (media.duration && media.buffered && media.buffered.length > 0) {
    for (let i = 0; i < media.buffered.length; i++) {
      if (media.buffered.start(i) <= media.currentTime && media.buffered.end(i) >= media.currentTime) {
        bufferedPct = (media.buffered.end(i) / media.duration) * 100;
        break;
      }
    }
    if (bufferedPct < playedPct) {
      bufferedPct = (media.buffered.end(media.buffered.length - 1) / media.duration) * 100;
    }
  }

  const clampedPlayed = `${Math.min(100, Math.max(0, playedPct))}%`;
  seekBar.style.setProperty("--played-pct", clampedPlayed);
  seekBar.style.setProperty("--buffered-pct", `${Math.min(100, Math.max(playedPct, bufferedPct))}%`);
  if (miniProgressBar) {
    miniProgressBar.style.setProperty("--played-pct", clampedPlayed);
  }
}

function updateVolumeFill() {
  const volPct = Number(volumeBar.value) * 100;
  volumeBar.style.setProperty("--vol-pct", `${volPct}%`);
}

function updatePlayIcons(isPlaying) {
  if (isPlaying) {
    iconPlay.classList.add("hidden");
    iconPause.classList.remove("hidden");
    miniIconPlay.classList.add("hidden");
    miniIconPause.classList.remove("hidden");
  } else {
    iconPlay.classList.remove("hidden");
    iconPause.classList.add("hidden");
    miniIconPlay.classList.remove("hidden");
    miniIconPause.classList.add("hidden");
  }
  renderSetlist();
}

function renderRowMedia(track, active, isPlaying) {
  const btnIcon = active && isPlaying ? SVG_PAUSE : SVG_PLAY;
  if (track.cover && track.cover.trim() !== "") {
    return `
      <div class="row-thumb">
        <img src="${encodePath(track.cover)}" alt="${track.title}" loading="lazy" />
        <div class="row-thumb-overlay">${btnIcon}</div>
      </div>
    `;
  }
  if (isVideoTrack(track)) {
    return `
      <div class="row-thumb is-video-placeholder">
        <span>MP4</span>
        <div class="row-thumb-overlay">${btnIcon}</div>
      </div>
    `;
  }
  return `<button class="row-play-btn" aria-label="Play ${track.title}">${btnIcon}</button>`;
}

function renderSetlist() {
  if (!tracks.length) return;
  const isPlaying = !media.paused;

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
        const dur = trackDurations[getMediaFile(t)] || "";
        const meta = parseTrackMeta(t.title);
        return `
          <div class="pinned-card track-row ${active ? "active" : ""}" role="option" aria-selected="${active}" data-index="${t.index}">
            ${renderRowMedia(t, active, isPlaying)}
            <div class="track-info">
              <div class="name-group">
                <div class="t-title">${meta.songTitle}</div>
                <div class="t-sub">${meta.artist}${dur ? ` • ${dur}` : ""}</div>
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
      const dur = trackDurations[getMediaFile(t)] || "";
      const meta = parseTrackMeta(t.title);
      return `
        <li class="track-item track-row ${active ? "active" : ""}" role="option" aria-selected="${active}" data-index="${t.index}">
          ${renderRowMedia(t, active, isPlaying)}
          <div class="track-info">
            <span class="num">${num}</span>
            <div class="name-group">
              <div class="t-title">${meta.songTitle}</div>
              <div class="t-sub">${meta.artist}${dur ? ` • ${dur}` : ""}</div>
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

function updateMainStage(track) {
  const isVid = isVideoTrack(track);
  const hasCover = track && track.cover && track.cover.trim() !== "";
  const miniThumbWrap = miniCoverImg.parentElement;

  if (hasCover) {
    miniCoverImg.onerror = () => miniThumbWrap.classList.add("hidden");
    miniCoverImg.src = encodePath(track.cover);
    miniCoverImg.classList.remove("hidden");
    miniThumbWrap.classList.remove("hidden");
  } else {
    miniCoverImg.classList.add("hidden");
    miniCoverImg.removeAttribute("src");
    miniThumbWrap.classList.add("hidden");
  }
  if (miniFallbackIcon) miniFallbackIcon.classList.add("hidden");

  if (isVid) {
    mediaStage.classList.remove("hidden", "is-cover-only");
    media.classList.remove("hidden");
    btnFullscreen.classList.remove("hidden");
    playerCoverImg.classList.add("hidden");
    if (hasCover) {
      media.poster = encodePath(track.cover);
    } else {
      media.removeAttribute("poster");
    }
  } else if (hasCover) {
    mediaStage.classList.remove("hidden");
    mediaStage.classList.add("is-cover-only");
    media.classList.add("hidden");
    btnFullscreen.classList.add("hidden");
    playerCoverImg.onerror = () => mediaStage.classList.add("hidden");
    playerCoverImg.src = encodePath(track.cover);
    playerCoverImg.classList.remove("hidden");
  } else {
    mediaStage.classList.add("hidden");
    media.classList.add("hidden");
    btnFullscreen.classList.add("hidden");
    playerCoverImg.classList.add("hidden");
  }
}

function loadTrack(index, autoplay = false) {
  if (!tracks.length) return;
  isTransitioning = true;
  currentIndex = index;
  const track = tracks[currentIndex];
  const file = getMediaFile(track);
  const meta = parseTrackMeta(track.title);

  currentTitle.textContent = meta.songTitle;
  currentArtist.textContent = meta.artist;
  miniTitle.textContent = meta.songTitle;
  miniSubtitle.textContent = meta.artist;
  trackIndexEl.textContent = `[${String(currentIndex + 1).padStart(2, "0")}/${String(tracks.length).padStart(2, "0")}]`;
  updateMainStage(track);

  seekBar.value = 0;
  updateSeekFill(0);
  timeCurrent.textContent = "00:00";
  timeDuration.textContent = trackDurations[file] || "00:00";

  media.pause();
  media.src = encodePath(file);
  media.currentTime = 0;

  if (autoplay) {
    playMedia();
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
    source = audioCtx.createMediaElementSource(media);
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

  if (!analyser || media.paused) {
    ctx.fillStyle = "#262626";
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

async function playMedia() {
  if (!tracks.length) return;
  try {
    initVisualizer();
    if (audioCtx && audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    await media.play();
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
  if (media.paused) {
    playMedia();
  } else {
    media.pause();
    updatePlayIcons(false);
  }
}

function stopMedia() {
  media.pause();
  media.currentTime = 0;
  seekBar.value = 0;
  updateSeekFill(0);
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
    updateSeekFill(0);
    timeCurrent.textContent = "00:00";
    media.pause();
    media.currentTime = 0;
    playMedia();
    return;
  }

  const isLastTrack = currentIndex === tracks.length - 1;
  if (repeatMode === 0 && !isShuffle && isLastTrack) {
    stopMedia();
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
      const matches = rawTracks.filter(
        (t) => t.title.trim().toLowerCase() === pinnedTitle
      );
      matches.forEach((found) => {
        pinnedGroup.push({ ...found, isPinned: true });
      });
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
      currentTitle.textContent = "No media files found in Setlist.json";
      miniTitle.textContent = "No media files found";
    }
  } catch (err) {
    currentTitle.textContent = "Run Setlist/Json.bat to generate Setlist.json";
    miniTitle.textContent = "Run Setlist/Json.bat";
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
  if (window.innerWidth <= 900) {
    setMobilePlayerExpanded(true);
  }
}

// Mobile Expand / Minimize Events
btnMinimizePlayer.addEventListener("click", () => {
  setMobilePlayerExpanded(false);
});

miniExpandArea.addEventListener("click", () => {
  setMobilePlayerExpanded(true);
});

miniBtnPlay.addEventListener("click", (e) => {
  e.stopPropagation();
  togglePlay();
});

miniBtnNext.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!tracks.length) return;
  loadTrack(getNextIndex(), true);
});

// Click video directly to play/pause; button or double-click for fullscreen
media.addEventListener("click", togglePlay);
media.addEventListener("dblclick", () => {
  if (media.requestFullscreen) media.requestFullscreen();
});
btnFullscreen.addEventListener("click", () => {
  if (media.requestFullscreen) media.requestFullscreen();
  else if (media.webkitEnterFullscreen) media.webkitEnterFullscreen();
});

// Transport Events
btnPlay.addEventListener("click", togglePlay);
btnStop.addEventListener("click", stopMedia);

btnPrev.addEventListener("click", () => {
  if (!tracks.length) return;
  if (media.currentTime > 3) {
    media.currentTime = 0;
    updateSeekFill(0);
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

// Queue & Pinned Clicks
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

// Media Engine & Buffer Progress Events
media.addEventListener("loadedmetadata", () => {
  const formatted = formatTime(media.duration);
  timeDuration.textContent = formatted;
  updateSeekFill();
  const track = tracks[currentIndex];
  if (track) {
    trackDurations[getMediaFile(track)] = formatted;
    renderSetlist();
  }
});

media.addEventListener("progress", () => {
  if (!isSeeking && !isTransitioning) {
    updateSeekFill();
  }
});

media.addEventListener("timeupdate", () => {
  if (!media.duration || isSeeking || isTransitioning) return;
  const pct = (media.currentTime / media.duration) * 100;
  seekBar.value = pct;
  updateSeekFill(pct);
  timeCurrent.textContent = formatTime(media.currentTime);
});

media.addEventListener("ended", () => {
  if (isSeeking) return;
  handleTrackComplete();
});

media.addEventListener("error", () => {
  if (!media.getAttribute("src")) return;
  const badTrack = tracks[currentIndex];
  console.error("Media failed to load:", badTrack ? getMediaFile(badTrack) : "unknown");
  currentTitle.textContent = `ERROR LOADING: ${badTrack ? getMediaFile(badTrack) : "MEDIA"}`;
  miniTitle.textContent = currentTitle.textContent;
});

// Unified Slider Scrubbing
seekBar.addEventListener("pointerdown", () => {
  isSeeking = true;
});

seekBar.addEventListener("input", () => {
  if (!media.duration || isTransitioning) return;
  const pct = Number(seekBar.value);
  updateSeekFill(pct);
  const targetTime = (pct / 100) * media.duration;
  timeCurrent.textContent = formatTime(targetTime);
  if (pct < 99.5) {
    media.currentTime = targetTime;
  }
});

function finishScrub() {
  if (!isSeeking) return;
  isSeeking = false;
  if (!media.duration || isTransitioning) return;

  if (Number(seekBar.value) >= 99.5) {
    handleTrackComplete();
  } else {
    media.currentTime = (Number(seekBar.value) / 100) * media.duration;
    updateSeekFill();
  }
}

seekBar.addEventListener("pointerup", finishScrub);
window.addEventListener("pointerup", finishScrub);

volumeBar.addEventListener("input", () => {
  media.volume = volumeBar.value;
  updateVolumeFill();
});

// Init
document.addEventListener("DOMContentLoaded", () => {
  media.volume = volumeBar.value;
  updateVolumeFill();
  updateSeekFill(0);
  initSetlist();
});
