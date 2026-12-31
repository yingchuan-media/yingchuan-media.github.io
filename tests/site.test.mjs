import assert from "node:assert/strict";
import { statSync, readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import catalog from "../assets/market-data.js";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const html = read("index.html");

test("The homepage has no opening overlay, replay control or startup scripts", () => {
  assert.doesNotMatch(html, /id="startup"|data-replay-startup|src="startup(?:-timing)?\.js/);
});

function beforePaint({
  value,
  hash = "",
  type = "navigate",
  state = { visit: 1 },
  legacy = false,
} = {}) {
  const dataset = { theme: "system" };
  const location = new URL("https://yingchuan.test/?from=share" + hash);
  location.replace = (url) => (location.href = new URL(url, location));
  const history = {
    state,
    scrollRestoration: "auto",
    replaceState(state, title, url) {
      this.state = state;
      if (url !== undefined) location.href = new URL(url, location);
    },
  };
  const window = new EventTarget();
  window.scrollY = 0;
  window.scrollTo = ({ top }) => (window.scrollY = top);
  runInNewContext(read("theme.js"), {
    document: { documentElement: { dataset } },
    localStorage: { getItem: (key) => (key === "yingchuan-site-theme" ? value : null) },
    performance: {
      getEntriesByType: () => (legacy ? [] : [{ type }]),
      navigation: { type: type === "back_forward" ? 2 : 0 },
    },
    requestAnimationFrame: (callback) => callback(),
    window,
    location,
    history,
  });
  return { dataset, location, history, window };
}

test("The theme menu matches saved preferences and falls back to the system", () => {
  const options = [...html.matchAll(/role="menuitemradio"\s+data-value="([^"]+)"/g)];
  assert.deepEqual(
    options.map(([, value]) => value),
    ["system", "light", "dark"],
  );
  for (const value of ["system", "light", "dark", "invalid", null]) {
    const { dataset } = beforePaint({ value });
    assert.equal(dataset.theme, ["light", "dark"].includes(value) ? value : "system");
  }
});

test("Opening or refreshing the showcase or download URL starts at the hero", () => {
  assert.doesNotMatch(html, /\bautofocus\b/);
  for (const type of ["navigate", "reload"]) {
    for (const hash of ["", "#features", "#download"]) {
      const { location, history, window } = beforePaint({ type, hash });
      assert.equal(location.hash, "");
      assert.equal(location.search, "?from=share");
      assert.equal(history.state.visit, 1);
      assert.equal(history.scrollRestoration, "manual");
      window.dispatchEvent(new Event("pageshow"));
      assert.equal(history.scrollRestoration, "auto");
      location.hash = hash || "#download";
      window.dispatchEvent(new Event("hashchange"));
      assert.equal(location.hash, hash || "#download");
      window.dispatchEvent(new Event("pagehide"));
      assert.equal(history.scrollRestoration, "manual");
    }
  }
  for (const hash of ["#experience", "#market", "#faq"]) {
    const { location, history, window } = beforePaint({ hash });
    window.dispatchEvent(new Event("pagehide"));
    assert.equal(location.hash, hash);
    assert.equal(history.scrollRestoration, "auto");
  }
});

test("The 404 download action waits for the tabs, then becomes an ordinary in-page link", () => {
  assert.match(read("404.html"), /href="\/#install">下载映川/);
  assert.match(html, /<section [^>]*id="download"[^>]*>\s*<div class="wrap" id="install">/);
  const { location, window } = beforePaint({ hash: "#install" });
  assert.equal(location.hash, "");
  window.dispatchEvent(new Event("DOMContentLoaded"));
  assert.equal(location.hash, "#download");
  assert.equal(location.search, "?from=share");

  const moved = beforePaint({ hash: "#install" });
  moved.window.scrollY = 290;
  moved.window.dispatchEvent(new Event("DOMContentLoaded"));
  assert.equal(moved.location.hash, "");
  const clicked = beforePaint({ hash: "#install" });
  clicked.location.hash = "#market";
  clicked.window.dispatchEvent(new Event("DOMContentLoaded"));
  assert.equal(clicked.location.hash, "#market");
});

test("Safari without navigation timing entries can still go back to the download section", () => {
  for (const type of ["navigate", "reload", "back_forward"]) {
    const { location, window } = beforePaint({
      type,
      legacy: true,
      hash: "#download",
      state: { returnY: 2180 },
    });
    window.dispatchEvent(new Event("pageshow"));
    assert.equal(location.hash, type === "back_forward" ? "#download" : "");
    assert.equal(window.scrollY, type === "back_forward" ? 2180 : 0);
  }
});

test("Only Back and Forward restore a previous reading position", () => {
  for (const hash of ["", "#features", "#download"]) {
    const page = beforePaint();
    page.location.hash = hash;
    page.window.scrollY = 1450;
    page.window.dispatchEvent(new Event("pagehide"));
    const { state } = page.history;
    assert.equal(state.visit, 1);
    for (const type of ["navigate", "reload", "back_forward"]) {
      const { location, window } = beforePaint({ type, hash, state });
      window.dispatchEvent(new Event("pageshow"));
      assert.equal(window.scrollY, type === "back_forward" ? 1450 : 0);
      assert.equal(location.hash, type === "back_forward" ? hash : "");
    }
  }
});

test("Navigation, help, page metadata and the script-free preview use the market", () => {
  assert.match(html, /<nav[\s\S]*?<a href="#market">市场<\/a>[\s\S]*?<\/nav>/);
  assert.match(html, /<footer[\s\S]*?<a href="#market">市场<\/a>/);
  assert.match(html, /<h2 id="market-title">插件市场<\/h2>/);
  assert.match(html, /<meta\s+property="og:description"\s+content="[^"]*插件市场/);
  const preview = html.match(/class="market-preview">([\s\S]*?)<\/p>/)[1];
  for (const item of catalog.slice(0, 6)) assert.ok(preview.includes(item.name), item.name);
  for (const path of [
    "index.html",
    "404.html",
    "site.js",
    "devices.js",
    "market.js",
    "motion.js",
    "styles.css",
    "devices.css",
    "motion.css",
    "market.css",
    "assets/market-data.js",
  ])
    assert.doesNotMatch(
      read(path),
      /订阅|subscription|clipboard|copy-action|source-options/i,
      path,
    );
});

test("The public market snapshot carries display fields only, with no addresses or packages", () => {
  const types = new Set();
  const names = new Set();
  for (const item of catalog) {
    const source = ["public-live", "public-vod"].includes(item.type);
    const fields = ["name", "type", "description"];
    if (!source) fields.push("author", "version", "minAppVersion");
    assert.deepEqual(Object.keys(item).sort(), fields.sort(), item.name);
    assert.ok(fields.every((key) => typeof item[key] === "string" && item[key].trim()));
    assert.doesNotMatch(JSON.stringify(item), /https?:|www\.|\.ycplugin|\.json|\.m3u/i);
    assert.ok(!names.has(item.name), item.name);
    names.add(item.name);
    types.add(source ? "public" : item.type);
  }
  const select = html.match(/<select aria-label="市场分类"[^>]*>([\s\S]*?)<\/select>/)[1];
  const categories = [...select.matchAll(/<option value="([^"]+)"/g)].map(([, key]) => key);
  assert.deepEqual(new Set(categories), new Set(["all", ...types]));
  assert.ok(types.has("public") && types.has("video") && types.has("cloud"));
});

test("Navigation and accessible controls point to unique elements", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id);
  const targets = new Set(ids);
  assert.equal(targets.size, ids.length);
  for (const [, value] of html.matchAll(
    /(?:href="#|aria-(?:controls|labelledby|describedby)=")([^"]+)"/g,
  )) {
    for (const id of value.split(/\s+/)) assert.ok(targets.has(id), "missing #" + id);
  }
});

test("The hero has one muted inline player and named sound and playback controls", () => {
  const hero = html.match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  const players = [...hero.matchAll(/<video\b[^>]*>/g)];
  assert.equal(players.length, 1);
  const [video] = players[0];
  for (const attribute of ["muted", "loop", "playsinline"]) {
    assert.match(video, new RegExp(`\\b${attribute}\\b`));
  }
  // Only the active scene should receive a video URL, after motion preferences are known.
  assert.doesNotMatch(video, /\bsrc=/);
  assert.match(video, /preload="none"/);
  assert.match(hero, /class="scene-sound"\s+aria-label="开启背景声音"/);
  assert.match(hero, /class="scene-play"\s+aria-label="播放背景视频"/);
});

test("Every scene has mobile, HD and 4K files with audio and fast-start metadata", () => {
  const scenes = [...html.matchAll(/<picture\b[^>]*data-scene="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scenes, ["river", "night", "autumn"]);
  for (const scene of scenes) {
    for (const size of ["-small", "", "-4k"]) {
      const path = `assets/scenes/${scene}${size}.mp4`;
      const clip = readFileSync(new URL(path, root));
      const metadata = clip.indexOf("moov");
      const data = clip.indexOf("mdat");
      assert.ok(metadata > 0 && data > metadata, path);
      const tracks = clip.subarray(metadata, data);
      assert.ok(tracks.includes("vide") && tracks.includes("soun"), path);
    }
  }
});

test("Each device preview has a poster, an accessible viewer choice and a lazy, silent clip", () => {
  const features = html.match(/<section id="features"[\s\S]*?<\/section>/)[0];
  const buttons = [...features.matchAll(/<button\s+[^>]*data-device="(\w+)"[\s\S]*?<\/button>/g)];
  const names = ["monitor", "tablet", "phone"];
  assert.deepEqual(
    buttons.map(([, name]) => name),
    names,
  );
  assert.deepEqual(
    [...features.matchAll(/data-view="(\w+)"/g)].map(([, name]) => name),
    names,
  );
  assert.match(features, /<dialog class="device-viewer" aria-label="[^"]+"/);
  for (const [button, name] of buttons) {
    assert.match(button, /aria-haspopup="dialog"/);
    assert.match(button, /aria-label="[^"]+"/);
    assert.match(button, /<img\s[^>]*src="assets\//);
    const [video] = button.match(/<video\s[^>]*>/);
    assert.doesNotMatch(video, /\s(?:autoplay|controls|src)\b/);
    for (const attr of ["muted", "loop", "playsinline", 'preload="none"'])
      assert.ok(video.includes(attr), name + " " + attr);
    const sources = [...video.matchAll(/data-(?:src|large)="(assets\/screens\/[\w-]+\.mp4)"/g)];
    assert.equal(sources.length, name === "monitor" ? 2 : 1);
    for (const [, path] of sources) {
      const clip = readFileSync(new URL(path, root));
      const metadata = clip.indexOf("moov");
      const data = clip.indexOf("mdat");
      assert.ok(metadata > 0 && data > metadata, path);
      const tracks = clip.subarray(metadata, data);
      assert.ok(tracks.includes("vide") && !tracks.includes("soun"), path);
    }
  }
  assert.equal(html.match(/<audio\b/g).length, 1, "one shared music player");
  assert.equal(html.match(/class="reading-screen"/g).length, 1, "one shared reader");
});

test("Demo media stays on direct file links until the visitor chooses to play", () => {
  const studio = html.match(/<section id="experience"[\s\S]*?<\/section>/)[0];
  for (const [tag, file] of [
    ["video", "assets/river.mp4"],
    ["audio", "assets/night.m4a"],
  ]) {
    const markup = studio.match(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`))[0];
    assert.doesNotMatch(markup, /\bsrc=|<source\b/);
    assert.ok(studio.includes(`class="inline-link media-file" href="${file}"`));
  }
});

test("Controls and logos use local symbols even when external SVG requests fail", () => {
  const icons = new Set([...html.matchAll(/<symbol id="(icon-[\w-]+)"/g)].map((m) => m[1]));
  assert.ok(icons.size > 0);
  for (const [, url] of html.matchAll(/<use href="([^"]+)"/g)) {
    assert.ok(url.startsWith("#") && icons.has(url.slice(1)), url);
  }
  for (const name of [
    "mark",
    "download",
    "movie",
    "headphones",
    "book-2",
    "player-pause",
    "volume",
  ]) {
    assert.ok(icons.has("icon-" + name), name);
  }
  assert.doesNotMatch(html, /<img[^>]+src="[^"]*\.svg/);
  assert.doesNotMatch(read("market.js"), /icons\.svg/);
});

test("Both pages use existing local assets", () => {
  const origin = "https://yingchuan-media.github.io/";
  for (const page of [html, read("404.html")]) {
    for (const [, attr, url] of page.matchAll(/\b(href|src|poster|srcset)="([^"]+)"/g)) {
      const { origin: host, pathname } = new URL(url, origin);
      if (attr !== "href") assert.equal(host + "/", origin, url);
      if (host + "/" !== origin || pathname === "/") continue;
      const file = new URL(pathname.slice(1), root);
      assert.ok(statSync(file).size > 0, url);
    }
  }
});
