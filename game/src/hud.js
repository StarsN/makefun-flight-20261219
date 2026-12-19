// hud.js — everything the pilot reads: lit instrument panel with round gauges,
// big digital ALT / SPD / HDG, heading tape, minimap, mission banner, target
// arrow, warnings, and the menu / pause / complete / crash screens.
import { terrainHeight, WORLD, RING_COURSE } from './terrain.js';
import { clamp, headingDegrees } from './flight-model.js';
import { MISSIONS } from './missions.js';

const INK = '#fff6de';
const AMBER = '#ffd166';
const PANEL = 'rgba(24,28,42,0.88)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** One round, back-lit gauge with ticks, needle and label. */
function drawGauge(ctx, cx, cy, r, value, max, label, unit, redFrom = null) {
  const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#2c3550'); g.addColorStop(0.8, '#1a2036'); g.addColorStop(1, '#101527');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a44e'; ctx.lineWidth = Math.max(2, r * 0.07); ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    const major = i % 5 === 0;
    ctx.strokeStyle = redFrom !== null && i / 10 >= redFrom ? '#ff6b5e' : 'rgba(255,246,222,0.85)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * (major ? 0.74 : 0.8), cy + Math.sin(a) * r * (major ? 0.74 : 0.8));
    ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
    ctx.stroke();
  }
  const k = clamp(value / max, 0, 1);
  const na = a0 + (a1 - a0) * k;
  ctx.strokeStyle = AMBER; ctx.lineWidth = Math.max(2.4, r * 0.08); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.82, cy + Math.sin(na) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = `bold ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(value)), cx, cy + r * 0.58);
  ctx.font = `bold ${Math.round(r * 0.2)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,246,222,0.75)';
  ctx.fillText(`${label} ${unit}`, cx, cy + r * 0.86);
}

function drawBar(ctx, x, y, w, h, k, colour, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = colour;
  if (k > 0.01) { roundRect(ctx, x, y, Math.max(w * clamp(k, 0, 1), h), h, h / 2); ctx.fill(); }
  ctx.fillStyle = INK; ctx.textAlign = 'left';
  ctx.font = `bold ${Math.round(h * 0.95)}px system-ui, sans-serif`;
  ctx.fillText(label, x, y - h * 0.45);
}

// Minimap base is rendered once from the heightfield, then blitted each frame.
let minimapBase = null;
const MAP = { x0: -2000, x1: 2000, z0: -900, z1: 3900 };
function buildMinimapBase() {
  const c = document.createElement('canvas');
  c.width = c.height = 200;
  const g = c.getContext('2d');
  for (let py = 0; py < 200; py++) {
    for (let px = 0; px < 200; px++) {
      const x = MAP.x0 + (px / 200) * (MAP.x1 - MAP.x0);
      const z = MAP.z1 - (py / 200) * (MAP.z1 - MAP.z0);
      const hgt = terrainHeight(x, z);
      g.fillStyle = hgt < 0 ? '#1d5f74' : hgt < 3 ? '#e8c98f' : hgt < 30 ? '#5da05e' : hgt < 70 ? '#3c7350' : '#8d9a84';
      g.fillRect(px, py, 1, 1);
    }
  }
  minimapBase = c;
}
function mapPoint(x, z, mx, my, size) {
  return [
    mx + ((x - MAP.x0) / (MAP.x1 - MAP.x0)) * size,
    my + (1 - (z - MAP.z0) / (MAP.z1 - MAP.z0)) * size,
  ];
}

function drawMinimap(ctx, G, x, y, size) {
  if (!minimapBase) buildMinimapBase();
  ctx.save();
  roundRect(ctx, x, y, size, size, 12);
  ctx.clip();
  ctx.drawImage(minimapBase, x, y, size, size);
  ctx.fillStyle = 'rgba(20,24,40,0.18)';
  ctx.fillRect(x, y, size, size);
  // Runway + town + lighthouse.
  const [rx, ry] = mapPoint(WORLD.runway.x, 300, x, y, size);
  ctx.fillStyle = '#fff6de'; ctx.fillRect(rx - 1.5, ry - 7, 3, 14);
  const [tx, ty] = mapPoint(WORLD.town.x, WORLD.town.z, x, y, size);
  ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(tx, ty, 3.4, 0, Math.PI * 2); ctx.fill();
  const [lx, ly] = mapPoint(WORLD.lighthouse.x, WORLD.lighthouse.z, x, y, size);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(lx, ly, 2.6, 0, Math.PI * 2); ctx.fill();
  const m = G.mission;
  if (m && m.id === 'rings') {
    RING_COURSE.forEach((ring, i) => {
      const [px, py] = mapPoint(ring.x, ring.z, x, y, size);
      ctx.strokeStyle = i < m.ringIndex ? '#6ee6a0' : i === m.ringIndex ? AMBER : 'rgba(94,209,220,0.8)';
      ctx.lineWidth = i === m.ringIndex ? 2.6 : 1.6;
      ctx.beginPath(); ctx.arc(px, py, i === m.ringIndex ? 5.5 : 4, 0, Math.PI * 2); ctx.stroke();
    });
  }
  if (m && m.id === 'rescue') {
    for (const raft of m.rafts) {
      if (raft.state !== 'waiting') continue;
      const [px, py] = mapPoint(raft.x, raft.z, x, y, size);
      ctx.fillStyle = '#ff7a33';
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
    }
    const [dx, dy] = mapPoint(WORLD.harbourDock.x, WORLD.harbourDock.z, x, y, size);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.2;
    ctx.strokeRect(dx - 5, dy - 5, 10, 10);
  }
  // The plane herself, nose along heading.
  const [px, py] = mapPoint(G.p.x, G.p.z, x, y, size);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(G.p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#c94a24'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(201,164,78,0.9)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, size, size, 12); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('N', x + size / 2, y + 16);
}

/** Heading tape across the top centre. */
function drawHeadingTape(ctx, G, w) {
  const hdg = headingDegrees(G.p);
  const tw = Math.min(430, w * 0.4), tx = w / 2 - tw / 2, ty = 14;
  ctx.fillStyle = PANEL;
  roundRect(ctx, tx, ty, tw, 40, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(201,164,78,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save();
  roundRect(ctx, tx, ty, tw, 40, 10); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
    let off = deg - hdg;
    if (off > 180) off -= 360; if (off < -180) off += 360;
    const x = w / 2 + (off / 60) * (tw / 2);
    if (deg % 30 !== 0) { // minor tick only
      ctx.fillStyle = 'rgba(255,246,222,0.5)';
      ctx.fillRect(x - 1, ty + 26, 2, 8);
      continue;
    }
    const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg]
      || String(deg / 10).padStart(2, '0');
    ctx.fillStyle = deg % 90 === 0 ? AMBER : 'rgba(255,246,222,0.85)';
    ctx.font = `bold ${deg % 90 === 0 ? 20 : 16}px system-ui, sans-serif`;
    ctx.fillText(label, x, ty + 28);
  }
  ctx.restore();
  ctx.fillStyle = '#ff6b5e';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, ty); ctx.lineTo(w / 2 + 8, ty); ctx.lineTo(w / 2, ty + 11);
  ctx.closePath(); ctx.fill();
}

/** Arrow + distance to the current objective, under the heading tape. */
function drawTargetGuide(ctx, G, target, w) {
  if (!target) return;
  const p = G.p;
  const dx = target.x - p.x, dz = target.z - p.z;
  const dist = Math.hypot(dx, dz);
  let rel = Math.atan2(dx, dz) - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const cx = w / 2, cy = 96;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = AMBER;
  ctx.shadowColor = 'rgba(255,180,60,0.8)'; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(0, -19); ctx.lineTo(11, 9); ctx.lineTo(0, 3); ctx.lineTo(-11, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK; ctx.textAlign = 'left';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 5;
  const distText = dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  ctx.fillText(`${target.label}  ${distText}`, cx + 24, cy + 7);
  ctx.shadowBlur = 0;
}

/** The full in-flight HUD. target may be null. */
export function drawHud(ctx, G, target) {
  const { w, h, p, mission } = G;
  const panelH = Math.round(h * 0.205);
  const panelY = h - panelH;

  // Mission banner, top-left.
  ctx.fillStyle = PANEL;
  roundRect(ctx, 14, 14, 300, 86, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(201,164,78,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 24px Georgia, serif';
  const def = MISSIONS.find((m) => m.id === (mission ? mission.id : 'free'));
  ctx.fillText(def ? def.name : 'FREE FLIGHT', 28, 46);
  ctx.fillStyle = INK;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`SCORE ${mission ? mission.score : 0}`, 28, 76);
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(mission ? mission.elapsed : 0), 300, 76);
  if (G.bestScore > 0) {
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,246,222,0.7)';
    ctx.fillText(`BEST ${G.bestScore}`, 300, 40);
  }

  drawHeadingTape(ctx, G, w);
  drawTargetGuide(ctx, G, target, w);
  const mapSize = Math.min(178, h * 0.26);
  drawMinimap(ctx, G, w - mapSize - 14, panelY - mapSize - 12, mapSize);

  // Objective message, centre screen.
  if (mission && mission.message && G.time < mission.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8;
    ctx.fillStyle = AMBER;
    ctx.fillText(mission.message, w / 2, h * 0.3);
    ctx.shadowBlur = 0;
  }

  // Warnings.
  const warnings = [];
  if (p.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff6b5e']);
  else if (p.airborne && p.speed < 34) warnings.push(['LOW SPEED', AMBER]);
  if (p.fuel < 18 && p.fuel > 0) warnings.push(['LOW FUEL', AMBER]);
  if (p.fuel <= 0) warnings.push(['FUEL EMPTY — GLIDE HOME', '#ff6b5e']);
  if (p.hull < 45) warnings.push(['HULL DAMAGED', '#ff6b5e']);
  warnings.forEach(([text, colour], i) => {
    if (colour === '#ff6b5e' && Math.floor(G.time * 2.4) % 2 === 0) return; // blink
    ctx.textAlign = 'center';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 7;
    ctx.fillStyle = colour;
    ctx.fillText(text, w / 2, h * 0.38 + i * 32);
    ctx.shadowBlur = 0;
  });

  // --- Instrument panel ---
  const grad = ctx.createLinearGradient(0, panelY, 0, h);
  grad.addColorStop(0, 'rgba(30,36,56,0.94)');
  grad.addColorStop(1, 'rgba(14,17,30,0.97)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, panelY, w, panelH);
  ctx.fillStyle = '#c9a44e';
  ctx.fillRect(0, panelY, w, 3);
  // Panel rivets.
  ctx.fillStyle = 'rgba(232,226,210,0.5)';
  for (let x = 18; x < w; x += 64) { ctx.beginPath(); ctx.arc(x, panelY + 11, 2.4, 0, Math.PI * 2); ctx.fill(); }

  const cy = panelY + panelH * 0.54;
  const r = panelH * 0.4;
  const knots = p.speed * 1.944;
  const feet = Math.max(0, (p.y - Math.max(terrainHeight(p.x, p.z), 0))) * 3.281;
  drawGauge(ctx, 96, cy, r, knots, 200, 'SPEED', 'KT', 0.82);
  drawGauge(ctx, 96 + r * 2.25, cy, r, feet / 10, 200, 'ALT', 'x10 FT');
  // Artificial horizon.
  const hx = 96 + r * 4.5;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, cy);
  ctx.rotate(-p.bank);
  const pitchPx = clamp(p.pitch, -0.6, 0.6) * r * 1.1;
  ctx.fillStyle = '#3a6ea8'; ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#8a5f36'; ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#fff6de'; ctx.fillRect(-r * 1.4, pitchPx - 1.4, r * 2.8, 2.8);
  ctx.restore();
  ctx.strokeStyle = '#c9a44e'; ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath(); ctx.arc(hx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - r * 0.62, cy); ctx.lineTo(hx - r * 0.2, cy); ctx.lineTo(hx, cy + r * 0.14);
  ctx.lineTo(hx + r * 0.2, cy); ctx.lineTo(hx + r * 0.62, cy);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,246,222,0.75)'; ctx.textAlign = 'center';
  ctx.font = `bold ${Math.round(r * 0.2)}px system-ui, sans-serif`;
  ctx.fillText('HORIZON', hx, cy + r * 0.86);

  // Big digital readouts, centre panel.
  const dx = w / 2 - 150;
  const readouts = [
    ['ALT', `${Math.round(feet)} FT`],
    ['SPD', `${Math.round(knots)} KT`],
    ['HDG', `${String(Math.round(headingDegrees(p))).padStart(3, '0')}°`],
  ];
  readouts.forEach(([label, value], i) => {
    const x = dx + i * 118;
    ctx.fillStyle = 'rgba(8,12,22,0.85)';
    roundRect(ctx, x, panelY + 22, 106, 56, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(201,164,78,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,209,102,0.85)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(label, x + 53, panelY + 42);
    ctx.fillStyle = '#aef2c0';
    ctx.font = 'bold 27px ui-monospace, monospace';
    ctx.fillText(value, x + 53, panelY + 70);
  });
  ctx.fillStyle = 'rgba(255,246,222,0.72)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.airborne ? 'AIRBORNE' : 'ON GROUND', w / 2 + 8, panelY + panelH - 16);

  // Fuel / hull / throttle bars, right panel.
  const bx = w - 272, bw = 238;
  drawBar(ctx, bx, panelY + 44, bw, 15, p.fuel / 100, p.fuel < 18 ? '#ff6b5e' : '#7fd069', `FUEL ${Math.round(p.fuel)}%`);
  drawBar(ctx, bx, panelY + 88, bw, 15, p.hull / 100, p.hull < 45 ? '#ff6b5e' : '#5ed1dc', `HULL ${Math.round(p.hull)}%`);
  drawBar(ctx, bx, panelY + 132, bw, 15, p.throttle, AMBER, `THROTTLE ${Math.round(p.throttle * 100)}%`);
}

/** Big title plate shown at mission start (and on the cover shot). */
export function drawTitlePlate(ctx, G) {
  const { w, h } = G;
  ctx.fillStyle = 'rgba(22,18,44,0.38)';
  ctx.fillRect(0, h * 0.122, w, h * 0.135);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 12;
  ctx.fillStyle = '#fff6de';
  ctx.font = `bold ${Math.round(h * 0.075)}px Georgia, serif`;
  ctx.fillText('LANTERN COAST RESCUE', w / 2, h * 0.19);
  ctx.font = `italic ${Math.round(h * 0.028)}px Georgia, serif`;
  ctx.fillStyle = AMBER;
  ctx.fillText('a sunset seaplane over the archipelago', w / 2, h * 0.19 + h * 0.045);
  ctx.shadowBlur = 0;
}

function overlayPanel(ctx, w, h, pw, ph) {
  ctx.fillStyle = 'rgba(16,20,38,0.72)';
  ctx.fillRect(0, 0, w, h);
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  ctx.fillStyle = 'rgba(24,28,48,0.94)';
  roundRect(ctx, x, y, pw, ph, 18); ctx.fill();
  ctx.strokeStyle = '#c9a44e'; ctx.lineWidth = 2.4; ctx.stroke();
  return { x, y };
}

export function drawMenu(ctx, G) {
  const { w, h } = G;
  drawTitlePlate(ctx, G);
  const { x, y } = overlayPanel(ctx, w, h, Math.min(860, w * 0.9), 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('CHOOSE YOUR FLIGHT', w / 2, y + 52);
  MISSIONS.forEach((m, i) => {
    const cy = y + 108 + i * 76;
    ctx.fillStyle = 'rgba(255,209,102,0.14)';
    roundRect(ctx, x + 36, cy - 34, Math.min(860, w * 0.9) - 72, 64, 12); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = AMBER;
    ctx.font = 'bold 27px Georgia, serif';
    ctx.fillText(`${i + 1}`, x + 58, cy + 9);
    ctx.fillStyle = INK;
    ctx.fillText(m.name, x + 100, cy + 2);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,246,222,0.82)';
    ctx.fillText(m.brief, x + 100, cy + 25);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,246,222,0.85)';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('W/S pitch · A/D bank · SHIFT/CTRL throttle · SPACE brake · C camera · P pause · M mute · R restart',
    w / 2, y + 376);
}

export function drawEndScreen(ctx, G, title, lines) {
  const { w, h } = G;
  const { y } = overlayPanel(ctx, w, h, Math.min(720, w * 0.88), 360);
  ctx.textAlign = 'center';
  ctx.fillStyle = title.includes('COMPLETE') ? '#8ff0b3' : '#ff8a7a';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, w / 2, y + 76);
  ctx.fillStyle = INK;
  ctx.font = '22px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 128 + i * 34));
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R to fly again · ESC for menu', w / 2, y + 322);
}

export function drawPause(ctx, G) {
  const { w, h } = G;
  const { y } = overlayPanel(ctx, w, h, 520, 240);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('PAUSED', w / 2, y + 80);
  ctx.fillStyle = INK;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('P resume · R restart · ESC menu', w / 2, y + 140);
  ctx.fillText('W/S pitch · A/D bank · SHIFT/CTRL throttle', w / 2, y + 176);
}
