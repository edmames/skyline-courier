// Custom 3D projection, per-sortie sky/sea lighting, archipelago terrain, runway lights, rings, parcels, and wind streaks.

import { computeAircraftBasis } from './flight-model.js';
import { RUNWAY, VOLCANO } from './terrain.js';
import { LIGHT_PALETTES } from './missions.js';
import { collectAircraftShadow, drawMailPlaneChase, drawCockpitOverlay } from './aircraft.js';

const NEAR_Z = 0.85;

const DUSK_STARS = (() => {
  const arr = [];
  let s = 9137;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 42; i++) {
    const az = rnd() * Math.PI * 2, el = 0.14 + rnd() * 0.72;
    arr.push({ x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: Math.cos(az) * Math.cos(el), r: 0.9 + rnd() * 1.3, phase: rnd() * 6.28 });
  }
  return arr;
})();

const WIND_MOTES = (() => {
  const arr = [];
  let s = 5501;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2 + (rnd() - 0.5) * 0.25, rad = 7.2 + rnd() * 18.8;
    arr.push({ ox: Math.cos(ang) * rad, oy: Math.sin(ang) * rad * 0.68, zSeed: rnd() * 52, weight: 0.68 + rnd() * 0.72 });
  }
  return arr;
})();

function tracePoly(ctx, pts, close = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
  if (close) ctx.closePath();
}

function strokeSeg(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function fillDisc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function createProjection(camera, width, height) {
  const { forward, right, up } = computeAircraftBasis(camera);
  const focal = (height * 0.5) / Math.tan(camera.fov * 0.5);
  const halfW = width * 0.5, halfH = height * 0.5;

  const toCameraSpace = (wx, wy, wz) => {
    const dx = wx - camera.x, dy = wy - camera.y, dz = wz - camera.z;
    return {
      cx: dx * right.x + dy * right.y + dz * right.z,
      cy: dx * up.x + dy * up.y + dz * up.z,
      cz: dx * forward.x + dy * forward.y + dz * forward.z,
    };
  };

  const projectCameraPoint = (cx, cy, cz) => {
    const scale = focal / cz;
    return { sx: halfW + cx * scale, sy: halfH - cy * scale, cz, cx, cy, scale };
  };

  const projectPoint = (wx, wy, wz) => {
    const { cx, cy, cz } = toCameraSpace(wx, wy, wz);
    return cz < NEAR_Z ? null : projectCameraPoint(cx, cy, cz);
  };

  const projectDirection = (dx, dy, dz) => {
    const cx = dx * right.x + dy * right.y + dz * right.z;
    const cy = dx * up.x + dy * up.y + dz * up.z;
    const cz = dx * forward.x + dy * forward.y + dz * forward.z;
    if (cz <= 0.05) return null;
    const scale = focal / cz;
    return { sx: halfW + cx * scale, sy: halfH - cy * scale, cz };
  };

  function projectPolygon(worldVerts) {
    const camVerts = worldVerts.map((v) => {
      const c = toCameraSpace(v.x, v.y, v.z);
      if (v.r !== undefined) { c.r = v.r; c.g = v.g; c.b = v.b; }
      return c;
    });
    const clipped = [];
    for (let i = 0; i < camVerts.length; i++) {
      const curr = camVerts[i], prev = camVerts[(i + camVerts.length - 1) % camVerts.length];
      const currIn = curr.cz >= NEAR_Z, prevIn = prev.cz >= NEAR_Z;
      if (currIn !== prevIn) {
        const t = (NEAR_Z - prev.cz) / (curr.cz - prev.cz);
        const cp = { cx: prev.cx + (curr.cx - prev.cx) * t, cy: prev.cy + (curr.cy - prev.cy) * t, cz: NEAR_Z };
        if (prev.r !== undefined && curr.r !== undefined) {
          cp.r = prev.r + (curr.r - prev.r) * t;
          cp.g = prev.g + (curr.g - prev.g) * t;
          cp.b = prev.b + (curr.b - prev.b) * t;
        }
        clipped.push(cp);
      }
      if (currIn) clipped.push(curr);
    }
    if (clipped.length < 3) return null;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, czSum = 0;
    const pts = [];
    for (let i = 0; i < clipped.length; i++) {
      const p = projectCameraPoint(clipped[i].cx, clipped[i].cy, clipped[i].cz);
      if (clipped[i].r !== undefined) { p.r = clipped[i].r; p.g = clipped[i].g; p.b = clipped[i].b; }
      pts.push(p);
      czSum += p.cz;
      if (p.sx < minX) minX = p.sx;
      if (p.sx > maxX) maxX = p.sx;
      if (p.sy < minY) minY = p.sy;
      if (p.sy > maxY) maxY = p.sy;
    }
    if (maxX < -40 || minX > width + 40 || maxY < -40 || minY > height + 40) return null;
    return { pts, cz: czSum / clipped.length };
  }

  return { width, height, focal, camRight: right, camUp: up, camForward: forward, projectCameraPoint, projectPoint, projectDirection, projectPolygon };
}

export function renderWorldScene(ctx, state) {
  const { width, height, camera, plane, world, mission, worldTime } = state;
  const palette = (mission && mission.palette) || LIGHT_PALETTES.afternoon;
  const projection = createProjection(camera, width, height);

  renderSkyAndSeaBackdrop(ctx, projection, width, height, palette, worldTime);
  renderSunAndLensGlow(ctx, projection, width, height, palette);
  renderDistantMountains(ctx, projection, world, width, height, palette);
  renderLagoonContours(ctx, projection, world, palette);
  renderSeaWavesAndGlitter(ctx, projection, camera, worldTime, palette);

  const surfaceDrawables = [];
  collectTerrainDrawables(ctx, surfaceDrawables, projection, world, palette);
  collectRunwaySurfaceDrawables(ctx, surfaceDrawables, projection, palette);
  surfaceDrawables.sort((a, b) => b.cz - a.cz);
  for (let i = 0; i < surfaceDrawables.length; i++) surfaceDrawables[i].draw();

  const shadowDrawables = [];
  collectAircraftShadow(ctx, shadowDrawables, projection, plane, world, palette);
  for (let i = 0; i < shadowDrawables.length; i++) shadowDrawables[i].draw();

  const drawables = [];
  collectRunwayLightDrawables(ctx, drawables, projection, plane, world, palette, worldTime);
  collectPropDrawables(ctx, drawables, projection, world, mission, worldTime, palette);
  collectVolcanoSmoke(ctx, drawables, projection, worldTime, palette);
  collectCloudDrawables(ctx, drawables, projection, world, worldTime, palette);
  collectMissionDrawables(ctx, drawables, projection, mission, world, worldTime);

  if (camera.mode !== 'cockpit') {
    const planeProj = projection.projectPoint(plane.x, plane.y, plane.z);
    drawables.push({
      cz: planeProj ? planeProj.cz : 14.2,
      draw: () => drawMailPlaneChase(ctx, projection, plane, world, worldTime, palette),
    });
  }

  drawables.sort((a, b) => b.cz - a.cz);
  for (let i = 0; i < drawables.length; i++) drawables[i].draw();

  renderSpeedStreaks(ctx, projection, plane, palette);
  if (camera.mode === 'cockpit') drawCockpitOverlay(ctx, width, height, plane, palette);
  return projection;
}

function renderSkyAndSeaBackdrop(ctx, projection, width, height, palette, worldTime) {
  const nx = projection.camRight.y, ny = -projection.camUp.y;
  const nLen = Math.hypot(nx, ny) || 1;
  const horizonOffset = (projection.focal * projection.camForward.y) / nLen;
  const diag = Math.hypot(width, height) * 1.45;

  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  ctx.rotate(Math.atan2(nx / nLen, -ny / nLen));

  const skyGrad = ctx.createLinearGradient(0, horizonOffset - height * 0.85, 0, horizonOffset + 4);
  for (const [stop, color] of palette.skyGradient) skyGrad.addColorStop(stop, color);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-diag, -diag, diag * 2, diag + horizonOffset + 2);

  const seaGrad = ctx.createLinearGradient(0, horizonOffset, 0, horizonOffset + height * 0.85);
  for (const [stop, color] of palette.waterTint.stops) seaGrad.addColorStop(stop, color);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(-diag, horizonOffset, diag * 2, diag * 2);

  const mistGrad = ctx.createLinearGradient(0, horizonOffset - 20, 0, horizonOffset + 22);
  mistGrad.addColorStop(0, 'rgba(255,255,255,0)');
  mistGrad.addColorStop(0.5, palette.fogTint.horizon);
  mistGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(-diag, horizonOffset - 20, diag * 2, 42);
  ctx.restore();

  if (palette.nightGlow > 0.4) {
    ctx.save();
    for (let i = 0; i < DUSK_STARS.length; i++) {
      const st = DUSK_STARS[i];
      const sp = projection.projectDirection(st.x, st.y, st.z);
      if (!sp || sp.sx < 0 || sp.sx > width || sp.sy < 0 || sp.sy > height) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(worldTime * 2.4 + st.phase);
      const elevFade = Math.min(1, Math.max(0, (st.y - 0.12) * 2.4));
      ctx.fillStyle = `rgba(244,248,255,${(0.74 * palette.nightGlow * twinkle * elevFade).toFixed(3)})`;
      fillDisc(ctx, sp.sx, sp.sy, st.r);
    }
    ctx.restore();
  }
}

function renderSunAndLensGlow(ctx, projection, width, height, palette) {
  const dir = palette.sunDirection;
  const sunScreen = projection.projectDirection(dir.x, dir.y, dir.z);
  if (!sunScreen || sunScreen.sx < -width * 0.5 || sunScreen.sx > width * 1.5 || sunScreen.sy < -height * 0.5 || sunScreen.sy > height * 1.5) return;

  ctx.save();
  const haloR = Math.min(width, height) * (palette.nightGlow > 0.5 ? 0.3 : 0.34);
  const halo = ctx.createRadialGradient(sunScreen.sx, sunScreen.sy, haloR * 0.05, sunScreen.sx, sunScreen.sy, haloR);
  halo.addColorStop(0, palette.sunHaloStops[0]);
  halo.addColorStop(0.16, palette.sunHaloStops[1]);
  halo.addColorStop(0.48, palette.sunHaloStops[2]);
  halo.addColorStop(1, palette.sunHaloStops[3]);
  ctx.fillStyle = halo;
  fillDisc(ctx, sunScreen.sx, sunScreen.sy, haloR);

  ctx.fillStyle = palette.sunDiscColor;
  fillDisc(ctx, sunScreen.sx, sunScreen.sy, Math.max(16, haloR * 0.09));

  const dx = width * 0.5 - sunScreen.sx, dy = height * 0.5 - sunScreen.sy;
  for (const [t, r, c] of [[0.45, 24, palette.flareColors[0]], [0.82, 40, palette.flareColors[1]], [1.18, 18, palette.flareColors[2]]]) {
    ctx.fillStyle = c;
    fillDisc(ctx, sunScreen.sx + dx * t, sunScreen.sy + dy * t, r);
  }
  ctx.restore();
}

function renderDistantMountains(ctx, projection, world, width, height, palette) {
  const pts = world.mountains;
  ctx.save();
  ctx.fillStyle = palette.fogTint.mountainFill;
  ctx.strokeStyle = palette.fogTint.mountainRim;
  ctx.lineWidth = 1.4;

  for (let i = 0; i < pts.length - 1; i++) {
    const aTop = projection.projectPoint(pts[i].x, pts[i].y, pts[i].z);
    const bTop = projection.projectPoint(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
    const aBase = projection.projectPoint(pts[i].x, -6, pts[i].z);
    const bBase = projection.projectPoint(pts[i + 1].x, -6, pts[i + 1].z);
    if (!aTop || !bTop || !aBase || !bBase) continue;
    if (Math.max(aTop.sx, bTop.sx) < -40 || Math.min(aTop.sx, bTop.sx) > width + 40 || Math.min(aTop.sy, bTop.sy) > height + 40) continue;
    tracePoly(ctx, [aBase, aTop, bTop, bBase]);
    ctx.fill();
    strokeSeg(ctx, aTop.sx, aTop.sy, bTop.sx, bTop.sy);
  }
  ctx.restore();
}

function renderSeaWavesAndGlitter(ctx, projection, camera, worldTime, palette) {
  const snap = 68;
  const baseX = Math.floor(camera.x / snap) * snap, baseZ = Math.floor(camera.z / snap) * snap;
  const [wr, wg, wb] = palette.waterTint.waveRgb;
  const [gr, gg, gb] = palette.waterTint.glitterRgb;
  const sunDir = palette.sunDirection;
  const sunHLen = Math.hypot(sunDir.x, sunDir.z) || 1;
  const sxDir = sunDir.x / sunHLen, szDir = sunDir.z / sunHLen;

  ctx.save();
  ctx.lineWidth = 1.35;
  for (let gz = -10; gz <= 26; gz++) {
    const wz = baseZ + gz * snap;
    for (let gx = -14; gx <= 14; gx++) {
      const wx = baseX + gx * snap;
      const phase = Math.sin(wx * 0.019 + wz * 0.024 + worldTime * 2.1);
      const p0 = projection.projectPoint(wx - 15, 0.09, wz + phase * 4.5);
      const p1 = projection.projectPoint(wx + 15, 0.09, wz + phase * 4.5);
      if (!p0 || !p1 || p0.cz > 1950) continue;

      const fade = Math.max(0, 1 - p0.cz / 1950);
      ctx.strokeStyle = `rgba(${wr},${wg},${wb},${(0.26 * fade).toFixed(3)})`;
      strokeSeg(ctx, p0.sx, p0.sy, p1.sx, p1.sy);

      const vx = wx - camera.x, vz = wz - camera.z;
      const vHoriz = Math.hypot(vx, vz) || 1;
      const align = (vx / vHoriz) * sxDir + (vz / vHoriz) * szDir;
      if (align > 0.62) {
        const sparkle = 0.52 + 0.48 * Math.sin(wx * 0.11 - wz * 0.08 + worldTime * 5.2);
        const spec = Math.pow((align - 0.62) / 0.38, 1.45) * sparkle;
        if (spec > 0.06) {
          const w = Math.max(4, Math.min(34, p0.scale * 14 * spec + 3)), h = Math.max(1.8, w * 0.22);
          ctx.fillStyle = `rgba(${gr},${gg},${gb},${Math.min(0.9, spec * 1.3).toFixed(3)})`;
          ctx.fillRect(p0.sx - w * 0.5, p0.sy - h * 0.5, w, h);
        }
      }
    }
  }
  ctx.restore();
}

function renderLagoonContours(ctx, projection, world, palette) {
  const rings = world.lagoonContours, lagoonColors = palette.waterTint.lagoons;
  for (let i = 0; i < rings.length; i++) {
    const poly = projection.projectPolygon(rings[i].verts);
    if (!poly || poly.cz > 2800) continue;
    tracePoly(ctx, poly.pts);
    ctx.fillStyle = lagoonColors[rings[i].tier] || rings[i].color;
    ctx.fill();
  }
}

function drawVertexShadedTri(ctx, p0, p1, p2, fallbackColor) {
  const dr = Math.max(p0.r, p1.r, p2.r) - Math.min(p0.r, p1.r, p2.r);
  const dg = Math.max(p0.g, p1.g, p2.g) - Math.min(p0.g, p1.g, p2.g);
  const db = Math.max(p0.b, p1.b, p2.b) - Math.min(p0.b, p1.b, p2.b);
  tracePoly(ctx, [p0, p1, p2]);

  let fillStyle = fallbackColor;
  if (Math.max(dr, dg, db) >= 6) {
    const tri = [p0, p1, p2];
    let ia = 0, ib = 1, maxD2 = -1;
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        const d2 = (tri[j].r - tri[i].r) ** 2 + (tri[j].g - tri[i].g) ** 2 + (tri[j].b - tri[i].b) ** 2;
        if (d2 > maxD2) { maxD2 = d2; ia = i; ib = j; }
      }
    }
    const ic = 3 - ia - ib, pa = tri[ia], pb = tri[ib], pc = tri[ic];
    const axR = pb.r - pa.r, axG = pb.g - pa.g, axB = pb.b - pa.b;
    const uc = Math.max(0, Math.min(1, ((pc.r - pa.r) * axR + (pc.g - pa.g) * axG + (pc.b - pa.b) * axB) / (maxD2 || 1)));
    const u = [0, 0, 0];
    u[ia] = 0; u[ib] = 1; u[ic] = uc;

    const x10 = p1.sx - p0.sx, y10 = p1.sy - p0.sy, x20 = p2.sx - p0.sx, y20 = p2.sy - p0.sy;
    const det = x10 * y20 - x20 * y10;
    if (Math.abs(det) > 6) {
      const u10 = u[1] - u[0], u20 = u[2] - u[0];
      const dudx = (u10 * y20 - u20 * y10) / det, dudy = (x10 * u20 - x20 * u10) / det;
      const g2 = dudx * dudx + dudy * dudy;
      if (g2 > 1e-6) {
        const gx0 = p0.sx - (u[0] * dudx) / g2, gy0 = p0.sy - (u[0] * dudy) / g2;
        const gx1 = p0.sx + ((1 - u[0]) * dudx) / g2, gy1 = p0.sy + ((1 - u[0]) * dudy) / g2;
        if (Math.hypot(gx1 - gx0, gy1 - gy0) < 4000) {
          const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
          grad.addColorStop(0, `rgb(${Math.round(pa.r)},${Math.round(pa.g)},${Math.round(pa.b)})`);
          if (uc > 0.04 && uc < 0.96) grad.addColorStop(uc, `rgb(${Math.round(pc.r)},${Math.round(pc.g)},${Math.round(pc.b)})`);
          grad.addColorStop(1, `rgb(${Math.round(pb.r)},${Math.round(pb.g)},${Math.round(pb.b)})`);
          fillStyle = grad;
        }
      }
    }
  }

  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.strokeStyle = fillStyle;
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

function collectTerrainDrawables(ctx, drawables, projection, world, palette) {
  const patches = world.getPatches ? world.getPatches(palette) : world.patches;
  const [fr, fg, fb] = palette.fogTint.rgb;

  for (let i = 0; i < patches.length; i++) {
    const patch = patches[i];
    const poly = projection.projectPolygon(patch.verts);
    if (!poly || poly.cz > 2900) continue;
    drawables.push({
      cz: poly.cz,
      draw: () => {
        const pts = poly.pts;
        if (patch.shaded && poly.cz < 1050) {
          for (let t = 1; t < pts.length - 1; t++) drawVertexShadedTri(ctx, pts[0], pts[t], pts[t + 1], patch.color);
          return;
        }
        tracePoly(ctx, pts);
        ctx.fillStyle = patch.color;
        ctx.fill();
        ctx.strokeStyle = patch.color;
        ctx.lineWidth = 0.75;
        ctx.stroke();
        if (poly.cz > 1400) {
          ctx.fillStyle = `rgba(${fr},${fg},${fb},${Math.min(0.38, (poly.cz - 1400) / 2400).toFixed(3)})`;
          ctx.fill();
        }
      },
    });
  }
}

function drawPointGlow(ctx, sx, sy, radiusPx, coreColor, midColor) {
  const g = ctx.createRadialGradient(sx, sy, radiusPx * 0.08, sx, sy, radiusPx);
  g.addColorStop(0, coreColor);
  g.addColorStop(0.35, midColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  fillDisc(ctx, sx, sy, radiusPx);
}

function collectRunwaySurfaceDrawables(ctx, drawables, projection, palette) {
  const ry = RUNWAY.y + 0.12, hw = RUNWAY.width * 0.5, hl = RUNWAY.length * 0.5;
  const zSouth = RUNWAY.z - hl, segCount = 16, segLen = RUNWAY.length / segCount;
  const nightGlow = palette.nightGlow;
  const asphaltColor = nightGlow > 0.5 ? '#2b3340' : '#343b44';
  const paintColor = nightGlow > 0.5 ? '#e4dfd0' : '#f8f2e2';

  for (let s = 0; s < segCount; s++) {
    const z0 = zSouth + s * segLen, z1 = z0 + segLen;
    const asphalt = projection.projectPolygon([
      { x: RUNWAY.x - hw, y: ry, z: z0 }, { x: RUNWAY.x + hw, y: ry, z: z0 },
      { x: RUNWAY.x + hw, y: ry, z: z1 }, { x: RUNWAY.x - hw, y: ry, z: z1 },
    ]);
    if (!asphalt) continue;

    drawables.push({
      cz: asphalt.cz - 36,
      draw: () => {
        tracePoly(ctx, asphalt.pts);
        ctx.fillStyle = asphaltColor;
        ctx.fill();

        for (const side of [-1, 1]) {
          const sx = RUNWAY.x + side * (hw - 1.25);
          const edgeStripe = projection.projectPolygon([
            { x: sx - 0.24, y: ry + 0.03, z: z0 }, { x: sx + 0.24, y: ry + 0.03, z: z0 },
            { x: sx + 0.24, y: ry + 0.03, z: z1 }, { x: sx - 0.24, y: ry + 0.03, z: z1 },
          ]);
          if (edgeStripe) { tracePoly(ctx, edgeStripe.pts); ctx.fillStyle = paintColor; ctx.fill(); }
        }

        if (s === 0 || s === segCount - 1) {
          const barZ0 = s === 0 ? z0 + 5 : z1 - 21, barZ1 = barZ0 + 16;
          for (const bx of [-11, -7, -3, 3, 7, 11]) {
            const bar = projection.projectPolygon([
              { x: RUNWAY.x + bx - 1.1, y: ry + 0.04, z: barZ0 }, { x: RUNWAY.x + bx + 1.1, y: ry + 0.04, z: barZ0 },
              { x: RUNWAY.x + bx + 1.1, y: ry + 0.04, z: barZ1 }, { x: RUNWAY.x + bx - 1.1, y: ry + 0.04, z: barZ1 },
            ]);
            if (bar) { tracePoly(ctx, bar.pts); ctx.fillStyle = paintColor; ctx.fill(); }
          }
        } else {
          const dash = projection.projectPolygon([
            { x: RUNWAY.x - 0.65, y: ry + 0.04, z: z0 + segLen * 0.18 }, { x: RUNWAY.x + 0.65, y: ry + 0.04, z: z0 + segLen * 0.18 },
            { x: RUNWAY.x + 0.65, y: ry + 0.04, z: z0 + segLen * 0.78 }, { x: RUNWAY.x - 0.65, y: ry + 0.04, z: z0 + segLen * 0.78 },
          ]);
          if (dash) { tracePoly(ctx, dash.pts); ctx.fillStyle = paintColor; ctx.fill(); }
        }
      },
    });
  }
}

function collectRunwayLightDrawables(ctx, drawables, projection, plane, world, palette, worldTime) {
  const ry = RUNWAY.y + 0.12, hw = RUNWAY.width * 0.5, hl = RUNWAY.length * 0.5;
  const zSouth = RUNWAY.z - hl, zNorth = RUNWAY.z + hl, nightGlow = palette.nightGlow;

  if (nightGlow > 0.05) {
    const edgeSteps = 15;
    for (let i = 0; i <= edgeSteps; i++) {
      const lz = zSouth + 4 + (i / edgeSteps) * (RUNWAY.length - 8);
      const cautionZone = i >= edgeSteps - 4;
      for (const side of [-1, 1]) {
        const p = projection.projectPoint(RUNWAY.x + side * (hw + 0.7), ry + 0.38, lz);
        if (!p || p.cz > 1850) continue;
        drawables.push({
          cz: p.cz - 0.5,
          draw: () => drawPointGlow(
            ctx, p.sx, p.sy, Math.max(3.4, p.scale * (1.3 + nightGlow * 1.75)),
            cautionZone ? '#ffe09c' : '#fffdf0',
            cautionZone ? `rgba(255,174,56,${(0.65 * nightGlow).toFixed(3)})` : `rgba(255,232,164,${(0.62 * nightGlow).toFixed(3)})`
          ),
        });
      }
      if (nightGlow > 0.4 && i > 0 && i < edgeSteps) {
        const cp = projection.projectPoint(RUNWAY.x, ry + 0.16, lz);
        if (cp && cp.cz < 1300) {
          drawables.push({
            cz: cp.cz - 0.48,
            draw: () => drawPointGlow(ctx, cp.sx, cp.sy, Math.max(2.0, cp.scale * 0.8), '#fff9e6', `rgba(255,235,180,${(0.45 * nightGlow).toFixed(3)})`),
          });
        }
      }
    }

    for (const bx of [-14, -10, -6, -2, 2, 6, 10, 14]) {
      const ps = projection.projectPoint(RUNWAY.x + bx, ry + 0.35, zSouth + 1.5);
      if (ps && ps.cz < 1850) {
        drawables.push({
          cz: ps.cz - 0.52,
          draw: () => drawPointGlow(ctx, ps.sx, ps.sy, Math.max(3.2, ps.scale * (1.15 + nightGlow * 1.55)), '#a8ffd0', `rgba(42,245,132,${(0.68 * nightGlow).toFixed(3)})`),
        });
      }
      const pn = projection.projectPoint(RUNWAY.x + bx, ry + 0.35, zNorth - 1.5);
      if (pn && pn.cz < 1650) {
        drawables.push({
          cz: pn.cz - 0.52,
          draw: () => drawPointGlow(ctx, pn.sx, pn.sy, Math.max(2.6, pn.scale * (1.0 + nightGlow * 1.2)), '#ffb8b0', `rgba(255,58,48,${(0.58 * nightGlow).toFixed(3)})`),
        });
      }
    }

    if (nightGlow > 0.4) {
      const rabbitIdx = Math.floor((worldTime * 7) % 4);
      for (let a = 0; a < 4; a++) {
        const az = zSouth - 92 + a * 22;
        const ay = Math.max(1.2, world.sampleHeight(RUNWAY.x, az)) + 0.65;
        for (const ax of [-4.5, 0, 4.5]) {
          const ap = projection.projectPoint(RUNWAY.x + ax, ay, az);
          if (!ap || ap.cz > 1650) continue;
          const isRabbit = ax === 0 && a === rabbitIdx;
          drawables.push({
            cz: ap.cz - 0.5,
            draw: () => drawPointGlow(ctx, ap.sx, ap.sy, Math.max(2.8, ap.scale * (isRabbit ? 2.8 : 1.4)), '#ffffff', isRabbit ? 'rgba(215,244,255,0.88)' : 'rgba(255,224,152,0.56)'),
          });
        }
      }
    }
  }

  const tdZ = zSouth + 58;
  const distToTd = Math.hypot(plane.x - RUNWAY.x, plane.z - tdZ);
  const glideDeg = (Math.atan2(plane.y - ry, Math.max(10, distToTd)) * 180) / Math.PI;
  const whiteCount = glideDeg > 6.5 ? 4 : glideDeg > 5.0 ? 3 : glideDeg > 3.4 ? 2 : glideDeg > 2.2 ? 1 : 0;

  for (let i = 0; i < 4; i++) {
    const p = projection.projectPoint(RUNWAY.x - hw - 5.2 - i * 3.4, ry + 0.5, tdZ);
    if (!p || p.cz > 1750) continue;
    const isWhite = i < whiteCount;
    drawables.push({
      cz: p.cz - 0.55,
      draw: () => {
        const coreR = Math.max(2.6, p.scale * (0.62 + nightGlow * 0.3));
        if (nightGlow > 0.1) {
          drawPointGlow(
            ctx, p.sx, p.sy, coreR * (2.3 + nightGlow * 2.2),
            isWhite ? '#ffffff' : '#ff9c92',
            isWhite ? `rgba(255,246,208,${(0.52 + 0.36 * nightGlow).toFixed(2)})` : `rgba(255,52,40,${(0.54 + 0.36 * nightGlow).toFixed(2)})`
          );
        }
        ctx.fillStyle = isWhite ? 'rgba(255,252,236,0.96)' : 'rgba(255,58,44,0.96)';
        fillDisc(ctx, p.sx, p.sy, coreR);
      },
    });
  }
}

function collectPropDrawables(ctx, drawables, projection, world, mission, worldTime, palette) {
  const nightGlow = palette.nightGlow, duskDim = nightGlow > 0.5;
  const wind = (mission && mission.wind) || { vx: 0, vz: -1.5, speedKts: 3 };

  for (let i = 0; i < world.props.length; i++) {
    const prop = world.props[i];
    const base = projection.projectPoint(prop.x, prop.y, prop.z);
    if (!base || base.cz > 1650) continue;

    drawables.push({
      cz: base.cz,
      draw: () => {
        if (prop.type === 'palm') {
          const top = projection.projectPoint(prop.x + prop.lean, prop.y + prop.height, prop.z);
          if (!top) return;
          ctx.strokeStyle = duskDim ? '#3d2c24' : '#6e4e35';
          ctx.lineWidth = Math.max(1.3, base.scale * 0.45);
          strokeSeg(ctx, base.sx, base.sy, top.sx, top.sy);
          ctx.fillStyle = duskDim ? '#1c4d32' : '#2d8a3e';
          fillDisc(ctx, top.sx, top.sy, Math.max(3, top.scale * 3.6));
        } else if (prop.type === 'cottage') {
          const s = Math.max(3, base.scale * prop.size);
          ctx.fillStyle = duskDim ? '#9c9288' : '#f5ebd4';
          ctx.fillRect(base.sx - s * 0.5, base.sy - s * 0.55, s, s * 0.55);
          ctx.fillStyle = duskDim ? '#842d28' : '#c94333';
          tracePoly(ctx, [{ sx: base.sx - s * 0.62, sy: base.sy - s * 0.55 }, { sx: base.sx, sy: base.sy - s * 0.98 }, { sx: base.sx + s * 0.62, sy: base.sy - s * 0.55 }]);
          ctx.fill();
          if (duskDim) {
            ctx.fillStyle = '#ffd978';
            ctx.fillRect(base.sx - s * 0.24, base.sy - s * 0.36, s * 0.48, s * 0.2);
          }
        } else if (prop.type === 'lighthouse') {
          const top = projection.projectPoint(prop.x, prop.y + prop.height, prop.z);
          if (!top) return;
          const wBot = Math.max(3, base.scale * 2.8), wTop = Math.max(2, top.scale * 1.7);
          ctx.fillStyle = duskDim ? '#b4aead' : '#f8f1df';
          tracePoly(ctx, [{ sx: base.sx - wBot, sy: base.sy }, { sx: base.sx + wBot, sy: base.sy }, { sx: top.sx + wTop, sy: top.sy }, { sx: top.sx - wTop, sy: top.sy }]);
          ctx.fill();
          ctx.fillStyle = duskDim ? '#992b24' : '#d63b2f';
          ctx.fillRect(top.sx - wTop * 1.1, (base.sy + top.sy) * 0.5, wTop * 2.2, (base.sy - top.sy) * 0.22);
          if (nightGlow > 0.3) {
            drawPointGlow(ctx, top.sx, top.sy - wTop * 0.6, Math.max(8, wTop * 4.5), '#fffbe0', 'rgba(255,220,120,0.55)');
          } else {
            ctx.fillStyle = 'rgba(255,224,130,0.9)';
            fillDisc(ctx, top.sx, top.sy - wTop * 0.6, Math.max(3.5, wTop * 1.6));
          }
        } else if (prop.type === 'hangar') {
          const s = Math.max(6, base.scale * 18);
          ctx.fillStyle = duskDim ? '#8d857e' : '#e9dec4';
          ctx.fillRect(base.sx - s * 0.6, base.sy - s * 0.45, s * 1.2, s * 0.45);
          ctx.fillStyle = duskDim ? '#7e2620' : '#bd372a';
          tracePoly(ctx, [{ sx: base.sx - s * 0.68, sy: base.sy - s * 0.45 }, { sx: base.sx, sy: base.sy - s * 0.78 }, { sx: base.sx + s * 0.68, sy: base.sy - s * 0.45 }]);
          ctx.fill();
          if (duskDim) {
            ctx.fillStyle = 'rgba(255,214,124,0.88)';
            ctx.fillRect(base.sx - s * 0.32, base.sy - s * 0.28, s * 0.64, s * 0.26);
          }
        } else if (prop.type === 'tower') {
          const top = projection.projectPoint(prop.x, prop.y + prop.height, prop.z);
          if (!top) return;
          const w = Math.max(2.5, top.scale * 2.6);
          ctx.strokeStyle = duskDim ? '#7f7c80' : '#d8cfb8';
          ctx.lineWidth = Math.max(1.8, w * 0.55);
          strokeSeg(ctx, base.sx, base.sy, top.sx, top.sy);
          ctx.fillStyle = duskDim ? '#7ef0d8' : '#2d4b5e';
          ctx.fillRect(top.sx - w, top.sy - w * 0.85, w * 2, w * 0.9);
          if (duskDim) {
            const blink = 0.4 + 0.6 * Math.max(0, Math.sin(worldTime * 4.5));
            drawPointGlow(ctx, top.sx, top.sy - w * 1.15, Math.max(4, w * 2.2), '#ff8a80', `rgba(255,52,42,${(0.65 * blink).toFixed(2)})`);
          }
        } else if (prop.type === 'windsock') {
          const mastH = 10.2;
          const mast = projection.projectPoint(prop.x, prop.y + mastH, prop.z);
          if (!mast) return;

          // Segmented white airfield marker circle around windsock base
          ctx.strokeStyle = duskDim ? 'rgba(232,226,210,0.78)' : 'rgba(248,242,228,0.88)';
          ctx.lineWidth = Math.max(1.2, base.scale * 0.28);
          for (let seg = 0; seg < 8; seg++) {
            const a0 = (seg / 8) * Math.PI * 2 + 0.08, a1 = a0 + 0.52;
            const c0 = projection.projectPoint(prop.x + Math.cos(a0) * 3.2, prop.y + 0.14, prop.z + Math.sin(a0) * 3.2);
            const c1 = projection.projectPoint(prop.x + Math.cos(a1) * 3.2, prop.y + 0.14, prop.z + Math.sin(a1) * 3.2);
            if (c0 && c1) strokeSeg(ctx, c0.sx, c0.sy, c1.sx, c1.sy);
          }

          if (nightGlow > 0.3) {
            drawPointGlow(ctx, mast.sx, mast.sy - Math.max(2, mast.scale * 0.4), Math.max(7, mast.scale * 2.6), 'rgba(255,248,220,0.85)', 'rgba(255,206,120,0.34)');
          }

          ctx.strokeStyle = '#ece6d8';
          ctx.lineWidth = Math.max(1.8, base.scale * 0.34);
          strokeSeg(ctx, base.sx, base.sy, mast.sx, mast.sy);

          const wLen = Math.hypot(wind.vx, wind.vz) || 1;
          const dirX = wind.vx / wLen, dirZ = wind.vz / wLen;
          const lean = Math.min(1, (wind.speedKts || 0) / 14);
          const sockLen = 6.8;
          const reach = sockLen * (0.24 + 0.74 * lean);
          const droop = sockLen * (0.64 - 0.54 * lean);
          const flutter = Math.sin(worldTime * (4.2 + (wind.speedKts || 2) * 0.4)) * (0.14 + 0.22 * lean);

          const rings = [];
          for (let k = 0; k <= 5; k++) {
            const t = k / 5;
            const sway = Math.sin(t * 2.4 + worldTime * 6.5) * flutter * t;
            const cx = prop.x + dirX * reach * t - dirZ * sway;
            const cz = prop.z + dirZ * reach * t + dirX * sway;
            const cy = prop.y + mastH - 0.35 - droop * Math.pow(t, 1.25);
            const p = projection.projectPoint(cx, cy, cz);
            if (!p) return;
            rings.push({ sx: p.sx, sy: p.sy, halfW: Math.max(1.5, p.scale * (0.86 * (1 - t * 0.62))) });
          }

          const dxS = rings[5].sx - rings[0].sx, dyS = rings[5].sy - rings[0].sy;
          const sLen = Math.hypot(dxS, dyS) || 1;
          const nx = -dyS / sLen, ny = dxS / sLen;
          for (let k = 0; k < 5; k++) {
            const r0 = rings[k], r1 = rings[k + 1];
            ctx.fillStyle = k % 2 === 0 ? '#ff5a1f' : '#fff9ee';
            tracePoly(ctx, [
              { sx: r0.sx + nx * r0.halfW, sy: r0.sy + ny * r0.halfW },
              { sx: r1.sx + nx * r1.halfW, sy: r1.sy + ny * r1.halfW },
              { sx: r1.sx - nx * r1.halfW, sy: r1.sy - ny * r1.halfW },
              { sx: r0.sx - nx * r0.halfW, sy: r0.sy - ny * r0.halfW },
            ]);
            ctx.fill();
          }
        }
      },
    });
  }
}

function collectVolcanoSmoke(ctx, drawables, projection, worldTime, palette) {
  const dusk = palette.nightGlow > 0.5;
  for (let i = 0; i < 9; i++) {
    const cycle = (worldTime * 0.14 + i / 9) % 1;
    const py = VOLCANO.rimY - 6 + cycle * 165;
    const px = VOLCANO.x + Math.sin(cycle * 5 + i) * 14 - cycle * 38;
    const pz = VOLCANO.z + Math.cos(cycle * 4 + i) * 12 - cycle * 24;
    const p = projection.projectPoint(px, py, pz);
    if (!p || p.cz > 3400) continue;

    const radiusMeters = 18 + cycle * 44, alpha = (1 - cycle) * 0.38;
    drawables.push({
      cz: p.cz,
      draw: () => {
        const r = Math.max(4, p.scale * radiusMeters);
        const grad = ctx.createRadialGradient(p.sx, p.sy - r * 0.15, r * 0.1, p.sx, p.sy, r);
        grad.addColorStop(0, cycle < 0.25 ? `rgba(255,${dusk ? 128 : 168},78,${(alpha * (dusk ? 1.35 : 1.1)).toFixed(3)})` : `rgba(${dusk ? '98,92,112' : '196,188,186'},${alpha.toFixed(3)})`);
        grad.addColorStop(0.65, `rgba(${dusk ? '54,50,72' : '112,108,114'},${(alpha * 0.75).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(70,68,82,0)');
        ctx.fillStyle = grad;
        fillDisc(ctx, p.sx, p.sy, r);
      },
    });
  }
}

function collectCloudDrawables(ctx, drawables, projection, world, worldTime, palette) {
  for (let i = 0; i < world.clouds.length; i++) {
    const cloud = world.clouds[i];
    const cx = ((cloud.x + worldTime * cloud.drift + 2200) % 4400) - 2200;
    const anchor = projection.projectPoint(cx, cloud.y, cloud.z);
    if (!anchor || anchor.cz > 3700) continue;

    drawables.push({
      cz: anchor.cz,
      draw: () => {
        for (let p = 0; p < cloud.puffs.length; p++) {
          const pf = cloud.puffs[p];
          const pp = projection.projectPoint(cx + pf.ox, cloud.y + pf.oy, cloud.z + pf.oz);
          if (!pp) continue;
          const r = Math.max(5, pp.scale * pf.r);
          ctx.fillStyle = palette.cloudTint.base;
          ctx.beginPath();
          ctx.ellipse(pp.sx, pp.sy + r * 0.14, r * 1.18, r * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette.cloudTint.top;
          ctx.beginPath();
          ctx.ellipse(pp.sx, pp.sy - r * 0.06, r * 1.12, r * 0.66, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }
}

function renderSpeedStreaks(ctx, projection, plane, palette) {
  const speedFactor = Math.max(0, Math.min(1, (plane.speed - 38) / 26));
  if (speedFactor <= 0.01) return;

  const [sr, sg, sb] = palette.streakRgb;
  const streakLen = 2.4 + speedFactor * 6.4;
  const slipX = -plane.yawRate * 1.4, slipY = plane.pitchRate * 1.1;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < WIND_MOTES.length; i++) {
    const m = WIND_MOTES[i];
    const cz0 = 5.2 + (((m.zSeed - (plane.slipPhase || 0) * 1.2) % 48) + 48) % 48;
    const p0 = projection.projectCameraPoint(m.ox, m.oy, cz0);
    const p1 = projection.projectCameraPoint(m.ox + slipX, m.oy + slipY, cz0 + streakLen * m.weight);

    const alpha = speedFactor * m.weight * Math.sin(((cz0 - 5.2) / 48) * Math.PI) * 0.56;
    if (alpha < 0.025) continue;

    const grad = ctx.createLinearGradient(p0.sx, p0.sy, p1.sx, p1.sy);
    grad.addColorStop(0, `rgba(${sr},${sg},${sb},${alpha.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1.2, Math.min(2.8, (30 / cz0) * m.weight));
    strokeSeg(ctx, p0.sx, p0.sy, p1.sx, p1.sy);
  }
  ctx.restore();
}

function collectMissionDrawables(ctx, drawables, projection, mission, world, worldTime) {
  if (!mission) return;

  if (mission.rings) {
    for (let i = 0; i < mission.rings.length; i++) {
      const ring = mission.rings[i];
      if (ring.cleared) continue;
      const isNext = i === mission.activeRingIndex;
      if (!isNext && i > mission.activeRingIndex + 2) continue;
      const center = projection.projectPoint(ring.x, ring.y, ring.z);
      if (!center || center.cz > 2600) continue;
      drawables.push({ cz: center.cz, draw: () => draw3DRing(ctx, projection, ring, isNext, worldTime) });
    }
  }

  if (mission.dropZones) {
    for (let i = 0; i < mission.dropZones.length; i++) {
      const zone = mission.dropZones[i];
      const groundY = Math.max(0.4, world.sampleHeight(zone.x, zone.z)) + 0.35;
      const center = projection.projectPoint(zone.x, groundY, zone.z);
      if (!center || center.cz > 2500) continue;
      drawables.push({ cz: center.cz - 22, draw: () => drawDropZone(ctx, projection, world, zone, groundY, worldTime) });
    }
  }

  if (mission.awaitingLanding) {
    const bp = projection.projectPoint(RUNWAY.x, RUNWAY.y + 18 + Math.sin(worldTime * 4) * 3, RUNWAY.z - RUNWAY.length * 0.34);
    if (bp) {
      drawables.push({
        cz: bp.cz,
        draw: () => {
          const r = Math.max(8, bp.scale * 7);
          ctx.strokeStyle = 'rgba(116,248,178,0.9)';
          ctx.lineWidth = 3;
          tracePoly(ctx, [{ sx: bp.sx, sy: bp.sy + r }, { sx: bp.sx - r * 0.75, sy: bp.sy - r * 0.4 }, { sx: bp.sx + r * 0.75, sy: bp.sy - r * 0.4 }]);
          ctx.stroke();
        },
      });
    }
  }

  if (mission.parcels) {
    for (let i = 0; i < mission.parcels.length; i++) {
      const parcel = mission.parcels[i];
      const pp = projection.projectPoint(parcel.x, parcel.y, parcel.z);
      if (pp) drawables.push({ cz: pp.cz, draw: () => drawParachuteParcel(ctx, projection, parcel, worldTime) });
    }
  }

  if (mission.effects) {
    for (let i = 0; i < mission.effects.length; i++) {
      const fx = mission.effects[i];
      const fp = projection.projectPoint(fx.x, fx.y, fx.z);
      if (!fp) continue;
      drawables.push({
        cz: fp.cz,
        draw: () => {
          const t = fx.age / fx.duration, alpha = Math.max(0, 1 - t);
          const r = Math.max(3, fp.scale * fx.radius * (0.5 + t * 1.4));
          if (fx.kind === 'splash') {
            ctx.strokeStyle = `rgba(225,252,255,${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, r * 0.22);
            ctx.beginPath();
            ctx.ellipse(fp.sx, fp.sy, r * 1.35, r * 0.55, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = `rgba(235,252,255,${(alpha * 0.55).toFixed(3)})`;
            fillDisc(ctx, fp.sx, fp.sy - r * 0.45 * (1 - t * 0.4), r * 0.48);
          } else {
            ctx.fillStyle = `rgba(236,218,184,${(alpha * 0.58).toFixed(3)})`;
            fillDisc(ctx, fp.sx, fp.sy, r);
          }
        },
      });
    }
  }
}

function draw3DRing(ctx, projection, ring, isNext, worldTime) {
  const segments = 24;
  const radius = ring.radius * (isNext ? 1 + 0.06 * Math.sin(worldTime * 5.2) : 1);
  const cy = Math.cos(ring.yaw), sy = Math.sin(ring.yaw);

  const ringPts = [];
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const lx = Math.cos(a) * radius, ly = Math.sin(a) * radius;
    const p = projection.projectPoint(ring.x + cy * lx, ring.y + ly, ring.z - sy * lx);
    if (!p) return;
    ringPts.push(p);
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const baseThick = Math.max(2.5, ringPts[0].scale * (isNext ? 1.85 : 1.05));

  if (isNext) {
    tracePoly(ctx, ringPts, false);
    ctx.strokeStyle = 'rgba(255,196,68,0.38)';
    ctx.lineWidth = baseThick * 2.9;
    ctx.stroke();

    tracePoly(ctx, ringPts, false);
    ctx.strokeStyle = '#ffcf54';
    ctx.lineWidth = baseThick * 1.38;
    ctx.stroke();

    ctx.strokeStyle = '#fffbe4';
    ctx.lineWidth = Math.max(1.4, baseThick * 0.5);
    ctx.stroke();
  } else {
    tracePoly(ctx, ringPts, false);
    ctx.strokeStyle = 'rgba(104,228,248,0.62)';
    ctx.lineWidth = baseThick;
    ctx.stroke();
  }
  ctx.restore();
}

function drawDropZone(ctx, projection, world, zone, groundY, worldTime) {
  const pulse = 1 + 0.06 * Math.sin(worldTime * 4.5);
  const drawTerrainRing = (rad, color, widthPx, fill = null) => {
    const pts = [];
    for (let s = 0; s <= 24; s++) {
      const a = (s / 24) * Math.PI * 2;
      const wx = zone.x + Math.cos(a) * rad, wz = zone.z + Math.sin(a) * rad;
      const wy = Math.max(0.4, world.sampleHeight(wx, wz)) + 0.42;
      const p = projection.projectPoint(wx, wy, wz);
      if (!p) return;
      pts.push(p);
    }
    tracePoly(ctx, pts);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (color) { ctx.strokeStyle = color; ctx.lineWidth = widthPx; ctx.stroke(); }
  };

  if (zone.delivered) {
    drawTerrainRing(zone.radius, 'rgba(92,242,152,0.85)', 3, 'rgba(46,204,113,0.22)');
    return;
  }

  drawTerrainRing(zone.radius * pulse, zone.fragile ? '#ff9f43' : '#ffcf54', 3.4, zone.fragile ? 'rgba(246,136,42,0.28)' : 'rgba(232,72,52,0.26)');
  drawTerrainRing(zone.radius * 0.52, zone.fragile ? '#8cf6ff' : '#fff8e2', 2.6, zone.fragile ? 'rgba(120,235,255,0.24)' : 'rgba(246,185,77,0.32)');

  const bBot = projection.projectPoint(zone.x, groundY, zone.z);
  const bTop = projection.projectPoint(zone.x, groundY + 62, zone.z);
  if (bBot && bTop) {
    const grad = ctx.createLinearGradient(bBot.sx, bBot.sy, bTop.sx, bTop.sy);
    grad.addColorStop(0, 'rgba(255,196,76,0.62)');
    grad.addColorStop(1, 'rgba(255,196,76,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(3, bBot.scale * 3.2);
    strokeSeg(ctx, bBot.sx, bBot.sy, bTop.sx, bTop.sy);
  }
}

function drawParachuteParcel(ctx, projection, parcel, worldTime) {
  const sway = Math.sin(worldTime * 5 + parcel.seed) * 0.45;
  const sack = projection.projectPoint(parcel.x + sway * 0.3, parcel.y, parcel.z);
  const canopy = projection.projectPoint(parcel.x - sway * 0.2, parcel.y + 4.4, parcel.z);
  if (!sack || !canopy) return;

  const r = Math.max(4.5, canopy.scale * 2.65), box = Math.max(3.2, sack.scale * 1.02);

  ctx.strokeStyle = 'rgba(248,242,224,0.88)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(canopy.sx - r * 0.9, canopy.sy);
  ctx.lineTo(sack.sx, sack.sy - box * 0.4);
  ctx.lineTo(canopy.sx + r * 0.9, canopy.sy);
  ctx.stroke();

  ctx.fillStyle = '#f8efd8';
  ctx.beginPath();
  ctx.arc(canopy.sx, canopy.sy, r, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d83b2d';
  ctx.beginPath();
  ctx.arc(canopy.sx, canopy.sy, r, Math.PI * 1.32, Math.PI * 1.68);
  ctx.lineTo(canopy.sx, canopy.sy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = parcel.fragile ? '#fff6dc' : '#c88b4b';
  ctx.fillRect(sack.sx - box, sack.sy - box, box * 2, box * 1.8);
  ctx.strokeStyle = parcel.fragile ? '#ff4738' : '#d83b2d';
  ctx.lineWidth = Math.max(1.2, box * 0.35);
  strokeSeg(ctx, sack.sx - box, sack.sy - box * 0.1, sack.sx + box, sack.sy - box * 0.1);
  if (parcel.fragile) strokeSeg(ctx, sack.sx, sack.sy - box, sack.sx, sack.sy + box * 0.8);
}
