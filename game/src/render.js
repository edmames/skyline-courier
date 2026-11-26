// Custom 3D projection, late-afternoon sky, sea glitter, archipelago terrain, rings, and parcels.

import { computeAircraftBasis } from './flight-model.js';
import { RUNWAY, SUN_DIRECTION, VOLCANO } from './terrain.js';
import { drawMailPlaneChase, drawCockpitOverlay } from './aircraft.js';

const NEAR_Z = 0.85;

export function createProjection(camera, width, height) {
  const { forward, right, up } = computeAircraftBasis(camera);
  const focal = (height * 0.5) / Math.tan(camera.fov * 0.5);
  const halfW = width * 0.5;
  const halfH = height * 0.5;

  function toCameraSpace(wx, wy, wz) {
    const dx = wx - camera.x;
    const dy = wy - camera.y;
    const dz = wz - camera.z;
    return {
      cx: dx * right.x + dy * right.y + dz * right.z,
      cy: dx * up.x + dy * up.y + dz * up.z,
      cz: dx * forward.x + dy * forward.y + dz * forward.z,
    };
  }

  function projectCameraPoint(cx, cy, cz) {
    const scale = focal / cz;
    return {
      sx: halfW + cx * scale,
      sy: halfH - cy * scale,
      cz,
      cx,
      cy,
      scale,
    };
  }

  function projectPoint(wx, wy, wz) {
    const { cx, cy, cz } = toCameraSpace(wx, wy, wz);
    if (cz < NEAR_Z) return null;
    return projectCameraPoint(cx, cy, cz);
  }

  function projectDirection(dx, dy, dz) {
    const cx = dx * right.x + dy * right.y + dz * right.z;
    const cy = dx * up.x + dy * up.y + dz * up.z;
    const cz = dx * forward.x + dy * forward.y + dz * forward.z;
    if (cz <= 0.05) return null;
    const scale = focal / cz;
    return { sx: halfW + cx * scale, sy: halfH - cy * scale, cz };
  }

  // Clips a world-space polygon against cz >= NEAR_Z so nearby runway/island quads never tear
  function projectPolygon(worldVerts) {
    const camVerts = worldVerts.map((v) => {
      const c = toCameraSpace(v.x, v.y, v.z);
      if (v.r !== undefined) {
        c.r = v.r;
        c.g = v.g;
        c.b = v.b;
      }
      return c;
    });
    const clipped = [];
    for (let i = 0; i < camVerts.length; i++) {
      const curr = camVerts[i];
      const prev = camVerts[(i + camVerts.length - 1) % camVerts.length];
      const currIn = curr.cz >= NEAR_Z;
      const prevIn = prev.cz >= NEAR_Z;
      if (currIn !== prevIn) {
        const t = (NEAR_Z - prev.cz) / (curr.cz - prev.cz);
        const clipPt = {
          cx: prev.cx + (curr.cx - prev.cx) * t,
          cy: prev.cy + (curr.cy - prev.cy) * t,
          cz: NEAR_Z,
        };
        if (prev.r !== undefined && curr.r !== undefined) {
          clipPt.r = prev.r + (curr.r - prev.r) * t;
          clipPt.g = prev.g + (curr.g - prev.g) * t;
          clipPt.b = prev.b + (curr.b - prev.b) * t;
        }
        clipped.push(clipPt);
      }
      if (currIn) clipped.push(curr);
    }
    if (clipped.length < 3) return null;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let czSum = 0;
    const pts = [];

    for (let i = 0; i < clipped.length; i++) {
      const p = projectCameraPoint(clipped[i].cx, clipped[i].cy, clipped[i].cz);
      if (clipped[i].r !== undefined) {
        p.r = clipped[i].r;
        p.g = clipped[i].g;
        p.b = clipped[i].b;
      }
      pts.push(p);
      czSum += p.cz;
      if (p.sx < minX) minX = p.sx;
      if (p.sx > maxX) maxX = p.sx;
      if (p.sy < minY) minY = p.sy;
      if (p.sy > maxY) maxY = p.sy;
    }

    if (maxX < -40 || minX > width + 40 || maxY < -40 || minY > height + 40) {
      return null;
    }
    return { pts, cz: czSum / clipped.length };
  }

  return {
    width,
    height,
    focal,
    camRight: right,
    camUp: up,
    camForward: forward,
    projectPoint,
    projectDirection,
    projectPolygon,
  };
}

export function renderWorldScene(ctx, state) {
  const { width, height, camera, plane, world, mission, worldTime } = state;
  const projection = createProjection(camera, width, height);

  // 1. Sky, Horizon, Sun Disc + Lens Glow, Distant Mountains, Lagoons, and Sea Glitter
  renderSkyAndSeaBackdrop(ctx, projection, width, height);
  renderSunAndLensGlow(ctx, projection, width, height);
  renderDistantMountains(ctx, projection, world, width, height);
  renderLagoonContours(ctx, projection, world);
  renderSeaWavesAndGlitter(ctx, projection, camera, worldTime);

  // 2. Collect depth-sorted 3D drawables (land, volcano smoke, runway, props, clouds, rings, plane)
  const drawables = [];

  collectTerrainDrawables(ctx, drawables, projection, world);
  collectRunwayDrawables(ctx, drawables, projection, plane);
  collectPropDrawables(ctx, drawables, projection, world, worldTime);
  collectVolcanoSmoke(ctx, drawables, projection, worldTime);
  collectCloudDrawables(ctx, drawables, projection, world, worldTime);
  collectMissionDrawables(ctx, drawables, projection, mission, world, worldTime);

  if (camera.mode !== 'cockpit') {
    const planeProj = projection.projectPoint(plane.x, plane.y, plane.z);
    drawables.push({
      cz: planeProj ? planeProj.cz : 14.2,
      draw: () => drawMailPlaneChase(ctx, projection, plane, world, worldTime),
    });
  }

  drawables.sort((a, b) => b.cz - a.cz);
  for (let i = 0; i < drawables.length; i++) {
    drawables[i].draw();
  }

  if (camera.mode === 'cockpit') {
    drawCockpitOverlay(ctx, width, height, plane);
  }

  return projection;
}

function renderSkyAndSeaBackdrop(ctx, projection, width, height) {
  // Exact 3D screen-space horizon line from world up vector in camera coordinates
  const nx = projection.camRight.y;
  const ny = -projection.camUp.y;
  const nLen = Math.hypot(nx, ny) || 1;
  const ux = nx / nLen;
  const uy = ny / nLen;
  const horizonOffset = (projection.focal * projection.camForward.y) / nLen;
  const diag = Math.hypot(width, height) * 1.45;
  const rollAngle = Math.atan2(ux, -uy);

  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  ctx.rotate(rollAngle);

  // Warm late-afternoon sky gradient above horizon (y <= horizonOffset)
  const skyGrad = ctx.createLinearGradient(0, horizonOffset - height * 0.85, 0, horizonOffset + 4);
  skyGrad.addColorStop(0, '#1b558c');
  skyGrad.addColorStop(0.45, '#478cb5');
  skyGrad.addColorStop(0.78, '#e8a872');
  skyGrad.addColorStop(1, '#fbe0a2');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-diag, -diag, diag * 2, diag + horizonOffset + 2);

  // Tropical teal sea gradient below horizon (y >= horizonOffset)
  const seaGrad = ctx.createLinearGradient(0, horizonOffset, 0, horizonOffset + height * 0.85);
  seaGrad.addColorStop(0, '#5ac4be');
  seaGrad.addColorStop(0.18, '#1b959d');
  seaGrad.addColorStop(0.55, '#117282');
  seaGrad.addColorStop(1, '#0b4b5d');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(-diag, horizonOffset, diag * 2, diag * 2);

  // Soft golden horizon mist ribbon
  const mistGrad = ctx.createLinearGradient(0, horizonOffset - 18, 0, horizonOffset + 20);
  mistGrad.addColorStop(0, 'rgba(255, 234, 184, 0)');
  mistGrad.addColorStop(0.5, 'rgba(255, 236, 190, 0.52)');
  mistGrad.addColorStop(1, 'rgba(255, 234, 184, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(-diag, horizonOffset - 18, diag * 2, 38);

  ctx.restore();
}

function renderSunAndLensGlow(ctx, projection, width, height) {
  const sunScreen = projection.projectDirection(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z);
  if (!sunScreen) return;
  if (
    sunScreen.sx < -width * 0.5 ||
    sunScreen.sx > width * 1.5 ||
    sunScreen.sy < -height * 0.5 ||
    sunScreen.sy > height * 1.5
  ) {
    return;
  }

  ctx.save();
  const haloR = Math.min(width, height) * 0.34;
  const halo = ctx.createRadialGradient(
    sunScreen.sx,
    sunScreen.sy,
    haloR * 0.05,
    sunScreen.sx,
    sunScreen.sy,
    haloR
  );
  halo.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
  halo.addColorStop(0.14, 'rgba(255, 222, 148, 0.58)');
  halo.addColorStop(0.45, 'rgba(252, 176, 98, 0.22)');
  halo.addColorStop(1, 'rgba(252, 176, 98, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunScreen.sx, sunScreen.sy, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp solar disc
  ctx.fillStyle = '#fff9e2';
  ctx.beginPath();
  ctx.arc(sunScreen.sx, sunScreen.sy, Math.max(18, haloR * 0.095), 0, Math.PI * 2);
  ctx.fill();

  // Subtle camera lens glow ghosts toward frame center
  const dx = width * 0.5 - sunScreen.sx;
  const dy = height * 0.5 - sunScreen.sy;
  const flares = [
    { t: 0.45, r: 24, c: 'rgba(255, 214, 130, 0.13)' },
    { t: 0.82, r: 42, c: 'rgba(130, 232, 225, 0.09)' },
    { t: 1.18, r: 18, c: 'rgba(255, 168, 112, 0.12)' },
  ];
  for (const fl of flares) {
    ctx.fillStyle = fl.c;
    ctx.beginPath();
    ctx.arc(sunScreen.sx + dx * fl.t, sunScreen.sy + dy * fl.t, fl.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderDistantMountains(ctx, projection, world, width, height) {
  const pts = world.mountains;
  ctx.save();
  ctx.fillStyle = 'rgba(84, 96, 128, 0.58)';
  ctx.strokeStyle = 'rgba(248, 208, 158, 0.36)';
  ctx.lineWidth = 1.2;

  for (let i = 0; i < pts.length - 1; i++) {
    const aTop = projection.projectPoint(pts[i].x, pts[i].y, pts[i].z);
    const bTop = projection.projectPoint(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
    const aBase = projection.projectPoint(pts[i].x, -6, pts[i].z);
    const bBase = projection.projectPoint(pts[i + 1].x, -6, pts[i + 1].z);
    if (!aTop || !bTop || !aBase || !bBase) continue;
    if (Math.max(aTop.sx, bTop.sx) < -40 || Math.min(aTop.sx, bTop.sx) > width + 40) continue;
    if (Math.min(aTop.sy, bTop.sy) > height + 40) continue;

    ctx.beginPath();
    ctx.moveTo(aBase.sx, aBase.sy);
    ctx.lineTo(aTop.sx, aTop.sy);
    ctx.lineTo(bTop.sx, bTop.sy);
    ctx.lineTo(bBase.sx, bBase.sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderSeaWavesAndGlitter(ctx, projection, camera, worldTime) {
  const snap = 68;
  const baseX = Math.floor(camera.x / snap) * snap;
  const baseZ = Math.floor(camera.z / snap) * snap;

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
      ctx.strokeStyle = `rgba(154, 240, 242, ${(0.28 * fade).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();

      // Golden sun glitter along the reflection path toward SUN_DIRECTION
      const vx = wx - camera.x;
      const vz = wz - camera.z;
      const vHoriz = Math.hypot(vx, vz) || 1;
      const align = (vx / vHoriz) * SUN_DIRECTION.x + (vz / vHoriz) * SUN_DIRECTION.z;
      if (align > 0.62) {
        const sparkle = 0.52 + 0.48 * Math.sin(wx * 0.11 - wz * 0.08 + worldTime * 5.2);
        const spec = Math.pow((align - 0.62) / 0.38, 1.45) * sparkle;
        if (spec > 0.06) {
          const w = Math.max(4, Math.min(34, p0.scale * 14 * spec + 3));
          const h = Math.max(1.8, w * 0.22);
          ctx.fillStyle = `rgba(255, 244, 186, ${Math.min(0.92, spec * 1.35).toFixed(3)})`;
          ctx.fillRect(p0.sx - w * 0.5, p0.sy - h * 0.5, w, h);
        }
      }
    }
  }
  ctx.restore();
}

function renderLagoonContours(ctx, projection, world) {
  const rings = world.lagoonContours;
  for (let i = 0; i < rings.length; i++) {
    const poly = projection.projectPolygon(rings[i].verts);
    if (!poly || poly.cz > 2800) continue;
    const pts = poly.pts;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
    ctx.closePath();
    ctx.fillStyle = rings[i].color;
    ctx.fill();
  }
}

function drawVertexShadedTri(ctx, p0, p1, p2, fallbackColor) {
  const dr = Math.max(p0.r, p1.r, p2.r) - Math.min(p0.r, p1.r, p2.r);
  const dg = Math.max(p0.g, p1.g, p2.g) - Math.min(p0.g, p1.g, p2.g);
  const db = Math.max(p0.b, p1.b, p2.b) - Math.min(p0.b, p1.b, p2.b);

  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.lineTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.closePath();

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
    const ic = 3 - ia - ib;
    const pa = tri[ia], pb = tri[ib], pc = tri[ic];
    const axR = pb.r - pa.r, axG = pb.g - pa.g, axB = pb.b - pa.b;
    const uc = Math.max(0, Math.min(1, ((pc.r - pa.r) * axR + (pc.g - pa.g) * axG + (pc.b - pa.b) * axB) / (maxD2 || 1)));
    const u = [0, 0, 0];
    u[ia] = 0; u[ib] = 1; u[ic] = uc;

    const x10 = p1.sx - p0.sx, y10 = p1.sy - p0.sy;
    const x20 = p2.sx - p0.sx, y20 = p2.sy - p0.sy;
    const det = x10 * y20 - x20 * y10;
    if (Math.abs(det) > 6) {
      const u10 = u[1] - u[0], u20 = u[2] - u[0];
      const dudx = (u10 * y20 - u20 * y10) / det;
      const dudy = (x10 * u20 - x20 * u10) / det;
      const g2 = dudx * dudx + dudy * dudy;
      if (g2 > 1e-6) {
        const gx0 = p0.sx - (u[0] * dudx) / g2;
        const gy0 = p0.sy - (u[0] * dudy) / g2;
        const gx1 = p0.sx + ((1 - u[0]) * dudx) / g2;
        const gy1 = p0.sy + ((1 - u[0]) * dudy) / g2;
        if (Math.hypot(gx1 - gx0, gy1 - gy0) < 4000) {
          const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
          grad.addColorStop(0, `rgb(${Math.round(pa.r)},${Math.round(pa.g)},${Math.round(pa.b)})`);
          if (uc > 0.04 && uc < 0.96) {
            grad.addColorStop(uc, `rgb(${Math.round(pc.r)},${Math.round(pc.g)},${Math.round(pc.b)})`);
          }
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

function collectTerrainDrawables(ctx, drawables, projection, world) {
  const patches = world.patches;
  for (let i = 0; i < patches.length; i++) {
    const patch = patches[i];
    const poly = projection.projectPolygon(patch.verts);
    if (!poly || poly.cz > 2900) continue;
    drawables.push({
      cz: poly.cz,
      draw: () => {
        const pts = poly.pts;
        if (patch.shaded && poly.cz < 1050) {
          for (let t = 1; t < pts.length - 1; t++) {
            drawVertexShadedTri(ctx, pts[0], pts[t], pts[t + 1], patch.color);
          }
          return;
        }
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
        ctx.closePath();
        ctx.fillStyle = patch.color;
        ctx.fill();
        ctx.strokeStyle = patch.color;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      },
    });
  }
}

function collectRunwayDrawables(ctx, drawables, projection, plane) {
  const ry = RUNWAY.y + 0.12;
  const hw = RUNWAY.width * 0.5;
  const hl = RUNWAY.length * 0.5;
  const zSouth = RUNWAY.z - hl;
  const zNorth = RUNWAY.z + hl;

  // Segment the runway along Z so depth-sorting against aircraft & island terrain is accurate
  const segCount = 10;
  const segLen = RUNWAY.length / segCount;

  for (let s = 0; s < segCount; s++) {
    const z0 = zSouth + s * segLen;
    const z1 = z0 + segLen;
    const asphalt = projection.projectPolygon([
      { x: RUNWAY.x - hw, y: ry, z: z0 },
      { x: RUNWAY.x + hw, y: ry, z: z0 },
      { x: RUNWAY.x + hw, y: ry, z: z1 },
      { x: RUNWAY.x - hw, y: ry, z: z1 },
    ]);
    if (!asphalt) continue;

    drawables.push({
      cz: asphalt.cz - 0.35,
      draw: () => {
        const pts = asphalt.pts;
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
        ctx.closePath();
        ctx.fillStyle = '#343b44';
        ctx.fill();

        // White edge lines
        for (const side of [-1, 1]) {
          const e0 = projection.projectPoint(RUNWAY.x + side * (hw - 1.3), ry + 0.03, z0);
          const e1 = projection.projectPoint(RUNWAY.x + side * (hw - 1.3), ry + 0.03, z1);
          if (e0 && e1) {
            ctx.strokeStyle = '#f3eedc';
            ctx.lineWidth = Math.max(1.2, e0.scale * 0.32);
            ctx.beginPath();
            ctx.moveTo(e0.sx, e0.sy);
            ctx.lineTo(e1.sx, e1.sy);
            ctx.stroke();
          }
        }

        // Centerline dashes or threshold piano keys
        if (s === 0 || s === segCount - 1) {
          const barZ0 = s === 0 ? z0 + 6 : z1 - 24;
          const barZ1 = barZ0 + 18;
          for (const bx of [-11, -7, -3, 3, 7, 11]) {
            const bar = projection.projectPolygon([
              { x: RUNWAY.x + bx - 1.1, y: ry + 0.04, z: barZ0 },
              { x: RUNWAY.x + bx + 1.1, y: ry + 0.04, z: barZ0 },
              { x: RUNWAY.x + bx + 1.1, y: ry + 0.04, z: barZ1 },
              { x: RUNWAY.x + bx - 1.1, y: ry + 0.04, z: barZ1 },
            ]);
            if (bar) {
              ctx.fillStyle = '#f8f2e2';
              ctx.beginPath();
              ctx.moveTo(bar.pts[0].sx, bar.pts[0].sy);
              for (let k = 1; k < bar.pts.length; k++) ctx.lineTo(bar.pts[k].sx, bar.pts[k].sy);
              ctx.closePath();
              ctx.fill();
            }
          }
        } else {
          const dash = projection.projectPolygon([
            { x: RUNWAY.x - 0.65, y: ry + 0.04, z: z0 + segLen * 0.2 },
            { x: RUNWAY.x + 0.65, y: ry + 0.04, z: z0 + segLen * 0.2 },
            { x: RUNWAY.x + 0.65, y: ry + 0.04, z: z0 + segLen * 0.78 },
            { x: RUNWAY.x - 0.65, y: ry + 0.04, z: z0 + segLen * 0.78 },
          ]);
          if (dash) {
            ctx.fillStyle = '#f8f2e2';
            ctx.beginPath();
            ctx.moveTo(dash.pts[0].sx, dash.pts[0].sy);
            for (let k = 1; k < dash.pts.length; k++) ctx.lineTo(dash.pts[k].sx, dash.pts[k].sy);
            ctx.closePath();
            ctx.fill();
          }
        }
      },
    });
  }

  // PAPI 4-light Glide-Slope Indicator beside South Threshold (RWY 36)
  const tdZ = zSouth + 58;
  const distToTd = Math.hypot(plane.x - RUNWAY.x, plane.z - tdZ);
  const glideDeg = (Math.atan2(plane.y - ry, Math.max(10, distToTd)) * 180) / Math.PI;
  const whiteCount = glideDeg > 6.5 ? 4 : glideDeg > 5.0 ? 3 : glideDeg > 3.4 ? 2 : glideDeg > 2.2 ? 1 : 0;

  for (let i = 0; i < 4; i++) {
    const lx = RUNWAY.x - hw - 5 - i * 3.2;
    const p = projection.projectPoint(lx, ry + 0.45, tdZ);
    if (!p || p.cz > 1600) continue;
    const isWhite = i < whiteCount;
    drawables.push({
      cz: p.cz,
      draw: () => {
        const r = Math.max(2.4, p.scale * 0.55);
        ctx.fillStyle = isWhite ? 'rgba(255, 250, 230, 0.92)' : 'rgba(255, 62, 48, 0.92)';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }
}

function collectPropDrawables(ctx, drawables, projection, world, worldTime) {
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
          ctx.strokeStyle = '#6e4e35';
          ctx.lineWidth = Math.max(1.3, base.scale * 0.45);
          ctx.beginPath();
          ctx.moveTo(base.sx, base.sy);
          ctx.lineTo(top.sx, top.sy);
          ctx.stroke();

          const frondR = Math.max(3, top.scale * 3.6);
          ctx.fillStyle = '#2d8a3e';
          ctx.beginPath();
          ctx.arc(top.sx, top.sy, frondR, 0, Math.PI * 2);
          ctx.fill();
        } else if (prop.type === 'cottage') {
          const s = Math.max(3, base.scale * prop.size);
          ctx.fillStyle = '#f5ebd4';
          ctx.fillRect(base.sx - s * 0.5, base.sy - s * 0.55, s, s * 0.55);
          ctx.fillStyle = '#c94333';
          ctx.beginPath();
          ctx.moveTo(base.sx - s * 0.62, base.sy - s * 0.55);
          ctx.lineTo(base.sx, base.sy - s * 0.98);
          ctx.lineTo(base.sx + s * 0.62, base.sy - s * 0.55);
          ctx.closePath();
          ctx.fill();
        } else if (prop.type === 'lighthouse') {
          const top = projection.projectPoint(prop.x, prop.y + prop.height, prop.z);
          if (!top) return;
          const wBot = Math.max(3, base.scale * 2.8);
          const wTop = Math.max(2, top.scale * 1.7);
          ctx.fillStyle = '#f8f1df';
          ctx.beginPath();
          ctx.moveTo(base.sx - wBot, base.sy);
          ctx.lineTo(base.sx + wBot, base.sy);
          ctx.lineTo(top.sx + wTop, top.sy);
          ctx.lineTo(top.sx - wTop, top.sy);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#d63b2f';
          ctx.fillRect(top.sx - wTop * 1.1, (base.sy + top.sy) * 0.5, wTop * 2.2, (base.sy - top.sy) * 0.22);
          ctx.fillStyle = 'rgba(255, 224, 130, 0.9)';
          ctx.beginPath();
          ctx.arc(top.sx, top.sy - wTop * 0.6, Math.max(3.5, wTop * 1.6), 0, Math.PI * 2);
          ctx.fill();
        } else if (prop.type === 'hangar') {
          const s = Math.max(6, base.scale * 18);
          ctx.fillStyle = '#e9dec4';
          ctx.fillRect(base.sx - s * 0.6, base.sy - s * 0.45, s * 1.2, s * 0.45);
          ctx.fillStyle = '#bd372a';
          ctx.beginPath();
          ctx.moveTo(base.sx - s * 0.68, base.sy - s * 0.45);
          ctx.lineTo(base.sx, base.sy - s * 0.78);
          ctx.lineTo(base.sx + s * 0.68, base.sy - s * 0.45);
          ctx.closePath();
          ctx.fill();
        } else if (prop.type === 'tower') {
          const top = projection.projectPoint(prop.x, prop.y + prop.height, prop.z);
          if (!top) return;
          const w = Math.max(2.5, top.scale * 2.6);
          ctx.strokeStyle = '#d8cfb8';
          ctx.lineWidth = Math.max(1.8, w * 0.55);
          ctx.beginPath();
          ctx.moveTo(base.sx, base.sy);
          ctx.lineTo(top.sx, top.sy);
          ctx.stroke();
          ctx.fillStyle = '#2d4b5e';
          ctx.fillRect(top.sx - w, top.sy - w * 0.85, w * 2, w * 0.9);
        } else if (prop.type === 'windsock') {
          const mast = projection.projectPoint(prop.x, prop.y + 7.5, prop.z);
          const tail = projection.projectPoint(
            prop.x + 3.6 + Math.sin(worldTime * 5) * 0.6,
            prop.y + 7.1,
            prop.z + 1.2
          );
          if (!mast || !tail) return;
          ctx.strokeStyle = '#e5e0d4';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(base.sx, base.sy);
          ctx.lineTo(mast.sx, mast.sy);
          ctx.stroke();
          ctx.strokeStyle = '#ff6d2e';
          ctx.lineWidth = Math.max(2, mast.scale * 0.75);
          ctx.beginPath();
          ctx.moveTo(mast.sx, mast.sy);
          ctx.lineTo(tail.sx, tail.sy);
          ctx.stroke();
        }
      },
    });
  }
}

function collectVolcanoSmoke(ctx, drawables, projection, worldTime) {
  for (let i = 0; i < 9; i++) {
    const cycle = ((worldTime * 0.14 + i / 9) % 1);
    const py = VOLCANO.rimY - 6 + cycle * 165;
    const px = VOLCANO.x + Math.sin(cycle * 5 + i) * 14 - cycle * 38;
    const pz = VOLCANO.z + Math.cos(cycle * 4 + i) * 12 - cycle * 24;
    const p = projection.projectPoint(px, py, pz);
    if (!p || p.cz > 3400) continue;

    const radiusMeters = 18 + cycle * 44;
    const alpha = (1 - cycle) * 0.38;
    drawables.push({
      cz: p.cz,
      draw: () => {
        const r = Math.max(4, p.scale * radiusMeters);
        const grad = ctx.createRadialGradient(p.sx, p.sy - r * 0.15, r * 0.1, p.sx, p.sy, r);
        grad.addColorStop(0, cycle < 0.22 ? `rgba(255, 168, 96, ${(alpha * 1.1).toFixed(3)})` : `rgba(196, 184, 178, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.65, `rgba(112, 104, 108, ${(alpha * 0.75).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(90, 86, 94, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }
}

function collectCloudDrawables(ctx, drawables, projection, world, worldTime) {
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
          // Warm sunlit top + soft atmospheric underside
          ctx.fillStyle = 'rgba(208, 198, 214, 0.56)';
          ctx.beginPath();
          ctx.ellipse(pp.sx, pp.sy + r * 0.14, r * 1.18, r * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 248, 232, 0.78)';
          ctx.beginPath();
          ctx.ellipse(pp.sx, pp.sy - r * 0.06, r * 1.12, r * 0.66, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }
}

function collectMissionDrawables(ctx, drawables, projection, mission, world, worldTime) {
  if (!mission) return;

  // 1. 3D Rings / Traffic-Pattern Gates
  if (mission.rings) {
    for (let i = 0; i < mission.rings.length; i++) {
      const ring = mission.rings[i];
      if (ring.cleared) continue;
      const isNext = i === mission.activeRingIndex;
      if (!isNext && i > mission.activeRingIndex + 2) continue;

      const center = projection.projectPoint(ring.x, ring.y, ring.z);
      if (!center || center.cz > 2600) continue;

      drawables.push({
        cz: center.cz,
        draw: () => draw3DRing(ctx, projection, ring, isNext, worldTime),
      });
    }
  }

  // 2. Island Mail Drop Zones
  if (mission.dropZones) {
    for (let i = 0; i < mission.dropZones.length; i++) {
      const zone = mission.dropZones[i];
      const groundY = Math.max(0.4, world.sampleHeight(zone.x, zone.z)) + 0.22;
      const center = projection.projectPoint(zone.x, groundY, zone.z);
      if (!center || center.cz > 2500) continue;

      drawables.push({
        cz: center.cz - 0.5,
        draw: () => drawDropZone(ctx, projection, zone, groundY, worldTime),
      });
    }
  }

  // 3. Home Runway Return Beacon when final objective is landing
  if (mission.awaitingLanding) {
    const beaconX = RUNWAY.x;
    const beaconZ = RUNWAY.z - RUNWAY.length * 0.34;
    const beaconY = RUNWAY.y + 18 + Math.sin(worldTime * 4) * 3;
    const bp = projection.projectPoint(beaconX, beaconY, beaconZ);
    if (bp) {
      drawables.push({
        cz: bp.cz,
        draw: () => {
          const r = Math.max(8, bp.scale * 7);
          ctx.strokeStyle = 'rgba(116, 248, 178, 0.9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(bp.sx, bp.sy + r);
          ctx.lineTo(bp.sx - r * 0.75, bp.sy - r * 0.4);
          ctx.lineTo(bp.sx + r * 0.75, bp.sy - r * 0.4);
          ctx.closePath();
          ctx.stroke();
        },
      });
    }
  }

  // 4. Falling Parachuting Mail Parcels
  if (mission.parcels) {
    for (let i = 0; i < mission.parcels.length; i++) {
      const parcel = mission.parcels[i];
      const pp = projection.projectPoint(parcel.x, parcel.y, parcel.z);
      if (!pp) continue;
      drawables.push({
        cz: pp.cz,
        draw: () => drawParachuteParcel(ctx, projection, parcel, worldTime),
      });
    }
  }

  // 5. Dust Puffs & Water Splashes
  if (mission.effects) {
    for (let i = 0; i < mission.effects.length; i++) {
      const fx = mission.effects[i];
      const fp = projection.projectPoint(fx.x, fx.y, fx.z);
      if (!fp) continue;
      drawables.push({
        cz: fp.cz,
        draw: () => {
          const t = fx.age / fx.duration;
          const alpha = Math.max(0, 1 - t);
          const r = Math.max(3, fp.scale * fx.radius * (0.5 + t * 1.4));
          if (fx.kind === 'splash') {
            ctx.strokeStyle = `rgba(225, 252, 255, ${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, r * 0.22);
            ctx.beginPath();
            ctx.ellipse(fp.sx, fp.sy, r * 1.35, r * 0.55, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = `rgba(235, 252, 255, ${(alpha * 0.55).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(fp.sx, fp.sy - r * 0.45 * (1 - t * 0.4), r * 0.48, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(236, 218, 184, ${(alpha * 0.58).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(fp.sx, fp.sy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      });
    }
  }
}

function draw3DRing(ctx, projection, ring, isNext, worldTime) {
  const segments = 24;
  const pulse = isNext ? 1 + 0.06 * Math.sin(worldTime * 5.2) : 1;
  const radius = ring.radius * pulse;
  const cy = Math.cos(ring.yaw);
  const sy = Math.sin(ring.yaw);

  const ringPts = [];
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const lx = Math.cos(a) * radius;
    const ly = Math.sin(a) * radius;
    const wx = ring.x + cy * lx;
    const wy = ring.y + ly;
    const wz = ring.z - sy * lx;
    const p = projection.projectPoint(wx, wy, wz);
    if (!p) return;
    ringPts.push(p);
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const baseThick = Math.max(2.5, ringPts[0].scale * (isNext ? 1.85 : 1.05));
  if (isNext) {
    // Glowing outer aura
    ctx.strokeStyle = 'rgba(255, 196, 68, 0.36)';
    ctx.lineWidth = baseThick * 2.9;
    ctx.beginPath();
    ctx.moveTo(ringPts[0].sx, ringPts[0].sy);
    for (let k = 1; k < ringPts.length; k++) ctx.lineTo(ringPts[k].sx, ringPts[k].sy);
    ctx.stroke();

    ctx.strokeStyle = '#ffcf54';
    ctx.lineWidth = baseThick * 1.35;
    ctx.beginPath();
    ctx.moveTo(ringPts[0].sx, ringPts[0].sy);
    for (let k = 1; k < ringPts.length; k++) ctx.lineTo(ringPts[k].sx, ringPts[k].sy);
    ctx.stroke();

    ctx.strokeStyle = '#fffbe4';
    ctx.lineWidth = Math.max(1.4, baseThick * 0.48);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(104, 228, 248, 0.58)';
    ctx.lineWidth = baseThick;
    ctx.beginPath();
    ctx.moveTo(ringPts[0].sx, ringPts[0].sy);
    for (let k = 1; k < ringPts.length; k++) ctx.lineTo(ringPts[k].sx, ringPts[k].sy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDropZone(ctx, projection, zone, groundY, worldTime) {
  const pulse = 1 + 0.06 * Math.sin(worldTime * 4.5);
  const drawFlatCircle = (rad, color, widthPx, fill = null) => {
    const pts = [];
    for (let s = 0; s <= 20; s++) {
      const a = (s / 20) * Math.PI * 2;
      const p = projection.projectPoint(
        zone.x + Math.cos(a) * rad,
        groundY,
        zone.z + Math.sin(a) * rad
      );
      if (!p) return;
      pts.push(p);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = widthPx;
      ctx.stroke();
    }
  };

  if (zone.delivered) {
    drawFlatCircle(zone.radius, 'rgba(92, 242, 152, 0.85)', 3, 'rgba(46, 204, 113, 0.22)');
    return;
  }

  drawFlatCircle(zone.radius * pulse, '#ffcf54', 3.2, 'rgba(232, 72, 52, 0.22)');
  drawFlatCircle(zone.radius * 0.52, '#fff8e2', 2.4, 'rgba(246, 185, 77, 0.28)');

  // Rising vertical light/smoke beacon so island drop zones read clearly from chase cam
  const bBot = projection.projectPoint(zone.x, groundY, zone.z);
  const bTop = projection.projectPoint(zone.x, groundY + 62, zone.z);
  if (bBot && bTop) {
    const grad = ctx.createLinearGradient(bBot.sx, bBot.sy, bTop.sx, bTop.sy);
    grad.addColorStop(0, 'rgba(255, 196, 76, 0.62)');
    grad.addColorStop(1, 'rgba(255, 196, 76, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(3, bBot.scale * 3.2);
    ctx.beginPath();
    ctx.moveTo(bBot.sx, bBot.sy);
    ctx.lineTo(bTop.sx, bTop.sy);
    ctx.stroke();
  }
}

function drawParachuteParcel(ctx, projection, parcel, worldTime) {
  const sway = Math.sin(worldTime * 5 + parcel.seed) * 0.45;
  const sack = projection.projectPoint(parcel.x + sway * 0.3, parcel.y, parcel.z);
  const canopy = projection.projectPoint(parcel.x - sway * 0.2, parcel.y + 4.4, parcel.z);
  if (!sack || !canopy) return;

  const r = Math.max(4, canopy.scale * 2.5);
  const box = Math.max(3, sack.scale * 0.95);

  // Shroud lines
  ctx.strokeStyle = 'rgba(248, 242, 224, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(canopy.sx - r * 0.9, canopy.sy);
  ctx.lineTo(sack.sx, sack.sy - box * 0.4);
  ctx.lineTo(canopy.sx + r * 0.9, canopy.sy);
  ctx.stroke();

  // Cream & crimson parachute dome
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

  // Mail parcel crate
  ctx.fillStyle = '#c88b4b';
  ctx.fillRect(sack.sx - box, sack.sy - box, box * 2, box * 1.8);
  ctx.strokeStyle = '#d83b2d';
  ctx.lineWidth = Math.max(1.2, box * 0.35);
  ctx.beginPath();
  ctx.moveTo(sack.sx - box, sack.sy - box * 0.1);
  ctx.lineTo(sack.sx + box, sack.sy - box * 0.1);
  ctx.stroke();
}
