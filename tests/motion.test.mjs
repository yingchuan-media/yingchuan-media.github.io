import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const motion = readFileSync(new URL("../motion.js", import.meta.url), "utf8");

// Exercise the production event handlers without a browser or any media downloads.
function player({ reduced = false, saveData = false } = {}) {
  const element = (props = {}) =>
    Object.assign(new EventTarget(), {
      classList: { toggle() {}, add() {}, remove() {} },
      getAttribute(key) {
        return this[key] ?? null;
      },
      setAttribute(key, value) {
        this[key] = value;
      },
      emit(type) {
        this.dispatchEvent(new Event(type));
      },
      ...props,
    });
  const button = () => {
    const icon = element({ href: "icons.svg#player-play" });
    return element({ querySelector: () => icon });
  };
  const play = button();
  const sound = button();
  const video = element({
    paused: true,
    muted: true,
    async play() {
      this.paused = false;
      this.emit("play");
    },
    pause() {
      this.paused = true;
      this.emit("pause");
    },
  });
  const sample = element({ paused: true, pause: video.pause });
  const hero = element({
    querySelectorAll: () => [{ dataset: { scene: "river" } }],
    querySelector: () => video,
  });
  const controls = element({
    querySelectorAll: () => [button(), button()],
    querySelector: (key) => ({ ".scene-play": play, ".scene-sound": sound })[key],
  });
  const line = { firstChild: { textContent: "" }, lastChild: { textContent: "" } };
  const document = element({
    querySelector: (key) => ({ ".hero": hero, ".scenes": controls })[key] ?? line,
    querySelectorAll: () => [sample],
  });
  runInNewContext(motion, {
    document,
    window: {},
    navigator: { connection: { saveData } },
    matchMedia: (query) => element({ matches: reduced && query.includes("reduced-motion") }),
  });
  return { video, play, sound, document, sample };
}

test("A native loop paused at the first frame resumes unless the visitor paused it", () => {
  const { video, play } = player();
  assert.equal(video.paused, false);
  video.currentTime = 0.01;
  video.pause();
  video.emit("seeked");
  assert.equal(video.paused, false);
  play.emit("click");
  video.emit("seeked");
  assert.equal(video.paused, true);
});

test("A loop cannot restart behind a sample or in a hidden tab", () => {
  const { video, sample, document } = player();
  video.currentTime = 0;
  sample.paused = false;
  sample.emit("play");
  video.emit("seeked");
  assert.equal(video.paused, true);
  document.hidden = true;
  sample.pause();
  video.emit("seeked");
  assert.equal(video.paused, true);
  document.hidden = false;
  document.emit("visibilitychange");
  assert.equal(video.paused, false);
});

test("Motion and data preferences prevent loading until a deliberate play or sound action", () => {
  for (const setting of [{ reduced: true }, { saveData: true }]) {
    const { video, sound } = player(setting);
    assert.equal(video.src, undefined);
    assert.equal(video.paused, true);
    sound.emit("click");
    assert.equal(video.src, "assets/scenes/river.mp4");
    assert.equal(video.paused, false);
    assert.equal(video.muted, false);
    sound.emit("click");
    assert.equal(video.muted, true);
    assert.equal(video.paused, false);
  }
});
