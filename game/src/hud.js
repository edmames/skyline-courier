// Aviation HUD: round analog gauges (airspeed, altimeter, artificial horizon, fuel),
// compass tape, 3D guide arrow, hull damage bar, parcel sight pipper, and panels.

import { FEET_PER_METER, KNOTS_PER_MPS } from './flight-model.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function renderFlightHud(ctx, width, height, state) {
  const { plane, mission, projection, camera, audio, input, mode } = state;

  ctx.save();

  // Damage flash vignette on hard contact
  if (plane.damageFlash > 0.02) {
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.25,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(220, 38, 28, 0)');
    vig.addColorStop(1, `rgba(220, 38, 28, ${(plane.damageFlash * 0.45).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Ballistic Mail Drop Sight Pipper projected onto ground/sea
  if (mission && mission.sightPoint && projection && mode === 'fly') {
    const sp = projection.projectPoint(
      mission.sightPoint.x,
      mission.sightPoint.y,
      mission.sightPoint.z
    );
    if (sp) {
      const r = clamp(sp.scale * 10, 10, 34);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 226, 112, 0.92)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(sp.sx - 6, sp.sy);
      ctx.lineTo(sp.sx + 6, sp.sy);
      ctx.moveTo(sp.sx, sp.sy - 6);
      ctx.lineTo(sp.sx, sp.sy + 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Top-Center Compass Tape + Digital Heading + Target Guide Arrow
  drawCompassTape(ctx, width, plane, mission);
  if (mission && mission.arrowTarget && projection) {
    drawObjectiveGuideArrow(ctx, width, height, plane, mission.arrowTarget, projection);
  }

  // Top-Left Mission Objective Panel & Top-Right Score Panel
  drawMissionObjectivePanel(ctx, mission);
  drawScoreAndStatusPanel(ctx, width, plane, mission, camera, audio, input);

  // Center Stall / Event Callouts
  drawFlightCallouts(ctx, width, height, plane, mission, mode);

  // Bottom Aviation Instrument Cluster (Flown Analog Dials + Clean Digital Readouts)
  const gaugeScale = clamp(Math.min(width / 1280, height / 720), 0.76, 1.08);
  const dialR = Math.round(54 * gaugeScale);
  const bottomY = height - dialR - Math.round(16 * gaugeScale);
  const padX = Math.round(22 * gaugeScale);

  // Left Pair: Airspeed Indicator & Altimeter
  const airspeedX = padX + dialR;
  const altimeterX = airspeedX + dialR * 2 + Math.round(16 * gaugeScale);
  drawAirspeedGauge(ctx, airspeedX, bottomY, dialR, plane.speed * KNOTS_PER_MPS);
  drawAltimeterGauge(ctx, altimeterX, bottomY, dialR, plane.y * FEET_PER_METER, plane.y);

  // Right Pair: Artificial Horizon & Fuel/Hull Systems Gauge
  const systemsX = width - padX - dialR;
  const horizonX = systemsX - dialR * 2 - Math.round(16 * gaugeScale);
  drawArtificialHorizon(ctx, horizonX, bottomY, dialR, plane.pitch, plane.roll);
  drawFuelAndHullCluster(ctx, systemsX, bottomY, dialR, plane);

  ctx.restore();
}

function drawCompassTape(ctx, width, plane, mission) {
  const tapeW = Math.min(350, width * 0.34);
  const tapeH = 32;
  const x0 = (width - tapeW) * 0.5;
  const y0 = 12;

  const headingDeg = (((plane.yaw * 180) / Math.PI) % 360 + 360) % 360;

  ctx.save();
  roundRectPath(ctx, x0, y0, tapeW, tapeH, 7);
  ctx.fillStyle = 'rgba(12, 23, 34, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 240, 220, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.clip();

  const pxPerDeg = tapeW / 110;
  const centerX = width * 0.5;
  const startDeg = Math.floor((headingDeg - 60) / 5) * 5;
  const endDeg = Math.ceil((headingDeg + 60) / 5) * 5;

  const cardinals = {
    0: 'N',
    45: 'NE',
    90: 'E',
    135: 'SE',
    180: 'S',
    225: 'SW',
    270: 'W',
    315: 'NW',
  };

  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';

  for (let d = startDeg; d <= endDeg; d += 5) {
    const rel = d - headingDeg;
    const tx = centerX + rel * pxPerDeg;
    const norm = ((d % 360) + 360) % 360;
    const major = norm % 15 === 0;

    ctx.strokeStyle = major ? 'rgba(248, 240, 220, 0.85)' : 'rgba(248, 240, 220, 0.42)';
    ctx.lineWidth = major ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y0 + tapeH);
    ctx.lineTo(tx, y0 + tapeH - (major ? 9 : 5));
    ctx.stroke();

    if (cardinals[norm]) {
      ctx.fillStyle = norm === 0 ? '#ff7b6b' : '#f6c45c';
      ctx.fillText(cardinals[norm], tx, y0 + 14);
    } else if (norm % 30 === 0) {
      ctx.fillStyle = 'rgba(248, 240, 220, 0.82)';
      ctx.fillText(String(norm / 10).padStart(2, '0'), tx, y0 + 14);
    }
  }

  // Target bearing marker on compass tape
  if (mission && mission.arrowTarget) {
    const brgRad = Math.atan2(
      mission.arrowTarget.x - plane.x,
      mission.arrowTarget.z - plane.z
    );
    const brgDeg = (((brgRad * 180) / Math.PI) % 360 + 360) % 360;
    let diff = ((brgDeg - headingDeg + 540) % 360) - 180;
    diff = clamp(diff, -52, 52);
    const bx = centerX + diff * pxPerDeg;
    ctx.fillStyle = '#ffcf54';
    ctx.beginPath();
    ctx.moveTo(bx, y0 + tapeH - 2);
    ctx.lineTo(bx - 5, y0 + tapeH - 9);
    ctx.lineTo(bx + 5, y0 + tapeH - 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Center lubber triangle + digital HDG readout pill
  ctx.fillStyle = '#f6b94d';
  ctx.beginPath();
  ctx.moveTo(centerX, y0 + 5);
  ctx.lineTo(centerX - 5, y0 - 1);
  ctx.lineTo(centerX + 5, y0 - 1);
  ctx.closePath();
  ctx.fill();

  const boxW = 78;
  roundRectPath(ctx, centerX - boxW * 0.5, y0 + tapeH + 3, boxW, 19, 5);
  ctx.fillStyle = 'rgba(12, 23, 34, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 185, 77, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#f8f0dc';
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  const shownDeg = Math.round(headingDeg) % 360;
  ctx.fillText(`HDG ${String(shownDeg === 0 ? 360 : shownDeg).padStart(3, '0')}°`, centerX, y0 + tapeH + 16);
}

function drawObjectiveGuideArrow(ctx, width, height, plane, target, projection) {
  const dx = target.x - plane.x;
  const dy = target.y - plane.y;
  const dz = target.z - plane.z;
  const dist = Math.round(Math.hypot(dx, dy, dz));

  const cx = dx * projection.camRight.x + dy * projection.camRight.y + dz * projection.camRight.z;
  const cy = dx * projection.camUp.x + dy * projection.camUp.y + dz * projection.camUp.z;
  const cz = dx * projection.camForward.x + dy * projection.camForward.y + dz * projection.camForward.z;

  const angle = Math.atan2(cx, cy);
  const arrowX = width * 0.5;
  const arrowY = 86;

  ctx.save();
  ctx.translate(arrowX, arrowY);
  // Rotate chevron toward target direction in screen plane
  const dirAngle = cz > 0 && Math.hypot(cx, cy) < cz * 0.14 ? 0 : angle;
  ctx.rotate(dirAngle);

  ctx.fillStyle = '#ffcf54';
  ctx.strokeStyle = '#1b242e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-9, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.font = '700 11px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe596';
  ctx.fillText(`${target.label} • ${dist}m`, arrowX, arrowY + 21);

  // Subtle target bracket directly on-screen when visible
  const tp = projection.projectPoint(target.x, target.y, target.z);
  if (tp && tp.sx > 30 && tp.sx < width - 30 && tp.sy > 30 && tp.sy < height - 30) {
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.72)';
    ctx.lineWidth = 1.5;
    const b = 9;
    ctx.strokeRect(tp.sx - b, tp.sy - b, b * 2, b * 2);
  }
}

function drawMissionObjectivePanel(ctx, mission) {
  if (!mission) return;
  const x = 16;
  const y = 14;
  const w = 316;
  const h = 68;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(12, 23, 34, 0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 240, 220, 0.26)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Warm gold mission accent bar
  ctx.fillStyle = '#f6b94d';
  ctx.fillRect(x, y + 8, 3.5, h - 16);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f6b94d';
  ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(`SORTIE ${mission.id + 1} • ${mission.code}`, x + 12, y + 17);

  ctx.fillStyle = '#f8f0dc';
  ctx.font = '700 13px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(mission.objectiveText, x + 12, y + 36, w - 22);

  ctx.fillStyle = 'rgba(248, 240, 220, 0.76)';
  ctx.font = '11px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText(mission.detailText, x + 12, y + 54, w - 22);
  ctx.restore();
}

function drawScoreAndStatusPanel(ctx, width, plane, mission, camera, audio, input) {
  const w = 206;
  const h = 68;
  const x = width - w - 16;
  const y = 14;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(12, 23, 34, 0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 240, 220, 0.26)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(248, 240, 220, 0.72)';
  ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('SORTIE SCORE', x + 12, y + 17);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffcf54';
  ctx.font = '800 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  const scoreStr = String(mission ? mission.score : 0).padStart(5, '0');
  ctx.fillText(scoreStr, x + w - 12, y + 36);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(248, 240, 220, 0.78)';
  ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  const camTag = camera.mode === 'cockpit' ? 'COCKPIT' : 'CHASE';
  const sndTag = audio.isMuted() ? 'MUTE' : 'SND';
  const invTag = input.invertPitch ? 'INV' : 'NRM';
  ctx.fillText(`CAM:${camTag}[C] • ${sndTag}[M] • ${invTag}[I]`, x + 12, y + 55, w - 20);
  ctx.restore();
}

function drawFlightCallouts(ctx, width, height, plane, mission, mode) {
  const cx = width * 0.5;

  // Stall warning banner
  if (plane.stallWarning && !plane.onGround && !plane.crashed && mode === 'fly') {
    const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.015);
    const bw = 236;
    const bh = 28;
    ctx.save();
    roundRectPath(ctx, cx - bw * 0.5, height - 156, bw, bh, 6);
    ctx.fillStyle = `rgba(212, 46, 34, ${(0.84 * pulse).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = '#ffd29d';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fff9ee';
    ctx.font = '800 12px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL WARNING — LOWER NOSE / ADD POWER', cx, height - 138);
    ctx.restore();
  }

  // Mission feedback banner (ring chime, parcel hit, landing grade, refuel)
  if (mission && mission.bannerTimer > 0 && mission.bannerText) {
    const alpha = Math.min(1, mission.bannerTimer * 1.8);
    ctx.save();
    ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
    const tw = Math.min(width - 48, Math.max(250, ctx.measureText(mission.bannerText).width + 34));
    const by = mode === 'menu' ? height - 154 : 118;
    roundRectPath(ctx, cx - tw * 0.5, by, tw, 30, 7);

    const bg =
      mission.bannerTone === 'good'
        ? `rgba(22, 88, 58, ${(0.86 * alpha).toFixed(3)})`
        : mission.bannerTone === 'danger'
          ? `rgba(148, 32, 26, ${(0.9 * alpha).toFixed(3)})`
          : mission.bannerTone === 'warn'
            ? `rgba(136, 86, 20, ${(0.86 * alpha).toFixed(3)})`
            : `rgba(16, 32, 46, ${(0.84 * alpha).toFixed(3)})`;
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 232, 172, ${(0.55 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 250, 235, ${alpha.toFixed(3)})`;
    ctx.textAlign = 'center';
    ctx.fillText(mission.bannerText, cx, by + 19, tw - 18);
    ctx.restore();
  }
}

function drawInstrumentBezel(ctx, cx, cy, r) {
  // Outer brushed bezel + 4 mounting screws
  ctx.save();
  ctx.fillStyle = 'rgba(18, 28, 38, 0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fill();

  const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rimGrad.addColorStop(0, '#6e7b88');
  rimGrad.addColorStop(0.5, '#2b3642');
  rimGrad.addColorStop(1, '#505c68');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  for (const [sx, sy] of [
    [-0.76, -0.76],
    [0.76, -0.76],
    [-0.76, 0.76],
    [0.76, 0.76],
  ]) {
    ctx.fillStyle = '#47525e';
    ctx.beginPath();
    ctx.arc(cx + sx * r, cy + sy * r, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dial face
  const faceGrad = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
  faceGrad.addColorStop(0, '#202d3a');
  faceGrad.addColorStop(1, '#121a23');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGlassHighlight(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.clip();

  const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.4, cy + r * 0.4);
  sheen.addColorStop(0, 'rgba(255, 252, 240, 0.19)');
  sheen.addColorStop(0.42, 'rgba(255, 252, 240, 0.04)');
  sheen.addColorStop(0.48, 'rgba(255, 252, 240, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function drawAirspeedGauge(ctx, cx, cy, r, speedKts) {
  drawInstrumentBezel(ctx, cx, cy, r);

  const minKt = 20;
  const maxKt = 160;
  const startAng = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  const ktToAngle = (kt) => startAng + clamp((kt - minKt) / (maxKt - minKt), 0, 1) * sweep;

  ctx.save();
  // Operating speed arcs (white stall/flap, green normal, yellow caution, red Vne)
  const drawArcBand = (k0, k1, color, widthPx) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = widthPx;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5.5, ktToAngle(k0), ktToAngle(k1));
    ctx.stroke();
  };
  drawArcBand(42, 65, 'rgba(245, 245, 245, 0.75)', 3.2);
  drawArcBand(55, 125, '#3fd47a', 4);
  drawArcBand(125, 148, '#f5bc42', 4);
  drawArcBand(148, 154, '#f0483e', 5);

  // Radial ticks & numbers
  ctx.font = `700 ${Math.max(8, Math.round(r * 0.17))}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let kt = 20; kt <= 160; kt += 10) {
    const a = ktToAngle(kt);
    const major = kt % 20 === 0;
    const rOuter = r - 3;
    const rInner = r - (major ? 11 : 7);
    ctx.strokeStyle = major ? '#f8f0dc' : 'rgba(248, 240, 220, 0.5)';
    ctx.lineWidth = major ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
    ctx.stroke();

    if (major && kt >= 40 && kt < 160) {
      const rl = r - 19;
      ctx.fillStyle = 'rgba(248, 240, 220, 0.88)';
      ctx.fillText(String(kt), cx + Math.cos(a) * rl, cy + Math.sin(a) * rl);
    }
  }

  ctx.fillStyle = 'rgba(248, 240, 220, 0.65)';
  ctx.font = `800 ${Math.max(7, Math.round(r * 0.15))}px "Trebuchet MS", sans-serif`;
  ctx.fillText('AIRSPEED', cx, cy - r * 0.28);

  // Digital KTS drum window
  roundRectPath(ctx, cx - r * 0.44, cy + r * 0.24, r * 0.88, r * 0.31, 4);
  ctx.fillStyle = '#0b1219';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 185, 77, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#7cf5b5';
  ctx.font = `700 ${Math.max(9, Math.round(r * 0.2))}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(`${Math.round(speedKts)} KT`, cx, cy + r * 0.4);

  // Pointer needle
  const needleAng = ktToAngle(speedKts);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(needleAng);
  ctx.fillStyle = '#f8f2e4';
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, -2.2);
  ctx.lineTo(r * 0.78, -1);
  ctx.lineTo(r * 0.84, 0);
  ctx.lineTo(r * 0.78, 1);
  ctx.lineTo(-r * 0.18, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#d83b2d';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawGlassHighlight(ctx, cx, cy, r);
}

function drawAltimeterGauge(ctx, cx, cy, r, altFeet, altMeters) {
  drawInstrumentBezel(ctx, cx, cy, r);

  ctx.save();
  ctx.font = `700 ${Math.max(8, Math.round(r * 0.17))}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 50; i++) {
    const a = -Math.PI * 0.5 + (i / 50) * Math.PI * 2;
    const major = i % 5 === 0;
    const rOuter = r - 3;
    const rInner = r - (major ? 11 : 6.5);
    ctx.strokeStyle = major ? '#f8f0dc' : 'rgba(248, 240, 220, 0.45)';
    ctx.lineWidth = major ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
    ctx.stroke();

    if (major && i !== 25) {
      const digit = i / 5;
      const rl = r - 19;
      ctx.fillStyle = 'rgba(248, 240, 220, 0.88)';
      ctx.fillText(String(digit), cx + Math.cos(a) * rl, cy + Math.sin(a) * rl);
    }
  }

  ctx.fillStyle = 'rgba(248, 240, 220, 0.65)';
  ctx.font = `800 ${Math.max(7, Math.round(r * 0.15))}px "Trebuchet MS", sans-serif`;
  ctx.fillText('ALTITUDE', cx, cy - r * 0.28);

  // Digital FT / M window
  roundRectPath(ctx, cx - r * 0.5, cy + r * 0.24, r * 1.0, r * 0.31, 4);
  ctx.fillStyle = '#0b1219';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 185, 77, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffdf85';
  ctx.font = `700 ${Math.max(8, Math.round(r * 0.18))}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(`${Math.max(0, Math.round(altFeet))}FT/${Math.max(0, Math.round(altMeters))}M`, cx, cy + r * 0.4);

  // Short 1,000-ft needle & long 100-ft needle
  const clampedFt = Math.max(0, altFeet);
  const thousandsAng = -Math.PI * 0.5 + ((clampedFt / 10000) % 1) * Math.PI * 2;
  const hundredsAng = -Math.PI * 0.5 + ((clampedFt / 1000) % 1) * Math.PI * 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(thousandsAng);
  ctx.fillStyle = '#f6b94d';
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, -3.2);
  ctx.lineTo(r * 0.48, -2.2);
  ctx.lineTo(r * 0.56, 0);
  ctx.lineTo(r * 0.48, 2.2);
  ctx.lineTo(-r * 0.12, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(hundredsAng);
  ctx.fillStyle = '#f8f2e4';
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, -1.8);
  ctx.lineTo(r * 0.82, 0);
  ctx.lineTo(-r * 0.16, 1.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#d83b2d';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawGlassHighlight(ctx, cx, cy, r);
}

function drawArtificialHorizon(ctx, cx, cy, r, pitch, roll) {
  drawInstrumentBezel(ctx, cx, cy, r);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-roll);

  const pitchPx = clamp((pitch / 0.75) * (r * 0.78), -r * 0.85, r * 0.85);

  // Sky half & warm earth half
  ctx.fillStyle = '#2d7fb8';
  ctx.fillRect(-r * 1.5, -r * 2 + pitchPx, r * 3, r * 2);
  ctx.fillStyle = '#8b5732';
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 2);

  ctx.strokeStyle = '#f8f2e4';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-r * 1.4, pitchPx);
  ctx.lineTo(r * 1.4, pitchPx);
  ctx.stroke();

  // Pitch ladder bars (±10°, ±20°)
  ctx.lineWidth = 1.2;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchPx - ((deg * Math.PI) / 180 / 0.75) * (r * 0.78);
    const halfSpan = Math.abs(deg) === 20 ? r * 0.28 : r * 0.18;
    ctx.beginPath();
    ctx.moveTo(-halfSpan, py);
    ctx.lineTo(halfSpan, py);
    ctx.stroke();
  }

  // Bank index pointer at top of gyro ball
  ctx.fillStyle = '#ffcf54';
  ctx.beginPath();
  ctx.moveTo(0, -r + 6);
  ctx.lineTo(-4, -r + 13);
  ctx.lineTo(4, -r + 13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Fixed bank ticks + miniature gull-wing aircraft reference symbol
  ctx.save();
  for (const bDeg of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
    const a = -Math.PI * 0.5 + (bDeg * Math.PI) / 180;
    const r0 = r - 4;
    const r1 = r - (bDeg % 30 === 0 ? 10 : 7);
    ctx.strokeStyle = '#f8f0dc';
    ctx.lineWidth = bDeg === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ffcf54';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.44, cy);
  ctx.lineTo(cx - r * 0.14, cy);
  ctx.lineTo(cx - r * 0.08, cy + 5);
  ctx.moveTo(cx + r * 0.44, cy);
  ctx.lineTo(cx + r * 0.14, cy);
  ctx.lineTo(cx + r * 0.08, cy + 5);
  ctx.stroke();

  ctx.fillStyle = '#ffcf54';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawGlassHighlight(ctx, cx, cy, r);
}

function drawFuelAndHullCluster(ctx, cx, cy, r, plane) {
  drawInstrumentBezel(ctx, cx, cy, r);

  ctx.save();
  // Upper Arc: Analog Fuel Gauge (E -> 1/2 -> F)
  const startA = Math.PI * 1.12;
  const endA = Math.PI * 1.88;
  const fuelRatio = clamp(plane.fuel / 100, 0, 1);

  ctx.lineWidth = 4.2;
  ctx.strokeStyle = '#e8483c';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.04, r - 9, startA, startA + (endA - startA) * 0.22);
  ctx.stroke();

  ctx.strokeStyle = '#f5bc42';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.04, r - 9, startA + (endA - startA) * 0.22, startA + (endA - startA) * 0.45);
  ctx.stroke();

  ctx.strokeStyle = '#3fd47a';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.04, r - 9, startA + (endA - startA) * 0.45, endA);
  ctx.stroke();

  ctx.font = `800 ${Math.max(7, Math.round(r * 0.14))}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillStyle = '#f8f0dc';
  ctx.textAlign = 'center';
  ctx.fillText('E', cx - r * 0.68, cy - r * 0.14);
  ctx.fillText('F', cx + r * 0.68, cy - r * 0.14);

  // Fuel pointer needle
  const fAng = startA + (endA - startA) * fuelRatio;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.04);
  ctx.lineTo(
    cx + Math.cos(fAng) * (r - 12),
    cy - r * 0.04 + Math.sin(fAng) * (r - 12)
  );
  ctx.stroke();
  ctx.fillStyle = '#d83b2d';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.04, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = plane.fuel < 22 ? '#ff7b6b' : '#ffe399';
  ctx.fillText(`FUEL ${Math.round(plane.fuel)}%`, cx, cy + r * 0.13);

  // Lower half: Hull Integrity Bar + Throttle Readout
  const barW = r * 1.24;
  const barX = cx - barW * 0.5;
  const hullRatio = clamp(plane.hull / 100, 0, 1);
  const hullColor =
    hullRatio > 0.6 ? '#46d882' : hullRatio > 0.32 ? '#f5bc42' : '#f0483e';

  ctx.fillStyle = 'rgba(248, 240, 220, 0.85)';
  ctx.fillText(`HULL ${Math.round(plane.hull)}%`, cx, cy + r * 0.32);

  roundRectPath(ctx, barX, cy + r * 0.39, barW, 6.5, 3.2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fill();
  if (hullRatio > 0) {
    roundRectPath(ctx, barX, cy + r * 0.39, barW * hullRatio, 6.5, 3.2);
    ctx.fillStyle = hullColor;
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(248, 240, 220, 0.75)';
  ctx.fillText(`THR ${Math.round(plane.throttle * 100)}%`, cx, cy + r * 0.62);
  ctx.restore();

  drawGlassHighlight(ctx, cx, cy, r);
}
