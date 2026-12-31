(() => {
  const hero = document.querySelector(".hero");
  const pictures = [...hero.querySelectorAll("picture")];
  const selector = document.querySelector(".scenes");
  const choices = [...selector.querySelectorAll(".scene-options button")];
  const [prev, next] = selector.querySelectorAll(".scene-progress button");
  const heading = document.querySelector("#hero-title");
  const description = document.querySelector("#hero-description");
  const copy = heading.parentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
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
  const updateVideo = setupPlayback();

  function setupPlayback() {
    const video = hero.querySelector(".scene-video video");
    const play = selector.querySelector(".scene-play");
    const sound = selector.querySelector(".scene-sound");
    const samples = [...document.querySelectorAll(".demo video, .demo audio")];
    const mobile = matchMedia("(max-width: 700px)");
    const large = matchMedia(
      "(min-width: 2200px), (min-width: 1536px) and (min-resolution: 1.5dppx)",
    );
    let enabled = !reduced.matches && !navigator.connection?.saveData;
    let visible = !("IntersectionObserver" in window);
    let allow4k = true;
    let request = 0;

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
      if (allow4k && video.error && video.src.endsWith("-4k.mp4")) {
        allow4k = false;
        return update();
      }
      enabled = false;
      video.muted = true;
      render();
    }

    // One decoder for all scenes. Leave the matching illustration visible until playback starts.
    async function update() {
      const id = ++request;
      const size = mobile.matches ? "-small" : large.matches && allow4k ? "-4k" : "";
      const src = "assets/scenes/" + pictures[index].dataset.scene + size + ".mp4";
      const changed = video.getAttribute("src") !== src || video.error;
      if (changed) video.classList.remove("ready");
      if (!enabled || !visible || document.hidden || samples.some((sample) => !sample.paused)) {
        video.pause();
        return;
      }
      if (changed) video.src = src;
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
    return update;
  }

  function selectScene(i) {
    const value = (i + choices.length) % choices.length;
    if (index === value) return;
    index = value;
    choices.forEach((button, n) => {
      button.setAttribute("aria-pressed", String(n === index));
      pictures[n].classList.toggle("current", n === index);
    });
    updateVideo();
    selector.querySelector("b").textContent = String(index + 1).padStart(2, "0");
    [heading, description].forEach((node, n) => {
      const [first, last] = scenes[index][n];
      node.replaceChildren(first, document.createElement("br"), last);
    });
    if (!reduced.matches && copy.animate)
      copy.animate(
        [
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 450, easing: "cubic-bezier(.22,1,.36,1)" },
      );
  }
  choices.forEach((button, n) => button.addEventListener("click", () => selectScene(n)));
  prev.addEventListener("click", () => selectScene(index - 1));
  next.addEventListener("click", () => selectScene(index + 1));
  selector.hidden = false;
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
    { threshold: 0.12 },
  );
  document
    .querySelectorAll(".devices, .feature-intro, .experience-intro")
    .forEach((part) => reveal.observe(part));
})();
