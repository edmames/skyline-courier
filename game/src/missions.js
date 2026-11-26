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
    planeLight: { ambient: 0.42, sunBoost: 0.48, warmTint: 0.56, cabinEmissive: 0.82, navScale: 1.82 },
    nightGlow: 1.0,
  },
};

export const MISSIONS = [
  {
    id: 0, code: 'RING RUN', title: 'Ring Run', palette: LIGHT_PALETTES.morning,
    summary: 'Fly through 8 glowing rings in order across the islands, then land on RWY 36.',
    spawn: { x: -24, y: 102, z: -365, yaw: 0.24, pitch: 0.02, roll: 0.22, speed: 50, throttle: 0.68, onGround: false, fuel: 100 },
  },
  {
    id: 1, code: 'MAIL DROP', title: 'Mail Drop', palette: LIGHT_PALETTES.afternoon,
    summary: 'Parachute mail sacks (Space) onto 5 island drop zones, then return to RWY 36.',
    spawn: { x: 18, y: 96, z: -300, yaw: 0.36, pitch: 0.01, roll: 0.16, speed: 47, throttle: 0.64, onGround: false, fuel: 100 },
  },
  {
    id: 2, code: 'PRECISION LANDING', title: 'Precision Landing', palette: LIGHT_PALETTES.dusk,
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

function buildDropZones() {
  return ISLANDS.filter((isl) => Boolean(isl.dropZone)).map((isl, index) => ({
    index, islandName: isl.name, label: isl.dropZone.label,
    x: isl.dropZone.x, z: isl.dropZone.z, radius: 38, bullseyeRadius: 16, delivered: false,
  }));
}

export function createMissionState(missionIndex, world) {
  const meta = MISSIONS[missionIndex] || MISSIONS[0];
  const state = {
    id: meta.id, code: meta.code, title: meta.title, palette: meta.palette, summary: meta.summary,
    spawn: { ...meta.spawn },
    rings: meta.id === 0 ? buildRingRunCourse() : meta.id === 2 ? buildPatternCircuit() : [],
    activeRingIndex: 0, ringsCleared: 0,
    dropZones: meta.id === 1 ? buildDropZones() : [],
    zonesDelivered: 0, parcelsRemaining: meta.id === 1 ? 8 : 0, maxParcels: 8,
    parcels: [], effects: [],
    awaitingLanding: false, tookOff: meta.id !== 2,
    objectiveScore: 0, landingGrade: null, landingStats: null, landingScore: 0, stars: 0, fuelBonus: 0, hullBonus: 0, score: 0,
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
  mission.parcelsRemaining -= 1;
  mission.parcels.push({
    x: plane.x, y: plane.y - 1.6, z: plane.z,
    vx: plane.vx * 0.78, vy: Math.min(0, plane.vy * 0.4) - 2.6, vz: plane.vz * 0.78,
    seed: Math.random() * 6.28,
  });
  showMissionBanner(mission, 'PARCEL AWAY — PARACHUTE DEPLOYED!', 'info', 1.7);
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
  if (mission.bannerTimer > 0) mission.bannerTimer = Math.max(0, mission.bannerTimer - dt);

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
    if (mission.id === 2) showMissionBanner(mission, 'Airborne! Follow the 4 circuit gates around the lagoon.', 'info', 2.8);
  }

  if (mission.rings.length > 0 && mission.activeRingIndex < mission.rings.length) {
    const ring = mission.rings[mission.activeRingIndex];
    const dist = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (dist <= ring.radius + 4.5) {
      ring.cleared = true;
      mission.activeRingIndex += 1;
      mission.ringsCleared += 1;

      const centerBonus = dist < 10 ? 50 : 0;
      const pts = (mission.id === 0 ? 150 : 100) + centerBonus;
      mission.objectiveScore += pts;
      mission.score = mission.objectiveScore;
      if (audio) audio.playRingChime(mission.ringsCleared, mission.rings.length);

      if (mission.activeRingIndex >= mission.rings.length) {
        mission.awaitingLanding = true;
        showMissionBanner(mission, mission.id === 0 ? 'ALL 8 RINGS CLEARED! Land on RWY 36 for Landing & Fuel Bonus!' : 'FINAL APPROACH STABILIZED! Touch down gently on RWY 36!', 'good', 3.8);
      } else {
        showMissionBanner(mission, `${mission.id === 0 ? 'RING' : 'GATE'} ${mission.ringsCleared}/${mission.rings.length} +${pts}${centerBonus ? ' (CENTER!)' : ''}`, 'good', 2.0);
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
        evaluateParcelLanding(mission, p.x, p.z, rawY, audio);
      }
    }
  } else {
    mission.sightPoint = null;
  }

  if (mission.awaitingLanding && plane.onGround && plane.onRunway && !plane.crashed && (plane.speed < 22 || plane.groundRollTime > 1.25)) {
    const grade = mission.landingGrade || 'FIRM';
    mission.landingGrade = grade;
    if (!mission.landingStats) {
      mission.landingStats = { grade, sinkRate: 1.1, speedKts: Math.max(58, plane.speed * 1.94384), centerlineOffset: Math.abs(plane.x - RUNWAY.x) };
    }
    mission.landingScore = LANDING_POINTS[grade] ?? 250;
    mission.fuelBonus = Math.round(plane.fuel * 3);
    mission.hullBonus = Math.round(plane.hull * 1.5);
    mission.score = mission.objectiveScore + mission.landingScore + mission.fuelBonus + mission.hullBonus;
    mission.stars = computeLandingStars(grade, true);
    mission.completed = true;
    mission.endReason = `${grade} landing on Coral Haven RWY 36!`;
    showMissionBanner(mission, `SORTIE COMPLETE! ${grade} LANDING`, 'good', 5.0);
  }

  refreshMissionGuidance(mission, plane, world);
}

function evaluateParcelLanding(mission, px, pz, rawY, audio) {
  if (rawY <= 0.05) {
    spawnSurfaceEffect(mission, 'splash', px, 0.15, pz, 1.35);
    if (audio) audio.playParcelLand({ inWater: true });
    showMissionBanner(mission, 'SPLASH! Parcel landed in the sea.', 'warn', 2.2);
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
    const pts = bullseye ? 250 : 175;
    mission.objectiveScore += pts;
    mission.score = mission.objectiveScore;
    if (audio) audio.playParcelLand({ hitZone: true, bullseye });

    if (mission.zonesDelivered >= mission.dropZones.length) {
      mission.awaitingLanding = true;
      showMissionBanner(mission, 'ALL 5 ISLANDS SERVED! Return & land on RWY 36!', 'good', 3.8);
    } else {
      showMissionBanner(mission, `${bullseye ? 'BULLSEYE' : 'DELIVERED'}: ${bestZone.label} (+${pts})!`, 'good', 2.5);
    }
  } else {
    if (audio) audio.playParcelLand({ hitZone: false, inWater: false });
    showMissionBanner(mission, `Parcel landed on beach/hill (${Number.isFinite(bestDist) ? `${Math.round(bestDist)}m from zone` : 'off target'}).`, 'warn', 2.2);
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
    mission.arrowTarget = { x: RUNWAY.x, y: RUNWAY.y + 12, z: RUNWAY.z - RUNWAY.length * 0.34, label: 'RWY 36' };
    mission.objectiveText = 'Land Gently on Runway 36';
    mission.detailText = 'Hold 58-82 KT & sink < 2.2 m/s (2 white / 2 red PAPI)';
    return;
  }

  if (mission.id === 0) {
    const ring = mission.rings[mission.activeRingIndex];
    if (ring) {
      mission.arrowTarget = { x: ring.x, y: ring.y, z: ring.z, label: `RING ${ring.index + 1}/8` };
      mission.objectiveText = `Ring ${ring.index + 1}/8: ${ring.label}`;
      mission.detailText = `Cleared: ${mission.ringsCleared}/${mission.rings.length} • Land on RWY 36 anytime to refuel`;
    }
  } else if (mission.id === 1) {
    let nearest = null, nearestDist = Infinity;
    for (const z of mission.dropZones) {
      if (z.delivered) continue;
      const d = Math.hypot((plane.x ?? 0) - z.x, (plane.z ?? 0) - z.z);
      if (d < nearestDist) { nearestDist = d; nearest = z; }
    }
    if (nearest) {
      mission.arrowTarget = { x: nearest.x, y: Math.max(2, world.sampleHeight(nearest.x, nearest.z)) + 10, z: nearest.z, label: nearest.label.toUpperCase() };
      mission.objectiveText = `Drop Mail: ${nearest.label} (${mission.zonesDelivered}/5)`;
      mission.detailText = `Sacks aboard: ${mission.parcelsRemaining}/${mission.maxParcels} • Press Space with pipper on target`;
    }
  } else if (mission.id === 2) {
    if (!mission.tookOff) {
      mission.arrowTarget = { x: 0, y: 42, z: -320, label: 'TAKEOFF RWY 36' };
      mission.objectiveText = 'Take Off Runway 36 (W + ↑)';
      mission.detailText = 'Rotate smoothly above 55 KT toward Departure Gate 1';
    } else {
      const gate = mission.rings[mission.activeRingIndex];
      if (gate) {
        mission.arrowTarget = { x: gate.x, y: gate.y, z: gate.z, label: `GATE ${gate.index + 1}/4` };
        mission.objectiveText = `Gate ${gate.index + 1}/4: ${gate.label}`;
        mission.detailText = 'Complete dusk lagoon circuit to line up on RWY 36 final';
      }
    }
  }
}
