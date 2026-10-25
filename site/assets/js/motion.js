// Pure helpers for the 3D scene: the looping motions and a logo's typical stroke width.
// No three.js here, so the Node tests can check them directly.

export const TAU = Math.PI * 2;

/** Pose of the logo at time t of a loop lasting T seconds. Periodic in T, so the loop is seamless. */
export function pose(motion, t, T) {
  const p = (t % T) / T;
  switch (motion) {
    // env: how far the studio's reflections are turned (radians), on metals only. Spin needs none:
    // the logo itself turns through them.
    case "spin": return { rx: 0.06, ry: p * TAU, rz: 0, y: 0, env: 0 };
    case "float": return { rx: 0.05 * Math.sin(p * TAU + 1.2), ry: 0.28 * Math.sin(p * TAU), rz: 0.035 * Math.sin(p * TAU + 0.6), y: 0.06 * Math.sin(p * TAU), env: 0.3 * Math.sin(p * TAU) };
    case "still": return { rx: 0.1, ry: -0.38, rz: 0, y: 0, env: 0.35 * Math.sin(p * TAU) };
    default: return { rx: 0.1 * Math.sin(p * TAU + Math.PI / 2), ry: 0.5 * Math.sin(p * TAU), rz: 0, y: 0, env: 0.54 * Math.sin(p * TAU) };
  }
}

/** Average stroke width of a set of shapes (2·area/perimeter), in the shapes' units. */
export function strokeWidth(shapes) {
  let area = 0, perim = 0;
  const ring = (c, sign) => {
    let a = 0, l = 0;
    for (let i = 0, n = c.length; i < n; i += 2) {
      const j = (i + 2) % n;
      a += c[i] * c[j + 1] - c[j] * c[i + 1];
      l += Math.hypot(c[j] - c[i], c[j + 1] - c[i + 1]);
    }
    area += sign * Math.abs(a / 2); perim += l;
  };
  for (const s of shapes) { ring(s.outer, 1); for (const h of s.holes) ring(h, -1); }
  return perim ? (2 * area) / perim : 0;
}
