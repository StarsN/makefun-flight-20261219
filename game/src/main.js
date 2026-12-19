// main.js — Lantern Coast Rescue: game state machine and frame loop.
// Wires input, flight model, missions, world rendering, HUD and audio.
import { buildScenery, terrainHeight } from './terrain.js';
import { newFlightState, stepFlight, autopilotControls } from './flight-model.js';
import { MISSIONS, newMissionState, currentTarget, updateMission, onAircraftStopped } from './missions.js';
import { createCamera, renderWorld, drawPlaneShadow, drawParticles } from './scenery.js';
import { drawSeaplane, drawCockpitNose } from './plane-render.js';
import { drawHud, drawMenu, drawEndScreen, drawPause, drawTitlePlate } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);

const G = {
  w: 1280, h: 720, time: 0,
  state: 'menu', // menu | flying | paused | complete | crashed
  p: newFlightState(),
  mission: newMissionState('free'),
  scenery: buildScenery(),
  particles: [],
  cameraMode: 'chase',
  frozen: false,
  showTitleUntil: 0,
  crashReason: '',
  bestScore: Number(localStorage.getItem('lantern-best') || 0),
  demo: params.get('demo') === '1',
  stoppedHandled: false,
  stallBuzzAt: 0,
};

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  G.w = innerWidth; G.h = innerHeight;
  canvas.width = G.w * dpr; canvas.height = G.h * dpr;
  canvas.style.width = `${G.w}px`; canvas.style.height = `${G.h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

function startMission(id) {
  G.p = newFlightState();
  G.mission = newMissionState(id);
  G.particles = [];
  G.state = 'flying';
  G.cameraMode = 'chase';
  G.stoppedHandled = false;
  G.showTitleUntil = G.time + 4.5;
  G.mission.message = 'SHIFT = THROTTLE · W = CLIMB · GOOD LUCK, PILOT';
  G.mission.messageUntil = G.time + 5;
  audio.start();
}

function spawnParticles(x, y, z, colour, n, speed, size, grav = -6, alpha = 0.9) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6;
    G.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.cos(e), vy: Math.sin(e) * speed + 4, vz: Math.sin(a) * speed * Math.cos(e),
      life: 0.7 + Math.random() * 0.8, maxLife: 1.5, size, colour, grav, alpha,
    });
  }
}

const missionFx = {
  ringBurst: (x, y, z) => spawnParticles(x, y, z, '#ffd166', 42, 20, 3),
  chime: (centred) => audio.chime(centred),
  splash: (x, z) => { spawnParticles(x, 3, z, '#eaf6ff', 36, 13, 3.4, -12); audio.splash(); },
};

function handleKeys() {
  if (G.state === 'menu') {
    MISSIONS.forEach((m, i) => { if (input.wasPressed(String(i + 1))) startMission(m.id); });
    return;
  }
  if (input.wasPressed('m')) audio.toggleMute();
  if (input.wasPressed('c') && G.state === 'flying') {
    G.cameraMode = G.cameraMode === 'chase' ? 'cockpit' : 'chase';
  }
  if (input.wasPressed('p') && (G.state === 'flying' || G.state === 'paused')) {
    G.state = G.state === 'flying' ? 'paused' : 'flying';
  }
  if (input.wasPressed('r') && G.state !== 'menu') startMission(G.mission.id);
  if (input.wasPressed('escape')) {
    G.state = 'menu';
    G.p = newFlightState();
    G.mission = newMissionState('free');
  }
}

function stepGame(dt) {
  const p = G.p;
  let controls = input.controls();
  if (G.demo) {
    const target = currentTarget(G.mission);
    controls = target ? autopilotControls(p, target) : { pitchIn: 0, bankIn: 0, throttleIn: 0, brake: false };
  }
  const events = stepFlight(p, controls, dt, G.time);
  updateMission(G.mission, p, dt, G.time, missionFx);

  if (events.tookOff) { G.stoppedHandled = false; spawnParticles(p.x, p.y - 2, p.z, '#eaf6ff', 14, 7, 2.6, -8, 0.6); }
  if (events.landed) {
    audio.thud();
    if (events.splashed) missionFx.splash(p.x, p.z);
    else spawnParticles(p.x, p.y - 2, p.z, '#d9c49c', 18, 8, 2.8, -7, 0.7);
  }
  if (events.crashed) {
    G.state = 'crashed';
    G.crashReason = events.crashed;
    spawnParticles(p.x, p.y, p.z, '#ff8a4c', 70, 24, 4, -5);
    spawnParticles(p.x, p.y, p.z, '#3a3f4a', 40, 12, 5, 3, 0.7);
    audio.thud();
  }
  if (!p.airborne && p.speed < 2.5 && !G.stoppedHandled && G.mission.elapsed > 5) {
    G.stoppedHandled = true;
    onAircraftStopped(G.mission, p, G.time);
  }
  if (G.mission.complete && G.state === 'flying') {
    G.state = 'complete';
    audio.fanfare();
    if (G.mission.score > G.bestScore) {
      G.bestScore = G.mission.score;
      localStorage.setItem('lantern-best', String(G.bestScore));
    }
  }
  // Spray when skimming the sea, smoke when hurt, exhaust at full power.
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  if (p.airborne && ground === 0 && p.y < 16 && p.speed > 30 && Math.random() < 0.75) {
    spawnParticles(p.x, 2, p.z, '#eaf6ff', 2, 6, 2.6, -11, 0.65);
  }
  if (p.hull < 45 && Math.random() < 0.5) {
    spawnParticles(p.x, p.y + 2, p.z, '#454b58', 1, 2, 3.6, 4, 0.55);
  }
  if (p.stalled && G.time > G.stallBuzzAt) {
    audio.stallBuzzer();
    G.stallBuzzAt = G.time + 0.55;
  }
  if (G.demo && G.mission.ringIndex >= 8 && !window.__lanternResult) {
    window.__lanternResult = {
      rings: G.mission.ringIndex, score: G.mission.score,
      elapsed: Math.round(G.mission.elapsed), hull: Math.round(p.hull), fuel: Math.round(p.fuel),
    };
  }
}

function updateParticles(dt) {
  for (const pt of G.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy += (pt.grav ?? -6) * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
}

function render() {
  const cam = createCamera(G.p, G.cameraMode, G.w, G.h);
  renderWorld(ctx, G, cam);
  drawPlaneShadow(ctx, cam, G.p);
  drawParticles(ctx, cam, G.particles);
  if (G.state !== 'menu') {
    if (G.cameraMode === 'cockpit') {
      drawCockpitNose(ctx, G.w, G.h, G.p.propAngle, G.p.throttle, G.p.bank);
    } else {
      // Chase view: she fills the lower centre, banking with the turn.
      const size = Math.min(G.w * 0.34, G.h * 0.58);
      const cx = G.w / 2 - G.p.bank * G.w * 0.045;
      const cy = G.h * 0.585 - G.p.pitch * G.h * 0.1;
      drawSeaplane(ctx, cx, cy, size, G.p.bank * 0.92, G.p.propAngle, G.time, G.p.throttle);
    }
    drawHud(ctx, G, currentTarget(G.mission));
    if (G.time < G.showTitleUntil) drawTitlePlate(ctx, G);
  } else {
    drawMenu(ctx, G);
  }
  if (G.state === 'paused') drawPause(ctx, G);
  if (G.state === 'complete') {
    const m = G.mission;
    const mins = Math.floor(m.elapsed / 60), secs = Math.floor(m.elapsed % 60);
    drawEndScreen(ctx, G, 'MISSION COMPLETE', [
      `${MISSIONS.find((x) => x.id === m.id).name} flown in ${mins}:${String(secs).padStart(2, '0')}`,
      `Score ${m.score}  (time bonus ${m.finalBreakdown?.timeBonus ?? 0}, care bonus ${m.finalBreakdown?.careBonus ?? 0})`,
      `Hull ${Math.round(G.p.hull)}% · Fuel left ${Math.round(G.p.fuel)}% · Best ${G.bestScore}`,
    ]);
  }
  if (G.state === 'crashed') {
    drawEndScreen(ctx, G, 'CRASHED', [
      G.crashReason,
      `Score ${G.mission.score} · Best ${G.bestScore}`,
      'The coast guard fishes you out. The lanterns stay lit.',
    ]);
  }
}

// Entry points: frozen screenshot states, autopilot demo, or the menu.
const shot = params.get('shot');
if (shot) {
  applyShot(G, shot);
} else if (G.demo) {
  startMission('rings');
  Object.assign(G.p, { y: 135, z: 480, speed: 62, throttle: 0.85, airborne: true, onGround: false });
  G.showTitleUntil = 0;
  G.mission.message = '';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  handleKeys();
  if (!G.frozen && G.state === 'flying') {
    const substeps = G.demo ? 4 : 1; // demo flies the course at 4x
    for (let i = 0; i < substeps; i++) {
      G.time += dt;
      stepGame(dt);
      if (G.state !== 'flying') break;
    }
    updateParticles(dt * substeps);
  } else if (G.frozen) {
    G.time += dt; // water glitters, prop spins, strobe blinks — state holds
    G.p.propAngle += dt * (4 + G.p.throttle * 46);
  } else {
    G.time += dt;
    updateParticles(dt);
  }
  audio.update(G.p, G.state === 'flying');
  render();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__lanternState = G; // handy for play-testing
