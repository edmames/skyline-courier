// 3D mail plane renderer (chase view articulated model, soft ground shadow, nav lights, sculpted cockpit panel).

import { computeAircraftBasis } from './flight-model.js';
import { RUNWAY, SUN_DIRECTION } from './terrain.js';

const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

function shadeColor(rgb, factor, warmTint = 0, coolNight = 0) {
  const r = clampByte(rgb[0] * factor + warmTint * 18 - coolNight * 10);
  const g = clampByte(rgb[1] * factor + warmTint * 7 - coolNight * 4);
  const b = clampByte(rgb[2] * (factor * 0.96) + coolNight * 16);
  return `rgb(${r},${g},${b})`;
}

const PALETTE = {
  cream: [247, 237, 214],
  creamBelly: [222, 210, 186],
  crimson: [216, 54, 43],
  crimsonDark: [168, 36, 28],
  gold: [244, 184, 72],
  glass: [118, 216, 242],
  glassLit: [255, 232, 168],
  strut: [84, 92, 102],
  tire: [38, 40, 44],
  prop: [54, 46, 42],
  propTip: [248, 206, 68],
  spinner: [232, 236, 240],
};

function buildAircraftPolygons(plane, cabinEmissive = 0.45) {
  const faces = [];
  const ail = plane.aileron * 0.22, elev = plane.elevator * 0.24, rud = plane.rudder * 0.28;
  const quad = (p0, p1, p2, p3, baseRgb, opts = {}) => faces.push({ verts: [p0, p1, p2, p3], baseRgb, ...opts });
  const tri = (p0, p1, p2, baseRgb, opts = {}) => faces.push({ verts: [p0, p1, p2], baseRgb, ...opts });

  const st = [
    { z: -4.25, w: 0.12, yt: 0.34, yb: 0.04 },
    { z: -2.4, w: 0.36, yt: 0.52, yb: -0.22 },
    { z: -0.35, w: 0.62, yt: 0.84, yb: -0.44 },
    { z: 1.35, w: 0.66, yt: 0.88, yb: -0.48 },
    { z: 2.25, w: 0.58, yt: 0.44, yb: -0.44 },
    { z: 3.55, w: 0.4, yt: 0.28, yb: -0.28 },
  ];

  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1], isNose = i >= 4, isWindshield = i === 3;
    const topColor = isNose ? PALETTE.crimson : isWindshield ? PALETTE.glass : PALETTE.cream;
    const sideColor = isNose ? PALETTE.crimson : PALETTE.cream;
    quad([-a.w, a.yt, a.z], [a.w, a.yt, a.z], [b.w, b.yt, b.z], [-b.w, b.yt, b.z], topColor, {
      emissive: isWindshield ? cabinEmissive * 0.72 : 0,
      glass: isWindshield,
    });
    quad([-b.w, b.yb, b.z], [b.w, b.yb, b.z], [a.w, a.yb, a.z], [-a.w, a.yb, a.z], isNose ? PALETTE.crimsonDark : PALETTE.creamBelly);
    quad([a.w, a.yb, a.z], [b.w, b.yb, b.z], [b.w, b.yt, b.z], [a.w, a.yt, a.z], sideColor);
    quad([-b.w, b.yb, b.z], [-a.w, a.yb, a.z], [-a.w, a.yt, a.z], [-b.w, b.yt, b.z], sideColor);
  }

  for (let i = 0; i < 3; i++) {
    const a = st[i], b = st[i + 1], ymA = (a.yt + a.yb) * 0.52, ymB = (b.yt + b.yb) * 0.52;
    quad([a.w + 0.01, ymA - 0.1, a.z], [b.w + 0.01, ymB - 0.1, b.z], [b.w + 0.01, ymB + 0.11, b.z], [a.w + 0.01, ymA + 0.11, a.z], PALETTE.crimson);
    quad([-b.w - 0.01, ymB - 0.1, b.z], [-a.w - 0.01, ymA - 0.1, a.z], [-a.w - 0.01, ymA + 0.11, a.z], [-b.w - 0.01, ymB + 0.11, b.z], PALETTE.crimson);
  }

  quad([0.65, 0.24, -0.15], [0.67, 0.24, 1.22], [0.67, 0.72, 1.22], [0.65, 0.7, -0.15], PALETTE.glassLit, { emissive: cabinEmissive });
  quad([-0.67, 0.24, 1.22], [-0.65, 0.24, -0.15], [-0.65, 0.7, -0.15], [-0.67, 0.72, 1.22], PALETTE.glassLit, { emissive: cabinEmissive });
  quad([-0.46, 0.85, -0.35], [0.46, 0.85, -0.35], [0.5, 0.88, 0.25], [-0.5, 0.88, 0.25], PALETTE.glass, { emissive: cabinEmissive * 0.65 });

  quad([-0.4, -0.28, 3.55], [0.4, -0.28, 3.55], [0.4, 0.28, 3.55], [-0.4, 0.28, 3.55], PALETTE.tire);
  const spTip = [0, 0, 4.18], spR = 0.22;
  tri([-spR, spR, 3.56], [spR, spR, 3.56], spTip, PALETTE.spinner);
  tri([spR, -spR, 3.56], [-spR, -spR, 3.56], spTip, PALETTE.crimson);
  tri([spR, spR, 3.56], [spR, -spR, 3.56], spTip, PALETTE.spinner);
  tri([-spR, -spR, 3.56], [-spR, spR, 3.56], spTip, PALETTE.crimson);

  const wyTop = 0.96, wyBot = 0.83;
  quad([-4.55, wyTop, 0.15], [4.55, wyTop, 0.15], [4.55, wyTop, 1.55], [-4.55, wyTop, 1.55], PALETTE.cream);
  quad([-4.55, wyBot, 1.55], [4.55, wyBot, 1.55], [4.55, wyBot, 0.15], [-4.55, wyBot, 0.15], PALETTE.creamBelly);
  quad([-4.55, wyTop + 0.005, 1.32], [4.55, wyTop + 0.005, 1.32], [4.55, wyTop + 0.005, 1.62], [-4.55, wyTop + 0.005, 1.62], PALETTE.crimson);
  quad([-4.55, wyBot, 1.62], [4.55, wyBot, 1.62], [4.55, wyTop, 1.62], [-4.55, wyTop, 1.62], PALETTE.crimson);

  quad([4.55, wyTop, 0.18], [5.85, wyTop + 0.07, 0.35], [5.72, wyTop + 0.07, 1.48], [4.55, wyTop, 1.6], PALETTE.crimson);
  quad([4.55, wyBot, 1.6], [5.72, wyBot + 0.07, 1.48], [5.85, wyBot + 0.07, 0.35], [4.55, wyBot, 0.18], PALETTE.crimsonDark);
  quad([-5.85, wyTop + 0.07, 0.35], [-4.55, wyTop, 0.18], [-4.55, wyTop, 1.6], [-5.72, wyTop + 0.07, 1.48], PALETTE.crimson);
  quad([-5.72, wyBot + 0.07, 1.48], [-4.55, wyBot, 1.6], [-4.55, wyBot, 0.18], [-5.85, wyBot + 0.07, 0.35], PALETTE.crimsonDark);

  quad([2.3, wyTop - 0.02, 0.15], [4.45, wyTop - 0.02, 0.18], [4.45, wyTop - 0.02 - ail, -0.22], [2.3, wyTop - 0.02 - ail, -0.22], PALETTE.gold);
  quad([-4.45, wyTop - 0.02, 0.18], [-2.3, wyTop - 0.02, 0.15], [-2.3, wyTop - 0.02 + ail, -0.22], [-4.45, wyTop - 0.02 + ail, -0.22], PALETTE.gold);

  for (const sgn of [-1, 1]) {
    quad([sgn * 0.62, -0.36, 0.85], [sgn * 0.62, -0.36, 1.04], [sgn * 3.15, 0.84, 1.02], [sgn * 3.15, 0.84, 0.84], PALETTE.strut);
    quad([sgn * 0.52, -0.42, 0.96], [sgn * 0.52, -0.42, 1.18], [sgn * 1.28, -1.48, 1.18], [sgn * 1.28, -1.48, 0.96], PALETTE.strut);
    const wx = sgn * 1.32;
    quad([wx, -1.86, 0.72], [wx, -1.86, 1.44], [wx, -1.18, 1.44], [wx, -1.18, 0.72], PALETTE.tire);
    quad([wx + sgn * 0.03, -1.66, 0.94], [wx + sgn * 0.03, -1.66, 1.22], [wx + sgn * 0.03, -1.38, 1.22], [wx + sgn * 0.03, -1.38, 0.94], PALETTE.crimson);
  }

  quad([-1.95, 0.32, -3.95], [1.95, 0.32, -3.95], [1.65, 0.32, -3.28], [-1.65, 0.32, -3.28], PALETTE.cream);
  quad([-1.95, 0.27, -3.28], [1.95, 0.27, -3.28], [1.95, 0.27, -3.95], [-1.95, 0.27, -3.95], PALETTE.creamBelly);
  quad([1.5, 0.33, -3.95], [2.05, 0.34, -3.98], [1.85, 0.34, -3.35], [1.45, 0.33, -3.32], PALETTE.crimson);
  quad([-2.05, 0.34, -3.98], [-1.5, 0.33, -3.95], [-1.45, 0.33, -3.32], [-1.85, 0.34, -3.35], PALETTE.crimson);
  quad([-1.85, 0.31 + elev, -4.35], [1.85, 0.31 + elev, -4.35], [1.85, 0.31, -3.95], [-1.85, 0.31, -3.95], PALETTE.crimson);

  quad([0.03, 0.3, -4.1], [0.03, 0.3, -3.05], [0.02, 1.88, -3.72], [0.02, 1.88, -4.18], PALETTE.cream);
  quad([-0.03, 0.3, -3.05], [-0.03, 0.3, -4.1], [-0.02, 1.88, -4.18], [-0.02, 1.88, -3.72], PALETTE.cream);
  quad([0, 0.34, -4.12], [rud, 0.38, -4.58], [rud * 0.85, 1.84, -4.52], [0, 1.88, -4.18], PALETTE.crimson);
  quad([rud, 0.38, -4.58], [0, 0.34, -4.12], [0, 1.88, -4.18], [rud * 0.85, 1.84, -4.52], PALETTE.crimson);

  const bladeLen = 1.32, w = 0.11;
  for (let b = 0; b < 3; b++) {
    const a = plane.propAngle + (b * Math.PI * 2) / 3, c = Math.cos(a), s = Math.sin(a);
    quad([-s * w, c * w, 3.88], [s * w, -c * w, 3.88], [c * bladeLen * 0.84 + s * w * 0.7, s * bladeLen * 0.84 - c * w * 0.7, 3.9], [c * bladeLen * 0.84 - s * w * 0.7, s * bladeLen * 0.84 + c * w * 0.7, 3.9], PALETTE.prop, { emissive: 0.08 });
    quad([c * bladeLen * 0.84 - s * w * 0.65, s * bladeLen * 0.84 + c * w * 0.65, 3.91], [c * bladeLen * 0.84 + s * w * 0.65, s * bladeLen * 0.84 - c * w * 0.65, 3.91], [c * bladeLen + s * w * 0.45, s * bladeLen - c * w * 0.45, 3.91], [c * bladeLen - s * w * 0.45, s * bladeLen + c * w * 0.45, 3.91], PALETTE.propTip, { emissive: 0.28 });
  }
  return faces;
}

const toWorld = (plane, basis, lx, ly, lz) => ({
  x: plane.x + basis.right.x * lx + basis.up.x * ly + basis.forward.x * lz,
  y: plane.y + basis.right.y * lx + basis.up.y * ly + basis.forward.y * lz,
  z: plane.z + basis.right.z * lx + basis.up.z * ly + basis.forward.z * lz,
});

export function collectAircraftShadow(ctx, drawables, projection, plane, world, palette) {
  const sy = Math.sin(plane.yaw), cy = Math.cos(plane.yaw);
  const rawUnder = world.sampleHeight(plane.x, plane.z);
  const baseGroundY = world.isOnRunway(plane.x, plane.z, 2) ? RUNWAY.y + 0.14 : rawUnder > 0.05 ? rawUnder + 0.12 : 0.08;
  const agl = Math.max(0, plane.y - baseGroundY - 1.88);
  if (agl > 135) return;

  // Camera-forward overhead sun slant keeps shadow visible below aircraft on approach without yaw whip, meeting tires at AGL=0
  const cfLen = Math.hypot(projection.camForward.x, projection.camForward.z) || 1;
  const slant = Math.min(22, agl * 0.88);
  const sxCenter = plane.x + (projection.camForward.x / cfLen) * slant;
  const szCenter = plane.z + (projection.camForward.z / cfLen) * slant;
  const onRwy = world.isOnRunway(sxCenter, szCenter, 2.5);
  const rawS = world.sampleHeight(sxCenter, szCenter);
  const surfY = onRwy ? RUNWAY.y + 0.16 : rawS > 0.05 ? rawS + 0.12 : 0.08;

  const centerProj = projection.projectPoint(sxCenter, surfY, szCenter);
  if (!centerProj || centerProj.cz > 400) return;

  const heightFade = Math.pow(Math.max(0, 1 - agl / 110), 1.65);
  const duskSoft = palette && palette.nightGlow > 0.4 ? 0.44 : 0.72;
  const baseAlpha = (0.05 + 0.24 * heightFade) * duskSoft * (rawS <= 0.05 && !onRwy ? 0.65 : 1.0);
  const [sr, sg, sb] = (palette && palette.shadowRgb) || [8, 22, 30];
  const bankCos = Math.max(0.38, Math.cos(plane.roll));

  const silhouette = [
    [0, 4.0], [0.65, 1.65], [5.75 * bankCos, 1.45], [5.75 * bankCos, 0.25], [0.62, 0.12],
    [0.36, -3.25], [1.95 * bankCos, -3.95], [1.95 * bankCos, -4.35], [-1.95 * bankCos, -4.35],
    [-1.95 * bankCos, -3.95], [-0.36, -3.25], [-0.62, 0.12], [-5.75 * bankCos, 0.25], [-5.75 * bankCos, 1.45], [-0.65, 1.65],
  ];

  drawables.push({
    cz: centerProj.cz - 0.65,
    draw: () => {
      ctx.save();
      const penR = Math.max(8, centerProj.scale * (6.2 + agl * 0.07));
      ctx.save();
      ctx.translate(centerProj.sx, centerProj.sy);
      ctx.scale(1.26, 0.5);
      const penGrad = ctx.createRadialGradient(0, 0, penR * 0.14, 0, 0, penR);
      penGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, ${(baseAlpha * 0.36).toFixed(3)})`);
      penGrad.addColorStop(0.55, `rgba(${sr}, ${sg}, ${sb}, ${(baseAlpha * 0.18).toFixed(3)})`);
      penGrad.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
      ctx.fillStyle = penGrad;
      ctx.beginPath();
      ctx.arc(0, 0, penR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const layer of [
        { scale: 1.14 + agl * 0.004, alpha: baseAlpha * 0.28 },
        { scale: 0.95 + agl * 0.0015, alpha: baseAlpha * 0.48 },
      ]) {
        ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, ${layer.alpha.toFixed(3)})`;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < silhouette.length; i++) {
          const lx = silhouette[i][0] * layer.scale, lz = silhouette[i][1] * layer.scale;
          const wx = sxCenter + cy * lx + sy * lz, wz = szCenter - sy * lx + cy * lz;
          const wy = onRwy ? RUNWAY.y + 0.16 : Math.max(0.08, world.sampleHeight(wx, wz) + 0.12);
          const p = projection.projectPoint(wx, wy, wz);
          if (!p) continue;
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; } else ctx.lineTo(p.sx, p.sy);
        }
        if (started) { ctx.closePath(); ctx.fill(); }
      }
      ctx.restore();
    },
  });
}

export function drawMailPlaneChase(ctx, projection, plane, world, worldTime, palette) {
  const basis = computeAircraftBasis(plane);
  const sunDir = (palette && palette.sunDirection) || SUN_DIRECTION;
  const pl = (palette && palette.planeLight) || { ambient: 0.56, sunBoost: 0.5, warmTint: 0.45, cabinEmissive: 0.45, navScale: 1.05 };
  const nightGlow = (palette && palette.nightGlow) || 0;

  if (nightGlow > 0.35) {
    const nose = toWorld(plane, basis, 0, -0.1, 4.1);
    const farL = toWorld(plane, basis, -5.2, -2.4, 38), farR = toWorld(plane, basis, 5.2, -2.4, 38);
    const pN = projection.projectPoint(nose.x, nose.y, nose.z);
    const pL = projection.projectPoint(farL.x, farL.y, farL.z);
    const pR = projection.projectPoint(farR.x, farR.y, farR.z);
    if (pN && pL && pR) {
      ctx.save();
      const coneGrad = ctx.createLinearGradient(pN.sx, pN.sy, (pL.sx + pR.sx) * 0.5, (pL.sy + pR.sy) * 0.5);
      coneGrad.addColorStop(0, `rgba(255, 248, 214, ${(0.32 * nightGlow).toFixed(3)})`);
      coneGrad.addColorStop(1, 'rgba(255, 248, 214, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(pN.sx, pN.sy);
      ctx.lineTo(pL.sx, pL.sy);
      ctx.lineTo(pR.sx, pR.sy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const ribbonAlpha = Math.min(0.54, Math.max(0.12, (plane.speed - 28) / 68 + Math.abs(plane.roll) * 0.32));
  const trailSpan = 0.14 + Math.max(0, plane.speed - 35) * 0.0034;
  for (const sgn of [-1, 1]) {
    const tip = toWorld(plane, basis, sgn * 5.78, 0.96, 0.45);
    const mid = { x: tip.x - plane.vx * trailSpan * 0.5 + basis.right.x * plane.rollRate * 0.18, y: tip.y - plane.vy * trailSpan * 0.5 + 0.07, z: tip.z - plane.vz * trailSpan * 0.5 };
    const end = { x: tip.x - plane.vx * trailSpan + basis.right.x * plane.rollRate * 0.42, y: tip.y - plane.vy * trailSpan + 0.18, z: tip.z - plane.vz * trailSpan };
    const p0 = projection.projectPoint(tip.x, tip.y, tip.z);
    const pM = projection.projectPoint(mid.x, mid.y, mid.z);
    const p1 = projection.projectPoint(end.x, end.y, end.z);
    if (p0 && pM && p1) {
      const grad = ctx.createLinearGradient(p0.sx, p0.sy, p1.sx, p1.sy);
      grad.addColorStop(0, `rgba(255, 250, 238, ${ribbonAlpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 250, 238, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(1.6, p0.scale * 0.1);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.quadraticCurveTo(pM.sx, pM.sy, p1.sx, p1.sy);
      ctx.stroke();
    }
  }

  const rawFaces = buildAircraftPolygons(plane, pl.cabinEmissive);
  const projectedFaces = [];

  for (let i = 0; i < rawFaces.length; i++) {
    const face = rawFaces[i];
    const worldVerts = face.verts.map(([lx, ly, lz]) => toWorld(plane, basis, lx, ly, lz));
    const screenVerts = [];
    let czSum = 0, valid = true;
    for (let v = 0; v < worldVerts.length; v++) {
      const p = projection.projectPoint(worldVerts[v].x, worldVerts[v].y, worldVerts[v].z);
      if (!p) { valid = false; break; }
      screenVerts.push(p);
      czSum += p.cz;
    }
    if (!valid) continue;

    const e1x = worldVerts[1].x - worldVerts[0].x, e1y = worldVerts[1].y - worldVerts[0].y, e1z = worldVerts[1].z - worldVerts[0].z;
    const e2x = worldVerts[2].x - worldVerts[0].x, e2y = worldVerts[2].y - worldVerts[0].y, e2z = worldVerts[2].z - worldVerts[0].z;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen; ny /= nLen; nz /= nLen;

    const sunDot = Math.abs(nx * sunDir.x + ny * sunDir.y + nz * sunDir.z);
    const light = Math.min(1.26, pl.ambient + 0.16 * ny + sunDot * pl.sunBoost + (face.emissive || 0));
    projectedFaces.push({
      screenVerts,
      cz: czSum / worldVerts.length,
      fill: shadeColor(face.baseRgb, light, sunDot * pl.warmTint, nightGlow * (face.emissive ? 0 : 0.7)),
      glass: Boolean(face.glass),
    });
  }

  projectedFaces.sort((a, b) => b.cz - a.cz);

  if (plane.rpm > 0.12) {
    const propCenter = toWorld(plane, basis, 0, 0, 3.9);
    const propProj = projection.projectPoint(propCenter.x, propCenter.y, propCenter.z);
    if (propProj) {
      const discR = propProj.scale * 1.32;
      ctx.save();
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) {
        const ang = (k / 20) * Math.PI * 2;
        const rim = toWorld(plane, basis, Math.cos(ang) * 1.32, Math.sin(ang) * 1.32, 3.9);
        const rp = projection.projectPoint(rim.x, rim.y, rim.z);
        if (!rp) continue;
        if (k === 0) ctx.moveTo(rp.sx, rp.sy); else ctx.lineTo(rp.sx, rp.sy);
      }
      ctx.closePath();
      const blurGrad = ctx.createRadialGradient(propProj.sx, propProj.sy, discR * 0.18, propProj.sx, propProj.sy, discR);
      blurGrad.addColorStop(0, 'rgba(255, 250, 235, 0.06)');
      blurGrad.addColorStop(0.72, 'rgba(225, 235, 240, 0.04)');
      blurGrad.addColorStop(1, 'rgba(255, 245, 210, 0.10)');
      ctx.fillStyle = blurGrad;
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.05;
  ctx.strokeStyle = 'rgba(34, 28, 26, 0.42)';
  for (let i = 0; i < projectedFaces.length; i++) {
    const f = projectedFaces[i], pts = f.screenVerts;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    ctx.stroke();

    if (f.glass && pts.length === 4) {
      ctx.strokeStyle = 'rgba(255, 252, 236, 0.65)';
      ctx.beginPath();
      ctx.moveTo(pts[0].sx * 0.72 + pts[2].sx * 0.28, pts[0].sy * 0.72 + pts[2].sy * 0.28);
      ctx.lineTo(pts[1].sx * 0.65 + pts[3].sx * 0.35, pts[1].sy * 0.65 + pts[3].sy * 0.35);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34, 28, 26, 0.42)';
    }
  }

  const navS = pl.navScale, glowA = Math.min(0.88, 0.52 * navS);
  drawNavLight(ctx, projection, toWorld(plane, basis, -5.82, 1.02, 0.85), '#ff3b30', `rgba(255, 62, 48, ${glowA.toFixed(2)})`, 0.14 * navS);
  drawNavLight(ctx, projection, toWorld(plane, basis, 5.82, 1.02, 0.85), '#30f274', `rgba(48, 246, 120, ${glowA.toFixed(2)})`, 0.14 * navS);

  // Brief aviation double-flash white strobe (off ~88% of cycle instead of a constant blob)
  const strobePhase = ((worldTime % 1.35) + 1.35) % 1.35;
  const strobeFlash = strobePhase < 0.065 || (strobePhase > 0.135 && strobePhase < 0.19);
  if (strobeFlash) {
    drawNavLight(ctx, projection, toWorld(plane, basis, 0, 1.9, -4.18), '#ffffff', 'rgba(255, 250, 232, 0.72)', 0.11 * navS);
  }
  if (nightGlow > 0.35) {
    const beaconPhase = (((worldTime + 0.68) % 1.35) + 1.35) % 1.35;
    if (beaconPhase < 0.095) {
      drawNavLight(ctx, projection, toWorld(plane, basis, 0, 0.92, -0.85), '#ff4538', 'rgba(255, 58, 44, 0.62)', 0.09 * navS);
    }
  }
}

function drawNavLight(ctx, projection, worldPos, coreColor, glowColor, radiusMeters) {
  const p = projection.projectPoint(worldPos.x, worldPos.y, worldPos.z);
  if (!p) return;
  const r = Math.max(1.6, p.scale * radiusMeters);
  const outerR = r * 1.9;
  const grad = ctx.createRadialGradient(p.sx, p.sy, r * 0.12, p.sx, p.sy, outerR);
  grad.addColorStop(0, coreColor);
  grad.addColorStop(0.38, glowColor);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, Math.max(1.5, r * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, Math.max(0.95, r * 0.2), 0, Math.PI * 2);
  ctx.fill();
}

export function drawCockpitOverlay(ctx, width, height, plane, palette) {
  ctx.save();
  const cx = width * 0.5;
  const dusk = palette && palette.nightGlow > 0.4;
  const browMidY = height * 0.692, browSideY = height * 0.764;
  const noseY = browMidY - 24 + plane.pitchRate * 10;
  const propR = Math.min(width, height) * 0.19;

  // Subtle high-RPM spinning propeller disc shimmer & golden tip arc ahead of nose
  const propCy = noseY + 12;
  const propGrad = ctx.createRadialGradient(cx, propCy, 14, cx, propCy, propR);
  propGrad.addColorStop(0, 'rgba(255, 250, 235, 0.05)');
  propGrad.addColorStop(0.84, 'rgba(225, 240, 250, 0.04)');
  propGrad.addColorStop(0.96, 'rgba(248, 206, 68, 0.12)');
  propGrad.addColorStop(1, 'rgba(255, 245, 215, 0)');
  ctx.fillStyle = propGrad;
  ctx.beginPath();
  ctx.arc(cx, propCy, propR, Math.PI * 1.12, Math.PI * 1.88);
  ctx.fill();

  for (let b = 0; b < 3; b++) {
    const a = plane.propAngle + (b * Math.PI * 2) / 3;
    if (Math.sin(a) > -0.12) continue;
    ctx.fillStyle = 'rgba(245, 242, 232, 0.08)';
    ctx.beginPath();
    ctx.moveTo(cx, propCy);
    ctx.arc(cx, propCy, propR * 0.94, a - 0.09, a + 0.09);
    ctx.closePath();
    ctx.fill();
  }

  // Panoramic side cabin A-pillars
  ctx.lineCap = 'butt';
  for (const sgn of [-1, 1]) {
    const xBot = cx + sgn * width * 0.455, xTop = cx + sgn * width * 0.375;
    ctx.strokeStyle = '#1d2732';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(xBot, height * 0.77);
    ctx.lineTo(xTop, 0);
    ctx.stroke();
    ctx.strokeStyle = '#4a5a6b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(xBot - sgn * 8, height * 0.77);
    ctx.lineTo(xTop - sgn * 8, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#1b242f';
  ctx.fillRect(0, 0, width, 9);

  // Sleek crimson-and-cream nose cowling crown ahead of glare-shield
  const cowlGrad = ctx.createLinearGradient(0, noseY, 0, browSideY);
  cowlGrad.addColorStop(0, dusk ? '#9c2b22' : '#dc3e30');
  cowlGrad.addColorStop(1, dusk ? '#681b15' : '#a4281d');
  ctx.fillStyle = cowlGrad;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.22, browSideY);
  ctx.quadraticCurveTo(cx, noseY, cx + width * 0.22, browSideY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = dusk ? '#cfc4ae' : '#f8f0dc';
  ctx.beginPath();
  ctx.moveTo(cx - 7, browMidY + 4);
  ctx.lineTo(cx - 2.5, noseY + 13);
  ctx.lineTo(cx + 2.5, noseY + 13);
  ctx.lineTo(cx + 7, browMidY + 4);
  ctx.closePath();
  ctx.fill();

  // Sculpted cockpit instrument panel & padded glare-shield brow
  const panelGrad = ctx.createLinearGradient(0, browMidY, 0, height);
  panelGrad.addColorStop(0, '#23303e');
  panelGrad.addColorStop(0.32, '#18222d');
  panelGrad.addColorStop(1, '#0e151d');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, browSideY);
  ctx.quadraticCurveTo(cx, browMidY - 22, width, browSideY);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#0c1219';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(0, browSideY);
  ctx.quadraticCurveTo(cx, browMidY - 22, width, browSideY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(134, 162, 188, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, browSideY - 4);
  ctx.quadraticCurveTo(cx, browMidY - 26, width, browSideY - 4);
  ctx.stroke();

  // Recessed center brushed-metal 4-gauge binnacle plate + warm floodlight glow
  const binW = Math.min(width * 0.52, 668), binH = height - (browMidY + 13) - 6;
  const binX = cx - binW * 0.5, binY = browMidY + 13;
  ctx.fillStyle = 'rgba(12, 19, 27, 0.78)';
  ctx.strokeStyle = 'rgba(246, 185, 77, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(binX, binY, binW, binH, 10);
  ctx.fill();
  ctx.stroke();

  const flood = ctx.createRadialGradient(cx, binY + 8, 20, cx, binY + 40, binW * 0.58);
  flood.addColorStop(0, 'rgba(255, 222, 148, 0.17)');
  flood.addColorStop(1, 'rgba(255, 222, 148, 0)');
  ctx.fillStyle = flood;
  ctx.fillRect(binX, binY, binW, binH);

  ctx.restore();
}
