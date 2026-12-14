/* =========================================================
   给琬琬的房间 — interactions
   ========================================================= */

(function () {
  "use strict";

  const DATA = window.GIFT_DATA || {};
  const REQUIRED_ITEMS = ["photos", "music", "calendar", "cat"];
  const ITEM_NAMES = {
    photos: "照片墙",
    music: "唱片机",
    calendar: "日历",
    cat: "小猫的纸条"
  };
  const UNLOCK_AT = 3;
  const NUMBER_OF_ITEMS = REQUIRED_ITEMS.length;
  const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "summary",
    "iframe",
    "object",
    "embed",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']"
  ].join(",");

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => motionQuery.matches;
  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion() ? 20 : ms));

  const escapeMap = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  const escapeHTML = (value) =>
    String(value === null || value === undefined ? "" : value).replace(/[&<>"']/g, (character) => escapeMap[character]);
  const toLineBreaks = (value) => escapeHTML(value).replace(/\r?\n/g, "<br>");

  const pad = (value, length) => String(value).padStart(length, "0");
  const pad2 = (value) => pad(value, 2);

  const MONTHS_EN = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const WEEKDAYS_CN = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const WEEKDAYS_SHORT_CN = ["日", "一", "二", "三", "四", "五", "六"];

  const ui = {};
  const state = {
    discovered: new Set(),
    activeModal: null,
    modalClosing: false,
    closeTimer: null,
    lastFocus: null,
    currentPhoto: 0,
    pendingToast: "",
    toastTimer: null,
    toastClearTimer: null,
    letterRead: false,
    letterFinishing: false,
    lastNoteIndex: -1,
    audio: null,
    finaleOpen: false,
    finaleClosing: false,
    finaleTimer: null,
    finaleLastFocus: null,
    hintHidden: false,
    hintTimer: null,
    doorOpening: false,
    touchStart: null
  };

  /* ---------------------------------------------------------
     Small utilities
     --------------------------------------------------------- */

  function cacheUI() {
    ui.welcome = $("#welcome");
    ui.welcomeStars = $("#welcomeStars");
    ui.enterDoor = $("#enterDoor");
    ui.doorPlate = $("#doorPlate");
    ui.doorCta = $("#doorCta");
    ui.demoBadgeWelcome = $("#demoBadgeWelcome");

    ui.room = $("#room");
    ui.polaroids = $("#polaroids");
    ui.photoCount = $("#photoCount");
    ui.allPhotos = $("#allPhotos");
    ui.calendarHotspot = $("#calendarHotspot");
    ui.recordHotspot = $("#recordHotspot");
    ui.letterHotspot = $("#letterHotspot");
    ui.letterTag = $("#letterTag");
    ui.catHotspot = $("#catHotspot");
    ui.wallMonth = $("#wallMonth");
    ui.wallDayCount = $("#wallDayCount");
    ui.foundCount = $("#foundCount");
    ui.progressStars = $("#progressStars");
    ui.hint = $("#hint");
    ui.hintClose = $("#hintClose");
    ui.afterword = $("#afterword");
    ui.toast = $("#toast");

    ui.modal = $("#modal");
    ui.modalDialog = $("#modalDialog");
    ui.modalScroll = $("#modalScroll");
    ui.modalContent = $("#modalContent");
    ui.modalClose = $("#modalClose");

    ui.finale = $("#finale");
    ui.finaleStars = $("#finaleStars");
    ui.finaleSub = $("#finaleSub");
    ui.finaleSign = $("#finaleSign");
    ui.finaleStay = $("#finaleStay");
    ui.finaleReplay = $("#finaleReplay");
  }

  function getPhotos() {
    return Array.isArray(DATA.photos) ? DATA.photos.filter(Boolean) : [];
  }

  function getNotes() {
    return Array.isArray(DATA.notes) ? DATA.notes.filter((note) => typeof note === "string" && note.trim()) : [];
  }

  function getPhotoLabel(photo) {
    return photo.caption || photo.alt || "一张照片";
  }

  function formatDotDate(date) {
    return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
  }

  function parseDateValue(value) {
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(value || "").trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return date;
  }

  function getDaysTogether() {
    const start = parseDateValue(DATA.sinceDate);
    if (!start) return null;
    const now = new Date();
    const startUTC = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
    const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const difference = Math.floor((todayUTC - startUTC) / 86400000);
    if (!Number.isFinite(difference) || difference < 0) return null;
    return difference + 1;
  }

  function formatAudioTime(value) {
    if (!Number.isFinite(value) || value < 0) return "00:00";
    const total = Math.floor(value);
    return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
  }

  function nl2br(value) {
    return escapeHTML(value).replace(/\r?\n/g, "<br>");
  }

  function buildStars(container, count, maxSize) {
    if (!container) return;
    const fragment = document.createDocumentFragment();
    const max = maxSize || 2.4;
    for (let index = 0; index < count; index += 1) {
      const star = document.createElement("span");
      const size = 0.7 + Math.random() * (max - 0.7);
      const warm = Math.random() < 0.18;
      star.className = "star";
      star.style.left = `${Math.random() * 100}%`;
      star.style.top = `${Math.random() * 100}%`;
      star.style.width = `${size}px`;
      star.style.height = `${size}px`;
      star.style.background = warm ? "#ffdca8" : "#fff8e8";
      star.style.opacity = String(0.25 + Math.random() * 0.45);
      star.style.setProperty("--dur", `${(3 + Math.random() * 5).toFixed(2)}s`);
      star.style.setProperty("--delay", `${(-Math.random() * 8).toFixed(2)}s`);
      if (size > 1.85) star.style.boxShadow = warm ? "0 0 6px rgba(255, 210, 145, .65)" : "0 0 6px rgba(255, 248, 232, .55)";
      fragment.appendChild(star);
    }
    container.replaceChildren(fragment);
  }

  function updatePageState() {
    const locked = Boolean(state.activeModal) || state.finaleOpen;
    document.body.classList.toggle("is-modal-open", locked);
    ui.room.inert = locked;
  }

  /* ---------------------------------------------------------
     Start / door
     --------------------------------------------------------- */

  function applyConfig() {
    if (DATA.door) {
      if (typeof DATA.door.plate === "string") ui.doorPlate.textContent = DATA.door.plate;
      if (typeof DATA.door.cta === "string") ui.doorCta.textContent = DATA.door.cta;
    }

    ui.demoBadgeWelcome.hidden = !Boolean(DATA.demo);

    if (DATA.finale) {
      if (typeof DATA.finale.sub === "string") ui.finaleSub.innerHTML = nl2br(DATA.finale.sub);
      if (typeof DATA.finale.sign === "string") ui.finaleSign.textContent = DATA.finale.sign;
    }

    buildStars(ui.welcomeStars, window.innerWidth < 700 ? 58 : 96, 2.4);
    buildStars(ui.finaleStars, window.innerWidth < 700 ? 46 : 78, 2.2);

    renderPhotoWall();
    updateCalendarWall();
    updateProgress();
    updateLetterState();
  }

  async function enterRoom() {
    if (state.doorOpening) return;
    state.doorOpening = true;
    ui.enterDoor.disabled = true;
    ui.welcome.classList.add("is-opening");

    await wait(760);

    ui.welcome.classList.add("is-leaving");
    ui.room.hidden = false;
    void ui.room.offsetWidth;
    ui.room.classList.add("is-visible");

    await wait(980);

    ui.welcome.classList.add("is-gone");
    ui.welcome.setAttribute("aria-hidden", "true");
    ui.room.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------
     Progress and letter state
     --------------------------------------------------------- */

  function updateProgress() {
    if (!ui.foundCount || !ui.progressStars) return;
    ui.foundCount.textContent = String(state.discovered.size);
    Array.from(ui.progressStars.children).forEach((star, index) => {
      star.classList.toggle("is-found", state.discovered.has(REQUIRED_ITEMS[index]));
    });
  }

  function updateLetterState() {
    if (!ui.letterHotspot || !ui.letterTag) return;
    const count = state.discovered.size;
    const unlocked = count >= UNLOCK_AT;
    const remaining = Math.max(0, UNLOCK_AT - count);

    ui.letterHotspot.classList.toggle("is-ready", unlocked && !state.letterRead);
    ui.letterHotspot.classList.toggle("is-read", state.letterRead);

    let tagText = "";
    let labelText = "";
    if (state.letterRead) {
      tagText = "回信已读";
      labelText = "再读一遍桌上的回信";
    } else if (unlocked) {
      tagText = "回信可以拆开了";
      labelText = "打开桌上的回信";
    } else {
      tagText = `还差 ${remaining} 个角落`;
      labelText = `桌上的回信，还差 ${remaining} 个角落`;
    }
    ui.letterTag.textContent = tagText;
    ui.letterHotspot.setAttribute("aria-label", labelText);
  }

  function markDiscovered(item) {
    if (!REQUIRED_ITEMS.includes(item) || state.discovered.has(item)) return false;
    state.discovered.add(item);
    updateProgress();
    updateLetterState();

    const count = state.discovered.size;
    const remaining = NUMBER_OF_ITEMS - count;
    const name = ITEM_NAMES[item] || "一个角落";
    if (remaining === 1) {
      state.pendingToast = `找到啦：${name}。桌上的回信，好像亮了。`;
    } else if (remaining === 0) {
      state.pendingToast = `找到啦：${name}。四个角落都亮起来了。`;
    } else {
      state.pendingToast = `找到啦：${name}。还差 ${remaining} 个角落。`;
    }
    return true;
  }

  function showToast(message, duration) {
    if (!ui.toast) return;
    window.clearTimeout(state.toastTimer);
    window.clearTimeout(state.toastClearTimer);
    ui.toast.textContent = message;
    ui.toast.classList.add("is-visible");
    state.toastTimer = window.setTimeout(() => {
      ui.toast.classList.remove("is-visible");
      state.toastClearTimer = window.setTimeout(() => {
        if (!ui.toast.classList.contains("is-visible")) ui.toast.textContent = "";
      }, 420);
    }, duration || 3600);
  }

  function hideToast() {
    window.clearTimeout(state.toastTimer);
    window.clearTimeout(state.toastClearTimer);
    if (!ui.toast) return;
    ui.toast.classList.remove("is-visible");
    ui.toast.textContent = "";
  }

  function flushPendingToast() {
    if (!state.pendingToast || state.finaleOpen) return;
    const message = state.pendingToast;
    state.pendingToast = "";
    showToast(message);
  }

  /* ---------------------------------------------------------
     Hint
     --------------------------------------------------------- */

  function hideHint() {
    if (state.hintHidden || !ui.hint) return;
    state.hintHidden = true;
    const focusWasInside = ui.hint.contains(document.activeElement);
    ui.hint.classList.add("is-leaving");
    window.clearTimeout(state.hintTimer);
    state.hintTimer = window.setTimeout(() => {
      ui.hint.hidden = true;
      if (focusWasInside && !state.activeModal && !state.finaleOpen) {
        ui.room.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 0 : 380);
  }

  /* ---------------------------------------------------------
     Modal shell and focus handling
     --------------------------------------------------------- */

  function getFocusable(container) {
    if (!container) return [];
    return $$(FOCUSABLE_SELECTOR, container).filter((element) => {
      if (element.hidden) return false;
      if (element.disabled) return false;
      if (element.closest("[hidden]")) return false;
      if (element.getAttribute("aria-hidden") === "true") return false;
      return element.getClientRects().length > 0;
    });
  }

  function trapFocus(event, container) {
    const focusables = getFocusable(container);
    if (!focusables.length) {
      event.preventDefault();
      if (typeof container.focus === "function") container.focus({ preventScroll: true });
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    const outside = !container.contains(active);

    if (event.shiftKey) {
      if (active === first || active === container || outside) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (active === last || active === container || outside) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  function openModal(type, html) {
    if (state.activeModal) return;

    state.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    state.activeModal = type;
    state.modalClosing = false;

    ui.modal.className = `modal modal--${type}`;
    ui.modal.hidden = false;
    ui.modalContent.innerHTML = html;
    ui.modalScroll.scrollTop = 0;
    void ui.modal.offsetWidth;
    ui.modal.classList.add("is-open");
    hideToast();
    hideHint();
    updatePageState();

    window.requestAnimationFrame(() => {
      if (state.activeModal === type) {
        ui.modalDialog.focus({ preventScroll: true });
      }
    });
  }

  function closeModal(options) {
    const settings = options || {};
    if (!state.activeModal || state.modalClosing) return;

    const type = state.activeModal;
    state.modalClosing = true;
    if (type === "audio") pauseAudio();
    ui.modal.classList.remove("is-open");
    ui.modal.classList.add("is-closing");
    updatePageState();

    window.clearTimeout(state.closeTimer);
    state.closeTimer = window.setTimeout(() => {
      ui.modal.hidden = true;
      ui.modal.classList.remove("is-closing");
      ui.modalContent.innerHTML = "";
      ui.modalScroll.scrollTop = 0;

      if (type === "audio" && state.audio) {
        try {
          state.audio.currentTime = 0;
        } catch (error) {
          /* the audio may not have metadata yet */
        }
      }

      state.activeModal = null;
      state.modalClosing = false;
      updatePageState();

      if (settings.restoreFocus !== false) {
        const target = state.lastFocus;
        state.lastFocus = null;
        if (target && target !== document.body && document.contains(target) && typeof target.focus === "function") {
          target.focus({ preventScroll: true });
        } else {
          ui.room.focus({ preventScroll: true });
        }
      } else {
        state.lastFocus = null;
      }

      if (typeof settings.onClosed === "function") settings.onClosed();
      if (!state.finaleOpen) flushPendingToast();
    }, prefersReducedMotion() ? 20 : 300);
  }

  /* ---------------------------------------------------------
     Photos
     --------------------------------------------------------- */

  function photoImageHTML(photo) {
    return `<img src="${escapeHTML(photo.src)}" alt="${escapeHTML(photo.alt || getPhotoLabel(photo))}" decoding="async">`;
  }

  function renderPhotoWall() {
    if (!ui.polaroids) return;
    const photos = getPhotos();
    ui.photoCount.textContent = String(photos.length);

    if (!photos.length) {
      ui.polaroids.innerHTML = '<p class="photo-wall__empty">照片还在路上。</p>';
      ui.allPhotos.hidden = true;
      return;
    }

    ui.allPhotos.hidden = false;
    ui.polaroids.innerHTML = photos
      .slice(0, 3)
      .map((photo, index) => {
        const label = getPhotoLabel(photo);
        return `
          <button class="polaroid" type="button" data-photo-index="${index}" aria-label="查看照片：${escapeHTML(label)}">
            <span class="polaroid__tape" aria-hidden="true"></span>
            <span class="polaroid__photo">
              <img src="${escapeHTML(photo.thumb || photo.src)}" alt="" loading="eager" decoding="async">
            </span>
            <span class="polaroid__caption">${escapeHTML(photo.caption || "")}</span>
          </button>
        `;
      })
      .join("");
  }

  function setPhoto(index, options) {
    const settings = options || {};
    const photos = getPhotos();
    if (!photos.length) return;

    const next = ((index % photos.length) + photos.length) % photos.length;
    state.currentPhoto = next;
    const photo = photos[next];

    const frame = $("#galleryPhoto");
    if (!frame) return;
    frame.innerHTML = photoImageHTML(photo);

    const caption = $("#galleryCaption");
    if (caption) caption.textContent = photo.caption || "";

    const date = $("#galleryDate");
    if (date) {
      date.textContent = photo.date || "";
      date.hidden = !photo.date;
    }

    const counter = $("#galleryCounter");
    if (counter) {
      const width = Math.max(2, String(photos.length).length);
      counter.innerHTML = `<b>${pad(next + 1, width)}</b> / ${pad(photos.length, width)}`;
    }

    const live = $("#galleryLive");
    if (live && settings.announce !== false) {
      live.textContent = `第 ${next + 1} 张，共 ${photos.length} 张。${photo.caption || ""}`;
    }
  }

  function openPhotos(startIndex) {
    const photos = getPhotos();
    if (!photos.length) {
      openModal(
        "photos",
        `
          <div class="gallery">
            <h2 class="sr-only" id="modalTitle">我们的照片</h2>
            <p class="gallery__empty">照片还没放进来。等它们到了，这里就会亮起来。</p>
          </div>
        `
      );
      return;
    }

    const first = ((Number(startIndex) || 0) % photos.length + photos.length) % photos.length;
    state.currentPhoto = first;
    markDiscovered("photos");

    const controls =
      photos.length > 1
        ? `
          <div class="gallery__controls">
            <button class="gallery__arrow" type="button" data-photo-nav="-1" aria-label="上一张照片">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H6M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <span class="gallery__counter" id="galleryCounter"></span>
            <button class="gallery__arrow" type="button" data-photo-nav="1" aria-label="下一张照片">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>
        `
        : "";

    openModal(
      "photos",
      `
        <div class="gallery">
          <h2 class="sr-only" id="modalTitle">我们的照片</h2>
          <figure class="gallery__photo-card">
            <div class="gallery__photo" id="galleryPhoto"></div>
            <figcaption class="gallery__caption">
              <span id="galleryCaption"></span>
              <span class="gallery__date" id="galleryDate"></span>
            </figcaption>
          </figure>
          ${controls}
          ${photos.length > 1 ? '<p class="gallery__hint">左右切换，慢慢看。</p>' : ""}
          <p class="sr-only" id="galleryLive" aria-live="polite"></p>
        </div>
      `
    );

    setPhoto(first, { announce: false });
  }

  /* ---------------------------------------------------------
     Audio
     --------------------------------------------------------- */

  const WAVE_HEIGHTS = [
    0.32, 0.52, 0.7, 0.42, 0.62, 0.86, 0.46, 0.36, 0.74, 0.58, 0.92, 0.4,
    0.6, 0.48, 0.8, 0.54, 0.34, 0.72, 0.9, 0.46, 0.66, 0.38, 0.56, 0.84,
    0.5, 0.68, 0.36, 0.76, 0.44, 0.62, 0.88, 0.5, 0.7, 0.34
  ];

  function waveformHTML() {
    return WAVE_HEIGHTS.map((height, index) => `<span style="--h:${height};--i:${index}"></span>`).join("");
  }

  function ensureAudio() {
    if (state.audio) return state.audio;

    const audio = new Audio();
    audio.preload = "metadata";
    const source = DATA.audio && DATA.audio.src ? String(DATA.audio.src) : "";
    if (source) audio.src = source;
    state.audio = audio;

    const sync = () => syncAudioUI();
    ["play", "pause", "timeupdate", "loadedmetadata", "durationchange", "error", "seeking", "seeked"].forEach((eventName) => {
      audio.addEventListener(eventName, sync);
    });
    audio.addEventListener("ended", () => {
      try {
        audio.currentTime = 0;
      } catch (error) {
        /* ignore */
      }
      syncAudioUI();
    });

    return audio;
  }

  function syncAudioUI() {
    const audio = state.audio;
    if (!audio) return;

    const failed = !audio.src || Boolean(audio.error);
    const playing = !audio.paused && !audio.ended;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    const percent = duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;

    ui.room.classList.toggle("is-music-playing", playing);

    const playButton = $("#audioPlay");
    const wave = $("#audioWave");
    const vinyl = $("#audioVinyl");
    const seek = $("#audioSeek");
    const time = $("#audioTime");
    const errorText = $("#audioError");

    if (playButton) {
      playButton.dataset.playing = playing ? "true" : "false";
      playButton.setAttribute("aria-label", playing ? "暂停" : "播放");
      playButton.disabled = failed;
    }
    if (wave) wave.classList.toggle("is-playing", playing);
    if (vinyl) vinyl.classList.toggle("is-spinning", playing);
    if (seek) {
      seek.value = String(percent);
      seek.style.setProperty("--seek", `${percent}%`);
      seek.disabled = failed || !duration;
      seek.setAttribute(
        "aria-valuetext",
        `${formatAudioTime(current)}${duration ? ` / ${formatAudioTime(duration)}` : ""}`
      );
    }
    if (time) time.textContent = formatAudioTime(current);

    if (errorText) {
      if (failed) {
        errorText.hidden = false;
        errorText.textContent = audio.src
          ? "这段声音暂时加载不出来，检查一下音频文件路径试试。"
          : "这里还没有放上音频文件。";
      } else {
        errorText.hidden = true;
        errorText.textContent = "";
      }
    }
  }

  function pauseAudio() {
    if (state.audio && !state.audio.paused) state.audio.pause();
    ui.room.classList.remove("is-music-playing");
  }

  function toggleAudio() {
    if (state.activeModal !== "audio") return;
    const audio = ensureAudio();
    if (!audio.src || audio.error) {
      syncAudioUI();
      return;
    }

    if (audio.paused) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          const errorText = $("#audioError");
          if (errorText) {
            errorText.hidden = false;
            errorText.textContent = "暂时播放不了，再点一次试试。";
          }
          syncAudioUI();
        });
      }
    } else {
      audio.pause();
    }
  }

  function seekAudio(value) {
    const audio = state.audio;
    if (!audio) return;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    if (!duration) return;
    audio.currentTime = Math.max(0, Math.min(duration, (Number(value) / 100) * duration));
    syncAudioUI();
  }

  function openMusic() {
    markDiscovered("music");
    ensureAudio();

    const audioConfig = DATA.audio || {};
    const title = audioConfig.title || "想对你说的话";
    const note = audioConfig.note || "";
    const transcript = typeof audioConfig.transcript === "string" ? audioConfig.transcript.trim() : "";

    openModal(
      "audio",
      `
        <article class="audio-card">
          <p class="eyebrow"><span class="eyebrow__line"></span>SIDE A · 只放给琬琬听</p>
          <div class="audio-vinyl" id="audioVinyl" aria-hidden="true"></div>
          <h2 id="modalTitle">${escapeHTML(title)}</h2>
          ${note ? `<p class="audio-card__note">${escapeHTML(note)}</p>` : ""}
          <div class="audio-player">
            <button class="audio-play" id="audioPlay" type="button" data-audio-toggle data-playing="false" aria-label="播放">
              <svg class="icon-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5L8 5.5Z" fill="currentColor"/></svg>
              <svg class="icon-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8V5Zm5 0h3v14h-3V5Z" fill="currentColor"/></svg>
            </button>
            <div class="audio-wave" id="audioWave" aria-hidden="true">${waveformHTML()}</div>
            <span class="audio-time" id="audioTime">00:00</span>
          </div>
          <input class="audio-seek" id="audioSeek" type="range" min="0" max="100" step="0.1" value="0" aria-label="播放进度">
          ${
            transcript
              ? `<details class="audio-transcript">
                   <summary>展开这段话的文字</summary>
                   <p class="audio-transcript__text">${toLineBreaks(transcript)}</p>
                 </details>`
              : ""
          }
          <p class="audio-error" id="audioError" role="status" hidden></p>
        </article>
      `
    );

    syncAudioUI();
  }

  /* ---------------------------------------------------------
     Calendar
     --------------------------------------------------------- */

  function updateCalendarWall() {
    const now = new Date();
    const days = getDaysTogether();
    if (ui.wallMonth) ui.wallMonth.textContent = MONTHS_EN[now.getMonth()];
    if (ui.wallDayCount) ui.wallDayCount.textContent = days === null ? "—" : String(days);
    if (ui.calendarHotspot) {
      ui.calendarHotspot.setAttribute(
        "aria-label",
        days === null ? "打开日历" : `打开日历，认识你的第 ${days} 天`
      );
    }
  }

  function miniCalendarHTML(today) {
    const year = today.getFullYear();
    const month = today.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPreviousMonth = new Date(year, month, 0).getDate();
    const cells = [];

    for (let index = 0; index < 42; index += 1) {
      let day;
      let outside = false;
      if (index < firstWeekday) {
        day = daysInPreviousMonth - firstWeekday + index + 1;
        outside = true;
      } else if (index < firstWeekday + daysInMonth) {
        day = index - firstWeekday + 1;
      } else {
        day = index - firstWeekday - daysInMonth + 1;
        outside = true;
      }

      const isToday = !outside && day === today.getDate();
      const classes = ["mini-calendar__day"];
      if (outside) classes.push("is-outside");
      if (isToday) classes.push("is-today");
      cells.push(`<span class="${classes.join(" ")}">${day}</span>`);
    }

    return `
      <div class="mini-calendar" aria-hidden="true">
        <div class="mini-calendar__head">
          <span>${year} / ${pad2(month + 1)}</span>
          <span>今天</span>
        </div>
        <div class="mini-calendar__weekdays">
          ${WEEKDAYS_SHORT_CN.map((weekday) => `<span>${weekday}</span>`).join("")}
        </div>
        <div class="mini-calendar__days">
          ${cells.join("")}
        </div>
      </div>
    `;
  }

  function openCalendar() {
    const now = new Date();
    const days = getDaysTogether();
    const start = parseDateValue(DATA.sinceDate);
    const note = typeof DATA.calendarNote === "string" ? DATA.calendarNote.trim() : "";
    const title =
      days === null
        ? "认识你的每一天"
        : `认识你的第 <span>${escapeHTML(String(days))}</span> 天`;

    markDiscovered("calendar");
    openModal(
      "calendar",
      `
        <article class="card calendar-card">
          <header class="calendar-card__ribbon">
            <span>${now.getFullYear()}年${now.getMonth() + 1}月</span>
            <span>${WEEKDAYS_CN[now.getDay()]}</span>
          </header>
          <div class="calendar-card__body">
            <p class="eyebrow eyebrow--ink"><span class="eyebrow__line"></span>DAYS TOGETHER</p>
            <h2 class="calendar-card__title" id="modalTitle">${title}</h2>
            <div class="calendar-card__grid">
              ${miniCalendarHTML(now)}
              <div class="calendar-card__side">
                <p class="calendar-card__label">DAY ONE</p>
                <p class="calendar-card__since">${start ? formatDotDate(start) : "——"}</p>
                <p class="calendar-card__saved">我们把这一天，记成了开始。</p>
                ${note ? `<p class="calendar-card__note">${escapeHTML(note)}</p>` : ""}
              </div>
            </div>
          </div>
        </article>
      `
    );
  }

  /* ---------------------------------------------------------
     Notes
     --------------------------------------------------------- */

  function pickNoteIndex() {
    const notes = getNotes();
    if (!notes.length) return -1;
    if (notes.length === 1) return 0;
    let index = Math.floor(Math.random() * notes.length);
    if (index === state.lastNoteIndex) {
      index = (index + 1 + Math.floor(Math.random() * (notes.length - 1))) % notes.length;
    }
    return index;
  }

  function currentNoteText() {
    const notes = getNotes();
    if (!notes.length) return "小猫还没想好要写什么，但它已经在旁边坐下了。";
    return notes[state.lastNoteIndex] || notes[0];
  }

  function openNotes() {
    const notes = getNotes();
    state.lastNoteIndex = pickNoteIndex();
    markDiscovered("cat");
    openModal(
      "note",
      `
        <article class="card note-card">
          <div class="note-card__tape" aria-hidden="true"></div>
          <p class="eyebrow eyebrow--ink"><span class="eyebrow__line"></span>A NOTE FROM THE CAT</p>
          <h2 id="modalTitle">小猫叼来一张纸条</h2>
          <blockquote class="note-card__quote" aria-live="polite" aria-atomic="true">
            <span class="note-card__mark" aria-hidden="true">“</span>
            <p id="noteText">${escapeHTML(notes[state.lastNoteIndex] || "小猫还没想好要写什么，但它已经在旁边坐下了。")}</p>
          </blockquote>
          <div class="note-card__actions">
            ${notes.length > 1 ? '<button class="btn btn--ink" type="button" data-note-next>再抽一张</button>' : ""}
            <span>来自窗台下的小猫</span>
          </div>
        </article>
      `
    );
  }

  function nextNote() {
    if (state.activeModal !== "note") return;
    const notes = getNotes();
    if (notes.length < 2) return;

    const previous = state.lastNoteIndex;
    state.lastNoteIndex = pickNoteIndex();
    if (state.lastNoteIndex === previous) {
      state.lastNoteIndex = (state.lastNoteIndex + 1) % notes.length;
    }

    const text = $("#noteText");
    if (text) {
      text.classList.remove("is-swapping");
      void text.offsetWidth;
      text.textContent = currentNoteText();
      text.classList.add("is-swapping");
    }
  }

  /* ---------------------------------------------------------
     Letter
     --------------------------------------------------------- */

  function handleLetterClick() {
    const count = state.discovered.size;
    if (count < UNLOCK_AT) {
      const remaining = UNLOCK_AT - count;
      ui.letterHotspot.classList.remove("is-shaking");
      void ui.letterHotspot.offsetWidth;
      ui.letterHotspot.classList.add("is-shaking");
      window.setTimeout(() => ui.letterHotspot.classList.remove("is-shaking"), 520);
      showToast(`这封回信还要再等等。先去点亮另外 ${remaining} 个角落吧。`);
      return;
    }
    openLetter();
  }

  function openLetter() {
    const letter = DATA.letter || {};
    const incoming = Array.isArray(letter.incoming)
      ? letter.incoming.filter((quote) => typeof quote === "string" && quote.trim())
      : [];
    const paragraphs = Array.isArray(letter.paragraphs) && letter.paragraphs.length
      ? letter.paragraphs.filter((paragraph) => typeof paragraph === "string" && paragraph.trim())
      : ["很高兴认识你。", "以后也请多多指教。"];
    const date = typeof letter.date === "string" && letter.date.trim() ? letter.date.trim() : formatDotDate(new Date());
    const greeting = typeof letter.greeting === "string" && letter.greeting.trim() ? letter.greeting : "琬琬：";
    const signature = typeof letter.signature === "string" && letter.signature.trim() ? letter.signature : "—— 奇奇";
    const postscript = typeof letter.postscript === "string" && letter.postscript.trim() ? letter.postscript.trim() : "";

    const incomingHTML = incoming.length
      ? `
          <aside class="incoming-note" aria-label="琬琬写来的信的摘录">
            <span class="incoming-note__tape" aria-hidden="true"></span>
            <p class="incoming-note__label">你写来的信 · 节选</p>
            <blockquote class="incoming-note__quotes">
              ${incoming.map((quote) => `<p>“${escapeHTML(quote)}”</p>`).join("")}
            </blockquote>
          </aside>
        `
      : "";
    const postscriptHTML = postscript ? `<p class="letter-card__ps">${nl2br(postscript)}</p>` : "";

    openModal(
      "letter",
      `
        <h2 class="sr-only" id="modalTitle">写给琬琬的回信</h2>
        <div class="letter-stack">
          ${incomingHTML}
          <article class="card letter-card">
            <p class="letter-card__kicker">REPLY · 回信</p>
            <header class="letter-card__top">
              <span class="letter-card__seal" aria-hidden="true">回</span>
              <span class="letter-card__date">${escapeHTML(date)}</span>
            </header>
            <p class="letter-card__greeting">${escapeHTML(greeting)}</p>
            <div class="letter-card__body">
              ${paragraphs
                .map(
                  (paragraph, index) =>
                    `<p class="letter-in" style="--i:${index}">${nl2br(paragraph)}</p>`
                )
                .join("")}
            </div>
            <p class="letter-card__sign">${escapeHTML(signature)}</p>
            ${postscriptHTML}
            <div class="letter-card__foot">
              <button class="btn btn--solid" type="button" data-finish-letter>我读完了 · 收好这封回信</button>
            </div>
          </article>
        </div>
      `
    );
  }

  function finishLetter() {
    if (state.letterFinishing) return;
    state.letterFinishing = true;
    state.letterRead = true;
    updateLetterState();

    const button = $("[data-finish-letter]", ui.modalContent);
    if (button) button.disabled = true;

    closeModal({
      restoreFocus: false,
      onClosed: () => {
        state.letterFinishing = false;
        showFinale();
      }
    });
  }

  /* ---------------------------------------------------------
     Finale
     --------------------------------------------------------- */

  function showFinale() {
    if (state.finaleOpen) return;
    state.finaleOpen = true;
    state.finaleClosing = false;
    state.finaleLastFocus = ui.letterHotspot;
    ui.finale.hidden = false;
    void ui.finale.offsetWidth;
    ui.finale.classList.add("is-visible");
    hideToast();
    updatePageState();

    window.setTimeout(() => {
      if (state.finaleOpen) ui.finale.focus({ preventScroll: true });
    }, 30);
  }

  function hideFinale() {
    if (!state.finaleOpen || state.finaleClosing) return;
    state.finaleClosing = true;
    ui.finale.classList.remove("is-visible");
    window.clearTimeout(state.finaleTimer);
    state.finaleTimer = window.setTimeout(() => {
      ui.finale.hidden = true;
      state.finaleOpen = false;
      state.finaleClosing = false;
      updatePageState();
      ui.room.classList.add("is-complete");
      ui.afterword.hidden = false;
      const target = state.finaleLastFocus || ui.letterHotspot;
      state.finaleLastFocus = null;
      if (target && document.contains(target)) {
        target.focus({ preventScroll: true });
      } else {
        ui.room.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 20 : 720);
  }

  /* ---------------------------------------------------------
     Event handlers
     --------------------------------------------------------- */

  function handleModalClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    if (target.closest("[data-close]")) {
      closeModal();
      return;
    }
    if (!state.activeModal) return;

    if (state.activeModal === "photos") {
      const nav = target.closest("[data-photo-nav]");
      if (nav) {
        setPhoto(state.currentPhoto + Number(nav.dataset.photoNav));
        return;
      }
    }

    if (state.activeModal === "note" && target.closest("[data-note-next]")) {
      nextNote();
      return;
    }

    if (state.activeModal === "audio" && target.closest("[data-audio-toggle]")) {
      toggleAudio();
      return;
    }

    if (state.activeModal === "letter" && target.closest("[data-finish-letter]")) {
      finishLetter();
    }
  }

  function handleModalInput(event) {
    if (state.activeModal !== "audio") return;
    const target = event.target;
    if (target instanceof HTMLInputElement && target.id === "audioSeek") {
      seekAudio(target.value);
    }
  }

  function handleGlobalKeydown(event) {
    if (state.activeModal) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
        return;
      }
      if (state.activeModal === "photos") {
        const active = document.activeElement;
        const inTextField =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active instanceof HTMLSelectElement ||
          (active instanceof HTMLElement && active.isContentEditable);
        if (!inTextField && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
          event.preventDefault();
          setPhoto(state.currentPhoto + (event.key === "ArrowRight" ? 1 : -1));
          return;
        }
      }
      if (event.key === "Tab") trapFocus(event, ui.modalDialog);
      return;
    }

    if (state.finaleOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        hideFinale();
        return;
      }
      if (event.key === "Tab") trapFocus(event, ui.finale);
    }
  }

  function handleTouchStart(event) {
    if (state.activeModal !== "photos") {
      state.touchStart = null;
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target || !target.closest(".gallery") || event.touches.length !== 1) {
      state.touchStart = null;
      return;
    }
    state.touchStart = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    };
  }

  function handleTouchEnd(event) {
    if (!state.touchStart || state.activeModal !== "photos") return;
    const touch = event.changedTouches && event.changedTouches[0];
    const start = state.touchStart;
    state.touchStart = null;
    if (!touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35) {
      setPhoto(state.currentPhoto + (deltaX < 0 ? 1 : -1));
    }
  }

  function handleImageError(event) {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const parent = image.closest(".gallery__photo, .polaroid__photo");
    if (!parent) return;
    if (parent.querySelector(".photo-fallback")) return;

    const fallback = document.createElement("span");
    fallback.className = "photo-fallback";
    fallback.textContent = "这张照片暂时走丢了";
    image.hidden = true;
    parent.appendChild(fallback);
  }

  function bindEvents() {
    ui.enterDoor.addEventListener("click", enterRoom);
    ui.hintClose.addEventListener("click", hideHint);

    ui.polaroids.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target ? target.closest(".polaroid") : null;
      if (!button) return;
      openPhotos(Number(button.dataset.photoIndex) || 0);
    });

    ui.allPhotos.addEventListener("click", () => openPhotos(0));
    ui.calendarHotspot.addEventListener("click", openCalendar);
    ui.recordHotspot.addEventListener("click", openMusic);
    ui.letterHotspot.addEventListener("click", handleLetterClick);
    ui.catHotspot.addEventListener("click", openNotes);

    ui.modal.addEventListener("click", handleModalClick);
    ui.modalContent.addEventListener("input", handleModalInput);
    ui.modalContent.addEventListener("touchstart", handleTouchStart, { passive: true });
    ui.modalContent.addEventListener("touchend", handleTouchEnd, { passive: true });
    ui.modalContent.addEventListener("touchcancel", () => {
      state.touchStart = null;
    });

    document.addEventListener("keydown", handleGlobalKeydown);
    document.addEventListener("error", handleImageError, true);

    ui.finaleStay.addEventListener("click", hideFinale);
    ui.finaleReplay.addEventListener("click", () => window.location.reload());
  }

  function init() {
    cacheUI();
    applyConfig();
    bindEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
