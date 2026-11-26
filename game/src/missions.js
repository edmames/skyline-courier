// Mission definitions, per-sortie lighting palettes, progression, landing grading, and scoring.

import { ISLANDS, RUNWAY } from './terrain.js';

const normDir = (x, y, z) => {
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
};

export const LIGHT_PALETTES = {
  morning: {
    id: 'morning', name: 'MORNING',
    skyGradient: [[0, '#0b4c92'], [0.42, '#2989e0'], [0.77, '#7ccaf8'], [1, '#dff6ff']],
    sunDirection: normDir(0.46, 0.5, 0.734),
    sunDiscColor: '#ffffff',
    sunHaloStops: ['rgba(255,255,246,0.92)', 'rgba(202,240,255,0.52)', 'rgba(116,204,255,0.18)', 'rgba(116,204,255,0)'],
    flareColors: ['rgba(210,245,255,0.13)', 'rgba(140,235,245,0.09)', 'rgba(255,244,196,0.10)'],
    fogTint: { horizon: 'rgba(224,248,255,0.54)', rgb: [188, 228, 248], mountainFill: 'rgba(64,116,166,0.50)', mountainRim: 'rgba(216,244,255,0.44)' },
    waterTint: {
      stops: [[0, '#48dfea'], [0.2, '#16b0d0'], [0.58, '#0d7ba6'], [1, '#084b74']],
      waveRgb: [198, 250, 255], glitterRgb: [250, 255, 255],
      lagoons: ['rgba(32,202,218,0.58)', 'rgba(88,236,236,0.70)', 'rgba(232,253,255,0.82)'],
    },
    terrainLight: { skyRgb: [0.95, 1.04, 1.14], sunRgb: [1.14, 1.12, 1.05], ambient: 0.48, sunStrength: 0.68 },
    cloudTint: { top: 'rgba(255,255,255,0.93)', base: 'rgba(174,208,236,0.60)' },
    streakRgb: [236, 252, 255], shadowRgb: [10, 34, 52],
    planeLight: { ambient: 0.64, sunBoost: 0.5, warmTint: 0.1, cabinEmissive: 0.26, navScale: 1.0 },
    nightGlow: 0,
  },
  afternoon: {
    id: 'afternoon', name: 'AFTERNOON',
    skyGradient: [[0, '#1b558c'], [0.45, '#478cb5'], [0.78, '#e8a872'], [1, '#fbe0a2']],
    sunDirection: normDir(0.32, 0.34, 0.884),
    sunDiscColor: '#fff9e2',
    sunHaloStops: ['rgba(255,250,224,0.92)', 'rgba(255,222,148,0.58)', 'rgba(252,176,98,0.22)', 'rgba(252,176,98,0)'],
    flareColors: ['rgba(255,214,130,0.13)', 'rgba(130,232,225,0.09)', 'rgba(255,168,112,0.12)'],
    fogTint: { horizon: 'rgba(255,236,190,0.52)', rgb: [232, 198, 162], mountainFill: 'rgba(84,96,128,0.58)', mountainRim: 'rgba(248,208,158,0.36)' },
    waterTint: {
      stops: [[0, '#5ac4be'], [0.18, '#1b959d'], [0.55, '#117282'], [1, '#0b4b5d']],
      waveRgb: [154, 240, 242], glitterRgb: [255, 244, 186],
      lagoons: ['rgba(34,178,182,0.55)', 'rgba(72,214,204,0.68)', 'rgba(224,248,242,0.78)'],
    },
    terrainLight: { skyRgb: [0.92, 0.98, 1.08], sunRgb: [1.18, 1.04, 0.82], ambient: 0.44, sunStrength: 0.68 },
    cloudTint: { top: 'rgba(255,248,232,0.80)', base: 'rgba(208,198,214,0.56)' },
    streakRgb: [255, 246, 220], shadowRgb: [8, 22, 30],
    planeLight: { ambient: 0.56, sunBoost: 0.5, warmTint: 0.45, cabinEmissive: 0.45, navScale: 1.08 },
    nightGlow: 0.12,
  },
  dusk: {
    id: 'dusk', name: 'DUSK',
    skyGradient: [[0, '#060c1d'], [0.34, '#111e3d'], [0.64, '#302854'], [0.85, '#823e52'], [1, '#db7449']],
    sunDirection: normDir(-0.24, 0.078, 0.967),
    sunDiscColor: '#ffb36b',
    sunHaloStops: ['rgba(255,184,116,0.76)', 'rgba(232,102,78,0.40)', 'rgba(132,56,94,0.16)', 'rgba(80,34,76,0)'],
    flareColors: ['rgba(255,156,104,0.11)', 'rgba(146,118,212,0.08)', 'rgba(255,124,96,0.10)'],
    fogTint: { horizon: 'rgba(218,108,86,0.38)', rgb: [56, 50, 84], mountainFill: 'rgba(15,20,40,0.88)', mountainRim: 'rgba(232,120,88,0.40)' },
    waterTint: {
      stops: [[0, '#2c3d60'], [0.22, '#172948'], [0.58, '#0c1a33'], [1, '#060f20']],
      waveRgb: [96, 140, 190], glitterRgb: [255, 158, 102],
      lagoons: ['rgba(20,66,94,0.48)', 'rgba(34,94,118,0.50)', 'rgba(96,142,166,0.42)'],
    },
    terrainLight: { skyRgb: [0.5, 0.58, 0.86], sunRgb: [1.14, 0.66, 0.44], ambient: 0.34, sunStrength: 0.52 },
    cloudTint: { top: 'rgba(198,116,120,0.68)', base: 'rgba(38,38,68,0.74)' },
    streakRgb: [198, 224, 255], shadowRgb: [3, 7, 16],
    planeLight: { ambient: 0.42, sunBoost: 0.48, warmTint: 0.56, cabinEmissive: 0.82, navScale: 1.32 },
    nightGlow: 1.0,
  },
};

export const MISSIONS = [
  {
    id: 0, code: 'RING RUN', title: 'Ring Run', palette: LIGHT_PALETTES.morning,
    wind: { vx: 0, vz: -1.54, speedKts: 3, fromDeg: 360, crosswindKts: 0 },
    summary: 'Fly through 8 glowing rings in order across the islands, then land on RWY 36.',
    spawn: { x: -24, y: 102, z: -365, yaw: 0.24, pitch: 0.02, roll: 0.22, speed: 50, throttle: 0.68, onGround: false, fuel: 100 },
  },
  {
    id: 1, code: 'MAIL DROP', title: 'Mail Drop', palette: LIGHT_PALETTES.afternoon,
    wind: { vx: 0, vz: -2.06, speedKts: 4, fromDeg: 360, crosswindKts: 0 },
    summary: 'Parachute mail sacks (Space) onto 5 island drop zones, then return to RWY 36.',
    spawn: { x: 18, y: 96, z: -300, yaw: 0.36, pitch: 0.01, roll: 0.16, speed: 47, throttle: 0.64, onGround: false, fuel: 100 },
  },
  {
    id: 2, code: 'PRECISION LANDING', title: 'Precision Landing', palette: LIGHT_PALETTES.dusk,
    wind: { vx: 6.69, vz: -0.58, speedKts: 13, fromDeg: 275, crosswindKts: 13 },
    summary: 'Take off from RWY 36, fly the 4-gate lagoon circuit, and grease your touchdown.',
    spawn: { x: RUNWAY.x, y: RUNWAY.y + 1.9, z: RUNWAY.z - RUNWAY.length * 0.42, yaw: 0, pitch: 0.02, roll: 0, speed: 0, throttle: 0, onGround: true, fuel: 86 },
  },
];

const LANDING_POINTS = { SMOOTH: 450, FIRM: 300, ROUGH: 120, CRASH: 0 };

export function computeLandingStars(grade, completed) {
  if (!completed || grade === 'CRASH') return 0;
  return grade === 'SMOOTH' ? 3 : grade === 'FIRM' ? 2 : 1;
}

function buildRingRunCourse() {
  const wps = [
    { x: 64, y: 96, z: -90, label: 'Emerald Approach' },
    { x: 118, y: 92, z: 185, label: 'Emerald Crest' },
    { x: -155, y: 84, z: 365, label: 'Twin Palms Saddle' },
    { x: -48, y: 112, z: 655, label: 'Kaimana Shelf' },
    { x: 345, y: 130, z: 755, label: 'Volcano Flank' },
    { x: 590, y: 104, z: 455, label: 'Jade Ridge Bay' },
    { x: 435, y: 78, z: -185, label: 'Pelican Shoals' },
    { x: 0, y: 52, z: -985, label: 'Runway 36 Final' },
  ];
  return wps.map((wp, idx) => {
    const next = idx < wps.length - 1 ? wps[idx + 1] : { x: RUNWAY.x, z: RUNWAY.z };
    return { index: idx, x: wp.x, y: wp.y, z: wp.z, yaw: Math.atan2(next.x - wp.x, next.z - wp.z), radius: 23, label: wp.label, cleared: false };
  });
}

function buildPatternCircuit() {
  return [
    { x: 0, y: 56, z: -250, yaw: 0, radius: 29, label: 'Departure Climb' },
    { x: -305, y: 86, z: -195, yaw: -2.2, radius: 31, label: 'Downwind West' },
    { x: -245, y: 74, z: -945, yaw: 2.35, radius: 31, label: 'Base Turn' },
    { x: 0, y: 45, z: -1040, yaw: 0, radius: 27, label: 'RWY 36 Final Gate' },
  ].map((g, index) => ({ ...g, index, cleared: false }));
}

const FRAGILE_ZONE_INDICES = new Set([0, 2, 4]);
const FRAGILE_MAX_KTS = 88;
const FRAGILE_MAX_FALL = 72;

function buildDropZones() {
  return ISLANDS.filter((isl) => Boolean(isl.dropZone)).map((isl, index) => ({
    index, parcelNum: index + 1, islandName: isl.name, label: isl.dropZone.label,
    fragile: FRAGILE_ZONE_INDICES.has(index),
    x: isl.dropZone.x, z: isl.dropZone.z, radius: 38, bullseyeRadius: 16, delivered: false,
  }));
}

export function pushScorePopup(mission, text, tone = 'good') {
  mission.popups.push({ text, tone, age: 0, duration: 2.3 });
  if (mission.popups.length > 4) mission.popups.shift();
}

export function createMissionState(missionIndex, world) {
  const meta = MISSIONS[missionIndex] || MISSIONS[0];
  const state = {
    id: meta.id, code: meta.code, title: meta.title, palette: meta.palette, summary: meta.summary,
    wind: { ...meta.wind },
    spawn: { ...meta.spawn },
    rings: meta.id === 0 ? buildRingRunCourse() : meta.id === 2 ? buildPatternCircuit() : [],
    activeRingIndex: 0, ringsCleared: 0,
    elapsedTime: 0, lastRingClearTime: null, timeBonusTotal: 0,
    dropZones: meta.id === 1 ? buildDropZones() : [],
    zonesDelivered: 0, parcelsRemaining: meta.id === 1 ? 8 : 0, maxParcels: 8, fragileBonusTotal: 0,
    parcels: [], effects: [], popups: [],
    awaitingLanding: false, tookOff: meta.id !== 2,
    objectiveScore: 0, landingGrade: null, landingStats: null, landingScore: 0, crosswindBonus: 0, stars: 0, fuelBonus: 0, hullBonus: 0, score: 0,
    objectiveText: '', detailText: '', bannerText: '', bannerTone: 'info', bannerTimer: 0,
    arrowTarget: null, sightPoint: null, completed: false, failed: false, endReason: '',
  };
  refreshMissionGuidance(state, meta.spawn, world);
  return state;
}

export function spawnSurfaceEffect(mission, kind, x, y, z, scale = 1) {
  mission.effects.push({ kind, x, y, z, radius: (kind === 'splash' ? 4.5 : 3.2) * scale, age: 0, duration: kind === 'splash' ? 1.05 : 0.78 });
  if (mission.effects.length > 40) mission.effects.shift();
}

export function showMissionBanner(mission, text, tone = 'info', duration = 2.6) {
  mission.bannerText = text;
  mission.bannerTone = tone;
  mission.bannerTimer = duration;
}

function predictParcelImpact(plane, world) {
  let px = plane.x, py = plane.y - 1.6, pz = plane.z;
  let vx = plane.vx * 0.78, vy = Math.min(0, plane.vy * 0.4) - 2.6, vz = plane.vz * 0.78;
  const stepDt = 0.08;
  for (let i = 0; i < 140; i++) {
    const drag = Math.exp(-1.12 * stepDt);
    vx *= drag; vz *= drag;
    vy += (-10.6 - vy) * (1 - Math.exp(-2.6 * stepDt));
    px += vx * stepDt; py += vy * stepDt; pz += vz * stepDt;
    const surfY = Math.max(0, world.sampleHeight(px, pz));
    if (py <= surfY) return { x: px, y: surfY + 0.2, z: pz };
  }
  return { x: px, y: Math.max(0, world.sampleHeight(px, pz)) + 0.2, z: pz };
}

export function dropMailParcel(mission, plane, audio) {
  if (mission.id !== 1) return false;
  if (plane.onGround) {
    showMissionBanner(mission, 'Climb over an island drop zone first!', 'warn', 1.8);
    return false;
  }
  if (mission.parcelsRemaining <= 0) {
    showMissionBanner(mission, 'Out of mail sacks! Touch down on RWY 36 to restock.', 'warn', 2.6);
    return false;
  }

  const aimX = mission.sightPoint ? mission.sightPoint.x : plane.x;
  const aimZ = mission.sightPoint ? mission.sightPoint.z : plane.z;
  let targetZone = null, bestDist = Infinity;
  for (const z of mission.dropZones) {
    if (z.delivered) continue;
    const d = Math.hypot(aimX - z.x, aimZ - z.z);
    if (d < bestDist) { bestDist = d; targetZone = z; }
  }

  const fragile = Boolean(targetZone && targetZone.fragile);
  const parcelNum = targetZone ? targetZone.parcelNum : 1;
  const dropSpeedKts = plane.speed * 1.94384;
  const estFall = mission.sightPoint ? Math.max(0, plane.y - mission.sightPoint.y) : 42;

  mission.parcelsRemaining -= 1;
  mission.parcels.push({
    x: plane.x, y: plane.y - 1.6, z: plane.z,
    vx: plane.vx * 0.78, vy: Math.min(0, plane.vy * 0.4) - 2.6, vz: plane.vz * 0.78,
    seed: Math.random() * 6.28,
    fragile, parcelNum, dropY: plane.y, dropSpeedKts,
  });

  if (fragile) {
    const rough = dropSpeedKts > FRAGILE_MAX_KTS || estFall > FRAGILE_MAX_FALL;
    showMissionBanner(
      mission,
      rough
        ? `⚠ FRAGILE #${parcelNum} DROPPED ${dropSpeedKts > FRAGILE_MAX_KTS ? 'TOO FAST' : 'TOO HIGH'} (${Math.round(dropSpeedKts)} KT • ${Math.round(estFall * 3.281)}ft)!`
        : `FRAGILE #${parcelNum} AWAY — Gentle release (${Math.round(dropSpeedKts)} KT)!`,
      rough ? 'warn' : 'info',
      1.9
    );
  } else {
    showMissionBanner(mission, 'PARCEL AWAY — PARACHUTE DEPLOYED!', 'info', 1.7);
  }
  if (audio) audio.playParcelDrop();
  return true;
}

export function recordRunwayTouchdown(mission, plane, touchdown, audio) {
  const { grade, sinkRate, speedKts, centerlineOffset = Math.abs(plane.x - RUNWAY.x) } = touchdown;
  const stats = { ...touchdown, centerlineOffset };
  if (audio) audio.playTouchdown(grade);

  if (grade === 'CRASH') {
    mission.landingGrade = 'CRASH';
    mission.landingStats = stats;
    return;
  }
  if (mission.id === 1 && mission.parcelsRemaining < mission.maxParcels) mission.parcelsRemaining = mission.maxParcels;

  mission.landingStats = stats;
  if (mission.awaitingLanding) {
    mission.landingGrade = grade;
    showMissionBanner(mission, `TOUCHDOWN: ${grade} (${Math.round(speedKts)} KT • ${sinkRate.toFixed(1)} m/s • ${centerlineOffset.toFixed(1)}m CL) — Brake!`, grade === 'SMOOTH' ? 'good' : 'info', 3.5);
  } else if (plane.airborneTime > 2.5) {
    showMissionBanner(mission, `${grade} TOUCHDOWN — Refueling on RWY 36!`, 'info', 2.4);
  }
}

export function updateMission(mission, plane, world, audio, dt) {
  mission.elapsedTime += dt;
  if (mission.bannerTimer > 0) mission.bannerTimer = Math.max(0, mission.bannerTimer - dt);

  for (let i = mission.popups.length - 1; i >= 0; i--) {
    mission.popups[i].age += dt;
    if (mission.popups[i].age >= mission.popups[i].duration) mission.popups.splice(i, 1);
  }

  for (let i = mission.effects.length - 1; i >= 0; i--) {
    const fx = mission.effects[i];
    fx.age += dt;
    if (fx.kind === 'dust') fx.y += 1.4 * dt;
    if (fx.age >= fx.duration) mission.effects.splice(i, 1);
  }

  if (plane.crashed && !mission.failed && !mission.completed) {
    mission.failed = true;
    mission.stars = 0;
    mission.landingGrade = mission.landingGrade || 'CRASH';
    if (!mission.landingStats) {
      mission.landingStats = {
        grade: 'CRASH', sinkRate: Math.max(0, -plane.vy), speedKts: plane.speed * 1.94384,
        driftKts: Math.abs(plane.vx) * 1.94384,
        centerlineOffset: world.isOnRunway(plane.x, plane.z, 8) ? Math.abs(plane.x - RUNWAY.x) : null,
      };
    }
    mission.endReason = plane.crashReason || 'Hull integrity lost.';
    mission.score = mission.objectiveScore;
    showMissionBanner(mission, `CRASHED — ${mission.endReason}`, 'danger', 5.0);
    return;
  }

  if (!plane.onGround && !mission.tookOff && plane.y > RUNWAY.y + 5.5) {
    mission.tookOff = true;
    if (mission.id === 2) showMissionBanner(mission, 'Airborne! Watch 13 KT West crosswind around the 4-gate circuit.', 'info', 2.8);
  }

  if (mission.rings.length > 0 && mission.activeRingIndex < mission.rings.length) {
    const ring = mission.rings[mission.activeRingIndex];
    const dist = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (dist <= ring.radius + 4.5) {
      const prevRing = ring.index > 0 ? mission.rings[ring.index - 1] : null;
      let timeBonus = 0, splitSec = 0;
      if (mission.id === 0 && prevRing && mission.lastRingClearTime !== null) {
        splitSec = Math.max(0.4, mission.elapsedTime - mission.lastRingClearTime);
        const legDist = Math.hypot(ring.x - prevRing.x, ring.y - prevRing.y, ring.z - prevRing.z);
        const parSec = legDist / 40 + 2.8;
        if (splitSec < parSec) {
          timeBonus = Math.min(80, Math.max(15, Math.round(((parSec - splitSec) * 12) / 5) * 5));
        }
      }
      mission.lastRingClearTime = mission.elapsedTime;

      ring.cleared = true;
      mission.activeRingIndex += 1;
      mission.ringsCleared += 1;

      const centerBonus = dist < 10 ? 50 : 0;
      const pts = (mission.id === 0 ? 150 : 100) + centerBonus + timeBonus;
      mission.timeBonusTotal += timeBonus;
      mission.objectiveScore += pts;
      mission.score = mission.objectiveScore;
      if (audio) audio.playRingChime(mission.ringsCleared, mission.rings.length);

      const bonusTag = timeBonus > 0 ? ` • +${timeBonus} TIME BONUS (${splitSec.toFixed(1)}s)` : centerBonus ? ' • +50 CENTER' : '';
      pushScorePopup(mission, `+${pts}${bonusTag}`, 'good');

      if (mission.activeRingIndex >= mission.rings.length) {
        mission.awaitingLanding = true;
        showMissionBanner(
          mission,
          mission.id === 0
            ? `ALL 8 RINGS CLEARED! +${pts}${timeBonus ? ` (+${timeBonus} Time Bonus)` : ''} — Land on RWY 36!`
            : 'FINAL APPROACH! Crab left into 13 KT crosswind & grease RWY 36!',
          'good',
          3.8
        );
      } else {
        showMissionBanner(
          mission,
          `${mission.id === 0 ? 'RING' : 'GATE'} ${mission.ringsCleared}/${mission.rings.length} +${pts}${timeBonus ? ` (+${timeBonus} TIME BONUS ${splitSec.toFixed(1)}s!)` : ''}${centerBonus ? ' (CENTER!)' : ''}`,
          'good',
          2.2
        );
      }
    }
  }

  if (mission.id === 1) {
    mission.sightPoint = plane.onGround ? null : predictParcelImpact(plane, world);
    for (let i = mission.parcels.length - 1; i >= 0; i--) {
      const p = mission.parcels[i];
      const drag = Math.exp(-1.12 * dt);
      p.vx *= drag; p.vz *= drag;
      p.vy += (-10.6 - p.vy) * (1 - Math.exp(-2.6 * dt));
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const rawY = world.sampleHeight(p.x, p.z);
      if (p.y <= Math.max(0, rawY)) {
        mission.parcels.splice(i, 1);
        evaluateParcelLanding(mission, p, rawY, audio);
      }
    }
  } else {
    mission.sightPoint = null;
  }

  if (mission.awaitingLanding && plane.onGround && plane.onRunway && !plane.crashed && (plane.speed < 22 || plane.groundRollTime > 1.25)) {
    const grade = mission.landingGrade || 'FIRM';
    mission.landingGrade = grade;
    if (!mission.landingStats) {
      mission.landingStats = {
        grade, sinkRate: 1.1, speedKts: Math.max(58, plane.speed * 1.94384),
        driftKts: Math.abs(plane.vx) * 1.94384, centerlineOffset: Math.abs(plane.x - RUNWAY.x),
      };
    }
    const xw = mission.wind ? mission.wind.crosswindKts : 0;
    const drift = mission.landingStats.driftKts ?? 0;
    mission.crosswindBonus = xw > 0 ? (grade === 'SMOOTH' ? Math.max(95, Math.round(155 - drift * 8)) : grade === 'FIRM' ? 95 : 45) : 0;
    mission.landingScore = LANDING_POINTS[grade] ?? 250;
    mission.fuelBonus = Math.round(plane.fuel * 3);
    mission.hullBonus = Math.round(plane.hull * 1.5);
    mission.score = mission.objectiveScore + mission.landingScore + mission.crosswindBonus + mission.fuelBonus + mission.hullBonus;
    mission.stars = computeLandingStars(grade, true);
    mission.completed = true;
    mission.endReason = `${grade} landing on Coral Haven RWY 36!`;
    showMissionBanner(mission, `SORTIE COMPLETE! ${grade} LANDING`, 'good', 5.0);
  }

  refreshMissionGuidance(mission, plane, world);
}

function evaluateParcelLanding(mission, parcel, rawY, audio) {
  const px = parcel.x, pz = parcel.z;
  const fallHeight = Math.max(0, (parcel.dropY ?? rawY + 40) - Math.max(0, rawY));
  const tooFast = (parcel.dropSpeedKts ?? 72) > FRAGILE_MAX_KTS;
  const tooHigh = fallHeight > FRAGILE_MAX_FALL;

  if (rawY <= 0.05) {
    spawnSurfaceEffect(mission, 'splash', px, 0.15, pz, 1.35);
    if (audio) audio.playParcelLand({ inWater: true });
    if (parcel.fragile) {
      mission.objectiveScore = Math.max(0, mission.objectiveScore - 60);
      mission.fragileBonusTotal -= 60;
      mission.score = mission.objectiveScore;
      pushScorePopup(mission, '-60 FRAGILE LOST IN SEA', 'danger');
      showMissionBanner(mission, 'SPLASH! Fragile parcel lost in the sea (-60 pts).', 'danger', 2.4);
    } else {
      showMissionBanner(mission, 'SPLASH! Parcel landed in the sea.', 'warn', 2.2);
    }
    return;
  }

  spawnSurfaceEffect(mission, 'dust', px, rawY + 0.3, pz, 1.0);
  let bestZone = null, bestDist = Infinity;
  for (const zone of mission.dropZones) {
    if (zone.delivered) continue;
    const d = Math.hypot(px - zone.x, pz - zone.z);
    if (d < bestDist) { bestDist = d; bestZone = zone; }
  }

  if (bestZone && bestDist <= bestZone.radius) {
    bestZone.delivered = true;
    mission.zonesDelivered += 1;
    const bullseye = bestDist <= bestZone.bullseyeRadius;
    const isFragile = Boolean(bestZone.fragile || parcel.fragile);

    if (isFragile && (tooFast || tooHigh)) {
      const reason = tooFast && tooHigh ? 'TOO FAST & HIGH' : tooFast ? `${Math.round(parcel.dropSpeedKts)} KT TOO FAST` : `${Math.round(fallHeight * 3.281)}FT TOO HIGH`;
      mission.objectiveScore = Math.max(0, mission.objectiveScore - 60);
      mission.fragileBonusTotal -= 60;
      mission.score = mission.objectiveScore;
      pushScorePopup(mission, `-60 FRAGILE CRACKED (${reason})`, 'danger');
      if (audio) audio.playImpact(0.32);
      if (mission.zonesDelivered >= mission.dropZones.length) {
        mission.awaitingLanding = true;
        showMissionBanner(mission, `ALL 5 ISLANDS SERVED (Fragile #${bestZone.parcelNum} cracked -60)! Land on RWY 36!`, 'warn', 3.8);
      } else {
        showMissionBanner(mission, `FRAGILE #${bestZone.parcelNum} CRACKED (${reason}) — -60 PTS!`, 'danger', 2.7);
      }
      return;
    }

    const fragileBonus = isFragile ? 100 : 0;
    const pts = (bullseye ? 250 : 175) + fragileBonus;
    mission.fragileBonusTotal += fragileBonus;
    mission.objectiveScore += pts;
    mission.score = mission.objectiveScore;
    pushScorePopup(mission, `+${pts}${isFragile ? ' (+100 FRAGILE GENTLE!)' : bullseye ? ' BULLSEYE!' : ''}`, 'good');
    if (audio) audio.playParcelLand({ hitZone: true, bullseye: bullseye || isFragile });

    if (mission.zonesDelivered >= mission.dropZones.length) {
      mission.awaitingLanding = true;
      showMissionBanner(mission, 'ALL 5 ISLANDS SERVED! Return & land on RWY 36!', 'good', 3.8);
    } else if (isFragile) {
      showMissionBanner(mission, `FRAGILE INTACT: ${bestZone.label} +${pts} (+100 Gentle Bonus)!`, 'good', 2.6);
    } else {
      showMissionBanner(mission, `${bullseye ? 'BULLSEYE' : 'DELIVERED'}: ${bestZone.label} (+${pts})!`, 'good', 2.5);
    }
  } else {
    if (parcel.fragile && (tooFast || tooHigh)) {
      mission.objectiveScore = Math.max(0, mission.objectiveScore - 60);
      mission.fragileBonusTotal -= 60;
      mission.score = mission.objectiveScore;
      pushScorePopup(mission, '-60 FRAGILE SMASHED', 'danger');
      if (audio) audio.playImpact(0.32);
      showMissionBanner(mission, 'Fragile parcel smashed off-zone (-60 pts)! Drop ≤88 KT & low.', 'danger', 2.4);
    } else {
      if (audio) audio.playParcelLand({ hitZone: false, inWater: false });
      showMissionBanner(mission, `Parcel landed on beach/hill (${Number.isFinite(bestDist) ? `${Math.round(bestDist)}m from zone` : 'off target'}).`, 'warn', 2.2);
    }
  }
}

function refreshMissionGuidance(mission, plane, world) {
  if (mission.completed) {
    mission.arrowTarget = null;
    mission.objectiveText = `Sortie Complete — ${mission.landingGrade || 'SMOOTH'} Landing`;
    mission.detailText = 'Flight log verified on Coral Haven Runway 36';
    return;
  }
  if (mission.awaitingLanding) {
    const xw = mission.wind ? mission.wind.crosswindKts : 0;
    mission.arrowTarget = { x: RUNWAY.x, y: RUNWAY.y + 12, z: RUNWAY.z - RUNWAY.length * 0.34, label: 'RWY 36' };
    mission.objectiveText = xw > 0 ? `Land Runway 36 (${xw} KT W Crosswind)` : 'Land Gently on Runway 36';
    mission.detailText = xw > 0
      ? `Crab left into ${mission.wind.fromDeg}°/${xw} KT wind • Hold 58–82 KT & sink < 2.2 m/s`
      : 'Hold 58-82 KT & sink < 2.2 m/s (2 white / 2 red PAPI)';
    return;
  }

  if (mission.id === 0) {
    const ring = mission.rings[mission.activeRingIndex];
    if (ring) {
      mission.arrowTarget = { x: ring.x, y: ring.y, z: ring.z, label: `RING ${ring.index + 1}/8` };
      mission.objectiveText = `Ring ${ring.index + 1}/8: ${ring.label}`;
      mission.detailText = `Cleared: ${mission.ringsCleared}/8 • Fast split pays Time Bonus • RWY 36 refuels`;
    }
  } else if (mission.id === 1) {
    let nearest = null, nearestDist = Infinity;
    for (const z of mission.dropZones) {
      if (z.delivered) continue;
      const d = Math.hypot((plane.x ?? 0) - z.x, (plane.z ?? 0) - z.z);
      if (d < nearestDist) { nearestDist = d; nearest = z; }
    }
    if (nearest) {
      const fragileLeft = mission.dropZones.filter((z) => !z.delivered && z.fragile).map((z) => `#${z.parcelNum}`).join(',');
      mission.arrowTarget = {
        x: nearest.x, y: Math.max(2, world.sampleHeight(nearest.x, nearest.z)) + 10, z: nearest.z,
        label: `${nearest.fragile ? 'FRAGILE • ' : ''}${nearest.label.toUpperCase()}`,
      };
      mission.objectiveText = nearest.fragile
        ? `Drop FRAGILE #${nearest.parcelNum}: ${nearest.label} (${mission.zonesDelivered}/5)`
        : `Drop Parcel #${nearest.parcelNum}: ${nearest.label} (${fragileLeft ? `Fragile ${fragileLeft}` : `${mission.zonesDelivered}/5`})`;
      mission.detailText = nearest.fragile
        ? `Fragile (${fragileLeft}): ≤88 KT & <235ft drop (+100, rough -60) • Sacks ${mission.parcelsRemaining}/8`
        : `Standard sack (Fragile: ${fragileLeft || 'done'}) • Sacks ${mission.parcelsRemaining}/8 • Space on pipper`;
    }
  } else if (mission.id === 2) {
    if (!mission.tookOff) {
      mission.arrowTarget = { x: 0, y: 42, z: -320, label: 'TAKEOFF RWY 36' };
      mission.objectiveText = 'Take Off Runway 36 (W + ↑)';
      mission.detailText = 'Rotate above 55 KT • Steady 13 KT crosswind from 275°';
    } else {
      const gate = mission.rings[mission.activeRingIndex];
      if (gate) {
        mission.arrowTarget = { x: gate.x, y: gate.y, z: gate.z, label: `GATE ${gate.index + 1}/4` };
        mission.objectiveText = `Gate ${gate.index + 1}/4: ${gate.label}`;
        mission.detailText = 'Dusk circuit • 13 KT West crosswind waiting on RWY 36 final';
      }
    }
  }
}
