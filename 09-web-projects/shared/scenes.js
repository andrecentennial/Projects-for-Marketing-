// Draws little landscape pictures in code (as SVG), so no image files are needed.
// Used by the photo gallery and the photo feed.
function randomFrom(seed) { // small repeatable random generator, so each scene always looks the same
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ridge = (rnd, w, h, base, height) => {
  let d = `M0 ${h}`;
  const a = rnd() * 6, b = rnd() * 6;
  for (let x = 0; x <= w; x += 12) {
    const y = base - height * (0.5 + 0.35 * Math.sin(x / 130 + a) + 0.15 * Math.sin(x / 43 + b));
    d += `L${x} ${y.toFixed(1)}`;
  }
  return `${d}L${w} ${h}Z`;
};

function scene({ kind, seed, sky, land, sun, w, h }) {
  const rnd = randomFrom(seed);
  const horizon = h * 0.62;
  const sunX = w * (0.2 + rnd() * 0.6), sunY = horizon * (0.35 + rnd() * 0.45), r = 24 + rnd() * 34;
  let art = `<circle cx="${sunX}" cy="${sunY}" r="${r * 2.4}" fill="${sun}" opacity=".18"/><circle cx="${sunX}" cy="${sunY}" r="${r}" fill="${sun}"/>`;
  if (kind === 'sea') {
    art += `<path d="${ridge(rnd, w, horizon, horizon, 60)}" fill="${land[0]}" opacity=".7"/>`;
    art += `<rect y="${horizon}" width="${w}" height="${h}" fill="${land[1]}"/>`;
    for (let i = 0; i < 34; i++) {
      const t = i / 34, width = 20 + t * 120 * rnd() + 20;
      art += `<rect x="${sunX - width / 2 + (rnd() - 0.5) * 80 * (t + 0.2)}" y="${horizon + 6 + t * (h - horizon)}" width="${width}" height="${1.5 + t * 4}" rx="2" fill="${sun}" opacity="${0.75 - t * 0.5}"/>`;
    }
    art += `<path d="M0 ${h}V${h * 0.9}Q${w * 0.3} ${h * 0.82} ${w * 0.62} ${h}Z" fill="${land[2]}"/>`;
  } else if (kind === 'hills') {
    for (let i = 0; i < 4; i++) {
      art += `<path d="${ridge(rnd, w, h, horizon * 0.95 + i * h * 0.11, h * (0.3 - i * 0.05))}" fill="${land[Math.min(i, 2)]}" opacity="${0.55 + i * 0.15}"/>`;
    }
  } else {
    for (let layer = 0; layer < 3; layer++) {
      for (let x = -20; x < w;) {
        const bw = 34 + rnd() * 56, bh = h * (0.22 + rnd() * (0.42 - layer * 0.08));
        art += `<rect x="${x}" y="${h - bh}" width="${bw}" height="${bh}" fill="${land[layer]}"/>`;
        if (layer > 0) {
          for (let wy = h - bh + 12; wy < h - 10; wy += 18) {
            for (let wx = x + 8; wx < x + bw - 10; wx += 14) if (rnd() > 0.55) art += `<rect x="${wx}" y="${wy}" width="6" height="9" fill="${sun}" opacity=".85"/>`;
          }
        }
        x += bw + rnd() * 10;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".65" stop-color="${sky[1]}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#s)"/>${art}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
