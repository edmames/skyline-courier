// Archipelago heightfield, islands, volcano crater, home runway, clouds, props, and palette shading.

export const SUN_DIRECTION = (() => {
  const x = 0.32, y = 0.34, z = 0.884, len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
})();

export const RUNWAY = { x: 0, z: -650, y: 8.6, width: 34, length: 420, heading: 0 };
export const VOLCANO = { name: 'Mount Kaimana', x: 215, z: 960, rimY: 228, craterY: 196, craterRadius: 68, radius: 455 };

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
    const dx = (x - isl.x) / isl.rx, dz = (z - isl.z) / isl.rz;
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

  const vdx = x - VOLCANO.x, vdz = z - VOLCANO.z, vr = Math.hypot(vdx, vdz);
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

  const rdx = Math.abs(x - RUNWAY.x), rdz = Math.abs(z - RUNWAY.z);
  const apronX = x > -34 && x < 78 && rdz < RUNWAY.length * 0.52;
  const blendX = apronX ? 0 : Math.max(0, rdx - RUNWAY.width * 0.85) / 88;
  const blendZ = Math.max(0, rdz - RUNWAY.length * 0.54) / 95;
  const runwayDist = Math.hypot(blendX, blendZ);
  if (runwayDist < 1) height = lerp(height, RUNWAY.y, 1 - smoothstep(0, 1, runwayDist));
  return height;
}

function computeBaseAlbedo(rawY, x, z) {
  const vDist = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (vDist < VOLCANO.craterRadius * 0.86 && rawY > 175) {
    const glow = 0.5 + 0.5 * Math.sin(x * 0.12 + z * 0.11);
    return { r: 248, g: clampByte(96 + glow * 72), b: 24, lava: true };
  }

  const sandWetT = smoothstep(-0.35, 2.5, rawY);
  const sandR = lerp(244, 218, sandWetT), sandG = lerp(222, 192, sandWetT), sandB = lerp(164, 118, sandWetT);
  const ripple = Math.sin(x * 0.045 + z * 0.038) * 0.55 + Math.cos(x * 0.027 - z * 0.051) * 0.45;
  const grassMix = smoothstep(2.0, 7.6, rawY + ripple * 0.65);

  const hillT = smoothstep(7.6, 48, rawY);
  let grassR = lerp(92, 56, hillT), grassG = lerp(178, 148, hillT), grassB = lerp(74, 62, hillT);
  if (rawY >= 48) {
    const ridgeT = smoothstep(48, 108, rawY);
    grassR = lerp(56, 78, ridgeT); grassG = lerp(148, 126, ridgeT); grassB = lerp(62, 58, ridgeT);
    if (rawY >= 108) {
      const peakT = smoothstep(108, 145, rawY);
      grassR = lerp(78, 96, peakT); grassG = lerp(126, 92, peakT); grassB = lerp(58, 84, peakT);
    }
  }

  let r = lerp(sandR, grassR, grassMix), g = lerp(sandG, grassG, grassMix), b = lerp(sandB, grassB, grassMix);
  if (vDist < VOLCANO.radius * 0.72 && rawY > 82) {
    const vMix = smoothstep(82, 102, rawY) * (1 - smoothstep(VOLCANO.radius * 0.58, VOLCANO.radius * 0.72, vDist));
    const vt = smoothstep(92, 222, rawY);
    let vr = lerp(90, 66, vt), vg = lerp(82, 56, vt), vb = lerp(74, 54, vt);
    if (vDist < VOLCANO.craterRadius * 1.18 && rawY > 195) { vr += 38; vg += 14; }
    r = lerp(r, vr, vMix); g = lerp(g, vg, vMix); b = lerp(b, vb, vMix);
  }
  return { r, g, b, lava: false };
}

function shadeBiome(albedo, normal, sunDir, tl) {
  if (albedo.lava) return [albedo.r, albedo.g, albedo.b];
  const ndotl = Math.max(0, normal.x * sunDir.x + normal.y * sunDir.y + normal.z * sunDir.z);
  const sky = tl.ambient + 0.22 * normal.y, sun = ndotl * tl.sunStrength;
  return [
    clampByte(albedo.r * (sky * tl.skyRgb[0] + sun * tl.sunRgb[0])),
    clampByte(albedo.g * (sky * tl.skyRgb[1] + sun * tl.sunRgb[1])),
    clampByte(albedo.b * (sky * tl.skyRgb[2] + sun * tl.sunRgb[2])),
  ];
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
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const lobe = 1 + src.ridge * 0.4 * Math.sin(a * 2 + src.phase) + src.ridge * 0.24 * Math.cos(a * 3 - src.phase * 1.4);
        verts.push({ x: src.x + Math.cos(a) * src.rx * scale * lobe, y, z: src.z + Math.sin(a) * src.rz * scale * lobe });
      }
      return verts;
    };
    rings.push({ verts: makeRing(1.16, 0.03), tier: 0, color: 'rgba(34, 178, 182, 0.55)' });
    rings.push({ verts: makeRing(0.95, 0.05), tier: 1, color: 'rgba(72, 214, 204, 0.68)' });
    rings.push({ verts: makeRing(0.79, 0.07), tier: 2, color: 'rgba(224, 248, 242, 0.78)' });
  }
  return rings;
}

export function createArchipelago() {
  const minX = -1120, maxX = 1120, minZ = -1120, maxZ = 1560, step = 28;
  const cols = Math.floor((maxX - minX) / step) + 1, rows = Math.floor((maxZ - minZ) / step) + 1;
  const grid = new Float32Array(cols * rows);

  for (let rz = 0; rz < rows; rz++) {
    const z = minZ + rz * step;
    for (let cx = 0; cx < cols; cx++) grid[rz * cols + cx] = evaluateRawHeight(minX + cx * step, z);
  }

  function sampleHeight(x, z) {
    if (x <= minX || x >= maxX - step || z <= minZ || z >= maxZ - step) return -14;
    const gx = (x - minX) / step, gz = (z - minZ) / step;
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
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

  const isOnRunway = (x, z, margin = 0) =>
    Math.abs(x - RUNWAY.x) <= RUNWAY.width * 0.5 + margin && Math.abs(z - RUNWAY.z) <= RUNWAY.length * 0.5 + margin;

  const basePatches = [];
  const SEA_CUTOFF = -0.32, BEACH_BLEND_MAX = 10.2;
  const inSummitBox = (x, z) => x >= 28 && x < 420 && z >= 756 && z < 1148;

  function cellBounds(x, z) {
    const a = evaluateRawHeight(x, z), b = evaluateRawHeight(x + 28, z);
    const c = evaluateRawHeight(x + 28, z + 28), d = evaluateRawHeight(x, z + 28);
    return { a, b, c, d, min: Math.min(a, b, c, d), max: Math.max(a, b, c, d) };
  }

  function isFineCell(x, z) {
    if (x < minX || x >= maxX || z < minZ || z >= maxZ) return false;
    if (inSummitBox(x, z)) return true;
    const bd = cellBounds(x, z);
    return bd.max > SEA_CUTOFF && bd.min < BEACH_BLEND_MAX;
  }

  const makeBaseVert = (vx, vz, rawY) => ({
    x: vx, y: Math.max(0.08, rawY), z: vz,
    albedo: computeBaseAlbedo(rawY, vx, vz), normal: sampleNormal(vx, vz),
  });

  function emitCoastalTriangle(p0, p1, p2) {
    if (Math.max(p0.h, p1.h, p2.h) <= SEA_CUTOFF) return;
    const raw = [p0, p1, p2], clipped = [];
    for (let i = 0; i < 3; i++) {
      const curr = raw[i], prev = raw[(i + 2) % 3];
      const currIn = curr.h >= SEA_CUTOFF, prevIn = prev.h >= SEA_CUTOFF;
      if (currIn !== prevIn) {
        const t = (SEA_CUTOFF - prev.h) / (curr.h - prev.h);
        clipped.push({ x: lerp(prev.x, curr.x, t), z: lerp(prev.z, curr.z, t), h: SEA_CUTOFF });
      }
      if (currIn) clipped.push(curr);
    }
    if (clipped.length < 3) return;
    const sv = clipped.map((p) => makeBaseVert(p.x, p.z, p.h));
    for (let t = 1; t < sv.length - 1; t++) basePatches.push({ verts: [sv[0], sv[t], sv[t + 1]], tri: true });
  }

  const clampLand = (h) => Math.max(0.08, h);
  for (let z = minZ; z < maxZ; z += 28) {
    for (let x = minX; x < maxX; x += 28) {
      const bd = cellBounds(x, z);
      if (!isFineCell(x, z)) {
        if (bd.max <= SEA_CUTOFF) continue;
        const cx = x + 14, cz = z + 14, avgY = (bd.a + bd.b + bd.c + bd.d) * 0.25;
        basePatches.push({
          verts: [{ x, y: clampLand(bd.a), z }, { x: x + 28, y: clampLand(bd.b), z }, { x: x + 28, y: clampLand(bd.c), z: z + 28 }, { x, y: clampLand(bd.d), z: z + 28 }],
          albedo: computeBaseAlbedo(avgY, cx, cz), normal: sampleNormal(cx, cz),
        });
        continue;
      }

      const h = [
        [bd.a, evaluateRawHeight(x + 14, z), bd.b],
        [evaluateRawHeight(x, z + 14), evaluateRawHeight(x + 14, z + 14), evaluateRawHeight(x + 28, z + 14)],
        [bd.d, evaluateRawHeight(x + 14, z + 28), bd.c],
      ];
      if (!isFineCell(x, z - 28) && z > minZ && cellBounds(x, z - 28).max > SEA_CUTOFF) h[0][1] = (bd.a + bd.b) * 0.5;
      if (!isFineCell(x, z + 28) && z + 28 < maxZ && cellBounds(x, z + 28).max > SEA_CUTOFF) h[2][1] = (bd.d + bd.c) * 0.5;
      if (!isFineCell(x - 28, z) && x > minX && cellBounds(x - 28, z).max > SEA_CUTOFF) h[1][0] = (bd.a + bd.d) * 0.5;
      if (!isFineCell(x + 28, z) && x + 28 < maxX && cellBounds(x + 28, z).max > SEA_CUTOFF) h[1][2] = (bd.b + bd.c) * 0.5;

      for (let sz = 0; sz < 2; sz++) {
        for (let sx = 0; sx < 2; sx++) {
          const x0 = x + sx * 14, z0 = z + sz * 14;
          const h00 = h[sz][sx], h10 = h[sz][sx + 1], h11 = h[sz + 1][sx + 1], h01 = h[sz + 1][sx];
          const sMax = Math.max(h00, h10, h11, h01), sMin = Math.min(h00, h10, h11, h01);
          if (sMax <= SEA_CUTOFF) continue;

          if (sMin >= BEACH_BLEND_MAX) {
            const cx = x0 + 7, cz = z0 + 7, avgY = (h00 + h10 + h11 + h01) * 0.25;
            basePatches.push({
              verts: [{ x: x0, y: clampLand(h00), z: z0 }, { x: x0 + 14, y: clampLand(h10), z: z0 }, { x: x0 + 14, y: clampLand(h11), z: z0 + 14 }, { x: x0, y: clampLand(h01), z: z0 + 14 }],
              albedo: computeBaseAlbedo(avgY, cx, cz), normal: sampleNormal(cx, cz),
            });
          } else {
            const p00 = { x: x0, z: z0, h: h00 }, p10 = { x: x0 + 14, z: z0, h: h10 };
            const p11 = { x: x0 + 14, z: z0 + 14, h: h11 }, p01 = { x: x0, z: z0 + 14, h: h01 };
            if (Math.abs(h00 - h11) <= Math.abs(h10 - h01)) {
              emitCoastalTriangle(p00, p10, p11); emitCoastalTriangle(p00, p11, p01);
            } else {
              emitCoastalTriangle(p00, p10, p01); emitCoastalTriangle(p10, p11, p01);
            }
          }
        }
      }
    }
  }

  const patchCache = new Map();
  function getPatches(palette) {
    const key = (palette && palette.id) || 'afternoon';
    if (patchCache.has(key)) return patchCache.get(key);

    const sunDir = (palette && palette.sunDirection) || SUN_DIRECTION;
    const tl = (palette && palette.terrainLight) || { skyRgb: [0.92, 0.98, 1.08], sunRgb: [1.18, 1.04, 0.82], ambient: 0.44, sunStrength: 0.68 };

    const shaded = basePatches.map((bp) => {
      if (bp.tri) {
        const sv = bp.verts.map((v) => {
          const [r, g, b] = shadeBiome(v.albedo, v.normal, sunDir, tl);
          return { x: v.x, y: v.y, z: v.z, r, g, b };
        });
        const [a, b, c] = sv;
        const maxSpan = Math.max(Math.max(a.r, b.r, c.r) - Math.min(a.r, b.r, c.r), Math.max(a.g, b.g, c.g) - Math.min(a.g, b.g, c.g), Math.max(a.b, b.b, c.b) - Math.min(a.b, b.b, c.b));
        return { verts: sv, color: rgbString((a.r + b.r + c.r) / 3, (a.g + b.g + c.g) / 3, (a.b + b.b + c.b) / 3), shaded: maxSpan >= 6 };
      }
      const [r, g, b] = shadeBiome(bp.albedo, bp.normal, sunDir, tl);
      return { verts: bp.verts, color: rgbString(r, g, b), shaded: false };
    });

    patchCache.set(key, shaded);
    return shaded;
  }

  const lagoonContours = buildLagoonContours();
  const props = [];
  let seed = 4217;
  const nextRand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  for (const isl of ISLANDS) {
    const count = isl.id === 'coral-haven' ? 14 : 16;
    for (let i = 0; i < count; i++) {
      const ang = nextRand() * Math.PI * 2, dist = (0.32 + nextRand() * 0.56) * Math.min(isl.rx, isl.rz);
      const px = isl.x + Math.cos(ang) * dist, pz = isl.z + Math.sin(ang) * dist;
      if (isOnRunway(px, pz, 28)) continue;
      const py = sampleHeight(px, pz);
      if (py > 2.2 && py < 46) props.push({ type: 'palm', x: px, y: py, z: pz, height: 9 + nextRand() * 5.5, lean: (nextRand() - 0.5) * 2.4 });
    }
    if (isl.dropZone) {
      for (let c = 0; c < 2; c++) {
        const ox = isl.dropZone.x + (c === 0 ? -24 : 22), oz = isl.dropZone.z + (c === 0 ? 16 : -18);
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
    const angle = (i / 32) * Math.PI * 2 + (nextRand() - 0.5) * 0.2, radius = 520 + nextRand() * 1650;
    const puffCount = 4 + Math.floor(nextRand() * 3), puffs = [];
    for (let p = 0; p < puffCount; p++) {
      puffs.push({
        ox: (p - (puffCount - 1) * 0.5) * (24 + nextRand() * 10),
        oy: (p === 1 || p === 2 ? 9 : 0) + nextRand() * 7,
        oz: (nextRand() - 0.5) * 22,
        r: 22 + (1 - Math.abs(p - puffCount * 0.5) / puffCount) * 18 + nextRand() * 8,
      });
    }
    clouds.push({ x: Math.sin(angle) * radius, y: 245 + nextRand() * 145, z: 180 + Math.cos(angle) * radius, puffs, drift: 2.2 + nextRand() * 2.5 });
  }

  const mountains = [];
  for (let i = 0; i <= 72; i++) {
    const theta = (i / 72) * Math.PI * 2;
    const ridgeWave = Math.pow(0.5 + 0.5 * Math.cos(theta - 0.35), 1.4) * 240 + Math.abs(Math.sin(theta * 5.0 + 0.7)) * 115 + Math.abs(Math.cos(theta * 11.0 - 1.3)) * 52 + 45;
    mountains.push({ x: Math.sin(theta) * 3900, y: ridgeWave, z: Math.cos(theta) * 3900 });
  }

  return { sampleHeight, sampleNormal, isOnRunway, patches: getPatches(null), getPatches, lagoonContours, props, clouds, mountains };
}
