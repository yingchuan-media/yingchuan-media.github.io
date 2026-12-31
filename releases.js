(async () => {
  const repository = "https://github.com/yingchuan-media/yingchuan-releases";
  const endpoint =
    "https://api.github.com/repos/yingchuan-media/yingchuan-releases/releases/latest";
  const status = document.querySelector("[data-release-status]");
  const published = document.querySelector("[data-release-version]").textContent;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const positiveInt = (value) => Number.isSafeInteger(value) && value > 0;

  async function readRelease() {
    const response = await fetch(endpoint, {
      credentials: "omit",
      redirect: "error",
      cache: "no-cache",
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
    if (
      !response.ok ||
      response.redirected ||
      response.url !== endpoint ||
      !response.headers.get("content-type")?.startsWith("application/json")
    )
      throw new Error("release response");
    const maximum = 262144;
    if (Number(response.headers.get("content-length")) > maximum)
      throw new Error("release capacity");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let total = 0,
      text = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maximum) throw new Error("release capacity");
        text += decoder.decode(value, { stream: true });
      }
      return JSON.parse(text + decoder.decode());
    } finally {
      await reader.cancel();
    }
  }

  function packages(release) {
    const tag = release.tag_name;
    const version = /^v((?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4}))$/.exec(
      tag,
    )?.[1];
    if (
      !version ||
      !positiveInt(release.id) ||
      release.draft !== false ||
      release.prerelease !== false ||
      release.html_url !== repository + "/releases/tag/" + tag
    )
      throw new Error("release identity");
    const base = published.split(".").map(Number);
    const diff = version
      .split(".")
      .map((part, i) => Number(part) - base[i])
      .find(Boolean);
    if (diff < 0) throw new Error("older release");

    // Only these case-sensitive names may replace the working links shipped in the HTML.
    const expected = new Map();
    for (const key of [
      "windows-x64-setup.exe",
      "windows-x64.exe",
      "windows-x64.zip",
      "android.apk",
      "macos-arm64.dmg",
      "macos-x86_64.dmg",
      "ios-unsigned.ipa",
    ]) {
      const prefix = key === "windows-x64.exe" ? "yingchuan" : "YingChuan";
      expected.set(prefix + "-" + version + "-" + key, key);
    }
    expected.set("SHA256SUMS.txt", "SHA256SUMS.txt");
    const assets = new Map(),
      ids = new Set();
    if (!Array.isArray(release.assets)) throw new Error("release packages");
    for (const asset of release.assets) {
      const key = expected.get(asset.name);
      if (!key) continue;
      const url = repository + "/releases/download/" + tag + "/" + asset.name;
      if (
        assets.has(key) ||
        !positiveInt(asset.id) ||
        ids.has(asset.id) ||
        !positiveInt(asset.size) ||
        asset.size > 10 * 1024 ** 3 ||
        asset.state !== "uploaded" ||
        !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
        asset.browser_download_url !== url
      )
        throw new Error("release package identity");
      ids.add(asset.id);
      assets.set(key, { url, size: (asset.size / 1e6).toFixed(1) + " MB" });
    }
    if (assets.size !== expected.size) throw new Error("incomplete release");
    return { version, assets };
  }

  try {
    const release = await readRelease();
    const { version, assets } = packages(release);
    // Validate the entire mapping first so that a failed refresh cannot mix versions.
    const updates = [...document.querySelectorAll("[data-release-asset]")].map((link) => {
      const asset = assets.get(link.dataset.releaseAsset);
      if (!asset) throw new Error("download mapping");
      return { link, asset };
    });
    for (const { link, asset } of updates) {
      link.href = asset.url;
      const size = link.querySelector("small");
      if (size) size.textContent = asset.size;
    }
    for (const link of document.querySelectorAll("[data-release-page]"))
      link.href = release.html_url;
    for (const label of document.querySelectorAll("[data-release-version]"))
      label.textContent = version;
    status.textContent = "已与 GitHub 最新正式版同步。";
  } catch {
    status.textContent = "暂时无法确认最新版本，仍可下载 v" + published + " 或查看全部版本。";
  } finally {
    clearTimeout(timeout);
  }
})();
