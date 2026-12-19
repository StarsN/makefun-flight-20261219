// shots.js — composed, frozen moments of real gameplay used for the entry
// screenshots (?shot=cover|rings|rescue|landing). Each one sets the genuine
// aircraft, mission and HUD state mid-flight; rendering is the game's own.
import { newMissionState } from './missions.js';

function placePlane(G, x, y, z, heading, speed, throttle, bank = 0, pitch = 0.02) {
  Object.assign(G.p, {
    x, y, z, heading, speed, throttle, bank, pitch,
    airborne: true, onGround: false, vy: 0, stalled: false,
  });
}

function seedBurst(G, x, y, z, colour, n = 26) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    G.particles.push({
      x, y, z,
      vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, vz: (i % 5 - 2) * 3,
      life: 0.9, maxLife: 1.4, size: 2.6, colour, grav: -4,
    });
  }
}

export function applyShot(G, name) {
  G.state = 'flying';
  G.frozen = true;
  G.time = 42.35; // a moment with the nav strobe lit and glitter on the water

  if (name === 'cover') {
    // Banking toward ring 7 over the harbour town, lighthouse beyond.
    G.mission = newMissionState('rings');
    G.mission.ringIndex = 6;
    G.mission.ringsPassed = [true, true, true, true, true, true, false, false];
    G.mission.score = 1150;
    G.mission.elapsed = 104;
    G.mission.message = 'RING 6 OF 8  +150';
    G.mission.messageUntil = G.time + 99;
    placePlane(G, -10, 124, 545, 1.3, 63, 0.78, -0.28, 0.03);
    G.p.fuel = 76; G.p.hull = 100;
    G.showTitleUntil = G.time + 99;
    seedBurst(G, -90, 126, 470, '#ffd166');
  } else if (name === 'rings') {
    // Cockpit view threading toward ring 3 between the pine islands.
    G.mission = newMissionState('rings');
    G.mission.ringIndex = 2;
    G.mission.ringsPassed = [true, true, false, false, false, false, false, false];
    G.mission.score = 600;
    G.mission.elapsed = 58;
    G.mission.message = 'DEAD CENTRE! +300';
    G.mission.messageUntil = G.time + 99;
    G.cameraMode = 'cockpit';
    placePlane(G, -585, 168, 1885, 0.7, 66, 0.82, 0.34, 0.01);
    G.p.fuel = 84; G.p.hull = 96;
  } else if (name === 'rescue') {
    // Low and slow over the sea, closing on a raft's orange flare smoke.
    G.mission = newMissionState('rescue');
    G.mission.delivered = 1;
    G.mission.rafts[2].state = 'delivered';
    G.mission.score = 550;
    G.mission.elapsed = 141;
    G.mission.message = 'RAFT SIGHTED — SLOW AND LOW';
    G.mission.messageUntil = G.time + 99;
    placePlane(G, -1195, 37, 455, 0.94, 39, 0.46, -0.2, 0);
    G.p.fuel = 63; G.p.hull = 91;
    for (let i = 0; i < 22; i++) {
      G.particles.push({
        x: G.p.x - i * 7, y: 3 + (i % 4), z: G.p.z - i * 9,
        vx: -4, vy: 5, vz: -5, life: 0.8, maxLife: 1.1, size: 3.2,
        colour: '#eaf6ff', grav: -9, alpha: 0.75,
      });
    }
  } else if (name === 'landing') {
    // Final approach: all rings done, runway lights ahead, town to starboard.
    G.mission = newMissionState('rings');
    G.mission.ringIndex = 8;
    G.mission.ringsPassed = G.mission.ringsPassed.map(() => true);
    G.mission.score = 1750;
    G.mission.elapsed = 219;
    G.mission.message = 'ALL RINGS! NOW LAND ON THE RUNWAY';
    G.mission.messageUntil = G.time + 99;
    placePlane(G, -352, 58, -285, 0.01, 45, 0.3, 0.05, -0.07);
    G.p.fuel = 41; G.p.hull = 88;
  }
}
