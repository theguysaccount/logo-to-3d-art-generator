import test from "node:test";
import assert from "node:assert/strict";
import { pose, strokeWidth, TAU } from "../site/assets/js/motion.js";

test("every motion is seamless: the pose at the end of the loop equals the pose at the start", () => {
  for (const m of ["sway", "spin", "float", "still"]) {
    for (const T of [3, 5, 8]) {
      const a = pose(m, 0, T), b = pose(m, T - 1e-9, T);
      for (const k of ["rx", "ry", "rz", "y", "env"]) {
        // Angles may differ by whole turns.
        const d = Math.abs(a[k] - b[k]);
        assert.ok(d < 1e-6 || Math.abs(d - TAU) < 1e-6, `${m} ${k} at T=${T}: ${a[k]} vs ${b[k]}`);
      }
    }
  }
});

test("motions move smoothly: no jump between consecutive frames at 30 fps", () => {
  for (const m of ["sway", "spin", "float", "still"]) {
    const T = 5;
    for (let f = 0; f < 150; f++) {
      const a = pose(m, f / 30, T), b = pose(m, (f + 1) / 30, T);
      let dry = Math.abs(a.ry - b.ry);
      if (dry > Math.PI) dry = TAU - dry;   // wrapping a full turn is not a jump
      assert.ok(dry < 0.06, `${m} frame ${f}: ry step ${dry}`);
      assert.ok(Math.abs(a.env - b.env) < 0.06, `${m} frame ${f}: env step`);
    }
  }
});

test("spin turns exactly once per loop", () => {
  assert.ok(Math.abs(pose("spin", 2.5, 5).ry - Math.PI) < 1e-9);
});

test("stroke width: a 10-wide bar is about 10 wide; holes count", () => {
  const rect = (x0, y0, x1, y1) => Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1]);
  const bar = strokeWidth([{ outer: rect(0, 0, 200, 10), holes: [] }]);
  assert.ok(Math.abs(bar - 9.52) < 0.1, String(bar));   // 2·2000 / 420
  const ring = strokeWidth([{ outer: rect(0, 0, 100, 100), holes: [rect(10, 10, 90, 90)] }]);
  assert.ok(ring > 9 && ring < 11, String(ring));
});
