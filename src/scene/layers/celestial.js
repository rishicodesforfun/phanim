// The horizon arc holds a small sun or moon. Seeded stars close their loops.
import { color, tau } from "../config.js";
import { mulberry32 } from "../rng.js";
const random = mulberry32(1109);
const stars = Float32Array.from({ length: 90 * 4 }, random);

export function celestial(scene, phase) {
  const { cols, rows, mood } = scene;
  const night = mood.night;
  const starLight = Math.max(night, scene.weights[3] * 0.58) * (1 - mood.storm);
  if (starLight > 0.02) {
    for (let i = 0; i < stars.length; i += 4) {
      const n = 1 + Math.floor(stars[i + 3] * 3);
      const pulse = 0.55 + Math.cos(tau * (phase * n + stars[i + 2])) * 0.43;
      scene.plot(
        Math.floor(stars[i] * cols),
        Math.floor(stars[i + 1] * rows * 0.48),
        stars[i + 2] > 0.88 ? "*" : ".",
        color.star,
        starLight * pulse,
      );
    }
    const flight = (phase - 0.36) / 0.095;
    if (night > 0 && flight > 0 && flight < 1) {
      const x = Math.round(cols * (0.17 + flight * 0.21));
      const y = Math.round(rows * (0.045 + flight * 0.12));
      const glow = night * (1 - mood.storm) * Math.sin(Math.PI * flight);
      for (let tail = 4; tail >= 0; tail--)
        scene.plot(
          x - tail,
          y - Math.round((tail * rows * 0.12) / (cols * 0.21)),
          tail === 0 ? "*" : ".",
          color.star,
          glow * (1 - tail / 5),
        );
    }
  }
  const light = 1 - mood.storm;
  if (light < 0.02) return;
  const x = Math.round(cols * (0.81 - 0.12 * mood.elevation));
  const y = Math.round(rows * (0.41 - 0.43 * mood.elevation));
  scene.sunX = x;
  const lunar = night > 0.5,
    radius = lunar ? 2 : 2.5;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const r = Math.hypot(dx, dy * 1.65);
      if (r > 5.4) continue;
      const crater = lunar && ((dx * 11 + dy * 7) & 3) === 0;
      if (r <= radius)
        scene.plot(
          x + dx,
          y + dy,
          crater ? ":" : "O",
          crater ? color.crater : lunar ? color.moon : color.sun,
          light,
        );
      else if (!lunar)
        scene.plot(
          x + dx,
          y + dy,
          r < 4 ? "+" : ".",
          color.halo,
          light * (r < 4 ? 0.53 : 0.26),
        );
    }
  }
}
