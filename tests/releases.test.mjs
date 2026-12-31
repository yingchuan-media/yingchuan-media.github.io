import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const script = read("releases.js");
const repo = "https://github.com/yingchuan-media/yingchuan-releases/releases";
const api = "https://api.github.com/repos/yingchuan-media/yingchuan-releases/releases/latest";
const fallback = html.match(/data-release-version>\s*([\d.]+)/)[1];
const keys = [
  "windows-x64-setup.exe",
  "windows-x64.exe",
  "windows-x64.zip",
  "macos-arm64.dmg",
  "macos-x86_64.dmg",
  "android.apk",
  "ios-unsigned.ipa",
  "SHA256SUMS.txt",
];

function url(key, version) {
  const prefix = key === "windows-x64.exe" ? "yingchuan" : "YingChuan";
  const name = key === "SHA256SUMS.txt" ? key : [prefix, version, key].join("-");
  return repo + "/download/v" + version + "/" + name;
}

const buttons = [...html.matchAll(/<a\b[^>]*\bdata-release-asset="([^"]+)"[^>]*>/g)].map(
  ([tag, key]) => [key, tag.match(/\bhref="([^"]+)"/)[1]],
);

test("The no-script links cover the complete v2 release, with exact filename case", () => {
  assert.deepEqual(buttons.map(([key]) => key).sort(), [...keys].sort());
  for (const [key, href] of buttons) assert.equal(href, url(key, fallback));
  assert.ok(html.includes(repo + "/tag/v" + fallback));
});

function release(version) {
  return {
    id: 42,
    draft: false,
    prerelease: false,
    tag_name: "v" + version,
    html_url: repo + "/tag/v" + version,
    assets: keys.map((key, i) => ({
      id: i + 1,
      state: "uploaded",
      size: 1250000,
      name: url(key, version).split("/").at(-1),
      browser_download_url: url(key, version),
      digest: "sha256:" + "f".repeat(64),
    })),
  };
}

// Execute the shipped script against a small DOM and an in-memory GitHub response.
async function refresh(data, options = {}) {
  const links = [...buttons, buttons[0]].map(([key, href]) => {
    const small = { textContent: "old" };
    return { dataset: { releaseAsset: key }, href, querySelector: () => small };
  });
  const version = { textContent: fallback };
  const status = {};
  const page = { href: repo + "/tag/v" + fallback };
  const nodes = {
    "[data-release-status]": [status],
    "[data-release-asset]": links,
    "[data-release-page]": [page],
    "[data-release-version]": [version],
  };
  const fetch = async (endpoint, init) => {
    if (endpoint !== api || init.credentials !== "omit" || init.redirect !== "error")
      throw Error("unexpected request");
    const response = new Response(JSON.stringify(data), {
      headers: { "content-type": "application/json" },
      ...options,
    });
    return Object.defineProperty(response, "url", { value: api });
  };
  await runInNewContext(script, {
    document: { querySelector: (key) => nodes[key][0], querySelectorAll: (key) => nodes[key] },
    AbortController,
    TextDecoder,
    fetch,
    setTimeout,
    clearTimeout,
  });
  return { links, version: version.textContent, page: page.href, status: status.textContent };
}

test("A new stable release updates every platform, including the repeated hero link", async () => {
  const data = release("2.10.7");
  data.assets.reverse();
  data.assets.push({ name: "optional-notes.txt", browser_download_url: "https://example.org/" });
  const view = await refresh(data);
  assert.equal(view.version, "2.10.7");
  assert.equal(view.page, data.html_url);
  for (const link of view.links) {
    assert.equal(link.href, url(link.dataset.releaseAsset, "2.10.7"));
    assert.equal(link.querySelector("small").textContent, "1.3 MB");
  }
});

for (const [reason, change, options] of [
  ["partial upload", (data) => data.assets.pop()],
  ["duplicate package", (data) => data.assets.push({ ...data.assets[0], id: 101 })],
  ["duplicate asset ID", (data) => (data.assets[0].id = data.assets[1].id)],
  [
    "unexpected origin",
    (data) => (data.assets.at(-1).browser_download_url = "https://example.org/"),
  ],
  ["wrong release page", (data) => (data.html_url = repo + "/tag/v0.1.0")],
  ["missing digest", (data) => delete data.assets[2].digest],
  ["draft", (data) => (data.draft = true)],
  ["prerelease", (data) => (data.prerelease = true)],
  ["older release", (data) => Object.assign(data, release("0.1.0"))],
  ["rate limit", () => {}, { status: 403 }],
  ["HTML response", () => {}, { headers: { "content-type": "text/html" } }],
  ["oversized stream", (data) => (data.body = "x".repeat(262145))],
]) {
  test("Keep the fallback intact on " + reason, async () => {
    const data = release("2.10.7");
    change(data);
    const view = await refresh(data, options);
    assert.equal(view.version, fallback);
    assert.equal(view.page, repo + "/tag/v" + fallback);
    assert.ok(view.status.includes(fallback));
    for (const link of view.links) {
      assert.equal(link.href, url(link.dataset.releaseAsset, fallback));
      assert.equal(link.querySelector("small").textContent, "old");
    }
  });
}
