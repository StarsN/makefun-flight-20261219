// missions.js — the three ways to fly the Lantern Coast: Ring Run, Raft Rescue
// and Free Flight. Objective tracking, scoring and win conditions live here.
import { RING_COURSE, RAFT_SPOTS, WORLD, terrainHeight } from './terrain.js';

export const MISSIONS = [
  {
    id: 'rings', name: 'RING RUN',
    brief: 'Thread all 8 sunset rings in order, then land on the runway.',
    par: 240,
  },
  {
    id: 'rescue', name: 'RAFT RESCUE',
    brief: 'Find 3 life rafts by their flare smoke. Slow, low pass to pick up — deliver to the harbour dock.',
    par: 360,
  },
  {
    id: 'free', name: 'FREE FLIGHT',
    brief: 'No clock, no orders. Explore the coast, land where you like.',
    par: 0,
  },
];

export function newMissionState(missionId) {
  return {
    id: missionId,
    ringIndex: 0,
    ringsPassed: RING_COURSE.map(() => false),
    rafts: RAFT_SPOTS.map((r) => ({ ...r, state: 'waiting' })), // waiting | aboard | delivered
    carrying: -1,
    delivered: 0,
    score: 0,
    elapsed: 0,
    complete: false,
    message: '',
    messageUntil: 0,
  };
}

/** The point the HUD arrow and minimap should point at, or null. */
export function currentTarget(m) {
  if (m.id === 'rings') {
    if (m.ringIndex < RING_COURSE.length) {
      const r = RING_COURSE[m.ringIndex];
      return { ...r, label: `RING ${m.ringIndex + 1}/8` };
    }
    return { x: WORLD.runway.x, y: WORLD.runway.elev, z: 300, label: 'LAND ON RUNWAY' };
  }
  if (m.id === 'rescue') {
    if (m.carrying >= 0) return { x: WORLD.harbourDock.x, y: 0, z: WORLD.harbourDock.z, label: 'HARBOUR DOCK' };
    const next = m.rafts.find((r) => r.state === 'waiting');
    if (next) return { x: next.x, y: 0, z: next.z, label: `RAFT ${m.delivered + 1}/3` };
  }
  return null;
}

function say(m, text, time) { m.message = text; m.messageUntil = time + 3.4; }

/**
 * Check objectives against the aircraft each frame.
 * fx: { ringBurst(x,y,z), chime(), splash(x,z) } supplied by main.
 */
export function updateMission(m, p, dt, time, fx) {
  if (m.complete) return;
  m.elapsed += dt;

  if (m.id === 'rings' && m.ringIndex < RING_COURSE.length) {
    const r = RING_COURSE[m.ringIndex];
    const d = Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z);
    if (d < 46) {
      // Centre bonus: dead-centre threading pays double.
      const centred = d < 18;
      m.score += centred ? 300 : 150;
      m.ringsPassed[m.ringIndex] = true;
      m.ringIndex++;
      fx.ringBurst(r.x, r.y, r.z);
      fx.chime(centred);
      say(m, centred ? `DEAD CENTRE! +300` : `RING ${m.ringIndex} OF 8  +150`, time);
      if (m.ringIndex === RING_COURSE.length) say(m, 'ALL RINGS! NOW LAND ON THE RUNWAY', time);
    }
  }

  if (m.id === 'rescue') {
    if (m.carrying < 0) {
      m.rafts.forEach((raft, i) => {
        if (raft.state !== 'waiting') return;
        const d = Math.hypot(p.x - raft.x, p.z - raft.z);
        // Pickup demands a slow, low, gentle pass — throttle discipline matters.
        if (d < 70 && p.y < 42 && p.speed < 46 && p.speed > 18) {
          raft.state = 'aboard';
          m.carrying = i;
          m.score += 200;
          fx.splash(raft.x, raft.z);
          fx.chime(false);
          say(m, 'SURVIVORS ABOARD! +200 — BACK TO THE HARBOUR DOCK', time);
        } else if (d < 70 && p.y < 42 && p.speed >= 46) {
          say(m, 'TOO FAST TO PICK UP — SLOW BELOW 90 KT', time);
        }
      });
    } else {
      const d = Math.hypot(p.x - WORLD.harbourDock.x, p.z - WORLD.harbourDock.z);
      if (d < 110 && p.y < 55 && p.speed < 50) {
        m.rafts[m.carrying].state = 'delivered';
        m.carrying = -1;
        m.delivered++;
        m.score += 350;
        fx.chime(true);
        say(m, m.delivered >= 3 ? 'ALL THREE RAFTS HOME!' : `DELIVERED ${m.delivered}/3  +350`, time);
        if (m.delivered >= 3) finishMission(m, p, time);
      }
    }
  }
}

/** Called when the aircraft comes to a stop on the ground. */
export function onAircraftStopped(m, p, time) {
  if (m.complete) return;
  if (m.id === 'rings' && m.ringIndex >= RING_COURSE.length) {
    const onRunway = Math.abs(p.x - WORLD.runway.x) < WORLD.runway.halfWidth + 14
      && p.z > WORLD.runway.z0 - 30 && p.z < WORLD.runway.z1 + 60
      && terrainHeight(p.x, p.z) > 2;
    if (onRunway) { m.score += 500; finishMission(m, p, time); }
    else say(m, 'THAT IS NOT THE RUNWAY — TAKE OFF AND TRY AGAIN', time);
  }
}

function finishMission(m, p, time) {
  const def = MISSIONS.find((x) => x.id === m.id);
  const timeBonus = def && def.par ? Math.max(0, Math.round((def.par - m.elapsed) * 2)) : 0;
  const careBonus = Math.round(p.hull) * 2 + Math.round(p.fuel);
  m.score += timeBonus + careBonus;
  m.complete = true;
  m.finalBreakdown = { timeBonus, careBonus };
  say(m, 'MISSION COMPLETE', time);
}
