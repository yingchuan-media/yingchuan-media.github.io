(() => {
  const hero = document.querySelector(".hero");
  const pictures = [...hero.querySelectorAll("picture")];
  const selector = document.querySelector(".scenes");
  const choices = [...selector.querySelectorAll(".scene-options button")];
  const [prev, next] = selector.querySelectorAll(".scene-progress button");
  const heading = document.querySelector("#hero-title");
  const description = document.querySelector("#hero-description");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const ease = "cubic-bezier(.22, 1, .36, 1)";
  const lines = (node) => [node.firstChild.textContent.trim(), node.lastChild.textContent.trim()];
  const scenes = [
    [lines(heading), lines(description)],
    [
      ["让音乐，", "陪你入夜。"],
      ["听歌，也听播客。", "跟着歌词轻声唱，或让旋律伴你入睡。"],
    ],
    [
      ["翻一页，", "走进山河。"],
      ["打开电子书，或导入小说与漫画插件。", "翻页、滚动，也能闭上眼听书。"],
    ],
  ];
  let index = 0;
  const changeBackdrop = setupPlayback();

  function cancelAnimations(node) {
    node.getAnimations?.().forEach((animation) => animation.cancel());
  }

  function setupPlayback() {
    const video = hero.querySelector(".scene-video video");
    const play = selector.querySelector(".scene-play");
    const sound = selector.querySelector(".scene-sound");
    const ring = play.querySelector(".loop-ring circle:last-child");
    const samples = [...document.querySelectorAll(".demo video, .demo audio")];
    const mobile = matchMedia("(max-width: 700px)");
    const large = matchMedia(
      "(min-width: 2200px), (min-width: 1536px) and (min-resolution: 1.5dppx)",
    );
    let enabled = !reduced.matches && !navigator.connection?.saveData;
    let visible = !("IntersectionObserver" in window);
    let allow4k = true;
    let request = 0;
    let incoming, frameFade;
    let elapsed = 0;

    function progress() {
      if (!video.classList.contains("ready")) return;
      const time = video.currentTime;
      const percent = video.duration ? (100 * time) / video.duration : 0;
      ring.classList.toggle("advancing", time > elapsed && !video.paused);
      ring.setAttribute("stroke-dashoffset", 100 - percent);
      elapsed = time;
    }

    function cancelEntry() {
      if (incoming) incoming.onfinish = null;
      incoming?.cancel();
      incoming = null;
    }

    function control(button, label, icon) {
      button.title = label;
      button.setAttribute("aria-label", label);
      const use = button.querySelector("use");
      use.setAttribute("href", use.getAttribute("href").split("#")[0] + "#" + icon);
    }

    function render() {
      sound.classList.toggle("audible", !video.muted);
      control(
        play,
        video.paused ? "播放背景视频" : "暂停背景视频",
        video.paused ? "player-play" : "player-pause",
      );
      control(
        sound,
        video.muted ? "开启背景声音" : "关闭背景声音",
        video.muted ? "volume-off" : "volume",
      );
    }

    // Some browsers emit a media error without rejecting the pending play() promise.
    function unavailable() {
      ++request;
      video.pause();
      video.classList.remove("ready");
      if (allow4k && video.error && video.src.includes("-4k.mp4")) {
        allow4k = false;
        return update();
      }
      enabled = false;
      video.muted = true;
      render();
    }

    // One decoder for all scenes. Leave the matching illustration visible until playback starts.
    async function update() {
      cancelEntry();
      frameFade?.cancel();
      frameFade = null;
      const id = ++request;
      const size = mobile.matches ? "-small" : large.matches && allow4k ? "-4k" : "";
      const src = "assets/scenes/" + pictures[index].dataset.scene + size + ".mp4?v=flow";
      const changed = video.getAttribute("src") !== src || video.error;
      if (changed) {
        video.classList.remove("ready");
        ring.classList.remove("advancing");
        ring.setAttribute("stroke-dashoffset", 100);
        elapsed = 0;
      }
      if (!enabled || !visible || document.hidden || samples.some((sample) => !sample.paused)) {
        video.pause();
        return;
      }
      if (changed) {
        video.dataset.scene = pictures[index].dataset.scene;
        video.src = src;
      }
      try {
        await video.play();
      } catch (error) {
        if (id !== request || error.name === "AbortError") return;
        unavailable();
      }
    }

    function start() {
      samples.forEach((sample) => sample.pause());
      enabled = true;
      update();
    }
    play.addEventListener("click", () => {
      if (video.paused) return start();
      enabled = false;
      update();
    });
    sound.addEventListener("click", () => {
      video.muted = !video.muted;
      if (!video.muted && video.paused) start();
    });
    video.addEventListener("error", () => {
      if (video.error) unavailable();
    });
    // WebKit can finish a native loop paused just after seeking back to the first frame.
    video.addEventListener("seeked", () => {
      if (video.paused && video.currentTime < 0.1) update();
    });
    video.addEventListener("playing", () => video.classList.add("ready"));
    video.addEventListener("timeupdate", progress);
    for (const event of ["play", "pause", "volumechange"]) video.addEventListener(event, render);
    for (const sample of samples) {
      sample.addEventListener("play", update);
      sample.addEventListener("pause", update);
    }
    document.addEventListener("visibilitychange", update);
    mobile.addEventListener("change", update);
    large.addEventListener("change", update);
    reduced.addEventListener("change", () => {
      if (reduced.matches) {
        enabled = false;
        update();
        document
          .querySelectorAll(".landscapes picture, .selection-line, .scene-progress b")
          .forEach(cancelAnimations);
      }
    });
    render();
    if ("IntersectionObserver" in window) {
      // Anchor navigation can leave a thin strip of the hero behind the fixed header.
      const threshold = 0.15;
      const observer = new IntersectionObserver(
        ([entry]) => {
          visible = entry.intersectionRatio >= threshold;
          update();
        },
        { threshold },
      );
      observer.observe(hero);
    } else update();
    // Dissolve from the actual playing frame. The incoming poster covers the decoder swap.
    return (previous, direction) => {
      const current = pictures[index];
      if (reduced.matches || !current.animate) return update();
      const duration = 540;
      const live = !video.paused && video.classList.contains("ready");
      // A second choice should keep fading the original frame, not bring it back to full opacity.
      const fadeFrame = live && !frameFade;
      const layer = fadeFrame ? video.parentElement : previous;
      const transform = getComputedStyle(layer).transform;
      if (live) cancelEntry();
      else update();
      cancelAnimations(current);
      const fade = layer.animate(
        [
          { opacity: 1, transform },
          { opacity: 0, transform: `translateX(${direction * -1.5}%) scale(1.04)` },
        ],
        { duration, easing: "cubic-bezier(.38, 0, .2, 1)", fill: fadeFrame ? "forwards" : "none" },
      );
      if (fadeFrame) frameFade = fade;
      incoming = current.animate(
        [
          { zIndex: -1, transform: `translateX(${direction * 1.5}%) scale(1.05)` },
          { zIndex: -1, transform: "none" },
        ],
        { duration, easing: ease },
      );
      if (live) incoming.onfinish = update;
    };
  }

  function selectScene(i) {
    const value = (i + choices.length) % choices.length;
    if (index === value) return;
    const previous = pictures[index];
    const direction = Math.sign(i - index);
    index = value;
    choices.forEach((button, n) => {
      button.setAttribute("aria-pressed", String(n === index));
      pictures[n].classList.toggle("current", n === index);
    });
    changeBackdrop(previous, direction);
    const counter = selector.querySelector("b");
    counter.textContent = String(index + 1).padStart(2, "0");
    if (!reduced.matches)
      counter.animate?.(
        [
          { opacity: 0, transform: `translateY(${direction * 55}%)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 430, easing: ease },
      );
    [heading, description].forEach((node, n) => {
      const [first, last] = scenes[index][n].map((text) =>
        Object.assign(document.createElement("span"), { textContent: text }),
      );
      node.replaceChildren(first, document.createElement("br"), last);
    });
  }
  choices.forEach((button, n) => button.addEventListener("click", () => selectScene(n)));
  prev.addEventListener("click", () => selectScene(index - 1));
  next.addEventListener("click", () => selectScene(index + 1));
  selector.hidden = false;

  // Move the underline with its selected button, even when navigation came from a swipe or key.
  function followSelection(group) {
    const line = document.createElement("span");
    line.className = "selection-line";
    line.setAttribute("aria-hidden", "true");
    function move() {
      const selected = group.querySelector('[aria-pressed="true"], [aria-selected="true"]');
      if (!selected || selected === line.parentElement) return;
      const from = line.getBoundingClientRect();
      cancelAnimations(line);
      selected.append(line);
      if (reduced.matches || !from.width || !line.animate) return;
      const to = line.getBoundingClientRect();
      if (!to.width || Math.abs(from.top - to.top) > 5) return;
      const start = `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})`;
      line.animate([{ transform: start }, { transform: "none" }], { duration: 470, easing: ease });
    }
    move();
    group.classList.add("has-selection-line");
    new MutationObserver(move).observe(group, {
      subtree: true,
      attributeFilter: ["aria-selected", "aria-pressed"],
    });
  }
  if ("MutationObserver" in window)
    document
      .querySelectorAll(".scene-options, .market-filters, .platforms")
      .forEach(followSelection);

  let touch;
  hero.addEventListener(
    "touchstart",
    (event) => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    },
    { passive: true },
  );
  hero.addEventListener(
    "touchend",
    (event) => {
      if (!touch) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - touch.clientX;
      const dy = end.clientY - touch.clientY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 2)
        selectScene(index + (dx < 0 ? 1 : -1));
      touch = null;
    },
    { passive: true },
  );

  if (!("IntersectionObserver" in window)) return;
  const header = document.querySelector(".header");
  const links = [...header.querySelectorAll("nav a")];
  const sections = [...document.querySelectorAll("main > section")];
  const highlight = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const link of links) {
          if (link.hash === "#" + entry.target.id) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
      }
    },
    { rootMargin: "-18% 0px -72%" },
  );
  sections.forEach((section) => highlight.observe(section));
  const top = new IntersectionObserver(([entry]) => {
    header.classList.toggle("solid", !entry.isIntersecting);
  });
  top.observe(hero.querySelector(".header-edge"));
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.classList.add("visible");
        reveal.unobserve(target);
      }
    },
    { rootMargin: "0px 0px 24px" },
  );
  document
    .querySelectorAll(
      ".experience-intro, .choices, .stage, .feature-intro, .devices, .functions article, " +
        ".market-heading, .market-body, .download-heading, .platforms, .faq > div",
    )
    .forEach((part) => reveal.observe(part));
})();
