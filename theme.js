try {
  const savedTheme = localStorage.getItem("yingchuan-site-theme");
  if (["light", "dark"].includes(savedTheme)) document.documentElement.dataset.theme = savedTheme;
} catch {
  // Private browsing may disable storage. The system preference still works.
}

// A shared or reloaded URL can still have the last section the visitor tapped.
// Clear it before parsing the targets, never on a tap or history traversal.
const startsAtHero = () => ["", "#features", "#download"].includes(location.hash);
const navEntry = performance.getEntriesByType("navigation")[0];
const returning = navEntry ? navEntry.type === "back_forward" : performance.navigation?.type === 2;
const openInstall = !returning && location.hash === "#install";
if (startsAtHero() || openInstall) {
  history.scrollRestoration = "manual";
  if (!returning && location.hash) {
    history.replaceState(history.state, "", location.pathname + location.search);
  }
}
// The 404 page's explicit download action must wait for the tabs and market
// above it to settle. Honor any navigation or scrolling in the meantime.
if (openInstall) {
  window.addEventListener("DOMContentLoaded", () => {
    if (!location.hash && window.scrollY === 0) location.replace("#download");
  });
}
// Chromium reads the outgoing entry's scroll policy on reload. Keep the
// previous position on that entry for Back/Forward when the page isn't cached.
window.addEventListener("pagehide", () => {
  if (!startsAtHero()) return;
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
