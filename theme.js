try {
  const savedTheme = localStorage.getItem("yingchuan-site-theme");
  if (["light", "dark"].includes(savedTheme)) document.documentElement.dataset.theme = savedTheme;
} catch {
  // Private browsing may disable storage. The system preference still works.
}

// Strip the old showcase anchor before the browser can scroll to it. Links
// clicked inside the page and history traversals still reach the right section.
const returning = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
if (!returning && location.hash === "#features") {
  history.replaceState(history.state, "", location.pathname + location.search);
}
// Chromium reads the outgoing entry's scroll policy on reload. Keep the
// previous position on that entry for Back/Forward when the page isn't cached.
if (!location.hash) history.scrollRestoration = "manual";
window.addEventListener("pagehide", () => {
  if (location.hash && location.hash !== "#features") return;
  history.scrollRestoration = "manual";
  history.replaceState({ ...history.state, returnY: window.scrollY }, "");
});
window.addEventListener("pageshow", (event) => {
  if (returning && !event.persisted && history.state?.returnY != null) {
    window.scrollTo({ top: history.state.returnY, behavior: "instant" });
  }
  requestAnimationFrame(() => {
    history.scrollRestoration = "auto";
  });
});
