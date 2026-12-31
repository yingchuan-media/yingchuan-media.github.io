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
  function selectScene(i) {
    const value = (i + choices.length) % choices.length;
    if (index === value) return;
    index = value;
    hero.classList.add("scene-switched");
    choices.forEach((button, n) => {
      button.setAttribute("aria-pressed", String(n === index));
      pictures[n].classList.toggle("current", n === index);
    });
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
