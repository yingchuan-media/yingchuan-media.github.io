import assert from "node:assert/strict";
import { statSync, readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const html = read("index.html");

test("The homepage has no opening overlay, replay control or startup scripts", () => {
  assert.doesNotMatch(html, /id="startup"|data-replay-startup|src="startup(?:-timing)?\.js/);
});

test("The theme menu matches saved preferences and falls back to the system", () => {
  const options = [...html.matchAll(/role="menuitemradio"\s+data-value="([^"]+)"/g)];
  assert.deepEqual(
    options.map(([, value]) => value),
    ["system", "light", "dark"],
  );
  const init = read("theme.js");
  for (const value of ["system", "light", "dark", "invalid", null]) {
    const dataset = { theme: "system" };
    runInNewContext(init, {
      document: { documentElement: { dataset } },
      localStorage: { getItem: (key) => (key === "yingchuan-site-theme" ? value : null) },
    });
    assert.equal(dataset.theme, ["light", "dark"].includes(value) ? value : "system");
  }
});

test("The picker offers the v2 recommendation and five general subscriptions without scripts", () => {
  const prefix = "https://raw.githubusercontent.com/yingchuan-media/yingchuan-sources/v2/";
  const picker = html.match(/<div class="source-options">([\s\S]*?)<\/div>/)[1];
  const urls = [...picker.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
  assert.equal(urls[0], prefix + "plugins/subscription.json");
  assert.deepEqual(
    urls.slice(1).sort(),
    ["comic", "film-tv", "music", "novel", "short-drama"].map(
      (category) => prefix + "subscriptions/" + category + ".json",
    ),
  );
  assert.ok(!html.includes("subscriptions/unknown.json"));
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

test("Both pages use existing local assets and icon symbols", () => {
  const icons = read("assets/icons.svg");
  const origin = "https://yingchuan-media.github.io/";
  for (const page of [html, read("404.html")]) {
    for (const [, attr, url] of page.matchAll(/\b(href|src|poster|srcset)="([^"]+)"/g)) {
      const { origin: host, pathname, hash } = new URL(url, origin);
      if (attr !== "href") assert.equal(host + "/", origin, url);
      if (host + "/" !== origin || pathname === "/") continue;
      const file = new URL(pathname.slice(1), root);
      assert.ok(statSync(file).size > 0, url);
      if (pathname === "/assets/icons.svg")
        assert.ok(icons.includes('id="' + hash.slice(1) + '"'), url);
    }
  }
});
