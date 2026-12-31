import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const motion = readFileSync(new URL("../motion.js", import.meta.url), "utf8");

// Exercise the production event handlers without a browser or any media downloads.
function player({ reduced = false, saveData = false } = {}) {
  const element = (props = {}) => {
    const classes = new Set();
    return Object.assign(new EventTarget(), {
      dataset: {},
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
        toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      },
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
  };
  const ring = element();
  const button = () => {
    const icon = element({ href: "#icon-player-play" });
    return element({ querySelector: (selector) => (selector === "use" ? icon : ring) });
  };
  const play = button();
  const sound = button();
  function layer(scene) {
    const active = new Set();
    return element({
      dataset: { scene },
      animate() {
        const animation = { cancel: () => active.delete(animation) };
        active.add(animation);
        return animation;
      },
      getAnimations: () => [...active],
    });
  }
  const pictures = ["river", "night", "autumn"].map(layer);
  const scenes = pictures.map(button);
  const video = element({
    parentElement: layer(),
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
    querySelectorAll: () => pictures,
    querySelector: () => video,
  });
  const controls = element({
    querySelectorAll: (key) => (key === ".scene-options button" ? scenes : [button(), button()]),
    querySelector: (key) => ({ ".scene-play": play, ".scene-sound": sound, b: element() })[key],
  });
  const line = {
    firstChild: { textContent: "" },
    lastChild: { textContent: "" },
    replaceChildren() {},
  };
  const document = element({
    createElement: () => element(),
    querySelector: (key) => ({ ".hero": hero, ".scenes": controls })[key] ?? line,
    querySelectorAll: () => [sample],
  });
  runInNewContext(motion, {
    document,
    window: {},
    getComputedStyle: () => ({ transform: "none" }),
    navigator: { connection: { saveData } },
    matchMedia: (query) => element({ matches: reduced && query.includes("reduced-motion") }),
  });
  return { video, play, sound, document, sample, ring, scenes, pictures };
}

test("Playback and mute toggles keep using the inline icons", () => {
  const { play, sound, video } = player();
  assert.equal(play.querySelector("use").href, "#icon-player-pause");
  assert.equal(sound.querySelector("use").href, "#icon-volume-off");
  sound.emit("click");
  video.emit("volumechange");
  assert.equal(sound.querySelector("use").href, "#icon-volume");
  play.emit("click");
  assert.equal(play.querySelector("use").href, "#icon-player-play");
});

test("Rapid scene changes keep the original fade and only load the final selection", () => {
  const { video, scenes, pictures } = player();
  video.emit("playing");
  scenes[1].emit("click");
  const [entry] = pictures[1].getAnimations();
  const [fade] = video.parentElement.getAnimations();
  assert.equal(typeof entry.onfinish, "function");
  scenes[2].emit("click");
  assert.equal(entry.onfinish, null);
  assert.deepEqual(video.parentElement.getAnimations(), [fade]);
  assert.equal(video.dataset.scene, "river");
  pictures[2].getAnimations()[0].onfinish();
  assert.equal(video.dataset.scene, "autumn");
  assert.equal(video.classList.contains("ready"), false);
  assert.equal(video.parentElement.getAnimations().length, 0);
});

test("Pausing mid-transition cancels the pending load until the visitor resumes", () => {
  const { video, play, scenes, pictures } = player();
  video.emit("playing");
  scenes[1].emit("click");
  const [entry] = pictures[1].getAnimations();
  play.emit("click");
  assert.equal(entry.onfinish, null);
  assert.equal(video.paused, true);
  assert.equal(video.dataset.scene, "river");
  assert.equal(video.classList.contains("ready"), false);
  play.emit("click");
  assert.equal(video.dataset.scene, "night");
  assert.equal(video.paused, false);
});

test("The progress ring follows the visible clip and resets without a reverse sweep", () => {
  const { video, play, ring } = player();
  video.duration = 16;
  video.currentTime = 4;
  video.emit("timeupdate");
  assert.equal(ring.getAttribute("stroke-dashoffset"), 100);
  video.emit("playing");
  video.emit("timeupdate");
  assert.equal(ring.getAttribute("stroke-dashoffset"), 75);
  assert.equal(ring.classList.contains("advancing"), true);
  video.currentTime = 0;
  video.emit("timeupdate");
  assert.equal(ring.getAttribute("stroke-dashoffset"), 100);
  assert.equal(ring.classList.contains("advancing"), false);
  video.currentTime = 8;
  play.emit("click");
  video.emit("timeupdate");
  assert.equal(ring.getAttribute("stroke-dashoffset"), 50);
  assert.equal(ring.classList.contains("advancing"), false);
});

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
    assert.equal(video.src.split("?")[0], "assets/scenes/river.mp4");
    assert.equal(video.paused, false);
    assert.equal(video.muted, false);
    sound.emit("click");
    assert.equal(video.muted, true);
    assert.equal(video.paused, false);
  }
});
