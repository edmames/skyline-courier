// Mission definitions, ring/parcel/pattern progression, landing grading, and sortie scoring.

import { ISLANDS, RUNWAY } from './terrain.js';

export const MISSIONS = [
  {
    id: 0,
    code: 'RING RUN',
    title: 'Ring Run',
    summary: 'Fly through 8 glowing rings in order across the islands, then land on RWY 36.',
    spawn: {
      x: -24,
      y: 102,
      z: -365,
      yaw: 0.24,
      pitch: 0.02,
      roll: 0.22,
      speed: 50,
      throttle: 0.68,
      onGround: false,
      fuel: 100,
    },
  },
  {
    id: 1,
    code: 'MAIL DROP',
    title: 'Mail Drop',
    summary: 'Parachute mail sacks (Space) onto 5 island drop zones, then return to RWY 36.',
    spawn: {
      x: 18,
      y: 96,
      z: -300,
      yaw: 0.36,
      pitch: 0.01,
      roll: 0.16,
      speed: 47,
      throttle: 0.64,
      onGround: false,
      fuel: 100,
    },
  },
  {
    id: 2,
    code: 'PRECISION LANDING',
    title: 'Precision Landing',
    summary: 'Take off from RWY 36, fly the 4-gate lagoon circuit, and grease your touchdown.',
    spawn: {
      x: RUNWAY.x,
      y: RUNWAY.y + 1.9,
      z: RUNWAY.z - RUNWAY.length * 0.42,
      yaw: 0,
      pitch: 0.02,
      roll: 0,
      speed: 0,
      throttle: 0.0,
      onGround: true,
      fuel: 86,
    },
  },
];

const LANDING_POINTS = {
  SMOOTH: 450,
  FIRM: 300,
  ROUGH: 120,
  CRASH: 0,
};

function buildRingRunCourse() {
  const waypoints = [
    { x: 64, y: 96, z: -90, label: 'Emerald Approach' },
    { x: 118, y: 92, z: 185, label: 'Emerald Crest' },
    { x: -155, y: 84, z: 365, label: 'Twin Palms Saddle' },
    { x: -48, y: 112, z: 655, label: 'Kaimana Shelf' },
    { x: 345, y: 130, z: 755, label: 'Volcano Flank' },
    { x: 590, y: 104, z: 455, label: 'Jade Ridge Bay' },
    { x: 435, y: 78, z: -185, label: 'Pelican Shoals' },
    { x: 0, y: 52, z: -985, label: 'Runway 36 Final' },
  ];

  return waypoints.map((wp, idx) => {
    const next =
      idx < waypoints.length - 1
        ? waypoints[idx + 1]
        : { x: RUNWAY.x, z: RUNWAY.z };
    const yaw = Math.atan2(next.x - wp.x, next.z - wp.z);
    return {
      index: idx,
      x: wp.x,
      y: wp.y,
      z: wp.z,
      yaw,
      radius: 23,
      label: wp.label,
      cleared: false,
    };
  });
}

function buildPatternCircuit() {
  const gates = [
    { x: 0, y: 56, z: -250, yaw: 0, radius: 29, label: 'Departure Climb' },
    { x: -305, y: 86, z: -195, yaw: -2.2, radius: 31, label: 'Downwind West' },
    { x: -245, y: 74, z: -945, yaw: 2.35, radius: 31, label: 'Base Turn' },
    { x: 0, y: 45, z: -1040, yaw: 0, radius: 27, label: 'RWY 36 Final Gate' },
  ];
  return gates.map((g, index) => ({ ...g, index, cleared: false }));
}

function buildDropZones() {
  return ISLANDS.filter((isl) => Boolean(isl.dropZone)).map((isl, index) => ({
    index,
    islandName: isl.name,
    label: isl.dropZone.label,
    x: isl.dropZone.x,
    z: isl.dropZone.z,
    radius: 38,
    bullseyeRadius: 16,
    delivered: false,
  }));
}

export function createMissionState(missionIndex, world) {
  const meta = MISSIONS[missionIndex] || MISSIONS[0];
  const state = {
    id: meta.id,
    code: meta.code,
    title: meta.title,
    summary: meta.summary,
    spawn: { ...meta.spawn },
    rings: meta.id === 0 ? buildRingRunCourse() : meta.id === 2 ? buildPatternCircuit() : [],
    activeRingIndex: 0,
    ringsCleared: 0,
    dropZones: meta.id === 1 ? buildDropZones() : [],
    zonesDelivered: 0,
    parcelsRemaining: meta.id === 1 ? 8 : 0,
    maxParcels: 8,
    parcels: [],
    effects: [],
    awaitingLanding: false,
    tookOff: meta.id !== 2,
    objectiveScore: 0,
    landingGrade: null,
    landingStats: null,
    landingScore: 0,
    fuelBonus: 0,
    hullBonus: 0,
    score: 0,
    objectiveText: '',
    detailText: '',
    bannerText: '',
    bannerTone: 'info',
    bannerTimer: 0,
    arrowTarget: null,
    sightPoint: null,
    completed: false,
    failed: false,
    endReason: '',
  };

  refreshMissionGuidance(state, meta.spawn, world);
  return state;
}

export function spawnSurfaceEffect(mission, kind, x, y, z, scale = 1) {
  mission.effects.push({
    kind,
    x,
    y,
    z,
    radius: (kind === 'splash' ? 4.5 : 3.2) * scale,
    age: 0,
    duration: kind === 'splash' ? 1.05 : 0.78,
  });
  if (mission.effects.length > 40) {
    mission.effects.shift();
  }
}

export function showMissionBanner(mission, text, tone = 'info', duration = 2.6) {
  mission.bannerText = text;
  mission.bannerTone = tone;
  mission.bannerTimer = duration;
}

function predictParcelImpact(plane, world) {
  let px = plane.x;
  let py = plane.y - 1.6;
  let pz = plane.z;
  let vx = plane.vx * 0.78;
  let vy = Math.min(0, plane.vy * 0.4) - 2.6;
  let vz = plane.vz * 0.78;
  const stepDt = 0.08;

  for (let i = 0; i < 140; i++) {
    const drag = Math.exp(-1.12 * stepDt);
    vx *= drag;
    vz *= drag;
    vy += (-10.6 - vy) * (1 - Math.exp(-2.6 * stepDt));
    px += vx * stepDt;
    py += vy * stepDt;
    pz += vz * stepDt;

    const surfY = Math.max(0, world.sampleHeight(px, pz));
    if (py <= surfY) {
      return { x: px, y: surfY + 0.2, z: pz };
    }
  }
  const fallbackY = Math.max(0, world.sampleHeight(px, pz));
  return { x: px, y: fallbackY + 0.2, z: pz };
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
    x: plane.x,
    y: plane.y - 1.6,
    z: plane.z,
    vx: plane.vx * 0.78,
    vy: Math.min(0, plane.vy * 0.4) - 2.6,
    vz: plane.vz * 0.78,
    seed: Math.random() * 6.28,
  });

  if (audio) audio.playParcelDrop();
  return true;
}

export function recordRunwayTouchdown(mission, plane, touchdown, audio) {
  const { grade, sinkRate, speedKts } = touchdown;
  if (audio) audio.playTouchdown(grade);

  if (grade === 'CRASH') {
    mission.landingGrade = 'CRASH';
    mission.landingStats = touchdown;
    return;
  }

  // Restock mail sacks whenever touching down on Coral Haven Runway
  if (mission.id === 1 && mission.parcelsRemaining < mission.maxParcels) {
    mission.parcelsRemaining = mission.maxParcels;
  }

  if (mission.awaitingLanding) {
    mission.landingGrade = grade;
    mission.landingStats = touchdown;
    showMissionBanner(
      mission,
      `TOUCHDOWN: ${grade} (${Math.round(speedKts)} KT • ${sinkRate.toFixed(1)} m/s) — Brake to finish!`,
      grade === 'SMOOTH' ? 'good' : 'info',
      3.5
    );
  } else if (plane.airborneTime > 2.5) {
    showMissionBanner(
      mission,
      `${grade} TOUCHDOWN — Refueling on RWY 36!`,
      'info',
      2.4
    );
  }
}

export function updateMission(mission, plane, world, audio, dt) {
  if (mission.bannerTimer > 0) {
    mission.bannerTimer = Math.max(0, mission.bannerTimer - dt);
  }

  // Update visual dust & splash effects
  for (let i = mission.effects.length - 1; i >= 0; i--) {
    const fx = mission.effects[i];
    fx.age += dt;
    if (fx.kind === 'dust') {
      fx.y += 1.4 * dt;
    }
    if (fx.age >= fx.duration) {
      mission.effects.splice(i, 1);
    }
  }

  // Fail check if aircraft crashed or ran completely dry & ditched
  if (plane.crashed && !mission.failed && !mission.completed) {
    mission.failed = true;
    mission.endReason = plane.crashReason || 'Hull integrity lost.';
    mission.score = mission.objectiveScore;
    showMissionBanner(mission, `CRASHED — ${mission.endReason}`, 'danger', 5.0);
    return;
  }

  if (!plane.onGround && !mission.tookOff && plane.y > RUNWAY.y + 5.5) {
    mission.tookOff = true;
    if (mission.id === 2) {
      showMissionBanner(mission, 'Airborne! Follow the 4 circuit gates around the lagoon.', 'info', 2.8);
    }
  }

  // 1. Ring Run & Precision Landing Traffic-Pattern Gate Checks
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

      if (audio) {
        audio.playRingChime(mission.ringsCleared, mission.rings.length);
      }

      if (mission.activeRingIndex >= mission.rings.length) {
        mission.awaitingLanding = true;
        showMissionBanner(
          mission,
          mission.id === 0
            ? 'ALL 8 RINGS CLEARED! Land on RWY 36 for Landing & Fuel Bonus!'
            : 'FINAL APPROACH STABILIZED! Touch down gently on RWY 36!',
          'good',
          3.8
        );
      } else {
        const label = mission.id === 0 ? 'RING' : 'GATE';
        showMissionBanner(
          mission,
          `${label} ${mission.ringsCleared}/${mission.rings.length} +${pts}${centerBonus ? ' (CENTER!)' : ''}`,
          'good',
          2.0
        );
      }
    }
  }

  // 2. Parachute Mail Parcel Simulation & Drop Zone Evaluation
  if (mission.id === 1) {
    mission.sightPoint = plane.onGround ? null : predictParcelImpact(plane, world);

    for (let i = mission.parcels.length - 1; i >= 0; i--) {
      const p = mission.parcels[i];
      const drag = Math.exp(-1.12 * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy += (-10.6 - p.vy) * (1 - Math.exp(-2.6 * dt));

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const rawY = world.sampleHeight(p.x, p.z);
      if (p.y <= Math.max(0, rawY)) {
        mission.parcels.splice(i, 1);
        evaluateParcelLanding(mission, p.x, p.z, rawY, audio);
      }
    }
  } else {
    mission.sightPoint = null;
  }

  // 3. Completion check once awaitingLanding aircraft touches down and slows on RWY 36
  if (
    mission.awaitingLanding &&
    plane.onGround &&
    plane.onRunway &&
    !plane.crashed &&
    (plane.speed < 22 || plane.groundRollTime > 1.25)
  ) {
    const grade = mission.landingGrade || 'FIRM';
    mission.landingGrade = grade;
    mission.landingScore = LANDING_POINTS[grade] ?? 250;
    mission.fuelBonus = Math.round(plane.fuel * 3);
    mission.hullBonus = Math.round(plane.hull * 1.5);
    mission.score =
      mission.objectiveScore +
      mission.landingScore +
      mission.fuelBonus +
      mission.hullBonus;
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

  let bestZone = null;
  let bestDist = Infinity;
  for (const zone of mission.dropZones) {
    if (zone.delivered) continue;
    const d = Math.hypot(px - zone.x, pz - zone.z);
    if (d < bestDist) {
      bestDist = d;
      bestZone = zone;
    }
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
      showMissionBanner(
        mission,
        `ALL 5 ISLANDS SERVED! Return & land on RWY 36 for Landing Bonus!`,
        'good',
        3.8
      );
    } else {
      showMissionBanner(
        mission,
        `${bullseye ? 'BULLSEYE' : 'DELIVERED'}: ${bestZone.label} (+${pts})!`,
        'good',
        2.5
      );
    }
  } else {
    if (audio) audio.playParcelLand({ hitZone: false, inWater: false });
    const missDist = Number.isFinite(bestDist) ? `${Math.round(bestDist)}m from zone` : 'off target';
    showMissionBanner(mission, `Parcel landed on beach/hill (${missDist}).`, 'warn', 2.2);
  }
}

function refreshMissionGuidance(mission, plane, world) {
  const runwayApproachTarget = {
    x: RUNWAY.x,
    y: RUNWAY.y + 12,
    z: RUNWAY.z - RUNWAY.length * 0.34,
    label: 'RWY 36',
  };

  if (mission.awaitingLanding) {
    mission.arrowTarget = runwayApproachTarget;
    mission.objectiveText = 'Land gently on Coral Haven Runway 36';
    mission.detailText = 'Keep airspeed 58-82 KT & sink rate below 2.2 m/s (2 white / 2 red PAPI)';
    return;
  }

  if (mission.id === 0) {
    const ring = mission.rings[mission.activeRingIndex];
    if (ring) {
      mission.arrowTarget = { x: ring.x, y: ring.y, z: ring.z, label: `RING ${ring.index + 1}/8` };
      mission.objectiveText = `Fly through Ring ${ring.index + 1} of ${mission.rings.length}: ${ring.label}`;
      mission.detailText = `Rings cleared: ${mission.ringsCleared}/${mission.rings.length} • Land on RWY 36 anytime to refuel`;
    }
  } else if (mission.id === 1) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const z of mission.dropZones) {
      if (z.delivered) continue;
      const d = Math.hypot((plane.x ?? 0) - z.x, (plane.z ?? 0) - z.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = z;
      }
    }
    if (nearest) {
      const gy = Math.max(2, world.sampleHeight(nearest.x, nearest.z)) + 10;
      mission.arrowTarget = { x: nearest.x, y: gy, z: nearest.z, label: nearest.label.toUpperCase() };
      mission.objectiveText = `Drop Mail (Space) at ${nearest.label} (${mission.zonesDelivered}/5)`;
      mission.detailText = `Mail sacks aboard: ${mission.parcelsRemaining}/${mission.maxParcels} • Aim gold pipper on target`;
    }
  } else if (mission.id === 2) {
    if (!mission.tookOff) {
      mission.arrowTarget = { x: 0, y: 42, z: -320, label: 'TAKEOFF RWY 36' };
      mission.objectiveText = 'Spool up throttle (W) and lift off Runway 36 (↑)';
      mission.detailText = 'Rotate smoothly above 55 KT and climb toward Departure Gate 1';
    } else {
      const gate = mission.rings[mission.activeRingIndex];
      if (gate) {
        mission.arrowTarget = { x: gate.x, y: gate.y, z: gate.z, label: `GATE ${gate.index + 1}/4` };
        mission.objectiveText = `Circle Lagoon Pattern — Gate ${gate.index + 1}/4: ${gate.label}`;
        mission.detailText = 'Complete circuit to line up on RWY 36 final approach';
      }
    }
  }
}
