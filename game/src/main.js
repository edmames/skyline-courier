// Boot, HiDPI canvas loop, state machine (menu/fly/paused/ended), and UI wiring.

import { createInputController } from './input.js';
import { createFlightAudio } from './audio.js';
import { createArchipelago } from './terrain.js';
import {
  computeAircraftBasis,
  createAircraftState,
  createChaseCamera,
  stepFlightPhysics,
  updateChaseCamera,
} from './flight-model.js';
import { renderWorldScene } from './render.js';
import { renderFlightHud } from './hud.js';
import {
  MISSIONS,
  createMissionState,
  dropMailParcel,
  recordRunwayTouchdown,
  showMissionBanner,
  spawnSurfaceEffect,
  updateMission,
} from './missions.js';

const canvas = document.getElementById('flight-canvas');
const ctx = canvas.getContext('2d');

const menuPanel = document.getElementById('menu-panel');
const pausePanel = document.getElementById('pause-panel');
const resultPanel = document.getElementById('result-panel');
const resultBadge = document.getElementById('result-badge');
const resultTitle = document.getElementById('result-title');
const resultReason = document.getElementById('result-reason');
const scoreBreakdown = document.getElementById('score-breakdown');
const missionButtonsWrap = document.getElementById('mission-buttons');

const world = createArchipelago();
const input = createInputController(window);
const audio = createFlightAudio();

let selectedMissionIndex = 0;
let mode = 'menu'; // 'menu' | 'fly' | 'paused' | 'ended'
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
  pausePanel.classList.toggle('hidden', mode !== 'paused');
  resultPanel.classList.toggle('hidden', mode !== 'ended');

  const buttons = missionButtonsWrap.querySelectorAll('.mission-btn');
  buttons.forEach((btn) => {
    const idx = Number(btn.dataset.mission);
    btn.classList.toggle('selected', idx === selectedMissionIndex);
  });
}

function loadMissionPreview(index) {
  selectedMissionIndex = ((index % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
  mission = createMissionState(selectedMissionIndex, world);
  const previewSpawn =
    selectedMissionIndex === 2
      ? {
          x: 0,
          y: 44,
          z: -985,
          yaw: 0.04,
          pitch: -0.04,
          roll: 0.16,
          speed: 44,
          throttle: 0.56,
          onGround: false,
          fuel: 86,
        }
      : mission.spawn;
  plane = createAircraftState(previewSpawn);
  camera = createChaseCamera(plane);
  syncPanels();
}

function startSortie(index = selectedMissionIndex) {
  selectedMissionIndex = ((index % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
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

function openResultDebrief() {
  mode = 'ended';
  const success = mission.completed && !mission.failed;
  resultBadge.textContent = success ? 'Sortie Complete' : 'Sortie Ended';
  resultBadge.className = `result-badge ${success ? 'badge-success' : 'badge-crash'}`;
  resultTitle.textContent = success
    ? `${mission.title} — ${mission.landingGrade || 'COMPLETE'}`
    : 'Aircraft Down';
  resultReason.textContent = mission.endReason;

  const objLabel =
    mission.id === 0
      ? `Rings Cleared (${mission.ringsCleared}/8)`
      : mission.id === 1
        ? `Mail Drops (${mission.zonesDelivered}/5)`
        : `Traffic Pattern (${mission.ringsCleared}/4)`;

  scoreBreakdown.innerHTML = [
    `<div class="score-row"><span>${objLabel}</span><span>+${mission.objectiveScore}</span></div>`,
    `<div class="score-row"><span>Landing Grade (${mission.landingGrade || 'N/A'})</span><span>+${mission.landingScore}</span></div>`,
    `<div class="score-row"><span>Fuel Reserve (${Math.round(plane.fuel)}%)</span><span>+${mission.fuelBonus}</span></div>`,
    `<div class="score-row"><span>Hull Integrity (${Math.round(plane.hull)}%)</span><span>+${mission.hullBonus}</span></div>`,
    `<div class="score-row total"><span>Total Sortie Score</span><span>${mission.score}</span></div>`,
  ].join('');

  const nextBtn = document.getElementById('next-sortie-btn');
  nextBtn.textContent = success ? 'Next Sortie (Enter)' : 'Fly Again (Enter)';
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
      if (mode === 'menu') {
        loadMissionPreview(action.value);
      } else {
        startSortie(action.value);
      }
    } else if (action.type === 'confirm') {
      if (mode === 'menu') {
        startSortie(selectedMissionIndex);
      } else if (mode === 'paused') {
        mode = 'fly';
        syncPanels();
      } else if (mode === 'ended') {
        const nextIdx = mission.completed ? (selectedMissionIndex + 1) % MISSIONS.length : selectedMissionIndex;
        startSortie(nextIdx);
      }
    } else if (action.type === 'restart') {
      startSortie(selectedMissionIndex);
    } else if (action.type === 'pause') {
      if (mode === 'fly') {
        mode = 'paused';
        syncPanels();
      } else if (mode === 'paused') {
        mode = 'fly';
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

  // Allow immediate launch from dispatch menu if pilot pushes flight stick / throttle
  if (mode === 'menu' && input.anyFlightInput) {
    startSortie(selectedMissionIndex);
  }
}

function stepMenuBackdrop(dt) {
  // Gentle banking showcase in chase view keeping the target ring/runway & volcano ahead
  plane.propAngle = (plane.propAngle + 42 * dt) % (Math.PI * 2);
  plane.roll = 0.26 * Math.sin(worldTime * 0.55) + 0.14;
  plane.pitch = 0.02 * Math.cos(worldTime * 0.7);
  plane.aileron = Math.cos(worldTime * 0.55) * 0.28;
  updateChaseCamera(camera, plane, world, dt);
}

function stepSimulation(dt) {
  worldTime += dt;
  handleActions();

  if (mode === 'menu') {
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
    stepFlightPhysics(plane, { pitch: 0, roll: 0, throttleDelta: -1, brake: true }, world, dt);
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

// Wire DOM buttons
missionButtonsWrap.addEventListener('click', (event) => {
  const btn = event.target.closest('.mission-btn');
  if (!btn) return;
  const idx = Number(btn.dataset.mission);
  audio.unlock();
  loadMissionPreview(idx);
});

missionButtonsWrap.addEventListener('dblclick', (event) => {
  const btn = event.target.closest('.mission-btn');
  if (!btn) return;
  startSortie(Number(btn.dataset.mission));
});

document.getElementById('start-sortie-btn').addEventListener('click', () => {
  input.triggerAction('confirm');
});
document.getElementById('resume-btn').addEventListener('click', () => {
  input.triggerAction('pause');
});
document.getElementById('pause-restart-btn').addEventListener('click', () => {
  input.triggerAction('restart');
});
document.getElementById('pause-menu-btn').addEventListener('click', () => {
  input.triggerAction('menu');
});
document.getElementById('next-sortie-btn').addEventListener('click', () => {
  input.triggerAction('confirm');
});
document.getElementById('retry-sortie-btn').addEventListener('click', () => {
  input.triggerAction('restart');
});
document.getElementById('result-menu-btn').addEventListener('click', () => {
  input.triggerAction('menu');
});

window.addEventListener('resize', () => {
  resizeCanvas();
  renderFrame();
});

// Clean inspection / deterministic driver hook for automated verification
window.skylineCourier = {
  getState: () => ({ mode, selectedMissionIndex, plane, camera, mission, worldTime }),
  startMission: (idx) => {
    startSortie(idx);
    renderFrame();
  },
  openMenu: (idx = 0) => {
    mode = 'menu';
    loadMissionPreview(idx);
    renderFrame();
  },
  setPose: (overrides = {}) => {
    Object.assign(plane, overrides);
    if (overrides.onGround === undefined && plane.y > 12) {
      plane.onGround = false;
      plane.onRunway = false;
    }
    const { forward } = computeAircraftBasis(plane);
    if (overrides.vx === undefined) plane.vx = forward.x * plane.speed;
    if (overrides.vy === undefined) plane.vy = forward.y * plane.speed;
    if (overrides.vz === undefined) plane.vz = forward.z * plane.speed;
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

// Boot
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
