// flight-model.js — arcade-but-honest flight physics: throttle, pitch and bank
// discipline, stall, wind gusts, fuel burn, hull damage and gentle water landings.
import { terrainHeight, WORLD } from './terrain.js';

export const STALL_SPEED = 26; // m/s, below this the wing gives up

export function newFlightState() {
  return {
    x: WORLD.runway.x, y: WORLD.runway.elev + 2, z: WORLD.runway.z0 + 30,
    heading: 0, pitch: 0, bank: 0,
    speed: 0, throttle: 0, vy: 0,
    fuel: 100, hull: 100, airborne: false, onGround: true,
    stalled: false, gust: 0, propAngle: 0, splash: 0,
  };
}

/**
 * Advance the aircraft one step.
 * controls: { pitchIn, bankIn, throttleIn, brake } each -1..1 / boolean.
 * Returns event flags { crashed, reason, landed, splashed } for the caller.
 */
export function stepFlight(p, controls, dt, time) {
  const events = { crashed: null, landed: false, splashed: false, tookOff: false };
  p.throttle = clamp(p.throttle + controls.throttleIn * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.8);
  p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 1.05));

  // Wind gusts wander slowly; they push the nose and rattle the airframe.
  p.gust = Math.sin(time * 0.23) * 0.6 + Math.sin(time * 0.71 + 1.7) * 0.4;

  const authority = clamp(p.speed / 55, 0.15, 1); // controls bite with airflow
  p.pitch = clamp(p.pitch + controls.pitchIn * dt * 0.85 * authority, -0.62, 0.55);
  if (!controls.pitchIn) p.pitch += (0 - p.pitch) * dt * 0.55; // gentle self-level
  p.bank = clamp(p.bank + controls.bankIn * dt * 1.9 * authority, -1.05, 1.05);
  if (!controls.bankIn) p.bank += (0 - p.bank) * dt * 1.5;

  p.stalled = p.airborne && p.speed < STALL_SPEED;
  if (p.stalled) p.pitch = clamp(p.pitch - dt * 0.9, -0.7, 0.55); // nose drops

  // Turn rate from bank; climbing bleeds speed, diving gains it.
  p.heading += Math.tan(p.bank) * (9.81 / Math.max(p.speed, 18)) * dt * 0.92
             + p.gust * dt * 0.012 * (p.airborne ? 1 : 0);
  const thrust = p.throttle * 21;
  const drag = 0.0038 * p.speed * p.speed + (controls.brake ? 7 : 0) + Math.abs(p.bank) * 1.6;
  p.speed = Math.max(0, p.speed + (thrust - drag - Math.sin(p.pitch) * 9.4) * dt);

  const groundH = Math.max(terrainHeight(p.x, p.z), 0);
  if (!p.airborne) {
    // Rolling on runway, grass or water (she is a seaplane, after all).
    p.y = groundH + 2;
    p.pitch = Math.min(p.pitch, 0.16);
    if (p.speed > 34 && controls.pitchIn > 0.1) {
      p.airborne = true; p.onGround = false; events.tookOff = true;
    } else if (p.speed > 52) {
      p.airborne = true; p.onGround = false; events.tookOff = true;
    }
    if (controls.brake) p.speed = Math.max(0, p.speed - dt * 16);
  } else {
    p.vy = Math.sin(p.pitch) * p.speed - (p.stalled ? 11 : 0) - Math.abs(p.bank) * 1.8;
    p.y += p.vy * dt;
    if (p.y <= groundH + 2) {
      const sink = -p.vy;
      const overWater = terrainHeight(p.x, p.z) < 0;
      p.y = groundH + 2;
      if (sink > 9 || Math.abs(p.bank) > 0.75 || p.pitch < -0.45) {
        events.crashed = overWater ? 'You hit the water far too hard.' : 'You slammed into the ground.';
        p.hull = 0;
      } else {
        if (sink > 4.5) p.hull -= (sink - 4.5) * 9; // firm arrival costs hull
        p.airborne = false; p.onGround = true; p.vy = 0;
        events.landed = true;
        events.splashed = overWater;
        if (p.hull <= 0) events.crashed = 'The hull gave up on that landing.';
      }
    }
  }

  const fwd = p.airborne ? Math.cos(p.pitch) : 1;
  p.x += Math.sin(p.heading) * p.speed * fwd * dt + p.gust * dt * 2.2 * (p.airborne ? 1 : 0);
  p.z += Math.cos(p.heading) * p.speed * fwd * dt;
  p.y = Math.min(p.y, 900);
  p.propAngle += dt * (4 + p.throttle * 46 + p.speed * 0.12);
  p.splash = Math.max(0, p.splash - dt * 1.4);
  return events;
}

/** Autopilot: steer toward a target point, used by the ?demo=1 showcase. */
export function autopilotControls(p, target) {
  const dx = target.x - p.x, dz = target.z - p.z;
  const wantHeading = Math.atan2(dx, dz);
  let dh = wantHeading - p.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const dist = Math.hypot(dx, dz);
  const wantPitch = clamp(Math.atan2(target.y - p.y, Math.max(dist, 60)), -0.3, 0.34);
  // Slow down for tight turns and final alignment so the turn radius shrinks
  // enough to actually thread the ring instead of orbiting it.
  const wantSpeed = (Math.abs(dh) > 0.45 || dist < 520) ? 45 : 63;
  return {
    pitchIn: clamp((wantPitch - p.pitch) * 3.2, -1, 1),
    bankIn: clamp((clamp(dh * 1.5, -0.85, 0.85) - p.bank) * 3.4, -1, 1),
    throttleIn: p.speed < wantSpeed - 3 ? 1 : (p.speed > wantSpeed + 3 ? -1 : 0),
    brake: p.speed > wantSpeed + 14,
  };
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
export function headingDegrees(p) {
  return ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}
