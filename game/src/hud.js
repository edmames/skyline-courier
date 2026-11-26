// Aviation HUD: flown analog gauges (airspeed, altimeter, artificial horizon, fuel),
// cockpit panel mounting with backlit dials, bold thumbnail-legible digital plates, and objective guidance.

import { FEET_PER_METER, KNOTS_PER_MPS } from './flight-model.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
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

function strokeLine(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function fillCircle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawBackingPlate(ctx, x, y, w, h, r, border = 'rgba(246, 185, 77, 0.72)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(4, 10, 17, 0.95)';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.9;
  ctx.stroke();
}

function crispText(ctx, text, x, y, fill, sw = 2.6, maxW) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(2, 6, 12, 0.94)';
  ctx.lineWidth = sw;
  if (maxW !== undefined) {
    ctx.strokeText(text, x, y, maxW);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y, maxW);
  } else {
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }
}

export function renderFlightHud(ctx, width, height, state) {
  const { plane, mission, projection, camera, audio, input, mode } = state;
  ctx.save();

  if (plane.damageFlash > 0.02) {
    const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, Math.min(width, height) * 0.25, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    vig.addColorStop(0, 'rgba(220, 38, 28, 0)');
    vig.addColorStop(1, `rgba(220, 38, 28, ${(plane.damageFlash * 0.45).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  if (mission && mission.sightPoint && projection && mode === 'fly') {
    const sp = projection.projectPoint(mission.sightPoint.x, mission.sightPoint.y, mission.sightPoint.z);
    if (sp) {
      const r = clamp(sp.scale * 10, 10, 34);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 226, 112, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      strokeLine(ctx, sp.sx - 6, sp.sy, sp.sx + 6, sp.sy);
      strokeLine(ctx, sp.sx, sp.sy - 6, sp.sx, sp.sy + 6);
      ctx.restore();
    }
  }

  drawCompassTape(ctx, width, plane, mission);
  drawWindReadout(ctx, width, plane, mission);
  if (mission && mission.arrowTarget && projection && mode !== 'ended') {
    drawGuideArrow(ctx, width, height, plane, mission.arrowTarget, projection);
  }
  if (mission && mission.id === 0 && projection && mode !== 'ended') {
    drawNextRingPointer(ctx, width, height, camera, mission, projection);
  }

  drawObjectivePanel(ctx, width, mission);
  drawScorePanel(ctx, width, plane, mission, camera, audio, input);
  drawScorePopups(ctx, width, mission);
  if (mode !== 'ended') drawFlightCallouts(ctx, width, height, plane, mission, mode);

  const scale = clamp(Math.min(width / 1280, height / 720), 0.76, 1.08);
  const speedKts = Math.max(0, Math.round(plane.speed * KNOTS_PER_MPS));
  const altFeet = Math.max(0, Math.round(plane.y * FEET_PER_METER));
  const backlit = camera.mode === 'cockpit' || Boolean(mission && mission.palette && mission.palette.nightGlow > 0.35);

  if (camera.mode === 'cockpit') {
    renderCockpitCluster(ctx, width, height, plane, speedKts, altFeet, scale);
  } else {
    const dialR = Math.round(52 * scale);
    const botY = height - dialR - Math.round(14 * scale);
    const padX = Math.round(22 * scale);
    const airX = padX + dialR, altX = airX + dialR * 2 + Math.round(18 * scale);

    drawAirspeedGauge(ctx, airX, botY, dialR, plane.speed * KNOTS_PER_MPS, backlit);
    drawAltimeterGauge(ctx, altX, botY, dialR, plane.y * FEET_PER_METER, plane.y, backlit);

    const plateY = botY - dialR - Math.round(46 * scale), plateH = Math.round(37 * scale);
    drawDigitalPlate(ctx, airX, plateY, Math.round(124 * scale), plateH, String(speedKts), 'KT', '#8cfac0', 'rgba(116,244,178,0.82)', scale);
    drawDigitalPlate(ctx, altX, plateY, Math.round(130 * scale), plateH, String(altFeet), 'FT', '#ffe494', 'rgba(246,185,77,0.85)', scale);

    const sysX = width - padX - dialR, horX = sysX - dialR * 2 - Math.round(16 * scale);
    drawArtificialHorizon(ctx, horX, botY, dialR, plane.pitch, plane.roll, backlit);
    drawFuelAndHullCluster(ctx, sysX, botY, dialR, plane, backlit);
  }
  ctx.restore();
}

function renderCockpitCluster(ctx, width, height, plane, speedKts, altFeet, scale) {
  const cx = width * 0.5, dialR = Math.round(54 * scale);
  const dialY = height - dialR - Math.round(14 * scale), stepX = Math.round(156 * scale);
  const xAir = Math.round(cx - stepX * 1.5), xHor = Math.round(cx - stepX * 0.5);
  const xAlt = Math.round(cx + stepX * 0.5), xSys = Math.round(cx + stepX * 1.5);

  drawAirspeedGauge(ctx, xAir, dialY, dialR, plane.speed * KNOTS_PER_MPS, true);
  drawArtificialHorizon(ctx, xHor, dialY, dialR, plane.pitch, plane.roll, true);
  drawAltimeterGauge(ctx, xAlt, dialY, dialR, plane.y * FEET_PER_METER, plane.y, true);
  drawFuelAndHullCluster(ctx, xSys, dialY, dialR, plane, true);

  const plateH = Math.round(34 * scale), plateY = dialY - dialR - plateH - Math.round(11 * scale);
  drawDigitalPlate(ctx, xAir, plateY, Math.round(124 * scale), plateH, String(speedKts), 'KT', '#8cfac0', 'rgba(116,244,178,0.86)', scale * 0.94);

  const bankDeg = Math.round((plane.roll * 180) / Math.PI);
  const attStr = Math.abs(bankDeg) < 2 ? 'LVL' : `${bankDeg > 0 ? 'R' : 'L'}${Math.abs(bankDeg)}°`;
  drawDigitalPlate(ctx, xHor, plateY, Math.round(122 * scale), plateH, attStr, 'BNK', '#86e5ff', 'rgba(134,229,255,0.78)', scale * 0.88);
  drawDigitalPlate(ctx, xAlt, plateY, Math.round(128 * scale), plateH, String(altFeet), 'FT', '#ffe494', 'rgba(246,185,77,0.88)', scale * 0.94);

  const vsiFpm = Math.round((plane.verticalSpeed * FEET_PER_METER * 60) / 10) * 10;
  drawDigitalPlate(ctx, xSys, plateY, Math.round(132 * scale), plateH, `${vsiFpm >= 0 ? '+' : ''}${clamp(vsiFpm, -3900, 3900)}`, 'FPM', '#ffd280', 'rgba(255,204,112,0.78)', scale * 0.84);

  const annW = Math.round(136 * scale), annH = Math.round(112 * scale);
  const annX = Math.max(Math.round(28 * scale), xAir - dialR - annW - Math.round(26 * scale)), annY = dialY - Math.round(annH * 0.52);
  drawBackingPlate(ctx, annX, annY, annW, annH, 7, 'rgba(126, 168, 204, 0.45)');
  ctx.font = `800 ${Math.max(8, Math.round(9.5 * scale))}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(248, 240, 220, 0.72)';
  ctx.fillText('AVIONICS BUS', annX + annW * 0.5, annY + Math.round(15 * scale));

  const lamps = [
    ['NAV / PNL LTS', '#46e88c', true],
    ['ALTNTR GEN', '#46e88c', plane.rpm > 0.12],
    ['FUEL BOOST', plane.fuel < 25 ? '#ff6859' : '#ffcf54', true],
    ['STALL HORN', '#ff594a', plane.stallWarning],
  ];
  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.max(8, Math.round(10 * scale))}px ${MONO}`;
  for (let i = 0; i < lamps.length; i++) {
    const [label, col, lit] = lamps[i], ly = annY + Math.round((31 + i * 21) * scale);
    ctx.fillStyle = lit ? col : 'rgba(90, 105, 120, 0.35)';
    fillCircle(ctx, annX + Math.round(14 * scale), ly - 3, Math.round(4.2 * scale));
    ctx.fillStyle = lit ? '#f8f2e2' : 'rgba(200, 210, 220, 0.42)';
    ctx.fillText(label, annX + Math.round(25 * scale), ly);
  }

  const thrW = Math.round(132 * scale), thrX = Math.min(width - thrW - Math.round(28 * scale), xSys + dialR + Math.round(26 * scale));
  drawBackingPlate(ctx, thrX, annY, thrW, annH, 7, 'rgba(246, 185, 77, 0.48)');
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.max(8, Math.round(9.5 * scale))}px ${SANS}`;
  ctx.fillStyle = '#f6b94d';
  ctx.fillText('THROTTLE • PROP', thrX + thrW * 0.5, annY + Math.round(15 * scale));

  const slotX = thrX + Math.round(38 * scale), slotTop = annY + Math.round(28 * scale), slotH = Math.round(62 * scale);
  roundRect(ctx, slotX - 5, slotTop, 10, slotH, 4);
  ctx.fillStyle = '#050a10';
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 240, 220, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const knobY = slotTop + (1 - clamp(plane.throttle, 0, 1)) * slotH;
  roundRect(ctx, slotX - 16, knobY - 6, 32, 12, 4);
  ctx.fillStyle = '#e24636';
  ctx.fill();
  ctx.strokeStyle = '#ffdca2';
  ctx.stroke();

  const tx = thrX + Math.round(92 * scale);
  ctx.font = `900 ${Math.max(10, Math.round(14 * scale))}px ${MONO}`;
  crispText(ctx, `${Math.round(plane.throttle * 100)}%`, tx, annY + Math.round(52 * scale), '#8cfac0', 2.2);
  ctx.font = `800 ${Math.max(8, Math.round(10.5 * scale))}px ${MONO}`;
  crispText(ctx, `${Math.round(plane.rpm * 2450)} RPM`, tx, annY + Math.round(74 * scale), '#ffe494', 2.0);
  ctx.fillStyle = 'rgba(248, 240, 220, 0.68)';
  ctx.fillText('W / S', tx, annY + Math.round(95 * scale));
}

function drawDigitalPlate(ctx, cx, y, w, h, numStr, unitStr, numColor, borderColor, scale) {
  drawBackingPlate(ctx, Math.round(cx - w * 0.5), y, w, h, 7, borderColor);
  const numPx = Math.max(17, Math.round(26 * scale)), unitPx = Math.max(11, Math.round(13.5 * scale));
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `900 ${numPx}px ${MONO}`;
  const numW = ctx.measureText(numStr).width;
  ctx.font = `900 ${unitPx}px ${MONO}`;
  const unitW = ctx.measureText(unitStr).width;
  const gap = Math.round(5 * scale), sx = cx - (numW + gap + unitW) * 0.5, my = y + h * 0.53;
  ctx.font = `900 ${numPx}px ${MONO}`;
  crispText(ctx, numStr, sx, my, numColor, 3.2);
  ctx.font = `900 ${unitPx}px ${MONO}`;
  crispText(ctx, unitStr, sx + numW + gap, my + 1, '#f8f0dc', 2.4);
  ctx.restore();
}

function drawCompassTape(ctx, width, plane, mission) {
  const tapeW = Math.min(356, width * 0.33), tapeH = 32, x0 = (width - tapeW) * 0.5, y0 = 12, centerX = width * 0.5;
  const headingDeg = (((plane.yaw * 180) / Math.PI) % 360 + 360) % 360;

  ctx.save();
  drawBackingPlate(ctx, x0, y0, tapeW, tapeH, 7, 'rgba(248, 240, 220, 0.42)');
  roundRect(ctx, x0, y0, tapeW, tapeH, 7);
  ctx.clip();

  const pxPerDeg = tapeW / 110;
  const startDeg = Math.floor((headingDeg - 60) / 5) * 5, endDeg = Math.ceil((headingDeg + 60) / 5) * 5;
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.font = `800 12px ${MONO}`;
  ctx.textAlign = 'center';

  for (let d = startDeg; d <= endDeg; d += 5) {
    const tx = centerX + (d - headingDeg) * pxPerDeg, norm = ((d % 360) + 360) % 360, major = norm % 15 === 0;
    ctx.strokeStyle = major ? 'rgba(248,240,220,0.92)' : 'rgba(248,240,220,0.46)';
    ctx.lineWidth = major ? 1.5 : 1;
    strokeLine(ctx, tx, y0 + tapeH, tx, y0 + tapeH - (major ? 9 : 5));
    if (cardinals[norm]) {
      ctx.fillStyle = norm === 0 ? '#ff7b6b' : '#ffcf54';
      ctx.fillText(cardinals[norm], tx, y0 + 14);
    } else if (norm % 30 === 0) {
      ctx.fillStyle = 'rgba(248,240,220,0.9)';
      ctx.fillText(String(norm / 10).padStart(2, '0'), tx, y0 + 14);
    }
  }

  if (mission && mission.arrowTarget) {
    const brgDeg = (((Math.atan2(mission.arrowTarget.x - plane.x, mission.arrowTarget.z - plane.z) * 180) / Math.PI) % 360 + 360) % 360;
    const bx = centerX + clamp(((brgDeg - headingDeg + 540) % 360) - 180, -52, 52) * pxPerDeg;
    ctx.fillStyle = '#ffcf54';
    ctx.beginPath();
    ctx.moveTo(bx, y0 + tapeH - 2);
    ctx.lineTo(bx - 5, y0 + tapeH - 9);
    ctx.lineTo(bx + 5, y0 + tapeH - 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#f6b94d';
  ctx.beginPath();
  ctx.moveTo(centerX, y0 + 6);
  ctx.lineTo(centerX - 5.5, y0 - 1);
  ctx.lineTo(centerX + 5.5, y0 - 1);
  ctx.closePath();
  ctx.fill();

  const boxW = 160, boxH = 34, boxY = y0 + tapeH + 4;
  drawBackingPlate(ctx, centerX - boxW * 0.5, boxY, boxW, boxH, 7, 'rgba(246, 185, 77, 0.84)');
  const shownDeg = Math.round(headingDeg) % 360;
  const degStr = `${String(shownDeg === 0 ? 360 : shownDeg).padStart(3, '0')}°`;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `900 13.5px ${MONO}`;
  const lblW = ctx.measureText('HDG').width;
  ctx.font = `900 23.5px ${MONO}`;
  const valW = ctx.measureText(degStr).width;
  const sx = centerX - (lblW + 7 + valW) * 0.5, my = boxY + boxH * 0.54;
  ctx.font = `900 13.5px ${MONO}`;
  crispText(ctx, 'HDG', sx, my, '#f6b94d', 2.4);
  ctx.font = `900 23.5px ${MONO}`;
  crispText(ctx, degStr, sx + lblW + 7, my, '#ffffff', 3.0);
  ctx.restore();
}

function drawWindReadout(ctx, width, plane, mission) {
  const wind = (mission && mission.wind) || { vx: 0, vz: -1.5, speedKts: 3, crosswindKts: 0 };
  const xw = (wind.crosswindKts || 0) >= 8;
  const w = 132, h = 34, y = 48;
  const x = Math.min(width * 0.5 + 88, width - 262 - w);
  if (x < width * 0.5 + 82) return;

  ctx.save();
  drawBackingPlate(ctx, x, y, w, h, 7, xw ? 'rgba(255, 196, 84, 0.88)' : 'rgba(248, 240, 220, 0.45)');

  const ax = x + 20, ay = y + h * 0.5;
  const relAng = Math.atan2(wind.vx || 0, wind.vz || -1) - plane.yaw;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(relAng);
  ctx.strokeStyle = xw ? '#ffcf54' : '#86e5ff';
  ctx.fillStyle = xw ? '#ffcf54' : '#86e5ff';
  ctx.lineWidth = 2.2;
  strokeLine(ctx, 0, 8, 0, -6);
  ctx.beginPath();
  ctx.moveTo(0, -9.5);
  ctx.lineTo(5, -2);
  ctx.lineTo(-5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `900 10px ${SANS}`;
  crispText(ctx, xw ? 'XWND' : 'WIND', x + 35, y + 11, xw ? '#ffcf54' : 'rgba(248,240,220,0.78)', 2.0);
  ctx.font = `900 15.5px ${MONO}`;
  crispText(ctx, `${Math.round(wind.speedKts || 0)} KT`, x + 35, y + 24.5, xw ? '#ffe89c' : '#ffffff', 2.4);
  ctx.restore();
}

function drawNextRingPointer(ctx, width, height, camera, mission, projection) {
  const ring = mission.rings && mission.rings[mission.activeRingIndex];
  if (!ring || ring.cleared) return;

  const dx = ring.x - camera.x, dy = ring.y - camera.y, dz = ring.z - camera.z;
  const cx = dx * projection.camRight.x + dy * projection.camRight.y + dz * projection.camRight.z;
  const cy = dx * projection.camUp.x + dy * projection.camUp.y + dz * projection.camUp.z;
  const cz = dx * projection.camForward.x + dy * projection.camForward.y + dz * projection.camForward.z;

  const scx = width * 0.5, scy = height * 0.5;
  let ox, oy, normOff;
  if (cz > 0.5) {
    ox = (cx / cz) * projection.focal;
    oy = -(cy / cz) * projection.focal;
    normOff = Math.hypot(ox / scx, oy / scy);
  } else {
    ox = (cx === 0 ? 0.1 : cx) * width;
    oy = -cy * height;
    normOff = 2.0;
  }

  if (normOff <= 0.42) return;
  const alpha = clamp((normOff - 0.42) / 0.28, 0, 1) * 0.8;
  const dirLen = Math.hypot(ox, oy) || 1;
  const ux = ox / dirLen, uy = oy / dirLen;

  const minX = 34, maxX = width - 34, minY = 108, maxY = height - (camera.mode === 'cockpit' ? 232 : 154);
  const tx = ux > 1e-4 ? (maxX - scx) / ux : ux < -1e-4 ? (minX - scx) / ux : Infinity;
  const ty = uy > 1e-4 ? (maxY - scy) / uy : uy < -1e-4 ? (minY - scy) / uy : Infinity;
  let t = Math.max(40, Math.min(tx, ty));
  if (cz > 0.5) {
    const ringScreenR = (ring.radius * projection.focal) / cz;
    t = Math.min(t, Math.max(72, dirLen - ringScreenR - 14));
  }

  const px = scx + ux * t, py = scy + uy * t;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = `rgba(255, 214, 92, ${alpha.toFixed(3)})`;
  ctx.strokeStyle = `rgba(6, 13, 22, ${(alpha * 0.95).toFixed(3)})`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -6.5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.font = `800 10.5px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  crispText(ctx, `R${ring.index + 1}`, px - ux * 17, py - uy * 17, `rgba(255, 236, 168, ${alpha.toFixed(3)})`, 2.0);
  ctx.restore();
}

function drawScorePopups(ctx, width, mission) {
  if (!mission || !mission.popups || mission.popups.length === 0) return;
  ctx.save();
  ctx.font = `800 12px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < mission.popups.length; i++) {
    const p = mission.popups[i];
    const t = p.age / p.duration;
    const alpha = Math.min(1, (1 - t) * 1.6);
    const py = 112 + i * 24 - t * 12;
    const pw = Math.ceil(ctx.measureText(p.text).width) + 18;
    const px = width - 14;
    roundRect(ctx, px - pw, py - 10, pw, 21, 6);
    ctx.fillStyle = p.tone === 'danger' ? `rgba(136, 26, 22, ${(0.9 * alpha).toFixed(3)})` : `rgba(10, 48, 34, ${(0.9 * alpha).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = p.tone === 'danger' ? `rgba(255, 132, 118, ${(0.8 * alpha).toFixed(3)})` : `rgba(124, 248, 182, ${(0.8 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    crispText(ctx, p.text, px - 9, py + 0.5, p.tone === 'danger' ? `rgba(255,204,196,${alpha.toFixed(3)})` : `rgba(176,255,208,${alpha.toFixed(3)})`, 2.0);
  }
  ctx.restore();
}

function drawGuideArrow(ctx, width, height, plane, target, projection) {
  const dx = target.x - plane.x, dy = target.y - plane.y, dz = target.z - plane.z;
  const dist = Math.round(Math.hypot(dx, dy, dz));
  const cx = dx * projection.camRight.x + dy * projection.camRight.y + dz * projection.camRight.z;
  const cy = dx * projection.camUp.x + dy * projection.camUp.y + dz * projection.camUp.z;
  const cz = dx * projection.camForward.x + dy * projection.camForward.y + dz * projection.camForward.z;

  const arrowX = width * 0.5, arrowY = 101;
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(cz > 0 && Math.hypot(cx, cy) < cz * 0.14 ? 0 : Math.atan2(cx, cy));
  ctx.fillStyle = '#ffcf54';
  ctx.strokeStyle = '#09111a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9.5, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-9.5, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const tag = `${target.label} • ${dist}m`;
  ctx.save();
  ctx.font = `800 12.5px ${SANS}`;
  const pillW = Math.ceil(ctx.measureText(tag).width) + 20;
  roundRect(ctx, arrowX - pillW * 0.5, arrowY + 11, pillW, 21, 6);
  ctx.fillStyle = 'rgba(4, 10, 17, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 185, 77, 0.58)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  crispText(ctx, tag, arrowX, arrowY + 22, '#ffe89c', 2.2);
  ctx.restore();

  const tp = projection.projectPoint(target.x, target.y, target.z);
  if (tp && tp.sx > 30 && tp.sx < width - 30 && tp.sy > 30 && tp.sy < height - 30) {
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.8)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(tp.sx - 9, tp.sy - 9, 18, 18);
  }
}

function drawObjectivePanel(ctx, width, mission) {
  if (!mission) return;
  const x = 14, y = 12, h = 82, w = Math.min(444, Math.max(296, Math.floor((width - 360) * 0.5 - 20)));
  ctx.save();
  drawBackingPlate(ctx, x, y, w, h, 8, 'rgba(248, 240, 220, 0.42)');
  ctx.fillStyle = '#f6b94d';
  roundRect(ctx, x + 1, y + 7, 5, h - 14, 2.5);
  ctx.fill();

  ctx.textAlign = 'left';
  const tod = mission.palette ? ` • ${mission.palette.name}` : '';
  ctx.font = `800 11.5px ${SANS}`;
  crispText(ctx, `SORTIE ${mission.id + 1} • ${mission.code}${tod}`, x + 15, y + 20, '#f6b94d', 2.2, w - 24);
  ctx.font = `800 20px ${SANS}`;
  crispText(ctx, mission.objectiveText, x + 15, y + 48, '#ffffff', 3.2, w - 24);
  ctx.font = `600 12px ${SANS}`;
  crispText(ctx, mission.detailText, x + 15, y + 69, 'rgba(248, 240, 220, 0.9)', 2.0, w - 24);
  ctx.restore();
}

function drawScorePanel(ctx, width, plane, mission, camera, audio, input) {
  const w = 234, h = 82, x = width - w - 14, y = 12;
  ctx.save();
  drawBackingPlate(ctx, x, y, w, h, 8, 'rgba(248, 240, 220, 0.42)');
  ctx.textAlign = 'left';
  ctx.font = `800 11.5px ${SANS}`;
  crispText(ctx, 'SORTIE SCORE', x + 14, y + 20, '#f6b94d', 2.2);
  ctx.textAlign = 'right';
  ctx.font = `900 29px ${MONO}`;
  crispText(ctx, String(mission ? mission.score : 0).padStart(5, '0'), x + w - 14, y + 51, '#ffcf54', 3.2);
  ctx.textAlign = 'left';
  ctx.font = `700 10.5px ${MONO}`;
  crispText(ctx, `CAM:${camera.mode === 'cockpit' ? 'COCKPIT' : 'CHASE'}[C] • ${audio.isMuted() ? 'MUTE' : 'SND'}[M] • ${input.invertPitch ? 'INV' : 'NRM'}[I]`, x + 14, y + 70, 'rgba(248, 240, 220, 0.86)', 1.8, w - 24);
  ctx.restore();
}

function drawFlightCallouts(ctx, width, height, plane, mission, mode) {
  const cx = width * 0.5;
  if (plane.stallWarning && !plane.onGround && !plane.crashed && mode === 'fly') {
    const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.015);
    ctx.save();
    roundRect(ctx, cx - 132, height - 186, 264, 30, 6);
    ctx.fillStyle = `rgba(212, 46, 34, ${(0.88 * pulse).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = '#ffd29d';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#fff9ee';
    ctx.font = `800 13px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL WARNING — LOWER NOSE / ADD POWER', cx, height - 167);
    ctx.restore();
  }

  if (mission && mission.bannerTimer > 0 && mission.bannerText) {
    const alpha = Math.min(1, mission.bannerTimer * 1.8);
    ctx.save();
    ctx.font = `800 14px ${SANS}`;
    const tw = Math.min(width - 48, Math.max(260, ctx.measureText(mission.bannerText).width + 38));
    const by = mode === 'menu' ? height - 176 : 140;
    roundRect(ctx, cx - tw * 0.5, by, tw, 32, 7);
    const rgb = mission.bannerTone === 'good' ? '14,72,46' : mission.bannerTone === 'danger' ? '148,28,22' : mission.bannerTone === 'warn' ? '128,78,16' : '8,18,28';
    ctx.fillStyle = `rgba(${rgb},${(0.92 * alpha).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,226,158,${(0.68 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    crispText(ctx, mission.bannerText, cx, by + 21, `rgba(255,250,236,${alpha.toFixed(3)})`, 2.4, tw - 18);
    ctx.restore();
  }
}

function drawBezel(ctx, cx, cy, r, backlit = false) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 17, 25, 0.96)';
  fillCircle(ctx, cx, cy, r + 5.5);

  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, backlit ? '#8f9eab' : '#758391');
  rim.addColorStop(0.5, '#2b3642');
  rim.addColorStop(1, '#586573');
  ctx.strokeStyle = rim;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.fillStyle = '#4e5b68';
  for (const [sx, sy] of [[-0.76, -0.76], [0.76, -0.76], [-0.76, 0.76], [0.76, 0.76]]) fillCircle(ctx, cx + sx * r, cy + sy * r, 2.3);

  const face = ctx.createRadialGradient(cx, cy - r * 0.18, r * 0.08, cx, cy, r);
  face.addColorStop(0, backlit ? '#2a3a4a' : '#202d3a');
  face.addColorStop(1, backlit ? '#131d28' : '#101821');
  ctx.fillStyle = face;
  fillCircle(ctx, cx, cy, r);

  if (backlit) {
    ctx.strokeStyle = 'rgba(255, 224, 148, 0.34)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlass(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.clip();
  const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.4, cy + r * 0.4);
  sheen.addColorStop(0, 'rgba(255,252,240,0.2)');
  sheen.addColorStop(0.42, 'rgba(255,252,240,0.04)');
  sheen.addColorStop(0.48, 'rgba(255,252,240,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function drawNeedle(ctx, cx, cy, angle, backL, tipL, halfW, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-backL, -halfW);
  ctx.lineTo(tipL * 0.9, -halfW * 0.45);
  ctx.lineTo(tipL, 0);
  ctx.lineTo(tipL * 0.9, halfW * 0.45);
  ctx.lineTo(-backL, halfW);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAirspeedGauge(ctx, cx, cy, r, speedKts, backlit = false) {
  drawBezel(ctx, cx, cy, r, backlit);
  const ktToAng = (kt) => Math.PI * 0.78 + clamp((kt - 20) / 140, 0, 1) * Math.PI * 1.44;
  ctx.save();
  for (const [k0, k1, col, w] of [[42, 65, 'rgba(245,245,245,0.8)', 3.2], [55, 125, '#46e484', 4.2], [125, 148, '#f8c246', 4.2], [148, 154, '#f44c42', 5]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5.5, ktToAng(k0), ktToAng(k1));
    ctx.stroke();
  }

  ctx.font = `700 ${Math.max(8, Math.round(r * 0.175))}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let kt = 20; kt <= 160; kt += 10) {
    const a = ktToAng(kt), major = kt % 20 === 0, c = Math.cos(a), s = Math.sin(a);
    ctx.strokeStyle = major ? '#fff6e4' : 'rgba(248,240,220,0.55)';
    ctx.lineWidth = major ? 1.6 : 1;
    strokeLine(ctx, cx + c * (r - (major ? 11 : 7)), cy + s * (r - (major ? 11 : 7)), cx + c * (r - 3), cy + s * (r - 3));
    if (major && kt >= 40 && kt < 160) {
      ctx.fillStyle = '#fff5e0';
      ctx.fillText(String(kt), cx + c * (r - 19), cy + s * (r - 19));
    }
  }

  ctx.fillStyle = 'rgba(255,246,226,0.82)';
  ctx.font = `800 ${Math.max(7, Math.round(r * 0.15))}px ${SANS}`;
  ctx.fillText('AIRSPEED', cx, cy - r * 0.28);
  ctx.fillStyle = '#8cfac0';
  ctx.font = `700 ${Math.max(7, Math.round(r * 0.14))}px ${MONO}`;
  ctx.fillText('KNOTS', cx, cy + r * 0.36);

  drawNeedle(ctx, cx, cy, ktToAng(speedKts), r * 0.18, r * 0.85, 2.3, '#fff9ec');
  ctx.fillStyle = '#d83b2d';
  fillCircle(ctx, cx, cy, 4.5);
  ctx.restore();
  drawGlass(ctx, cx, cy, r);
}

function drawAltimeterGauge(ctx, cx, cy, r, altFeet, altMeters, backlit = false) {
  drawBezel(ctx, cx, cy, r, backlit);
  ctx.save();
  ctx.font = `700 ${Math.max(8, Math.round(r * 0.175))}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 50; i++) {
    const a = -Math.PI * 0.5 + (i / 50) * Math.PI * 2, major = i % 5 === 0, c = Math.cos(a), s = Math.sin(a);
    ctx.strokeStyle = major ? '#fff6e4' : 'rgba(248,240,220,0.5)';
    ctx.lineWidth = major ? 1.6 : 1;
    strokeLine(ctx, cx + c * (r - (major ? 11 : 6.5)), cy + s * (r - (major ? 11 : 6.5)), cx + c * (r - 3), cy + s * (r - 3));
    if (major && i !== 25) {
      ctx.fillStyle = '#fff5e0';
      ctx.fillText(String(i / 5), cx + c * (r - 19), cy + s * (r - 19));
    }
  }

  ctx.fillStyle = 'rgba(255,246,226,0.82)';
  ctx.font = `800 ${Math.max(7, Math.round(r * 0.15))}px ${SANS}`;
  ctx.fillText('ALTITUDE', cx, cy - r * 0.28);

  roundRect(ctx, cx - r * 0.36, cy + r * 0.24, r * 0.72, r * 0.28, 4);
  ctx.fillStyle = '#080f16';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,185,77,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffe38c';
  ctx.font = `700 ${Math.max(8, Math.round(r * 0.17))}px ${MONO}`;
  ctx.fillText(`${Math.max(0, Math.round(altMeters))} M`, cx, cy + r * 0.39);

  const clampedFt = Math.max(0, altFeet);
  drawNeedle(ctx, cx, cy, -Math.PI * 0.5 + ((clampedFt / 10000) % 1) * Math.PI * 2, r * 0.12, r * 0.56, 3.2, '#f8c252');
  drawNeedle(ctx, cx, cy, -Math.PI * 0.5 + ((clampedFt / 1000) % 1) * Math.PI * 2, r * 0.16, r * 0.82, 1.9, '#fff9ec');
  ctx.fillStyle = '#d83b2d';
  fillCircle(ctx, cx, cy, 4.5);
  ctx.restore();
  drawGlass(ctx, cx, cy, r);
}

function drawArtificialHorizon(ctx, cx, cy, r, pitch, roll, backlit = false) {
  drawBezel(ctx, cx, cy, r, backlit);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);

  const pitchPx = clamp((pitch / 0.75) * (r * 0.78), -r * 0.85, r * 0.85);
  ctx.fillStyle = backlit ? '#328ac8' : '#2d7fb8';
  ctx.fillRect(-r * 1.5, -r * 2 + pitchPx, r * 3, r * 2);
  ctx.fillStyle = backlit ? '#9a6239' : '#8b5732';
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 2);

  ctx.strokeStyle = '#fff8ea';
  ctx.lineWidth = 1.9;
  strokeLine(ctx, -r * 1.4, pitchPx, r * 1.4, pitchPx);
  ctx.lineWidth = 1.3;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchPx - ((deg * Math.PI) / 180 / 0.75) * (r * 0.78), hs = Math.abs(deg) === 20 ? r * 0.28 : r * 0.18;
    strokeLine(ctx, -hs, py, hs, py);
  }

  ctx.fillStyle = '#ffcf54';
  ctx.beginPath();
  ctx.moveTo(0, -r + 6);
  ctx.lineTo(-4, -r + 13);
  ctx.lineTo(4, -r + 13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  for (const bDeg of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
    const a = -Math.PI * 0.5 + (bDeg * Math.PI) / 180, r0 = r - 4, r1 = r - (bDeg % 30 === 0 ? 10 : 7);
    ctx.strokeStyle = '#fff5e0';
    ctx.lineWidth = bDeg === 0 ? 2 : 1.2;
    strokeLine(ctx, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
  }

  ctx.strokeStyle = '#ffcf54';
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.44, cy);
  ctx.lineTo(cx - r * 0.14, cy);
  ctx.lineTo(cx - r * 0.08, cy + 5);
  ctx.moveTo(cx + r * 0.44, cy);
  ctx.lineTo(cx + r * 0.14, cy);
  ctx.lineTo(cx + r * 0.08, cy + 5);
  ctx.stroke();
  ctx.fillStyle = '#ffcf54';
  fillCircle(ctx, cx, cy, 3);
  ctx.restore();
  drawGlass(ctx, cx, cy, r);
}

function drawFuelAndHullCluster(ctx, cx, cy, r, plane, backlit = false) {
  drawBezel(ctx, cx, cy, r, backlit);
  ctx.save();
  const startA = Math.PI * 1.12, endA = Math.PI * 1.88, fuelRatio = clamp(plane.fuel / 100, 0, 1);

  ctx.lineWidth = 4.4;
  for (const [f0, f1, col] of [[0, 0.22, '#f04c40'], [0.22, 0.45, '#f8c246'], [0.45, 1, '#46e484']]) {
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.04, r - 9, startA + (endA - startA) * f0, startA + (endA - startA) * f1);
    ctx.stroke();
  }

  ctx.font = `800 ${Math.max(7, Math.round(r * 0.15))}px ${MONO}`;
  ctx.fillStyle = '#fff5e0';
  ctx.textAlign = 'center';
  ctx.fillText('E', cx - r * 0.68, cy - r * 0.14);
  ctx.fillText('F', cx + r * 0.68, cy - r * 0.14);

  const fAng = startA + (endA - startA) * fuelRatio;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.3;
  strokeLine(ctx, cx, cy - r * 0.04, cx + Math.cos(fAng) * (r - 12), cy - r * 0.04 + Math.sin(fAng) * (r - 12));
  ctx.fillStyle = '#d83b2d';
  fillCircle(ctx, cx, cy - r * 0.04, 3.6);

  ctx.fillStyle = plane.fuel < 22 ? '#ff7b6b' : '#ffe69e';
  ctx.fillText(`FUEL ${Math.round(plane.fuel)}%`, cx, cy + r * 0.14);

  const barW = r * 1.24, barX = cx - barW * 0.5, hullRatio = clamp(plane.hull / 100, 0, 1);
  ctx.fillStyle = 'rgba(255,246,226,0.92)';
  ctx.fillText(`HULL ${Math.round(plane.hull)}%`, cx, cy + r * 0.33);

  roundRect(ctx, barX, cy + r * 0.4, barW, 6.5, 3.2);
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.fill();
  if (hullRatio > 0) {
    roundRect(ctx, barX, cy + r * 0.4, barW * hullRatio, 6.5, 3.2);
    ctx.fillStyle = hullRatio > 0.6 ? '#48e286' : hullRatio > 0.32 ? '#f8c246' : '#f0483e';
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255,246,226,0.84)';
  ctx.fillText(`THR ${Math.round(plane.throttle * 100)}%`, cx, cy + r * 0.63);
  ctx.restore();
  drawGlass(ctx, cx, cy, r);
}
