(() => {
  const root = document.documentElement;
  const picker = document.querySelector(".theme-picker");
  const themeToggle = picker.querySelector(".theme-toggle");
  const themeMenu = picker.querySelector("#theme-menu");
  const themeOptions = [...themeMenu.querySelectorAll("[role=menuitemradio]")];
  const light = matchMedia("(prefers-color-scheme: light)");
  function updateTheme() {
    const value = root.dataset.theme;
    const bright = value === "light" || (value === "system" && light.matches);
    for (const option of themeOptions) {
      const selected = option.dataset.value === value;
      option.setAttribute("aria-checked", String(selected));
      if (selected) {
        themeToggle.title = "选择主题，当前" + option.textContent.trim();
        themeToggle.setAttribute("aria-label", themeToggle.title);
      }
    }
    const icon = themeMenu.querySelector(
      bright ? '[data-value="light"] use' : '[data-value="dark"] use',
    );
    themeToggle.querySelector("use").setAttribute("href", icon.getAttribute("href"));
    document.querySelector('meta[name="theme-color"]').content = bright ? "#f6f8f5" : "#091517";
  }
  light.addEventListener("change", updateTheme);
  updateTheme();

  const header = document.querySelector(".header");
  const menu = header.querySelector(".menu-button");
  const nav = document.querySelector("#navigation");
  function toggleMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    header.classList.toggle("open", open);
  }

  function closeThemes(restoreFocus = false) {
    themeToggle.setAttribute("aria-expanded", "false");
    themeMenu.hidden = true;
    if (restoreFocus) themeToggle.focus({ preventScroll: true });
  }
  function openThemes(option = themeMenu.querySelector('[aria-checked="true"]')) {
    toggleMenu(false);
    themeToggle.setAttribute("aria-expanded", "true");
    themeMenu.hidden = false;
    option.focus({ preventScroll: true });
  }
  themeToggle.addEventListener("click", () => {
    if (themeMenu.hidden) openThemes();
    else closeThemes(true);
  });
  themeToggle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    openThemes(event.key === "ArrowDown" ? themeOptions[0] : themeOptions.at(-1));
  });
  themeOptions.forEach((option, index) => {
    option.addEventListener("click", () => {
      root.dataset.theme = option.dataset.value;
      updateTheme();
      closeThemes(true);
      try {
        localStorage.setItem("yingchuan-site-theme", root.dataset.theme);
      } catch {
        // The selected theme still works for this page when storage is disabled.
      }
    });
    option.addEventListener("keydown", (event) => {
      const count = themeOptions.length;
      const move = {
        ArrowDown: (index + 1) % count,
        ArrowUp: (index + count - 1) % count,
        Home: 0,
        End: count - 1,
      };
      if (event.key === "Tab") return closeThemes(true);
      if (!Object.hasOwn(move, event.key)) return;
      event.preventDefault();
      themeOptions[move[event.key]].focus();
    });
  });
  picker.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !picker.contains(event.relatedTarget)) closeThemes();
  });
  picker.hidden = false;
  menu.hidden = false;
  header.classList.add("collapsible");
  menu.addEventListener("click", () => {
    const open = !header.classList.contains("open");
    toggleMenu(open);
    if (open) nav.querySelector("a").focus({ preventScroll: true });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!themeMenu.hidden) closeThemes(true);
    else if (header.classList.contains("open")) {
      toggleMenu(false);
      menu.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (!themeMenu.hidden && !picker.contains(event.target)) closeThemes();
    if (!menu.contains(event.target)) toggleMenu(false);
  });
  header.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) toggleMenu(false);
  });
  matchMedia("(max-width: 800px)").addEventListener("change", () => toggleMenu(false));

  // Start with ordinary visible sections. Add tabs only after the handlers are ready.
  function setupTabs(section, preferred) {
    const tabs = section.querySelector("[data-tabs]");
    const buttons = [...tabs.querySelectorAll("button")];
    const panels = buttons.map((button) =>
      document.getElementById(button.getAttribute("aria-controls")),
    );
    tabs.setAttribute("role", "tablist");
    if (tabs.classList.contains("choices")) {
      const wide = matchMedia("(min-width: 901px)");
      const orient = () =>
        tabs.setAttribute("aria-orientation", wide.matches ? "vertical" : "horizontal");
      wide.addEventListener("change", orient);
      orient();
    }
    let current;
    function activate(index) {
      if (current === index) return;
      if (current !== undefined)
        panels[index].dataset.enter = index > current ? "next" : "previous";
      current = index;
      buttons.forEach((button, i) => {
        const selected = i === index;
        button.tabIndex = selected ? 0 : -1;
        button.setAttribute("aria-selected", String(selected));
        if (!selected) panels[i].querySelectorAll("audio, video").forEach((item) => item.pause());
        panels[i].hidden = !selected;
      });
    }
    buttons.forEach((button, i) => {
      const panel = panels[i];
      button.id = panel.id + "-tab";
      button.setAttribute("role", "tab");
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", button.id);
      button.addEventListener("click", () => activate(i));
      button.addEventListener("keydown", (event) => {
        const count = buttons.length;
        const move = {
          ArrowLeft: (i + count - 1) % count,
          ArrowRight: (i + 1) % count,
          Home: 0,
          End: count - 1,
        };
        if (tabs.getAttribute("aria-orientation") === "vertical") {
          move.ArrowUp = move.ArrowLeft;
          move.ArrowDown = move.ArrowRight;
        }
        if (!Object.hasOwn(move, event.key)) return;
        event.preventDefault();
        const index = move[event.key];
        activate(index);
        buttons[index].focus();
      });
    });
    activate(
      Math.max(
        0,
        panels.findIndex((panel) => panel.id === preferred),
      ),
    );
    tabs.hidden = false;
  }

  function platform() {
    const agent = navigator.userAgent;
    if (/Android/i.test(agent)) return "android";
    // iPadOS can expose a desktop Safari UA. A large touch count alone is
    // insufficient on desktop machines with an attached touch display.
    if (
      /iPhone|iPad|iPod/i.test(agent) ||
      (/Macintosh/.test(agent) &&
        navigator.maxTouchPoints > 0 &&
        matchMedia("(pointer: coarse)").matches)
    )
      return "ios";
    if (/Macintosh|Mac OS X/.test(agent)) return "macos";
    if (/Windows/.test(agent)) return "windows";
    return "";
  }
  const device = platform();
  setupTabs(document.querySelector(".packages"), device);
  setupTabs(document.querySelector(".studio"), "film");
  const primary = document.querySelector("#platform-download");
  const deviceNames = {
    windows: "Windows 版",
    macos: "Mac 版",
    android: "Android 版",
    ios: "iOS 版",
  };
  if (device) primary.querySelector("span").textContent = "下载 " + deviceNames[device];
  // Mac owners need to choose a chip, and iOS users need the signing instructions.
  if (device === "windows" || device === "android") {
    const first = document.querySelector("#" + device + " .package");
    primary.dataset.releaseAsset = first.dataset.releaseAsset;
    primary.href = first.href;
  } else if (device) {
    primary.addEventListener("click", () => document.getElementById(device + "-tab").click());
  }

  const video = document.querySelector("#film video");
  const audio = document.querySelector("#song audio");
  const play = document.querySelector(".film-play");

  // Some engines fetch media even with preload="none". Use the ordinary file
  // link as the source only after a gesture, and restore it on playback error.
  function prepareSample(media, player) {
    const link = media.parentElement.querySelector(".media-file");
    link.hidden = true;
    player.hidden = false;
    media.addEventListener(
      "error",
      () => {
        player.hidden = true;
        media.controls = false;
        link.textContent = "播放失败，单独打开小样";
        link.hidden = false;
      },
      { once: true },
    );
    return () => {
      if (!media.hasAttribute("src")) media.src = link.href;
      return media.play();
    };
  }

  const playFilm = prepareSample(video, play);
  play.addEventListener("click", async () => {
    try {
      await playFilm();
    } catch {
      if (video.error) return;
      video.controls = true;
      play.hidden = true;
    }
  });
  video.addEventListener("play", () => {
    video.controls = true;
    if (play === document.activeElement) video.focus({ preventScroll: true });
    play.hidden = true;
  });
  video.addEventListener("ended", () => {
    play.hidden = false;
    video.controls = false;
  });
  const sleeve = document.querySelector(".record");
  const controls = document.querySelector(".audio-player");
  const [rewind, playMusic, forward] = controls.querySelectorAll("button");
  const [position, duration] = controls.querySelectorAll(".sound-time span");
  const seek = controls.querySelector("input");
  const message = controls.querySelector(".sound-status");
  const clock = (seconds) =>
    Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  function updatePosition() {
    seek.value = audio.currentTime;
    position.textContent = clock(audio.currentTime);
    seek.setAttribute("aria-valuetext", position.textContent);
    controls.style.setProperty("--progress", (100 * audio.currentTime) / Number(seek.max) + "%");
  }
  function updateAudio() {
    playMusic.classList.toggle("active", !audio.paused);
    playMusic.setAttribute("aria-label", audio.paused ? "播放极光来信" : "暂停极光来信");
    message.textContent = "";
  }
  rewind.disabled = forward.disabled = true;
  const playTrack = prepareSample(audio, controls);
  audio.addEventListener("loadedmetadata", () => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    seek.max = audio.duration;
    duration.textContent = clock(audio.duration);
    rewind.disabled = forward.disabled = seek.disabled = false;
  });
  audio.addEventListener("timeupdate", updatePosition);
  audio.addEventListener("waiting", () => {
    message.textContent = "正在加载乐曲…";
  });
  audio.addEventListener("play", updateAudio);
  audio.addEventListener("playing", updateAudio);
  audio.addEventListener("pause", updateAudio);
  seek.addEventListener("input", () => {
    audio.currentTime = Number(seek.value);
    updatePosition();
  });
  rewind.addEventListener("click", () => {
    audio.currentTime = Math.max(0, audio.currentTime - 5);
  });
  forward.addEventListener("click", () => {
    audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
  });
  playMusic.addEventListener("click", async () => {
    if (!audio.paused) return audio.pause();
    try {
      await playTrack();
    } catch (error) {
      if (error.name !== "AbortError") message.textContent = "暂时无法播放，请重试";
    }
  });
  audio.addEventListener("playing", () => sleeve.classList.add("playing"));
  for (const state of ["pause", "waiting", "ended"])
    audio.addEventListener(state, () => sleeve.classList.remove("playing"));

  const pages = [...document.querySelectorAll(".passage p")];
  const pager = document.querySelector(".page-turn");
  const type = document.querySelector(".type-controls");
  const [prev, next] = pager.querySelectorAll("button");
  const [smaller, larger] = type.querySelectorAll("button");
  let page = 0,
    size = 1;
  function showPage(direction) {
    if (direction) pages[page].dataset.enter = direction;
    pages.forEach((p, i) => {
      p.hidden = page !== i;
    });
    prev.disabled = page === 0;
    next.disabled = page === pages.length - 1;
    pager.querySelector("span").textContent = page + 1 + " / " + pages.length;
  }
  function changeSize(amount) {
    size = Math.min(3, Math.max(0, size + amount));
    document.querySelector(".passage").dataset.size = size;
    smaller.disabled = size === 0;
    larger.disabled = size === 3;
  }
  prev.addEventListener("click", () => {
    --page;
    showPage("previous");
  });
  next.addEventListener("click", () => {
    ++page;
    showPage("next");
  });
  smaller.addEventListener("click", () => changeSize(-1));
  larger.addEventListener("click", () => changeSize(1));
  showPage();
  type.hidden = pager.hidden = false;

  // Preserve the original links as a no-script fallback and sole source of URLs.
  const choices = document.querySelector(".source-options");
  const address = document.querySelector(".address");
  const status = document.querySelector(".copy-action [role=status]");
  const copy = document.querySelector(".copy-action button");
  const note = document.querySelector(".source-note");
  const warning = note.textContent;
  const sourceButtons = [...choices.querySelectorAll("a")].map((link) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = link.textContent;
    button.addEventListener("click", () => {
      sourceButtons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      address.href = address.textContent = link.href;
      status.textContent = "";
      note.textContent = link.dataset.note || warning;
    });
    link.replaceWith(button);
    return button;
  });
  sourceButtons[0].click();
  document.querySelector(".source-selection").hidden = false;
  copy.addEventListener("click", async () => {
    const url = address.href;
    try {
      await navigator.clipboard.writeText(url);
      if (address.href === url) status.textContent = "地址已复制";
    } catch {
      if (address.href !== url) return;
      const range = document.createRange();
      range.selectNodeContents(address);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "请手动复制上方地址";
    }
  });
})();
