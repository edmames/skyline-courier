// Boot, HiDPI canvas loop, state machine (menu/fly/paused/ended), debrief card, and UI wiring.

import { createInputController } from './input.js';
import { createCampaignProgress, isSortieUnlocked, recordSortieCompletion, renderDispatchCards, renderProgressionScreen, setCampaignSnapshot } from './progression.js';
import { createFlightAudio } from './audio.js';
import { createArchipelago } from './terrain.js';
import { computeAircraftBasis, createAircraftState, createChaseCamera, stepFlightPhysics, updateChaseCamera } from './flight-model.js';
import { renderWorldScene } from './render.js';
import { renderFlightHud } from './hud.js';
import { MISSIONS, computeLandingStars, createMissionState, dropMailParcel, recordRunwayTouchdown, showMissionBanner, spawnSurfaceEffect, updateMission } from './missions.js';

const canvas = document.getElementById('flight-canvas');
const ctx = canvas.getContext('2d');
const byId = (id) => document.getElementById(id);

const menuPanel = byId('menu-panel');
const progressionPanel = byId('progression-panel');
const pausePanel = byId('pause-panel');
const resultPanel = byId('result-panel');
const progElements = {
  totals: byId('prog-totals'),
  debriefStrip: byId('prog-debrief-strip'),
  grid: byId('prog-cards-grid'),
  hint: byId('prog-hint'),
  launchBtn: byId('prog-launch-btn'),
};
const debriefKicker = byId('debrief-kicker');
const resultBadge = byId('result-badge');
const resultTitle = byId('result-title');
const resultReason = byId('result-reason');
const resultStars = byId('result-stars');
const gradeStamp = byId('grade-stamp');
const gradeValue = byId('grade-value');
const telemetryGrid = byId('telemetry-grid');
const crosswindLine = byId('crosswind-line');
const scoreBreakdown = byId('score-breakdown');
const missionButtonsWrap = byId('mission-buttons');

const world = createArchipelago();
const input = createInputController(window);
const audio = createFlightAudio();
const campaignProgress = createCampaignProgress();

let selectedMissionIndex = 0;
let lastPlayedMissionIndex = 0;
let mode = 'menu'; // 'menu' | 'progression' | 'fly' | 'paused' | 'ended'
let worldTime = 4.2;
let mission = createMissionState(selectedMissionIndex, world);
let plane = createAircraftState(mission.spawn);
let camera = createChaseCamera(plane);
let lastProjection = null;
let viewportWidth = window.innerWidth || 1280;
let viewportHeight = window.innerHeight || 720;

function resizeCanvas() {
  viewportWidth = Math.max(320, window.innerWidth || 1280);
  viewportHeight = Math.max(240, window.innerHeight || 720);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(viewportWidth * dpr);
  canvas.height = Math.round(viewportHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function syncPanels() {
  menuPanel.classList.toggle('hidden', mode !== 'menu');
  progressionPanel.classList.toggle('hidden', mode !== 'progression');
  pausePanel.classList.toggle('hidden', mode !== 'paused');
  resultPanel.classList.toggle('hidden', mode !== 'ended');

  renderDispatchCards(campaignProgress, selectedMissionIndex, missionButtonsWrap);
  if (mode === 'progression') {
    renderProgressionScreen(campaignProgress, selectedMissionIndex, progElements);
  }
}

function setMissionBackdrop(index) {
  selectedMissionIndex = ((index % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
  mission = createMissionState(selectedMissionIndex, world);
  const previewSpawn =
    selectedMissionIndex === 2
      ? { x: 0, y: 44, z: -985, yaw: 0.04, pitch: -0.04, roll: 0.16, speed: 44, throttle: 0.56, onGround: false, fuel: 86 }
      : mission.spawn;
  plane = createAircraftState(previewSpawn);
  camera = createChaseCamera(plane);
}

function loadMissionPreview(index) {
  setMissionBackdrop(index);
  syncPanels();
}

function openProgressionView(preferredIndex = selectedMissionIndex) {
  let target = ((preferredIndex % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
  if (!isSortieUnlocked(campaignProgress, target)) {
    target = campaignProgress.entries.reduce((best, e, i) => (e.unlocked ? i : best), 0);
  }
  mode = 'progression';
  setMissionBackdrop(target);
  updateChaseCamera(camera, plane, world, 0.35);
  if (progElements.hint) {
    progElements.hint.textContent = 'Complete each sortie to unlock the next archipelago leg.';
  }
  syncPanels();
}

function startSortie(index = selectedMissionIndex) {
  selectedMissionIndex = ((index % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
  lastPlayedMissionIndex = selectedMissionIndex;
  const savedCameraMode = camera ? camera.mode : 'chase';
  mission = createMissionState(selectedMissionIndex, world);
  plane = createAircraftState(mission.spawn);
  camera = createChaseCamera(plane);
  camera.mode = savedCameraMode;
  updateChaseCamera(camera, plane, world, 0.2);
  input.resetHeldKeys();
  mode = 'fly';
  audio.unlock();
  syncPanels();
}

function renderStarIcons(count) {
  const svgs = [];
  for (let i = 0; i < 3; i++) {
    const lit = i < count;
    svgs.push(
      `<svg class="star-svg ${lit ? 'lit' : ''}" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2.2 15.1,8.5 22,9.5 17,14.4 18.2,21.3 12,18 5.8,21.3 7,14.4 2,9.5 8.9,8.5" fill="${lit ? '#ffcf54' : 'rgba(255,255,255,0.08)'}" stroke="${lit ? '#fff6d6' : 'rgba(248,240,220,0.28)'}" stroke-width="1.4" stroke-linejoin="round"/></svg>`
    );
  }
  return svgs.join('');
}

function openResultDebrief() {
  mode = 'ended';
  const success = mission.completed && !mission.failed;
  const grade = mission.landingGrade || (success ? 'FIRM' : 'CRASH');
  const stars = mission.stars || computeLandingStars(grade, success);
  const stats = mission.landingStats || { sinkRate: 0, speedKts: plane.speed * 1.94384, centerlineOffset: null };
  recordSortieCompletion(campaignProgress, mission, stats);

  debriefKicker.textContent = `Sortie ${mission.id + 1} • ${mission.palette.name} Flight Debrief`;
  resultBadge.textContent = success ? 'Sortie Complete' : 'Sortie Ended';
  resultBadge.className = `result-badge ${success ? 'badge-success' : 'badge-crash'}`;
  resultTitle.textContent = success ? `${mission.title} — Log Verified` : `${mission.title} — Aircraft Down`;

  resultReason.textContent =
    stars === 3
      ? '3/3 Stars • Butter-smooth airmanship on RWY 36'
      : stars === 2
        ? '2/3 Stars • Solid arrival on Coral Haven RWY 36'
        : stars === 1
          ? '1/3 Stars • Heavy touchdown — inspect landing gear'
          : mission.endReason || 'Hull integrity lost';
  resultStars.innerHTML = renderStarIcons(stars);

  const stampMod = grade === 'SMOOTH' ? '' : grade === 'FIRM' ? 'grade-firm' : grade === 'ROUGH' ? 'grade-rough' : 'grade-crash';
  gradeStamp.className = `grade-stamp ${stampMod}`.trim();
  gradeValue.textContent = grade;

  const sinkVal = `${(stats.sinkRate ?? 0).toFixed(1)} m/s`;
  const sinkFpm = `${Math.round((stats.sinkRate ?? 0) * 196.85)} fpm`;
  const spdVal = `${Math.round(stats.speedKts ?? 0)} KT`;
  const clVal = stats.centerlineOffset == null ? 'OFF RWY' : `${stats.centerlineOffset.toFixed(1)} m`;

  telemetryGrid.innerHTML = [
    `<div class="tele-card"><span class="tele-lbl">Sink Rate</span><span class="tele-val">${sinkVal}</span><span class="tele-sub">${sinkFpm}</span></div>`,
    `<div class="tele-card"><span class="tele-lbl">Touchdown Spd</span><span class="tele-val">${spdVal}</span><span class="tele-sub">Safe 58–89 KT</span></div>`,
    `<div class="tele-card"><span class="tele-lbl">Centerline</span><span class="tele-val">${clVal}</span><span class="tele-sub">RWY 36 Offset</span></div>`,
    `<div class="tele-card highlight"><span class="tele-lbl">Score Earned</span><span class="tele-val">${mission.score.toLocaleString('en-US')}</span><span class="tele-sub">Total Points</span></div>`,
  ].join('');

  const xw = mission.wind ? mission.wind.crosswindKts : 0;
  if (crosswindLine) {
    if (xw > 0) {
      const driftStr = stats.driftKts != null ? `Touchdown Drift ${stats.driftKts.toFixed(1)} KT` : 'RWY 36 Final';
      crosswindLine.innerHTML = `<span>Crosswind • ${xw} KT from ${mission.wind.fromDeg}° (W→E • ${driftStr})</span><strong>+${mission.crosswindBonus || 0}</strong>`;
    } else {
      crosswindLine.innerHTML = `<span>Crosswind • 0 KT (${mission.wind ? mission.wind.speedKts : 0} KT RWY 36 Headwind)</span><strong>Calm</strong>`;
    }
  }

  const objLabel = mission.id === 0 ? `Rings (${mission.ringsCleared}/8)` : mission.id === 1 ? `Mail Drops (${mission.zonesDelivered}/5)` : `Pattern Gates (${mission.ringsCleared}/4)`;
  scoreBreakdown.innerHTML = [
    `<div class="score-row"><span>${objLabel}</span><strong>+${mission.objectiveScore}</strong></div>`,
    `<div class="score-row"><span>Landing (${grade})</span><strong>+${mission.landingScore}</strong></div>`,
    `<div class="score-row"><span>Fuel Bonus (${Math.round(plane.fuel)}%)</span><strong>+${mission.fuelBonus}</strong></div>`,
    `<div class="score-row"><span>Hull Bonus (${Math.round(plane.hull)}%)</span><strong>+${mission.hullBonus}</strong></div>`,
  ].join('');

  byId('next-sortie-btn').textContent = success ? 'Sortie Progression (Enter)' : 'Fly Again (Enter)';
  syncPanels();
}

function handleActions() {
  const actions = input.consumeActions();
  for (const action of actions) {
    audio.unlock();

    if (action.type === 'toggleMute') {
      audio.toggleMute();
    } else if (action.type === 'toggleInvert') {
      showMissionBanner(
        mission,
        action.value ? 'Pitch Controls: SIM STICK (↓ Pull Up)' : 'Pitch Controls: NORMAL (↑ Climb)',
        'info',
        1.8
      );
    } else if (action.type === 'toggleCamera') {
      camera.mode = camera.mode === 'chase' ? 'cockpit' : 'chase';
      updateChaseCamera(camera, plane, world, 0.25);
    } else if (action.type === 'selectMission') {
      if (mode === 'menu') loadMissionPreview(action.value);
      else if (mode === 'progression') {
        if (isSortieUnlocked(campaignProgress, action.value)) openProgressionView(action.value);
        else startSortie(action.value);
      } else startSortie(action.value);
    } else if (action.type === 'confirm') {
      if (mode === 'menu') {
        startSortie(selectedMissionIndex);
      } else if (mode === 'progression') {
        if (isSortieUnlocked(campaignProgress, selectedMissionIndex)) {
          startSortie(selectedMissionIndex);
        }
      } else if (mode === 'paused') {
        mode = 'fly';
        syncPanels();
      } else if (mode === 'ended') {
        if (mission.completed && !mission.failed) {
          openProgressionView((lastPlayedMissionIndex + 1) % MISSIONS.length);
        } else {
          startSortie(lastPlayedMissionIndex);
        }
      }
    } else if (action.type === 'restart') {
      startSortie(mode === 'progression' ? lastPlayedMissionIndex : selectedMissionIndex);
    } else if (action.type === 'pause') {
      if (mode === 'fly' || mode === 'paused') {
        mode = mode === 'fly' ? 'paused' : 'fly';
        syncPanels();
      }
    } else if (action.type === 'menu') {
      if (mode !== 'menu') {
        mode = 'menu';
        loadMissionPreview(selectedMissionIndex);
      }
    } else if (action.type === 'dropParcel' && mode === 'fly') {
      dropMailParcel(mission, plane, audio);
    }
  }

  if (mode === 'menu' && input.anyFlightInput) {
    startSortie(selectedMissionIndex);
  }
}

function stepMenuBackdrop(dt) {
  plane.propAngle = (plane.propAngle + 42 * dt) % (Math.PI * 2);
  plane.slipPhase = (plane.slipPhase + plane.speed * dt) % 10000;
  plane.roll = 0.26 * Math.sin(worldTime * 0.55) + 0.14;
  plane.pitch = 0.02 * Math.cos(worldTime * 0.7);
  plane.aileron = Math.cos(worldTime * 0.55) * 0.28;
  updateChaseCamera(camera, plane, world, dt);
}

function stepSimulation(dt) {
  worldTime += dt;
  handleActions();

  if (mode === 'menu' || mode === 'progression') {
    stepMenuBackdrop(dt);
    audio.updateFlightSound({ active: false, dt });
    return;
  }

  if (mode === 'paused') {
    audio.updateFlightSound({ paused: true, dt });
    return;
  }

  if (mode === 'fly') {
    stepFlightPhysics(plane, input, world, dt, {
      wind: mission.wind,
      onTouchdown: (td) => recordRunwayTouchdown(mission, plane, td, audio),
      onImpact: (severity, reason) => {
        audio.playImpact(severity);
        showMissionBanner(mission, `HULL DAMAGE — ${reason}`, 'danger', 2.2);
      },
      onWaterSplash: (wx, wz, scale) => {
        spawnSurfaceEffect(mission, 'splash', wx, 0.15, wz, scale);
      },
      onDustPuff: (dx, dy, dz, scale) => {
        spawnSurfaceEffect(mission, 'dust', dx, dy, dz, scale);
      },
      onRefuel: () => {
        audio.playRefuelTick();
      },
    });

    updateMission(mission, plane, world, audio, dt);
    updateChaseCamera(camera, plane, world, dt);

    audio.updateFlightSound({
      rpm: plane.rpm,
      speed: plane.speed,
      rollRate: plane.rollRate,
      onGround: plane.onGround,
      stallWarning: plane.stallWarning,
      paused: false,
      active: !plane.crashed,
      dt,
    });

    if (mission.completed || mission.failed) {
      openResultDebrief();
    }
  } else if (mode === 'ended') {
    stepFlightPhysics(plane, { pitch: 0, roll: 0, throttleDelta: -1, brake: true }, world, dt, { wind: mission.wind });
    updateMission(mission, plane, world, null, dt);
    updateChaseCamera(camera, plane, world, dt);
    audio.updateFlightSound({ active: false, dt });
  }
}

function renderFrame() {
  lastProjection = renderWorldScene(ctx, {
    width: viewportWidth,
    height: viewportHeight,
    camera,
    plane,
    world,
    mission,
    worldTime,
  });

  renderFlightHud(ctx, viewportWidth, viewportHeight, {
    plane,
    mission,
    projection: lastProjection,
    camera,
    audio,
    input,
    mode,
  });
}

missionButtonsWrap.addEventListener('click', (event) => {
  const btn = event.target.closest('.mission-btn');
  if (!btn) return;
  audio.unlock();
  loadMissionPreview(Number(btn.dataset.mission));
});

missionButtonsWrap.addEventListener('dblclick', (event) => {
  const btn = event.target.closest('.mission-btn');
  if (!btn) return;
  startSortie(Number(btn.dataset.mission));
});

document.getElementById('start-sortie-btn').addEventListener('click', () => input.triggerAction('confirm'));
document.getElementById('open-progression-btn').addEventListener('click', () => {
  audio.unlock();
  openProgressionView(selectedMissionIndex);
});
document.getElementById('prog-launch-btn').addEventListener('click', () => input.triggerAction('confirm'));
document.getElementById('prog-retry-btn').addEventListener('click', () => input.triggerAction('restart'));
document.getElementById('prog-menu-btn').addEventListener('click', () => input.triggerAction('menu'));
progElements.grid.addEventListener('click', (event) => {
  const card = event.target.closest('.prog-card');
  if (!card) return;
  audio.unlock();
  const idx = Number(card.dataset.sortie);
  if (isSortieUnlocked(campaignProgress, idx)) {
    openProgressionView(idx);
  } else if (progElements.hint) {
    progElements.hint.textContent = `Sortie ${idx + 1} is locked — complete Sortie ${idx} first!`;
  }
});
progElements.grid.addEventListener('dblclick', (event) => {
  const card = event.target.closest('.prog-card');
  if (!card) return;
  const idx = Number(card.dataset.sortie);
  if (isSortieUnlocked(campaignProgress, idx)) startSortie(idx);
});
document.getElementById('resume-btn').addEventListener('click', () => input.triggerAction('pause'));
document.getElementById('pause-restart-btn').addEventListener('click', () => input.triggerAction('restart'));
document.getElementById('pause-menu-btn').addEventListener('click', () => input.triggerAction('menu'));
document.getElementById('next-sortie-btn').addEventListener('click', () => input.triggerAction('confirm'));
document.getElementById('retry-sortie-btn').addEventListener('click', () => input.triggerAction('restart'));
document.getElementById('result-menu-btn').addEventListener('click', () => {
  audio.unlock();
  openProgressionView(selectedMissionIndex);
});

window.addEventListener('resize', () => {
  resizeCanvas();
  renderFrame();
});

// Clean inspection / deterministic driver hook for automated verification
window.skylineCourier = {
  getState: () => ({ mode, selectedMissionIndex, plane, camera, mission, worldTime, campaignProgress }),
  startMission: (idx) => {
    startSortie(idx);
    renderFrame();
  },
  openMenu: (idx = 0) => {
    mode = 'menu';
    loadMissionPreview(idx);
    renderFrame();
  },
  openProgression: (idx = selectedMissionIndex) => {
    openProgressionView(idx);
    renderFrame();
  },
  setProgression: (snapshot = {}) => {
    setCampaignSnapshot(campaignProgress, snapshot);
    syncPanels();
    renderFrame();
  },
  openDebrief: () => {
    openResultDebrief();
    renderFrame();
  },
  setPose: (overrides = {}) => {
    Object.assign(plane, overrides);
    if (overrides.onGround === undefined && plane.y > 12) {
      plane.onGround = false;
      plane.onRunway = false;
    }
    const { forward } = computeAircraftBasis(plane);
    const w = !plane.onGround && mission && mission.wind ? mission.wind : { vx: 0, vz: 0 };
    if (overrides.vx === undefined) plane.vx = forward.x * plane.speed + (w.vx || 0);
    if (overrides.vy === undefined) plane.vy = forward.y * plane.speed;
    if (overrides.vz === undefined) plane.vz = forward.z * plane.speed + (w.vz || 0);
    plane.verticalSpeed = plane.vy;
    if (overrides.snapCamera !== false) {
      camera = createChaseCamera(plane);
      if (overrides.cameraMode) camera.mode = overrides.cameraMode;
      for (let i = 0; i < 14; i++) updateChaseCamera(camera, plane, world, 0.05);
    }
    updateMission(mission, plane, world, null, 0.016);
    renderFrame();
  },
  dropParcel: () => {
    dropMailParcel(mission, plane, null);
    renderFrame();
  },
  step: (dt = 1 / 60, steps = 1) => {
    for (let i = 0; i < steps; i++) stepSimulation(dt);
    renderFrame();
  },
};

resizeCanvas();
loadMissionPreview(0);
updateChaseCamera(camera, plane, world, 0.5);
renderFrame();

let prevTimestamp = performance.now();
function frameLoop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - prevTimestamp) / 1000));
  prevTimestamp = now;
  stepSimulation(dt);
  renderFrame();
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
