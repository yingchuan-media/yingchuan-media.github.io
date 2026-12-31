import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../devices.js", import.meta.url), "utf8");

// Drive the real dialog handlers with a controllable animation clock.
function showcase(reduced = false) {
  const animations = [];
  const element = (props = {}) =>
    Object.assign(new EventTarget(), {
      dataset: {},
      classList: { toggle() {} },
      querySelector: () => element(),
      querySelectorAll: () => [],
      setAttribute() {},
      removeAttribute() {},
      toggleAttribute() {},
      focus() {},
      pause() {},
      append() {},
      replaceChildren() {},
      hasAttribute: () => true,
      getBoundingClientRect: () => ({ left: 50, top: 80, width: 320, height: 180 }),
      animate(keyframes, timing) {
        const effect = {
          keyframes,
          timing,
          currentTime: 0,
          playbackRate: 1,
          reverse() {
            this.playbackRate *= -1;
          },
          cancel() {
            this.cancelled = true;
          },
        };
        animations.push(effect);
        return effect;
      },
      ...props,
    });
  const video = element();
  const monitor = element({
    dataset: { device: "monitor" },
    querySelector: (selector) => (selector === "video" ? video : element()),
    focus() {
      this.focused = true;
    },
  });
  const group = element({ querySelectorAll: () => [monitor] });
  const close = element();
  const frame = element({
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
  });
  const viewer = element({
    querySelector: (selector) =>
      ({ ".viewer-frame": frame, ".viewer-close": close })[selector] ?? element(),
    querySelectorAll: () => [element({ dataset: { view: "monitor" } })],
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  });
  const document = element({
    documentElement: { clientWidth: 960 },
    querySelector: (selector) =>
      ({ ".devices": group, ".device-viewer": viewer })[selector] ?? element(),
  });
  runInNewContext(script, {
    document,
    navigator: {},
    window: { innerWidth: 960 },
    matchMedia: (query) => element({ matches: reduced && query.includes("reduced-motion") }),
  });
  monitor.dispatchEvent(new Event("click"));
  return { viewer, monitor, video, close, animations };
}

test("Closing the enlarged film keeps the dialog visible until the return animation finishes", () => {
  const { viewer, monitor, video, close, animations } = showcase();
  const opening = animations[0];
  assert.equal(viewer.dataset.motion, "opening");
  assert.notEqual(opening.keyframes[0].transform, "none");
  opening.onfinish();
  assert.equal(video.controls, true);
  const next = animations.length;
  close.dispatchEvent(new Event("click"));
  close.dispatchEvent(new Event("click"));
  assert.equal(viewer.open, true);
  assert.equal(viewer.dataset.motion, "closing");
  const closing = animations[next];
  assert.equal(closing.timing.direction, "reverse");
  assert.deepEqual(closing.keyframes, opening.keyframes);
  closing.onfinish();
  assert.equal(viewer.open, false);
  assert.equal(monitor.focused, true);
  assert.ok(animations.every((effect) => effect.cancelled));
});

test("Cancelling during opening reverses the same effects at their current time", () => {
  const { viewer, animations } = showcase();
  for (const effect of animations) effect.currentTime = 240;
  const cancel = new Event("cancel", { cancelable: true });
  viewer.dispatchEvent(cancel);
  assert.equal(cancel.defaultPrevented, true);
  assert.equal(viewer.open, true);
  assert.ok(animations.every((effect) => effect.playbackRate === -1 && effect.currentTime === 240));
  animations[0].onfinish();
  assert.equal(viewer.open, false);
});

test("Reduced motion makes the film immediately usable and closes without waiting", () => {
  const { viewer, close, video, animations } = showcase(true);
  assert.equal(video.controls, true);
  close.dispatchEvent(new Event("click"));
  assert.equal(viewer.open, false);
  assert.equal(animations.length, 0);
});
