// Sunny archipelago heightfield, islands, volcano crater, home runway, clouds, and props.

export const SUN_DIRECTION = (() => {
  const x = 0.32, y = 0.34, z = 0.884;
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
})();

export const RUNWAY = {
  x: 0,
  z: -650,
  y: 8.6,
  width: 34,
  length: 420,
  heading: 0,
};

export const VOLCANO = {
  name: 'Mount Kaimana',
  x: 215,
  z: 960,
  rimY: 228,
  craterY: 196,
  craterRadius: 68,
  radius: 455,
};

export const ISLANDS = [
  { id: 'coral-haven', name: 'Coral Haven Airfield', x: 0, z: -650, rx: 215, rz: 340, height: 26, ridge: 0.14, phase: 0.4 },
  { id: 'haven-west-bluff', name: 'Haven Bluff', x: -135, z: -610, rx: 120, rz: 165, height: 42, ridge: 0.22, phase: 1.7 },
  { id: 'emerald-cay', name: 'Emerald Cay', x: 155, z: 65, rx: 245, rz: 230, height: 62, ridge: 0.26, phase: 1.1, dropZone: { x: 168, z: 12, label: 'Emerald Village' } },
  { id: 'twin-palms-west', name: 'Twin Palms Atoll', x: -330, z: 345, rx: 210, rz: 195, height: 52, ridge: 0.25, phase: 2.3, dropZone: { x: -292, z: 315, label: 'Lagoon Post' } },
  { id: 'twin-palms-east', name: 'North Sandbar', x: -185, z: 495, rx: 165, rz: 155, height: 38, ridge: 0.2, phase: 4.0 },
  { id: 'kaimana-shelf', name: 'Kaimana Outpost', x: 25, z: 685, rx: 195, rz: 185, height: 36, ridge: 0.16, phase: 0.9, dropZone: { x: 8, z: 650, label: 'Volcano Observatory' } },
  { id: 'jade-ridge', name: 'Jade Ridge', x: 690, z: 430, rx: 275, rz: 250, height: 94, ridge: 0.3, phase: 3.1, dropZone: { x: 595, z: 385, label: 'Jade Harbor' } },
  { id: 'pelican-shoals', name: 'Pelican Shoals', x: 515, z: -245, rx: 220, rz: 205, height: 46, ridge: 0.22, phase: 5.2, dropZone: { x: 478, z: -235, label: 'Pelican Pier' } },
  { id: 'westwind-crag', name: 'Westwind Crag', x: -630, z: -165, rx: 235, rz: 225, height: 78, ridge: 0.28, phase: 2.8 },
];

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

const lerp = (a, b, t) => a + (b - a) * t;
const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
const rgbString = (r, g, b) => `rgb(${clampByte(r)},${clampByte(g)},${clampByte(b)})`;

export function evaluateRawHeight(x, z) {
  let height = -14;

  for (let i = 0; i < ISLANDS.length; i++) {
    const isl = ISLANDS[i];
    const dx = (x - isl.x) / isl.rx;
    const dz = (z - isl.z) / isl.rz;
    const angle = Math.atan2(dz, dx);
    const lobe = 1 + isl.ridge * 0.45 * Math.sin(angle * 2 + isl.phase) + isl.ridge * 0.28 * Math.cos(angle * 3 - isl.phase * 1.4);
    const r = Math.hypot(dx, dz) / lobe;
    if (r < 1.32) {
      const shelf = 1 - smoothstep(0.0, 1.28, r);
      const peak = Math.pow(Math.max(0, 1 - r / 0.96), 1.75) * isl.height;
      const detail = (Math.sin(x * 0.022 + isl.phase) * Math.cos(z * 0.021 - isl.phase) + 0.4) * 4.2 * Math.max(0, 1 - r);
      const candidate = -9.5 + shelf * 13.5 + peak + detail;
      if (candidate > height) height = candidate;
    }
  }

  const vdx = x - VOLCANO.x;
  const vdz = z - VOLCANO.z;
  const vr = Math.hypot(vdx, vdz);
  if (vr < VOLCANO.radius * 1.28) {
    const vAngle = Math.atan2(vdz, vdx);
    const ribs = 1 + 0.07 * Math.sin(vAngle * 5 + 0.6) + 0.05 * Math.cos(vAngle * 3 - 1.2);
    const normR = vr / (VOLCANO.radius * ribs);
    if (normR < 1.22) {
      let volcanoY = (1 - smoothstep(0.0, 1.2, normR)) * 18 - 10 + Math.pow(Math.max(0, 1 - normR), 1.32) * 252;
      if (vr < VOLCANO.craterRadius * 1.35) {
        volcanoY -= (1 - smoothstep(VOLCANO.craterRadius * 0.32, VOLCANO.craterRadius * 1.22, vr)) * 62;
      }
      if (volcanoY > height) height = volcanoY;
    }
  }

  const rdx = Math.abs(x - RUNWAY.x);
  const rdz = Math.abs(z - RUNWAY.z);
  const apronX = x > -34 && x < 78 && rdz < RUNWAY.length * 0.52;
  const blendX = apronX ? 0 : Math.max(0, rdx - RUNWAY.width * 0.85) / 88;
  const blendZ = Math.max(0, rdz - RUNWAY.length * 0.54) / 95;
  const runwayDist = Math.hypot(blendX, blendZ);
  if (runwayDist < 1) {
    height = lerp(height, RUNWAY.y, 1 - smoothstep(0, 1, runwayDist));
  }

  return height;
}

function computeBiomeColor(rawY, x, z, normal) {
  const vDist = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (vDist < VOLCANO.craterRadius * 0.86 && rawY > 175) {
    const glow = 0.5 + 0.5 * Math.sin(x * 0.12 + z * 0.11);
    return rgbString(248, 96 + glow * 72, 24);
  }

  const ndotl = Math.max(0, normal.x * SUN_DIRECTION.x + normal.y * SUN_DIRECTION.y + normal.z * SUN_DIRECTION.z);
  const sky = 0.44 + 0.22 * normal.y;
  const sun = ndotl * 0.68;

  let r = 70, g = 150, b = 80;
  if (rawY < 6.4) {
    const t = smoothstep(0.0, 6.4, rawY);
    r = lerp(242, 212, t);
    g = lerp(220, 188, t);
    b = lerp(162, 114, t);
  } else if (vDist < VOLCANO.radius * 0.68 && rawY > 92) {
    const t = smoothstep(92, 222, rawY);
    r = lerp(90, 66, t);
    g = lerp(82, 56, t);
    b = lerp(74, 54, t);
    if (vDist < VOLCANO.craterRadius * 1.18 && rawY > 195) {
      r += 38;
      g += 14;
    }
  } else if (rawY < 48) {
    const t = smoothstep(6.4, 48, rawY);
    r = lerp(92, 56, t);
    g = lerp(178, 148, t);
    b = lerp(74, 62, t);
  } else if (rawY < 108) {
    const t = smoothstep(48, 108, rawY);
    r = lerp(56, 78, t);
    g = lerp(148, 126, t);
    b = lerp(62, 58, t);
  } else {
    r = 96; g = 92; b = 84;
  }

  return rgbString(
    r * (sky * 0.92 + sun * 1.18),
    g * (sky * 0.98 + sun * 1.04),
    b * (sky * 1.08 + sun * 0.82)
  );
}

function buildLagoonContours() {
  const rings = [];
  const sources = [
    ...ISLANDS.map((isl) => ({ x: isl.x, z: isl.z, rx: isl.rx, rz: isl.rz, ridge: isl.ridge, phase: isl.phase })),
    { x: VOLCANO.x, z: VOLCANO.z, rx: VOLCANO.radius * 0.98, rz: VOLCANO.radius * 0.98, ridge: 0.08, phase: 0.6 },
  ];

  for (const src of sources) {
    const makeRing = (scale, y) => {
      const verts = [];
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const lobe = 1 + src.ridge * 0.4 * Math.sin(a * 2 + src.phase) + src.ridge * 0.24 * Math.cos(a * 3 - src.phase * 1.4);
        verts.push({
          x: src.x + Math.cos(a) * src.rx * scale * lobe,
          y,
          z: src.z + Math.sin(a) * src.rz * scale * lobe,
        });
      }
      return verts;
    };

    rings.push({ verts: makeRing(1.16, 0.03), color: 'rgba(34, 178, 182, 0.55)' });
    rings.push({ verts: makeRing(0.95, 0.05), color: 'rgba(72, 214, 204, 0.68)' });
    rings.push({ verts: makeRing(0.79, 0.07), color: 'rgba(224, 248, 242, 0.78)' });
  }
  return rings;
}

export function createArchipelago() {
  const minX = -1120, maxX = 1120, minZ = -1120, maxZ = 1560, step = 28;
  const cols = Math.floor((maxX - minX) / step) + 1;
  const rows = Math.floor((maxZ - minZ) / step) + 1;
  const grid = new Float32Array(cols * rows);

  for (let rz = 0; rz < rows; rz++) {
    const z = minZ + rz * step;
    for (let cx = 0; cx < cols; cx++) {
      grid[rz * cols + cx] = evaluateRawHeight(minX + cx * step, z);
    }
  }

  function sampleHeight(x, z) {
    if (x <= minX || x >= maxX - step || z <= minZ || z >= maxZ - step) return -14;
    const gx = (x - minX) / step;
    const gz = (z - minZ) / step;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const idx = iz * cols + ix;
    const hx0 = grid[idx] + (grid[idx + 1] - grid[idx]) * fx;
    const hx1 = grid[idx + cols] + (grid[idx + cols + 1] - grid[idx + cols]) * fx;
    return hx0 + (hx1 - hx0) * fz;
  }

  function sampleNormal(x, z) {
    const eps = 6;
    const nx = Math.max(0, sampleHeight(x - eps, z)) - Math.max(0, sampleHeight(x + eps, z));
    const ny = 2 * eps;
    const nz = Math.max(0, sampleHeight(x, z - eps)) - Math.max(0, sampleHeight(x, z + eps));
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  function isOnRunway(x, z, margin = 0) {
    return (
      Math.abs(x - RUNWAY.x) <= RUNWAY.width * 0.5 + margin &&
      Math.abs(z - RUNWAY.z) <= RUNWAY.length * 0.5 + margin
    );
  }

  const patches = [];
  const nearSummit = (cx, cz) => Math.abs(cx - VOLCANO.x) < 196 && Math.abs(cz - VOLCANO.z) < 196;

  function addQuadGrid(gxMin, gxMax, gzMin, gzMax, cell, filterFn) {
    for (let z = gzMin; z < gzMax; z += cell) {
      for (let x = gxMin; x < gxMax; x += cell) {
        const cx = x + cell * 0.5, cz = z + cell * 0.5;
        if (filterFn && !filterFn(cx, cz)) continue;
        const y00 = evaluateRawHeight(x, z);
        const y10 = evaluateRawHeight(x + cell, z);
        const y11 = evaluateRawHeight(x + cell, z + cell);
        const y01 = evaluateRawHeight(x, z + cell);
        if (Math.max(y00, y10, y11, y01) < 0.05) continue;

        const avgY = (y00 + y10 + y11 + y01) * 0.25;
        const clampLand = (h) => Math.max(0.08, h);
        patches.push({
          v0: { x, y: clampLand(y00), z },
          v1: { x: x + cell, y: clampLand(y10), z },
          v2: { x: x + cell, y: clampLand(y11), z: z + cell },
          v3: { x, y: clampLand(y01), z: z + cell },
          color: computeBiomeColor(avgY, cx, cz, sampleNormal(cx, cz)),
        });
      }
    }
  }

  addQuadGrid(minX, maxX, minZ, maxZ, 28, (cx, cz) => !nearSummit(cx, cz));
  addQuadGrid(VOLCANO.x - 196, VOLCANO.x + 196, VOLCANO.z - 196, VOLCANO.z + 196, 14, nearSummit);

  const lagoonContours = buildLagoonContours();

  const props = [];
  let seed = 4217;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const isl of ISLANDS) {
    const count = isl.id === 'coral-haven' ? 14 : 16;
    for (let i = 0; i < count; i++) {
      const ang = nextRand() * Math.PI * 2;
      const dist = (0.32 + nextRand() * 0.56) * Math.min(isl.rx, isl.rz);
      const px = isl.x + Math.cos(ang) * dist;
      const pz = isl.z + Math.sin(ang) * dist;
      if (isOnRunway(px, pz, 28)) continue;
      const py = sampleHeight(px, pz);
      if (py > 2.2 && py < 46) {
        props.push({ type: 'palm', x: px, y: py, z: pz, height: 9 + nextRand() * 5.5, lean: (nextRand() - 0.5) * 2.4 });
      }
    }
    if (isl.dropZone) {
      for (let c = 0; c < 2; c++) {
        const ox = isl.dropZone.x + (c === 0 ? -24 : 22);
        const oz = isl.dropZone.z + (c === 0 ? 16 : -18);
        props.push({ type: 'cottage', x: ox, y: Math.max(1.5, sampleHeight(ox, oz)), z: oz, size: 7.5 });
      }
    }
  }

  props.push({ type: 'lighthouse', x: 88, y: Math.max(4, sampleHeight(88, 22)), z: 22, height: 24 });
  props.push({ type: 'hangar', x: 46, y: RUNWAY.y, z: -640 });
  props.push({ type: 'tower', x: 48, y: RUNWAY.y, z: -592, height: 21 });
  props.push({ type: 'windsock', x: -25, y: RUNWAY.y, z: -805 });

  const clouds = [];
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2 + (nextRand() - 0.5) * 0.2;
    const radius = 520 + nextRand() * 1650;
    const puffCount = 4 + Math.floor(nextRand() * 3);
    const puffs = [];
    for (let p = 0; p < puffCount; p++) {
      puffs.push({
        ox: (p - (puffCount - 1) * 0.5) * (24 + nextRand() * 10),
        oy: (p === 1 || p === 2 ? 9 : 0) + nextRand() * 7,
        oz: (nextRand() - 0.5) * 22,
        r: 22 + (1 - Math.abs(p - puffCount * 0.5) / puffCount) * 18 + nextRand() * 8,
      });
    }
    clouds.push({
      x: Math.sin(angle) * radius,
      y: 245 + nextRand() * 145,
      z: 180 + Math.cos(angle) * radius,
      puffs,
      drift: 2.2 + nextRand() * 2.5,
    });
  }

  const mountains = [];
  for (let i = 0; i <= 72; i++) {
    const theta = (i / 72) * Math.PI * 2;
    const ridgeWave =
      Math.pow(0.5 + 0.5 * Math.cos(theta - 0.35), 1.4) * 240 +
      Math.abs(Math.sin(theta * 5.0 + 0.7)) * 115 +
      Math.abs(Math.cos(theta * 11.0 - 1.3)) * 52 +
      45;
    mountains.push({ x: Math.sin(theta) * 3900, y: ridgeWave, z: Math.cos(theta) * 3900 });
  }

  return {
    sampleHeight,
    sampleNormal,
    isOnRunway,
    patches,
    lagoonContours,
    props,
    clouds,
    mountains,
  };
}
