// Flight physics: airspeed, lift, stall, inertia, fuel burn, runway rollout, and hull damage.

import { RUNWAY } from './terrain.js';

export const KNOTS_PER_MPS = 1.94384;
export const FEET_PER_METER = 3.28084;

const GEAR_HEIGHT = 1.9;
const STALL_WARNING_SPEED = 30.5; // ~59 kt
const STALL_SPEED = 25.5; // ~50 kt
const MAX_SPEED = 78.0; // ~151 kt

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothApproach(current, target, rate, dt) {
  return lerp(current, target, 1 - Math.exp(-rate * dt));
}

function wrapAngleSigned(angle) {
  let a = (angle + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

export function computeAircraftBasis(plane) {
  const sy = Math.sin(plane.yaw);
  const cy = Math.cos(plane.yaw);
  const sp = Math.sin(plane.pitch);
  const cp = Math.cos(plane.pitch);
  const sr = Math.sin(plane.roll);
  const cr = Math.cos(plane.roll);

  // Flat heading vectors (0 rad = North +Z, +PI/2 = East +X)
  const f0x = sy;
  const f0z = cy;
  const r0x = cy;
  const r0z = -sy;

  const forward = {
    x: f0x * cp,
    y: sp,
    z: f0z * cp,
  };

  // Unrolled aircraft up vector after pitch
  const u1x = -f0x * sp;
  const u1y = cp;
  const u1z = -f0z * sp;

  // Roll > 0 banks right wing down (-u1) and tilts local up right (+r0)
  const right = {
    x: r0x * cr - u1x * sr,
    y: -u1y * sr,
    z: r0z * cr - u1z * sr,
  };

  const up = {
    x: u1x * cr + r0x * sr,
    y: u1y * cr,
    z: u1z * cr + r0z * sr,
  };

  return { forward, right, up };
}

export function createAircraftState(spawn = {}) {
  const speed = spawn.speed ?? 50;
  const yaw = spawn.yaw ?? 0;
  const pitch = spawn.pitch ?? 0.03;
  const roll = spawn.roll ?? 0;
  const onGround = Boolean(spawn.onGround);

  const plane = {
    x: spawn.x ?? 0,
    y: spawn.y ?? 110,
    z: spawn.z ?? -420,
    yaw,
    pitch,
    roll,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    speed,
    vx: 0,
    vy: 0,
    vz: 0,
    verticalSpeed: 0,
    throttle: spawn.throttle ?? (onGround ? 0.0 : 0.68),
    rpm: spawn.throttle ?? (onGround ? 0.08 : 0.68),
    fuel: spawn.fuel ?? 100,
    hull: spawn.hull ?? 100,
    onGround,
    onRunway: onGround,
    airborneTime: onGround ? 0 : 2.0,
    groundRollTime: 0,
    stallWarning: false,
    stallFactor: 0,
    propAngle: 0,
    aileron: 0,
    elevator: 0,
    rudder: 0,
    gLoad: 1,
    gearOffset: GEAR_HEIGHT,
    crashed: false,
    crashReason: '',
    damageFlash: 0,
    impactCooldown: 0,
  };

  const { forward } = computeAircraftBasis(plane);
  plane.vx = forward.x * speed;
  plane.vy = forward.y * speed;
  plane.vz = forward.z * speed;
  plane.verticalSpeed = plane.vy;
  return plane;
}

export function stepFlightPhysics(plane, input, world, rawDt, callbacks = {}) {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const steps = dt > 0.024 ? 2 : 1;
  const subDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    integrateSubstep(plane, input, world, subDt, callbacks);
  }
}

function integrateSubstep(plane, input, world, dt, callbacks) {
  plane.damageFlash = Math.max(0, plane.damageFlash - dt * 2.2);
  plane.impactCooldown = Math.max(0, plane.impactCooldown - dt);

  if (plane.crashed) {
    // Gentle post-crash settle so smoke/splash banner remains readable
    plane.rpm = smoothApproach(plane.rpm, 0, 3.0, dt);
    plane.propAngle = (plane.propAngle + plane.rpm * 18 * dt) % (Math.PI * 2);
    plane.speed = smoothApproach(plane.speed, 0, 2.6, dt);
    const groundY = Math.max(0, world.sampleHeight(plane.x, plane.z));
    plane.y = smoothApproach(plane.y, groundY + 1.1, 3.5, dt);
    return;
  }

  // 1. Throttle & Engine RPM spooling + Fuel burn
  plane.throttle = clamp(plane.throttle + input.throttleDelta * 0.56 * dt, 0, 1);
  const targetRpm = plane.fuel > 0 ? 0.07 + plane.throttle * 0.93 : 0.0;
  plane.rpm = smoothApproach(plane.rpm, targetRpm, 2.4, dt);
  plane.propAngle = (plane.propAngle + (8 + plane.rpm * 56) * dt) % (Math.PI * 2);

  if (plane.fuel > 0 && (plane.throttle > 0.02 || !plane.onGround)) {
    const burnRate = 0.14 + Math.pow(plane.rpm, 1.35) * 0.86;
    plane.fuel = Math.max(0, plane.fuel - burnRate * dt);
  }

  // Control surface visual deflections
  plane.aileron = smoothApproach(plane.aileron, input.roll, 10, dt);
  plane.elevator = smoothApproach(plane.elevator, input.pitch, 10, dt);
  plane.rudder = smoothApproach(plane.rudder, input.roll * 0.65, 8, dt);

  if (plane.onGround) {
    stepGroundRoll(plane, input, world, dt, callbacks);
  } else {
    stepAirborne(plane, input, world, dt, callbacks);
  }
}

function stepGroundRoll(plane, input, world, dt, callbacks) {
  plane.groundRollTime += dt;
  plane.stallWarning = false;
  plane.stallFactor = 0;

  const thrust = plane.fuel > 0 ? plane.rpm * 15.2 : 0;
  const drag = 0.0034 * plane.speed * plane.speed + 0.65;
  const brakeDecel = input.brake ? 15.5 : plane.throttle < 0.25 ? 5.8 : 0;

  plane.speed = clamp(plane.speed + (thrust - drag - brakeDecel) * dt, 0, MAX_SPEED);

  // Nosewheel / rudder steering on the runway
  const steerRate = input.roll * clamp(0.35 + plane.speed * 0.018, 0.2, 0.95);
  plane.yawRate = smoothApproach(plane.yawRate, steerRate, 7.0, dt);
  plane.yaw += plane.yawRate * dt;
  plane.roll = smoothApproach(plane.roll, 0, 8.0, dt);
  plane.rollRate = 0;

  // Takeoff rotation once flying speed is reached
  const canRotate = plane.speed > 26.5;
  const targetPitch =
    canRotate && input.pitch > 0.05
      ? input.pitch * 0.26
      : plane.throttle > 0.55 && plane.speed > 39
        ? 0.09
        : 0.02;
  plane.pitch = smoothApproach(plane.pitch, targetPitch, 5.5, dt);

  const sy = Math.sin(plane.yaw);
  const cy = Math.cos(plane.yaw);
  plane.vx = sy * plane.speed;
  plane.vz = cy * plane.speed;
  plane.vy = 0;
  plane.verticalSpeed = 0;

  plane.x += plane.vx * dt;
  plane.z += plane.vz * dt;

  const onRunwayNow = world.isOnRunway(plane.x, plane.z, 3.5);
  plane.onRunway = onRunwayNow;
  const surfaceY = onRunwayNow
    ? RUNWAY.y
    : Math.max(0, world.sampleHeight(plane.x, plane.z));
  plane.y = surfaceY + GEAR_HEIGHT;

  // Refuel while rolling on the home runway
  if (onRunwayNow && plane.fuel < 100) {
    const prevInt = Math.floor(plane.fuel / 12);
    plane.fuel = Math.min(100, plane.fuel + 24 * dt);
    if (Math.floor(plane.fuel / 12) > prevInt && callbacks.onRefuel) {
      callbacks.onRefuel(plane.fuel);
    }
  }

  // Emit subtle tire dust when rolling fast on the runway
  if (plane.speed > 18 && Math.random() < dt * 10 && callbacks.onDustPuff) {
    callbacks.onDustPuff(plane.x, surfaceY + 0.25, plane.z, 0.45);
  }

  // Liftoff condition
  const liftoffReady =
    (plane.speed > 28.5 && plane.pitch > 0.085) ||
    (plane.throttle > 0.55 && plane.speed > 39.5 && input.pitch >= 0) ||
    (!onRunwayNow && surfaceY < RUNWAY.y - 1.5 && plane.speed > 22);

  if (liftoffReady) {
    plane.onGround = false;
    plane.airborneTime = 0;
    plane.vy = Math.max(1.8, Math.sin(Math.max(0.08, plane.pitch)) * plane.speed);
    plane.y += 0.25;
  } else if (!onRunwayNow && plane.speed > 22 && plane.impactCooldown <= 0) {
    // High-speed excursion off runway onto rough sand/turf
    applyDamage(plane, 12, 'Ran off the runway at high speed', callbacks);
    plane.impactCooldown = 0.8;
  }
}

function stepAirborne(plane, input, world, dt, callbacks) {
  plane.airborneTime += dt;
  plane.groundRollTime = 0;
  plane.onRunway = false;

  // Control authority softens near stall speed
  const authority = clamp((plane.speed - 15) / 26, 0.24, 1.12);

  // Stall metrics
  plane.stallWarning = plane.speed < STALL_WARNING_SPEED;
  plane.stallFactor = clamp((STALL_SPEED - plane.speed) / 9.5, 0, 1);

  // Smooth rotational inertia for roll and pitch
  const desiredRollRate =
    input.roll !== 0
      ? input.roll * 1.68 * authority
      : clamp(-plane.roll * 0.72, -0.65, 0.65);
  plane.rollRate = smoothApproach(plane.rollRate, desiredRollRate, 6.2, dt);

  // Mild wing buffet near full stall
  const buffet =
    plane.stallFactor > 0.05
      ? Math.sin(plane.airborneTime * 17) * 0.22 * plane.stallFactor
      : 0;
  plane.roll = clamp(plane.roll + (plane.rollRate + buffet) * dt, -1.22, 1.22);

  // Pitch rate + gentle aerodynamic nose drop during stall
  const stallNoseDrop = plane.stallFactor * 0.62 * Math.max(0.2, plane.pitch + 0.38);
  const desiredPitchRate = input.pitch * 1.16 * authority - stallNoseDrop;
  plane.pitchRate = smoothApproach(plane.pitchRate, desiredPitchRate, 5.8, dt);
  plane.pitch = clamp(plane.pitch + plane.pitchRate * dt, -1.12, 1.12);

  // Coordinated banked turn: banking visibly carves heading smoothly
  const bankTan = Math.tan(clamp(plane.roll, -1.08, 1.08));
  const turnRate =
    (9.81 / Math.max(25, plane.speed)) * bankTan * 1.32 + input.roll * 0.22 * authority;
  plane.yawRate = smoothApproach(plane.yawRate, turnRate, 5.5, dt);
  plane.yaw = wrapAngleSigned(plane.yaw + plane.yawRate * dt);

  const { forward } = computeAircraftBasis(plane);

  // Forward airspeed dynamics (thrust vs parasitic/induced drag + gravity along climb path)
  const thrustAccel = plane.fuel > 0 ? plane.rpm * 14.8 : 0;
  const dragAccel =
    0.0029 * plane.speed * plane.speed +
    0.82 +
    Math.abs(plane.pitchRate) * 1.25 +
    (1 - Math.cos(plane.roll)) * 1.45;
  const climbGravity = -9.81 * Math.sin(plane.pitch) * 0.82;

  plane.speed = clamp(
    plane.speed + (thrustAccel - dragAccel + climbGravity) * dt,
    13,
    MAX_SPEED
  );

  // Lift supports flight above stall speed; below stall, aircraft mush-sinks smoothly
  const liftSupport = 1 - plane.stallFactor * 0.85;
  const bankSink = (1 - Math.cos(plane.roll)) * 2.1;
  const stallSink = plane.stallFactor * 8.6;

  const targetVx = forward.x * plane.speed;
  const targetVy = forward.y * plane.speed * liftSupport - bankSink - stallSink;
  const targetVz = forward.z * plane.speed;

  plane.vx = smoothApproach(plane.vx, targetVx, 5.2, dt);
  plane.vy = smoothApproach(plane.vy, targetVy, 4.6, dt);
  plane.vz = smoothApproach(plane.vz, targetVz, 5.2, dt);
  plane.verticalSpeed = plane.vy;
  plane.gLoad = clamp(1 / Math.max(0.45, Math.cos(plane.roll)) + plane.pitchRate * 0.6, 0.4, 3.2);

  plane.x += plane.vx * dt;
  plane.y += plane.vy * dt;
  plane.z += plane.vz * dt;

  // Soft boundary turn-back nudge if flying far past the archipelago (> 2350 m)
  const distFromCenter = Math.hypot(plane.x, plane.z - 120);
  if (distFromCenter > 2350) {
    const backYaw = Math.atan2(-plane.x, 120 - plane.z);
    const diff = wrapAngleSigned(backYaw - plane.yaw);
    plane.yaw = wrapAngleSigned(plane.yaw + clamp(diff, -0.9, 0.9) * dt);
  }

  // Surface contact checks: Runway, Island Terrain, or Tropical Sea
  const rawTerrainY = world.sampleHeight(plane.x, plane.z);
  const overRunway = world.isOnRunway(plane.x, plane.z, 2.5);

  if (overRunway && plane.y <= RUNWAY.y + GEAR_HEIGHT + 0.08 && plane.vy <= 0.6) {
    handleRunwayTouchdown(plane, callbacks);
    return;
  }

  if (rawTerrainY > 0.05) {
    if (plane.y <= rawTerrainY + GEAR_HEIGHT) {
      handleTerrainContact(plane, world, rawTerrainY, callbacks);
    }
  } else if (plane.y <= GEAR_HEIGHT * 0.92) {
    handleWaterContact(plane, callbacks);
  }
}

function handleRunwayTouchdown(plane, callbacks) {
  const sinkRate = Math.max(0, -plane.vy);
  const speedKts = plane.speed * KNOTS_PER_MPS;
  const bankDeg = Math.abs((plane.roll * 180) / Math.PI);
  const pitchDeg = (plane.pitch * 180) / Math.PI;

  // Determine landing grade
  let grade = 'SMOOTH';
  if (sinkRate >= 7.2 || bankDeg >= 35 || pitchDeg < -22) {
    grade = 'CRASH';
  } else if (sinkRate >= 4.3 || speedKts >= 112 || bankDeg >= 22) {
    grade = 'ROUGH';
  } else if (sinkRate >= 2.25 || speedKts >= 90 || bankDeg >= 12) {
    grade = 'FIRM';
  }

  if (callbacks.onDustPuff) {
    callbacks.onDustPuff(plane.x - 1.8, RUNWAY.y + 0.2, plane.z, 1.0);
    callbacks.onDustPuff(plane.x + 1.8, RUNWAY.y + 0.2, plane.z, 1.0);
  }

  if (grade === 'CRASH') {
    applyDamage(plane, 100, 'Hard crash landing on the runway', callbacks);
    if (callbacks.onTouchdown) {
      callbacks.onTouchdown({ grade, sinkRate, speedKts, bankDeg });
    }
    return;
  }

  if (grade === 'ROUGH' && plane.impactCooldown <= 0) {
    const dmg = Math.round(14 + (sinkRate - 3.5) * 4);
    applyDamage(plane, clamp(dmg, 12, 34), 'Hard runway impact', callbacks);
    plane.impactCooldown = 0.7;
  }

  plane.y = RUNWAY.y + GEAR_HEIGHT;
  plane.vy = 0;
  plane.verticalSpeed = 0;
  plane.onGround = true;
  plane.onRunway = true;
  plane.groundRollTime = 0;
  plane.roll *= 0.35;
  plane.pitch = clamp(plane.pitch, -0.02, 0.12);

  if (callbacks.onTouchdown) {
    callbacks.onTouchdown({ grade, sinkRate, speedKts, bankDeg });
  }
}

function handleTerrainContact(plane, world, groundY, callbacks) {
  const normal = world.sampleNormal(plane.x, plane.z);
  const vn = plane.vx * normal.x + plane.vy * normal.y + plane.vz * normal.z;
  const impactSpeed = Math.max(0, -vn);
  const totalSpeed = plane.speed;

  if (callbacks.onDustPuff) {
    callbacks.onDustPuff(plane.x, groundY + 0.4, plane.z, 1.35);
  }

  const steepSlope = normal.y < 0.82;
  const severity = impactSpeed * 2.8 + (steepSlope ? totalSpeed * 0.85 : totalSpeed * 0.28);

  if (severity > 34 || (steepSlope && totalSpeed > 32)) {
    applyDamage(plane, 100, 'Collided with island terrain', callbacks);
    return;
  }

  if (plane.impactCooldown <= 0) {
    const damage = clamp(Math.round(16 + severity * 1.15), 16, 62);
    applyDamage(plane, damage, 'Struck rough island terrain', callbacks);
    plane.impactCooldown = 0.55;
  }

  if (!plane.crashed) {
    // Readable bounce away from the hillside
    plane.y = groundY + GEAR_HEIGHT + 0.6;
    plane.vy = Math.max(4.5, Math.abs(plane.vy) * 0.55 + 3.5);
    plane.pitch = Math.max(0.14, plane.pitch + 0.22);
    plane.speed = Math.max(24, plane.speed * 0.82);
  }
}

function handleWaterContact(plane, callbacks) {
  const sinkRate = Math.max(0, -plane.vy);
  if (callbacks.onWaterSplash) {
    callbacks.onWaterSplash(plane.x, plane.z, clamp(plane.speed / 45, 0.6, 1.4));
  }

  // Steep dive into sea or high-speed slam
  if (sinkRate > 7.5 || plane.pitch < -0.36) {
    applyDamage(plane, 100, 'Ditched hard into the sea', callbacks);
    return;
  }

  if (plane.impactCooldown <= 0) {
    const waterDmg = clamp(
      Math.round(18 + sinkRate * 5.2 + Math.max(0, plane.speed - 24) * 0.65),
      20,
      68
    );
    applyDamage(plane, waterDmg, 'Struck the ocean at speed', callbacks);
    plane.impactCooldown = 0.55;
  }

  if (!plane.crashed) {
    // Skip/bounce off the waves with spray
    plane.y = GEAR_HEIGHT + 0.55;
    plane.vy = Math.max(4.2, sinkRate * 0.45 + 3.2);
    plane.pitch = Math.max(0.12, plane.pitch + 0.2);
    plane.roll *= 0.5;
    plane.speed = Math.max(24, plane.speed * 0.84);
  }
}

function applyDamage(plane, amount, reason, callbacks) {
  plane.hull = Math.max(0, plane.hull - amount);
  plane.damageFlash = 1.0;
  if (callbacks.onImpact) {
    callbacks.onImpact(clamp(amount / 65, 0.25, 1.0), reason);
  }
  if (plane.hull <= 0) {
    plane.hull = 0;
    plane.crashed = true;
    plane.crashReason = reason;
    if (callbacks.onCrash) {
      callbacks.onCrash(reason);
    }
  }
}

export function createChaseCamera(plane) {
  const cam = {
    mode: 'chase',
    x: plane.x - Math.sin(plane.yaw) * 17.0,
    y: plane.y + 4.4,
    z: plane.z - Math.cos(plane.yaw) * 17.0,
    yaw: plane.yaw,
    pitch: plane.pitch * 0.5 - 0.065,
    roll: plane.roll * 0.22,
    fov: (54 * Math.PI) / 180,
  };
  return cam;
}

export function updateChaseCamera(camera, plane, world, dt) {
  if (camera.mode === 'cockpit') {
    const { forward, up } = computeAircraftBasis(plane);
    camera.x = plane.x + forward.x * 0.65 + up.x * 0.82;
    camera.y = plane.y + forward.y * 0.65 + up.y * 0.82;
    camera.z = plane.z + forward.z * 0.65 + up.z * 0.82;
    camera.yaw = plane.yaw;
    camera.pitch = plane.pitch - 0.02;
    camera.roll = plane.roll;
    camera.fov = (60 * Math.PI) / 180;
    return;
  }

  // Smooth lagging chase camera pulled back & raised slightly so target rings/runway stay clear above the wings
  camera.fov = (54 * Math.PI) / 180;
  const yawDiff = wrapAngleSigned(plane.yaw - camera.yaw);
  camera.yaw = wrapAngleSigned(camera.yaw + yawDiff * (1 - Math.exp(-5.4 * dt)));

  const targetCamPitch = clamp(plane.pitch * 0.62 - 0.068, -0.75, 0.68);
  camera.pitch = smoothApproach(camera.pitch, targetCamPitch, 5.2, dt);

  // Camera rolls only 22% of aircraft bank so the plane's banking silhouette is unmistakable
  camera.roll = smoothApproach(camera.roll, plane.roll * 0.22, 5.0, dt);

  const followDist = 16.8;
  const followHeight = 4.35;
  const desiredX = plane.x - Math.sin(camera.yaw) * Math.cos(camera.pitch * 0.5) * followDist;
  const desiredZ = plane.z - Math.cos(camera.yaw) * Math.cos(camera.pitch * 0.5) * followDist;
  const desiredY = plane.y + followHeight - Math.sin(camera.pitch) * followDist * 0.52;

  camera.x = smoothApproach(camera.x, desiredX, 9.5, dt);
  camera.z = smoothApproach(camera.z, desiredZ, 9.5, dt);
  camera.y = smoothApproach(camera.y, desiredY, 8.5, dt);

  const minSurface = Math.max(0.2, world.sampleHeight(camera.x, camera.z)) + 2.1;
  if (camera.y < minSurface) {
    camera.y = minSurface;
  }
}
