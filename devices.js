(() => {
  const group = document.querySelector(".devices");
  const viewer = document.querySelector(".device-viewer");
  if (!viewer.showModal) return;

  const frame = viewer.querySelector(".viewer-frame");
  const shade = viewer.querySelector(".viewer-shade");
  const tools = viewer.querySelector(".viewer-tools");
  const footer = viewer.querySelector(".viewer-caption");
  const caption = viewer.querySelector('[role="status"]');
  const choices = [...viewer.querySelectorAll("[data-view]")];
  const bar = document.querySelector(".device-bar");
  const previewToggle = bar.querySelector(".preview-toggle");
  const backgroundToggle = viewer.querySelector(".backdrop-toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const large = matchMedia(
    "(min-width: 2200px), (min-width: 1536px) and (min-resolution: 1.5dppx)",
  );
  const music = document.querySelector("#song .music-screen");
  const audio = music.querySelector("audio");
  const reader = document.querySelector("#story .reading-screen");
  const pager = reader.querySelector(".page-turn");
  const screens = [...group.querySelectorAll(".device")].map((button) => ({
    name: button.dataset.device,
    button,
    surface: button.querySelector(".device-screen"),
    video: button.querySelector("video"),
    image: button.querySelector("img"),
  }));
  const [monitor] = screens;
  const time = group.querySelector(".film-current");
  const line = group.querySelector(".film-line");
  const captions = {
    monitor: "江上行舟 · 16 秒无声短片",
    tablet: "极光来信 · 映川原创",
    phone: matchMedia("(pointer: coarse)").matches
      ? "秋山小记 · 左右滑动翻页"
      : "秋山小记 · 方向键翻页",
  };

  let enabled = !reduced.matches && !navigator.connection?.saveData;
  let visible = false;
  let active, opener, restorePanel;
  const effects = [];

  // Only the three silent clips are allowed to start automatically. Keep the
  // poster in place if a browser refuses autoplay or cannot decode a video.
  function label(button, subject) {
    button.classList.toggle("paused", !enabled);
    button.querySelector("span").textContent = (enabled ? "暂停" : "播放") + subject;
  }
  function renderControls() {
    label(previewToggle, "预览");
    label(backgroundToggle, "背景");
    previewToggle.hidden = screens.every(({ video }) => video.error);
    backgroundToggle.hidden = !active || active === monitor || !!active.video.error;
  }
  function wanted(screen) {
    return (
      enabled &&
      !document.hidden &&
      viewer.dataset.motion !== "closing" &&
      (active ? active === screen : visible)
    );
  }
  function load(video) {
    if (!video.hasAttribute("src")) video.src = video.dataset.src;
  }
  async function play(screen) {
    const { video } = screen;
    load(video);
    try {
      await video.play();
    } catch (error) {
      if (error.name === "NotAllowedError" && wanted(screen)) {
        enabled = false;
        update();
      }
    }
  }
  function update() {
    renderControls();
    for (const screen of screens) {
      const { video } = screen;
      if (!wanted(screen) || video.error) video.pause();
      else if (video.paused) play(screen);
    }
  }
  for (const button of [previewToggle, backgroundToggle]) {
    button.addEventListener("click", () => {
      enabled = !enabled;
      update();
    });
  }
  function unavailable(screen) {
    const { video } = screen;
    video.classList.remove("ready", "running");
    if (video.dataset.large && video.getAttribute("src") === video.dataset.large) {
      // Keep the lightweight clip usable on screens without a 4K decoder.
      delete video.dataset.large;
      video.src = video.dataset.src;
      if (wanted(screen)) play(screen);
      return;
    }
    if (active === monitor && screen === monitor) {
      frame.replaceChildren(monitor.image.cloneNode());
      caption.textContent = "短片暂时无法播放";
    }
    renderControls();
  }
  for (const screen of screens) {
    const { video } = screen;
    video.muted = true;
    video.addEventListener("playing", () => video.classList.add("ready", "running"));
    for (const event of ["pause", "waiting", "ended"]) {
      video.addEventListener(event, () => video.classList.remove("running"));
    }
    video.addEventListener("error", () => unavailable(screen));
    // Resume a stalled WebKit loop, but never override a seek or pause in the native player.
    video.addEventListener("seeked", () => {
      if (!video.controls && video.paused && video.currentTime < 0.1 && wanted(screen))
        play(screen);
    });
  }
  monitor.video.addEventListener("timeupdate", () => {
    const { currentTime, duration, paused } = monitor.video;
    if (!duration) return;
    const ratio = currentTime / duration;
    line.classList.toggle("advancing", !paused && ratio > 0.02);
    line.style.setProperty("--played", ratio);
    const clock = "0:" + String(Math.floor(currentTime)).padStart(2, "0");
    if (time.textContent !== clock) time.textContent = clock;
  });

  // Move the real controls while enlarged. Reserve their old space to prevent
  // the page underneath from jumping. No second audio player or reader state.
  function borrow(panel) {
    const spacer = document.createElement("div");
    spacer.style.height = panel.getBoundingClientRect().height + "px";
    panel.replaceWith(spacer);
    frame.append(panel);
    return () => spacer.replaceWith(panel);
  }
  function release() {
    stopMotion();
    if (!active) return;
    const { video, surface } = active;
    video.pause();
    video.controls = false;
    video.setAttribute("aria-hidden", "true");
    video.removeAttribute("aria-label");
    surface.append(video);
    if (active.name === "tablet") audio.pause();
    restorePanel?.();
    restorePanel = null;
    frame.replaceChildren();
    active = null;
  }
  function stopMotion() {
    for (const effect of effects) {
      effect.onfinish = null;
      effect.cancel();
    }
    effects.length = 0;
    delete viewer.dataset.motion;
  }
  function finishOpen() {
    stopMotion();
    // Keep native playback controls at their final size, clear of the small previews.
    if (active === monitor) monitor.video.controls = true;
  }

  // Use the existing cover as the book's heading. Only its crop changes,
  // so there is no second copy of the artwork during the page reveal.
  function revealPage(motion) {
    const art = reader.querySelector(".book-art");
    const wide = getComputedStyle(reader).flexDirection === "row";
    const dimension = wide ? "width" : "height";
    const axis = wide ? "X" : "Y";
    const extent = wide ? frame.clientWidth : frame.clientHeight;
    const heading = wide ? art.clientWidth : art.clientHeight;
    const scroll = frame.scrollTop;
    for (const layer of art.children) {
      const start = { [dimension]: extent + "px", transform: `translateY(${scroll}px)` };
      motion(layer, [
        start,
        { ...start, offset: 0.15 },
        { [dimension]: heading + "px", transform: "none" },
      ]);
    }
    const distance = extent - heading + (wide ? 0 : scroll);
    const hidden = { transform: `translate${axis}(${distance}px)` };
    motion(reader.querySelector(".page"), [
      hidden,
      { ...hidden, offset: 0.15 },
      { transform: "none" },
    ]);
  }

  function animateFrame(from, direction = 0, closing = false) {
    if (reduced.matches || !frame.animate || document.hidden) {
      if (closing) finishClose();
      else finishOpen();
      return;
    }
    if (direction) {
      const slide = frame.animate(
        [
          { opacity: 0, transform: `translateX(${direction * 2}rem) scale(.975)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 330, easing: "cubic-bezier(.22, 1, .36, 1)" },
      );
      effects.push(slide);
      slide.onfinish = finishOpen;
      return;
    }

    // Measure in viewport coordinates. Animate a single, fully visible picture
    // between the real screen and its expanded position, under independent controls.
    viewer.dataset.motion = closing ? "closing" : "opening";
    const to = frame.getBoundingClientRect();
    const dx = from.left - to.left + (from.width - to.width) / 2;
    const dy = from.top - to.top + (from.height - to.height) / 2;
    const x = from.width / to.width;
    const y = from.height / to.height;
    const move = `translate(${dx}px,${dy}px)`;
    const small = { transform: `${move} scale(${x},${y})` };
    const full = { transform: "none" };
    // The film keeps its aspect ratio. Only the book and music player need
    // animated cropping as their layout changes between portrait and landscape.
    if (active !== monitor) {
      const scale = Math.max(x, y);
      small.transform = `${move} scale(${scale})`;
      small.clipPath = `inset(${50 * (1 - y / scale)}% ${50 * (1 - x / scale)}% round 1rem)`;
      full.clipPath = "inset(0% 0% round 1rem)";
    }
    const motion = (node, frames, easing = "ease-in-out") => {
      const effect = node.animate(frames, {
        duration: closing ? 500 : 660,
        direction: closing ? "reverse" : "normal",
        easing,
        fill: "both",
      });
      effects.push(effect);
      return effect;
    };
    const travel = motion(frame, [small, full], "cubic-bezier(.36, .05, .24, 1)");
    motion(shade, [{ opacity: 0 }, { opacity: 1, offset: 0.72 }, { opacity: 1 }], "ease-out");
    for (const [node, offset] of [
      [tools, -16],
      [footer, 16],
    ]) {
      const hidden = { opacity: 0, transform: `translateY(${offset}px)` };
      motion(node, [hidden, { ...hidden, offset: 0.48 }, { opacity: 1, transform: "none" }]);
    }
    if (active.name === "phone") revealPage(motion);
    if (active.name === "tablet") {
      for (const [selector, offset] of [
        [".record", 0.15],
        [".track", 0.32],
      ]) {
        const hidden = { opacity: 0, transform: "translateY(1.5rem) scale(.94)" };
        motion(music.querySelector(selector), [
          hidden,
          { ...hidden, offset },
          { opacity: 1, transform: "none" },
        ]);
      }
    }
    travel.onfinish = () => {
      if (viewer.dataset.motion === "closing") finishClose();
      else finishOpen();
    };
  }
  function select(screen) {
    if (viewer.dataset.motion === "closing") return;
    if (active === screen && viewer.open) return;
    if (!viewer.open)
      viewer.toggleAttribute(
        "data-gutter",
        window.innerWidth > document.documentElement.clientWidth,
      );
    const from = screen.image.getBoundingClientRect();
    const direction = active ? Math.sign(screens.indexOf(screen) - screens.indexOf(active)) : 0;
    release();
    active = screen;
    const { name, video, image } = screen;
    viewer.dataset.view = name;
    caption.textContent = captions[name];
    for (const option of choices) {
      option.setAttribute("aria-pressed", String(option.dataset.view === name));
    }
    if (screen === monitor) {
      video.removeAttribute("aria-hidden");
      video.setAttribute("aria-label", captions.monitor);
      video.poster = image.src;
      frame.append(video);
      if (video.error) unavailable(screen);
      else if (
        enabled &&
        large.matches &&
        video.dataset.large &&
        !navigator.connection?.saveData &&
        video.getAttribute("src") !== video.dataset.large
      ) {
        // Only upgrade on enlargement. Seek to the same instant in the matching master.
        const time = video.currentTime;
        video.classList.remove("ready");
        video.src = video.dataset.large;
        video.currentTime = time;
      } else load(video);
    } else {
      const panel = name === "tablet" ? music : reader;
      restorePanel = borrow(panel);
      (panel.querySelector(".book-art") || panel).append(video);
    }
    frame.scrollTop = 0;
    if (!viewer.open) viewer.showModal();
    choices[screens.indexOf(screen)].focus({ preventScroll: true });
    update();
    animateFrame(from, direction);
  }

  screens.forEach((screen, i) => {
    screen.button.addEventListener("click", () => {
      opener = screen.button;
      document.querySelector("#film video").pause();
      audio.pause();
      select(screen);
    });
    screen.button.disabled = false;
    choices[i].addEventListener("click", () => select(screen));
  });
  function finishClose() {
    if (!active) return;
    if (viewer.open) viewer.close();
    release();
    update();
    opener?.focus({ preventScroll: true });
  }
  function dismiss() {
    if (!active || viewer.dataset.motion === "closing") return;
    audio.pause();
    active.video.pause();
    active.video.controls = false;
    // A quick second tap should retrace the motion from its current frame.
    if (viewer.dataset.motion === "opening") {
      if (!effects[0].currentTime) return finishClose();
      viewer.dataset.motion = "closing";
      for (const effect of effects) effect.reverse();
      return;
    }
    stopMotion();
    animateFrame(active.image.getBoundingClientRect(), 0, true);
  }
  viewer.querySelector(".viewer-close").addEventListener("click", dismiss);
  viewer.addEventListener("cancel", (event) => {
    event.preventDefault();
    dismiss();
  });
  viewer.addEventListener("click", (event) => {
    if (
      event.target === viewer ||
      event.target.matches(".viewer-stage,.viewer-tools,.viewer-caption")
    )
      dismiss();
  });
  viewer.addEventListener("close", () => {
    if (!viewer.open) finishClose();
  });

  const [previous, next] = pager.querySelectorAll("button");
  const pageNumber = group.querySelector(".mini-page span");
  pager.addEventListener("click", () => {
    pageNumber.textContent = pager.querySelector("span").textContent;
  });
  // The focused size or page button may just have disabled itself at a limit.
  document.addEventListener("keydown", (event) => {
    if (!viewer.open || document.fullscreenElement) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dismiss();
      return;
    }
    if (
      viewer.dataset.motion === "closing" ||
      active?.name !== "phone" ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    (event.key === "ArrowLeft" ? previous : next).click();
  });
  let touch;
  reader.addEventListener(
    "touchstart",
    (event) => {
      touch =
        viewer.open && event.touches.length === 1 && !event.target.closest("button")
          ? event.touches[0]
          : null;
    },
    { passive: true },
  );
  reader.addEventListener("touchcancel", () => {
    touch = null;
  });
  reader.addEventListener(
    "touchend",
    (event) => {
      if (!touch) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - touch.clientX;
      const dy = end.clientY - touch.clientY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > 2 * Math.abs(dy)) (dx < 0 ? next : previous).click();
      touch = null;
    },
    { passive: true },
  );

  reduced.addEventListener("change", () => {
    if (!reduced.matches) return;
    enabled = false;
    if (viewer.dataset.motion === "closing") return finishClose();
    finishOpen();
    update();
  });
  // A manual pause in the enlarged film must survive a switch to another tab.
  let resumeFilm = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && viewer.dataset.motion === "closing") return finishClose();
    if (active === monitor) {
      if (document.hidden) resumeFilm = !monitor.video.paused;
      else if (!resumeFilm) return;
    }
    if (document.hidden && active) audio.pause();
    update();
  });
  if ("IntersectionObserver" in window) {
    // Don't fetch three videos when anchor navigation just passes this section.
    let pending;
    new IntersectionObserver(([item]) => {
      clearTimeout(pending);
      visible = item.isIntersecting;
      if (active) return;
      if (!visible) update();
      else
        pending = setTimeout(() => {
          if (!active) update();
        }, 240);
    }).observe(group);
  } else {
    visible = true;
    enabled = false;
  }
  bar.hidden = false;
  update();
})();
