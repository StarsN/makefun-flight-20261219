// scenery.js — camera, projection and everything you see out of the window:
// sunset sky and sun, heightfield islands and glittering sea, harbour town
// with lit windows, lighthouse beam, pines, boats, clouds, birds, the ring
// course, life rafts, runway and particles. Painter's algorithm throughout.
import { terrainHeight, terrainColour, seaColour, WORLD, RING_COURSE } from './terrain.js';
import { clamp } from './flight-model.js';

const HAZE = [238, 154, 110];
const colourCache = new Map();
function shade(hex, light, hazeK) {
  let rgb = colourCache.get(hex);
  if (!rgb) {
    rgb = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    colourCache.set(hex, rgb);
  }
  const r = Math.round((rgb[0] * light) * (1 - hazeK) + HAZE[0] * hazeK);
  const g = Math.round((rgb[1] * light) * (1 - hazeK) + HAZE[1] * hazeK);
  const b = Math.round((rgb[2] * light) * (1 - hazeK) + HAZE[2] * hazeK);
  return `rgb(${r},${g},${b})`;
}

/** Build the camera basis for chase or cockpit view. */
export function createCamera(p, mode, w, h) {
  const yaw = p.heading;
  const pitchCam = mode === 'cockpit' ? p.pitch * 0.85 - 0.04 : -0.16 + p.pitch * 0.35;
  const fwd = [Math.sin(yaw) * Math.cos(pitchCam), Math.sin(pitchCam), Math.cos(yaw) * Math.cos(pitchCam)];
  let right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  let up = [
    fwd[1] * right[2] - fwd[2] * right[1],
    fwd[2] * right[0] - fwd[0] * right[2],
    fwd[0] * right[1] - fwd[1] * right[0],
  ];
  // Bank rolls the horizon a little, less than the plane herself.
  const roll = -p.bank * (mode === 'cockpit' ? 0.8 : 0.32);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = right.map((v, i) => v * cr + up[i] * sr);
  const u2 = up.map((v, i) => up[i] * cr - right[i] * sr);
  right = r2; up = u2;
  const back = mode === 'cockpit' ? -2 : 52;
  const lift = mode === 'cockpit' ? 3.2 : 15;
  return {
    x: p.x - Math.sin(yaw) * back, y: p.y + lift, z: p.z - Math.cos(yaw) * back,
    fwd, right, up, focal: h * 1.02, cx: w / 2, cy: h * 0.47, w, h, yaw,
  };
}

function toCam(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  return [
    dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2],
    dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2],
    dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2],
  ];
}

export function project(cam, x, y, z) {
  const [cx, cy, cz] = toCam(cam, x, y, z);
  if (cz < 3) return null;
  return { x: cam.cx + (cx / cz) * cam.focal, y: cam.cy - (cy / cz) * cam.focal, z: cz, scale: cam.focal / cz };
}

/** Project a world polygon, clipping against the near plane. */
function projectPoly(cam, pts) {
  let poly = pts.map(([x, y, z]) => toCam(cam, x, y, z));
  const clipped = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (a[2] >= 6) clipped.push(a);
    if ((a[2] >= 6) !== (b[2] >= 6)) {
      const t = (6 - a[2]) / (b[2] - a[2]);
      clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 6]);
    }
  }
  if (clipped.length < 3) return null;
  return clipped.map(([cx, cy, cz]) => [cam.cx + (cx / cz) * cam.focal, cam.cy - (cy / cz) * cam.focal]);
}

function fillPoly(ctx, pts, colour) {
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Sunset sky, sun disc, early stars and far cloud bands. */
function drawSky(ctx, cam, time) {
  const { w, h } = cam;
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, '#232a52');
  g.addColorStop(0.34, '#5b3a63');
  g.addColorStop(0.58, '#b44a52');
  g.addColorStop(0.8, '#ef7d45');
  g.addColorStop(1, '#ffc46b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Stars fading in overhead.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3 - cam.yaw * 260) % w + w) % w;
    const sy = (i * 97.7) % (h * 0.3);
    ctx.globalAlpha = 0.25 + 0.55 * (1 - sy / (h * 0.3));
    ctx.fillRect(sx, sy, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  // The sun, low over the water.
  const sunDir = [Math.sin(WORLD.sunAzimuth), 0.055, Math.cos(WORLD.sunAzimuth)];
  const sp = project(cam, cam.x + sunDir[0] * 5000, cam.y + sunDir[1] * 5000, cam.z + sunDir[2] * 5000);
  if (sp) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, h * 0.55);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(0.18, 'rgba(255,160,80,0.55)');
    glow.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sp.x - h * 0.55, sp.y - h * 0.55, h * 1.1, h * 1.1);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sp.x, sp.y, h * 0.052, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(sp.x, sp.y, h * 0.04, 0, Math.PI * 2); ctx.fill();
  }
  // Long sunset cloud bands with parallax against heading.
  for (let band = 0; band < 5; band++) {
    const by = h * (0.16 + band * 0.085);
    ctx.fillStyle = band % 2 ? 'rgba(90,44,80,0.32)' : 'rgba(255,150,95,0.26)';
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 331 + band * 140 - cam.yaw * (120 + band * 60)) % (w + 420) + w + 420) % (w + 420) - 210;
      const bw = 190 + ((i * 67 + band * 31) % 150);
      ctx.beginPath();
      ctx.ellipse(bx, by + Math.sin(time * 0.05 + i) * 2, bw, 9 + band * 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** One heightfield pass (far coarse, then near detailed). */
function drawTerrainPass(ctx, cam, step, radius, time) {
  const gx = Math.round(cam.x / step) * step;
  const gz = Math.round(cam.z / step) * step;
  const cells = [];
  for (let x = gx - radius; x < gx + radius; x += step) {
    for (let z = gz - radius; z < gz + radius; z += step) {
      const mx = x + step / 2, mz = z + step / 2;
      const dist = Math.hypot(mx - cam.x, mz - cam.z);
      if (dist > radius) continue;
      // Skip cells well behind the camera.
      const rel = toCam(cam, mx, 0, mz);
      if (rel[2] < -step * 1.6) continue;
      cells.push({ x, z, dist });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  for (const cell of cells) {
    const { x, z } = cell;
    const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
    const heights = corners.map(([cx, cz]) => terrainHeight(cx, cz));
    const avg = (heights[0] + heights[1] + heights[2] + heights[3]) / 4;
    const hazeK = clamp((cell.dist - 900) / 3400, 0, 0.72);
    if (avg < 0.4 && Math.max(...heights) < 2.2) {
      const pts = projectPoly(cam, corners.map(([cx, cz]) => [cx, 0, cz]));
      if (pts) fillPoly(ctx, pts, shade(seaColour(x, z, cam.x, cam.z, time), 1, hazeK));
    } else {
      const slope = Math.max(...heights) - Math.min(...heights);
      const light = clamp(1.06 - slope / (step * 1.15), 0.58, 1.08);
      const pts = projectPoly(cam, corners.map(([cx, cz], i) => [cx, Math.max(heights[i], 0), cz]));
      if (pts) fillPoly(ctx, pts, shade(terrainColour(x + step / 2, z + step / 2, avg, slope / step), light, hazeK));
    }
  }
}

function drawRunway(ctx, cam, time) {
  const rw = WORLD.runway;
  const strip = projectPoly(cam, [
    [rw.x - rw.halfWidth, rw.elev + 0.4, rw.z0], [rw.x + rw.halfWidth, rw.elev + 0.4, rw.z0],
    [rw.x + rw.halfWidth, rw.elev + 0.4, rw.z1], [rw.x - rw.halfWidth, rw.elev + 0.4, rw.z1],
  ]);
  if (!strip) return;
  fillPoly(ctx, strip, '#3d4148');
  // Centreline dashes and threshold bars.
  ctx.fillStyle = '#f5f0dc';
  for (let z = rw.z0 + 26; z < rw.z1 - 20; z += 52) {
    const dash = projectPoly(cam, [[rw.x - 1.6, rw.elev + 0.6, z], [rw.x + 1.6, rw.elev + 0.6, z],
      [rw.x + 1.6, rw.elev + 0.6, z + 26], [rw.x - 1.6, rw.elev + 0.6, z + 26]]);
    if (dash) fillPoly(ctx, dash, '#f5f0dc');
  }
  for (let i = -3; i <= 3; i++) {
    if (!i) continue;
    const bar = projectPoly(cam, [[rw.x + i * 6.4 - 1.8, rw.elev + 0.6, rw.z0 + 8], [rw.x + i * 6.4 + 1.8, rw.elev + 0.6, rw.z0 + 8],
      [rw.x + i * 6.4 + 1.8, rw.elev + 0.6, rw.z0 + 34], [rw.x + i * 6.4 - 1.8, rw.elev + 0.6, rw.z0 + 34]]);
    if (bar) fillPoly(ctx, bar, '#f5f0dc');
  }
  // Edge lights, amber, brighter as dusk deepens.
  for (let z = rw.z0; z <= rw.z1; z += 58) {
    for (const sx of [-1, 1]) {
      const pt = project(cam, rw.x + sx * (rw.halfWidth + 3), rw.elev + 1.2, z);
      if (!pt || pt.z > 2200) continue;
      const r = clamp(pt.scale * 1.5, 1.2, 5);
      const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * 3);
      g.addColorStop(0, 'rgba(255,190,90,0.95)'); g.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Windsock by the threshold.
  const sockBase = project(cam, rw.x + 44, rw.elev, rw.z0 + 60);
  const sockTop = project(cam, rw.x + 44, rw.elev + 11, rw.z0 + 60);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1.4, sockTop.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(time * 6) * 3 * sockTop.scale * 0.4;
    ctx.fillStyle = '#ff7a33';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 11 * sockTop.scale, sockTop.y + 2 * sockTop.scale + flap);
    ctx.lineTo(sockTop.x, sockTop.y + 4.4 * sockTop.scale);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, cam, house) {
  const base = project(cam, house.x, house.h, house.z);
  if (!base || base.z > 2600) return;
  const wpx = house.w * base.scale, hpx = house.tall * base.scale;
  if (wpx < 2) return;
  const x0 = base.x - wpx / 2, y1 = base.y, y0 = y1 - hpx;
  ctx.fillStyle = shade(house.wall, 0.96, clamp((base.z - 900) / 3400, 0, 0.6));
  ctx.fillRect(x0, y0, wpx, hpx);
  // Roof: pitched, or a spire for the church tower.
  ctx.fillStyle = shade(house.roof, 0.95, clamp((base.z - 900) / 3400, 0, 0.6));
  ctx.beginPath();
  if (house.tower) {
    ctx.moveTo(x0 - wpx * 0.12, y0); ctx.lineTo(base.x, y0 - hpx * 0.85); ctx.lineTo(x0 + wpx * 1.12, y0);
  } else {
    ctx.moveTo(x0 - wpx * 0.1, y0); ctx.lineTo(base.x, y0 - hpx * 0.42); ctx.lineTo(x0 + wpx * 1.1, y0);
  }
  ctx.closePath(); ctx.fill();
  // Lit windows — the town is switching its lamps on.
  if (wpx > 9) {
    const cols = Math.max(2, Math.round(house.w / 6));
    const rows = Math.max(1, Math.round(house.tall / 7));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const lit = Math.sin(house.seed + c * 12.9 + r * 78.2) * 0.5 + 0.5 < house.lit;
        ctx.fillStyle = lit ? '#ffd166' : 'rgba(40,50,70,0.8)';
        const ww = wpx / cols * 0.42, wh = hpx / rows * 0.4;
        ctx.fillRect(x0 + (c + 0.3) * (wpx / cols), y0 + (r + 0.32) * (hpx / rows), ww, wh);
      }
    }
  }
}

function drawPine(ctx, cam, pine) {
  const base = project(cam, pine.x, pine.h, pine.z);
  if (!base || base.z > 2100) return;
  const hpx = 17 * pine.s * base.scale;
  if (hpx < 3) return;
  const wpx = hpx * 0.42;
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(base.x - wpx * 0.06, base.y - hpx * 0.22, wpx * 0.12, hpx * 0.22);
  const greens = ['#2c5f43', '#35704c', '#26543c'];
  for (let layer = 0; layer < 3; layer++) {
    const ly = base.y - hpx * (0.16 + layer * 0.27);
    const lw = wpx * (1 - layer * 0.26);
    ctx.fillStyle = greens[(layer + (pine.tone * 3 | 0)) % 3];
    ctx.beginPath();
    ctx.moveTo(base.x - lw / 2, ly);
    ctx.lineTo(base.x, ly - hpx * 0.42);
    ctx.lineTo(base.x + lw / 2, ly);
    ctx.closePath(); ctx.fill();
  }
}

function drawBoat(ctx, cam, boat, time) {
  const bob = Math.sin(time * 1.3 + boat.x) * 0.5;
  const base = project(cam, boat.x, bob, boat.z);
  if (!base || base.z > 2400) return;
  const s = boat.s * base.scale;
  if (s < 0.35) return;
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(s, s);
  ctx.fillStyle = '#7a4a30';
  ctx.beginPath();
  ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.lineTo(9, 4.5); ctx.lineTo(-9, 4.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -17); ctx.stroke();
  ctx.fillStyle = 'rgba(255,246,222,0.95)';
  ctx.beginPath();
  ctx.moveTo(0.8, -16.5); ctx.lineTo(0.8, -2); ctx.lineTo(9.5, -2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,120,0.9)';
  ctx.beginPath();
  ctx.moveTo(-0.8, -15); ctx.lineTo(-0.8, -2); ctx.lineTo(-7.5, -2);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawLighthouse(ctx, cam, time) {
  const { x, z } = WORLD.lighthouse;
  const ground = Math.max(terrainHeight(x, z), 2);
  const base = project(cam, x, ground, z);
  const top = project(cam, x, ground + 46, z);
  if (!base || !top || base.z > 3800) return;
  const wBase = 13 * base.scale, wTop = 8 * top.scale;
  // Rotating beam first, so the tower sits over it.
  const beamA = time * 0.55;
  for (const dir of [0, Math.PI]) {
    const bx = x + Math.sin(beamA + dir) * 620, bz = z + Math.cos(beamA + dir) * 620;
    const end = project(cam, bx, ground + 30, bz);
    if (!end) continue;
    const grad = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    grad.addColorStop(0, 'rgba(255,240,190,0.5)');
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(end.x, end.y - 26 * end.scale * 4);
    ctx.lineTo(end.x, end.y + 26 * end.scale * 4);
    ctx.closePath(); ctx.fill();
  }
  // Striped tower.
  for (let i = 0; i < 5; i++) {
    const yA = base.y + (top.y - base.y) * (i / 5);
    const yB = base.y + (top.y - base.y) * ((i + 1) / 5);
    const wA = wBase + (wTop - wBase) * (i / 5);
    const wB = wBase + (wTop - wBase) * ((i + 1) / 5);
    ctx.fillStyle = i % 2 ? '#e4572e' : '#fff6de';
    ctx.beginPath();
    ctx.moveTo(base.x - wA / 2, yA); ctx.lineTo(base.x + wA / 2, yA);
    ctx.lineTo(base.x + wB / 2, yB); ctx.lineTo(base.x - wB / 2, yB);
    ctx.closePath(); ctx.fill();
  }
  // Lamp room + glow.
  ctx.fillStyle = '#2e3440';
  ctx.fillRect(top.x - wTop * 0.62, top.y - 7 * top.scale, wTop * 1.24, 7 * top.scale);
  const glow = ctx.createRadialGradient(top.x, top.y - 3.5 * top.scale, 0, top.x, top.y - 3.5 * top.scale, 30 * top.scale + 6);
  glow.addColorStop(0, 'rgba(255,246,200,0.95)'); glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(top.x, top.y - 3.5 * top.scale, 30 * top.scale + 6, 0, Math.PI * 2); ctx.fill();
}

function drawDock(ctx, cam, time) {
  const { x, z } = WORLD.harbourDock;
  const deck = projectPoly(cam, [[x - 55, 3, z - 16], [x + 55, 3, z - 16], [x + 55, 3, z + 16], [x - 55, 3, z + 16]]);
  if (deck) fillPoly(ctx, deck, '#6e4f36');
  // Crates, a crane silhouette and dock lamps.
  const items = [];
  for (let i = 0; i < 7; i++) items.push({ x: x - 44 + i * 15, z: z + (i % 2 ? 8 : -8), s: 5 + (i * 37 % 4) });
  for (const it of items) {
    const pt = project(cam, it.x, 3, it.z);
    if (!pt) continue;
    const s = it.s * pt.scale;
    ctx.fillStyle = ['#b3502e', '#4e7d8c', '#c9a44e'][items.indexOf(it) % 3];
    ctx.fillRect(pt.x - s / 2, pt.y - s, s, s);
  }
  for (const lx of [x - 52, x, x + 52]) {
    const pt = project(cam, lx, 13, z);
    if (!pt) continue;
    const r = clamp(pt.scale * 2, 1.4, 6);
    const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * 3.4);
    g.addColorStop(0, 'rgba(255,210,130,0.95)'); g.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 3.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRing(ctx, cam, ring, state, time) {
  // Circle standing vertical, facing back along the course.
  const R = 34;
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const pt = project(cam, ring.x + Math.cos(a) * R * Math.cos(ring.face || 0),
      ring.y + Math.sin(a) * R, ring.z - Math.cos(a) * R * Math.sin(ring.face || 0));
    if (!pt) return;
    pts.push(pt);
  }
  const dist = pts[0].z;
  if (dist > 3400) return;
  const pulse = state === 'next' ? 0.75 + Math.sin(time * 5) * 0.25 : 1;
  const colour = state === 'next' ? `rgba(255,209,102,${pulse})`
    : state === 'passed' ? 'rgba(110,230,160,0.35)' : 'rgba(94,209,220,0.5)';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colour;
  ctx.lineWidth = clamp(3.2 * pts[0].scale, 1.6, 13);
  ctx.shadowColor = colour;
  ctx.shadowBlur = state === 'next' ? 18 : 6;
  ctx.beginPath();
  pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Inner chevrons point the way through the next ring.
  if (state === 'next') {
    const c = project(cam, ring.x, ring.y, ring.z);
    if (c) {
      const s = clamp(11 * c.scale, 5, 30);
      ctx.fillStyle = `rgba(255,209,102,${0.55 + Math.sin(time * 5) * 0.3})`;
      for (const off of [-1.7, 0, 1.7]) {
        ctx.beginPath();
        ctx.moveTo(c.x - s * 0.8, c.y + off * s * 0.62 - s * 0.34);
        ctx.lineTo(c.x, c.y + off * s * 0.62 + s * 0.4);
        ctx.lineTo(c.x + s * 0.8, c.y + off * s * 0.62 - s * 0.34);
        ctx.lineTo(c.x + s * 0.8, c.y + off * s * 0.62 - s * 0.62);
        ctx.lineTo(c.x, c.y + off * s * 0.62 + s * 0.1);
        ctx.lineTo(c.x - s * 0.8, c.y + off * s * 0.62 - s * 0.62);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

function drawRaft(ctx, cam, raft, time) {
  if (raft.state !== 'waiting') return;
  const bob = Math.sin(time * 1.6 + raft.x * 0.01) * 0.6;
  const base = project(cam, raft.x, bob, raft.z);
  if (!base || base.z > 3200) return;
  const s = base.scale;
  // Flare smoke column: how you find them from the air.
  for (let i = 0; i < 9; i++) {
    const rise = ((time * 9 + i * 13) % 110);
    const pt = project(cam, raft.x + rise * 0.16, rise, raft.z);
    if (!pt) continue;
    const r = (4 + rise * 0.16) * pt.scale;
    ctx.fillStyle = `rgba(255,${120 + i * 8},70,${0.34 - rise / 380})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(r, 1.5), 0, Math.PI * 2); ctx.fill();
  }
  // The raft herself: orange tubes, canopy, waving survivors.
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(Math.max(s, 0.4), Math.max(s, 0.4));
  ctx.fillStyle = '#ff7a33';
  ctx.beginPath(); ctx.ellipse(0, 0, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.ellipse(0, -1.6, 9.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-7, -2); ctx.quadraticCurveTo(0, -11, 7, -2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2e3440'; ctx.lineWidth = 1.6;
  const wave = Math.sin(time * 7) * 2.4;
  ctx.beginPath(); ctx.moveTo(3, -4); ctx.lineTo(6.5, -9 + wave); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(-6.5, -9 - wave); ctx.stroke();
  ctx.restore();
  // Pulsing marker ring on the water.
  const ringR = (26 + Math.sin(time * 3.2) * 6) * s;
  ctx.strokeStyle = 'rgba(255,150,80,0.75)';
  ctx.lineWidth = clamp(1.8 * s, 1, 4);
  ctx.beginPath(); ctx.ellipse(base.x, base.y + 2, ringR, ringR * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawCloud(ctx, cam, cloud) {
  const pt = project(cam, cloud.x, cloud.y, cloud.z);
  if (!pt || pt.z > 5200) return;
  const s = cloud.s * pt.scale;
  if (s < 8) return;
  const lit = cloud.tone > 0.5;
  for (let i = 0; i < 5; i++) {
    const ox = (i - 2) * s * 0.42, oy = Math.sin(i * 2.1 + cloud.tone * 9) * s * 0.09;
    const r = s * (0.34 - Math.abs(i - 2) * 0.05);
    const g = ctx.createRadialGradient(pt.x + ox, pt.y + oy - r * 0.3, 0, pt.x + ox, pt.y + oy, r);
    g.addColorStop(0, lit ? 'rgba(255,196,150,0.55)' : 'rgba(214,160,170,0.5)');
    g.addColorStop(0.7, lit ? 'rgba(240,140,120,0.28)' : 'rgba(150,100,140,0.26)');
    g.addColorStop(1, 'rgba(160,90,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(pt.x + ox, pt.y + oy, r * 1.5, r * 0.44, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBirds(ctx, cam, flock, time) {
  for (let i = 0; i < flock.n; i++) {
    const a = time * 0.14 + flock.ph + i * 0.16;
    const x = flock.cx + Math.cos(a) * flock.r + (i % 3 - 1) * 14;
    const z = flock.cz + Math.sin(a) * flock.r + Math.floor(i / 3) * 12;
    const y = flock.cy + Math.sin(time * 0.9 + i) * 3;
    const pt = project(cam, x, y, z);
    if (!pt || pt.z > 1600) continue;
    const s = clamp(2.6 * pt.scale, 2, 11);
    const flap = Math.sin(time * 9 + i * 1.7) * s * 0.55;
    ctx.strokeStyle = 'rgba(35,30,45,0.85)';
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(pt.x - s, pt.y - flap);
    ctx.quadraticCurveTo(pt.x - s * 0.4, pt.y + s * 0.3, pt.x, pt.y);
    ctx.quadraticCurveTo(pt.x + s * 0.4, pt.y + s * 0.3, pt.x + s, pt.y - flap);
    ctx.stroke();
  }
}

/** Soft contact shadow so height above ground/water reads at a glance. */
export function drawPlaneShadow(ctx, cam, p) {
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  const pt = project(cam, p.x, ground + 0.4, p.z);
  if (!pt) return;
  const heightAbove = p.y - ground;
  const r = clamp(26 * pt.scale * (1 + heightAbove / 220), 4, 190);
  ctx.fillStyle = `rgba(20,26,40,${clamp(0.42 - heightAbove / 700, 0.08, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawParticles(ctx, cam, particles) {
  for (const pt of particles) {
    const s = project(cam, pt.x, pt.y, pt.z);
    if (!s) continue;
    const k = pt.life / pt.maxLife;
    ctx.globalAlpha = clamp(k, 0, 1) * (pt.alpha ?? 0.9);
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(pt.size * s.scale * (1.6 - k * 0.6), 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Render the whole world (not the plane or HUD) for state G. */
export function renderWorld(ctx, G, cam) {
  const { time, scenery, mission } = G;
  drawSky(ctx, cam, time);
  drawTerrainPass(ctx, cam, 280, 3900, time); // far coast + sea
  drawTerrainPass(ctx, cam, 70, 1500, time);  // detailed near ground

  // Collect billboards and paint far-to-near.
  const items = [];
  const add = (x, z, draw) => {
    const d = Math.hypot(x - cam.x, z - cam.z);
    if (d < 3600) items.push({ d, draw });
  };
  for (const pine of scenery.pines) add(pine.x, pine.z, () => drawPine(ctx, cam, pine));
  for (const house of scenery.houses) add(house.x, house.z, () => drawHouse(ctx, cam, house));
  for (const boat of scenery.boats) add(boat.x, boat.z, () => drawBoat(ctx, cam, boat, time));
  for (const cloud of scenery.clouds) add(cloud.x, cloud.z, () => drawCloud(ctx, cam, cloud));
  add(WORLD.lighthouse.x, WORLD.lighthouse.z, () => drawLighthouse(ctx, cam, time));
  add(WORLD.harbourDock.x, WORLD.harbourDock.z, () => drawDock(ctx, cam, time));
  if (mission) {
    for (const raft of mission.rafts) add(raft.x, raft.z, () => drawRaft(ctx, cam, raft, time));
  }
  items.sort((a, b) => b.d - a.d);
  drawRunway(ctx, cam, time);
  for (const item of items) item.draw();
  for (const flock of scenery.birds) drawBirds(ctx, cam, flock, time);

  // Rings after scenery so the course always reads.
  if (mission && mission.id === 'rings') {
    RING_COURSE.forEach((ring, i) => {
      const prev = i === 0 ? { x: WORLD.runway.x, z: 300 } : RING_COURSE[i - 1];
      const face = Math.atan2(ring.x - prev.x, ring.z - prev.z);
      const state = i < mission.ringIndex ? 'passed' : i === mission.ringIndex ? 'next' : 'future';
      drawRing(ctx, cam, { ...ring, face }, state, time);
    });
  }
}
