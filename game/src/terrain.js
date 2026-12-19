// terrain.js — the Lantern Coast archipelago: island heightfield, named places
// (harbour town, runway, lighthouse, dock), the ring course and raft positions,
// plus deterministic scenery placement (pines, houses, boats, clouds, birds).

export const WORLD = {
  runway: { x: -350, z0: 40, z1: 560, halfWidth: 26, heading: 0, elev: 9 },
  town: { x: 300, z: 90, radius: 250 },
  harbourDock: { x: 470, z: -120 },
  lighthouse: { x: 680, z: 330 },
  sunAzimuth: -0.62, // radians, west-northwest: the sunset sits ahead-left on a northerly course
};

// Eight rings threading the islands, flown in order, then home to the runway.
export const RING_COURSE = [
  { x: -350, y: 150, z: 950 },
  { x: -780, y: 190, z: 1500 },
  { x: -350, y: 150, z: 2150 },
  { x: 420, y: 210, z: 2450 },
  { x: 1050, y: 180, z: 1950 },
  { x: 900, y: 140, z: 1150 },
  { x: 350, y: 120, z: 650 },
  { x: -120, y: 110, z: 320 },
];

export const RAFT_SPOTS = [
  { x: -1050, z: 620 },
  { x: 1250, z: 900 },
  { x: 150, z: 3050 },
];

const ISLANDS = [
  { x: 0, z: 750, h: 96, r: 720 },     // main island, town + runway
  { x: -950, z: 1550, h: 74, r: 520 }, // west pine island
  { x: 1050, z: 1850, h: 118, r: 620 },// east high island
  { x: -250, z: 3000, h: 140, r: 820 },// far north massif
  { x: 720, z: 320, h: 42, r: 320 },   // lighthouse point
  { x: -760, z: -260, h: 46, r: 380 }, // south-west islet
  { x: 1500, z: 300, h: 58, r: 430 },
  { x: -1600, z: 2600, h: 88, r: 560 },
];

function smoothstep(a, b, t) {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/** Ground height in metres at world (x, z); sea level is 0. */
export function terrainHeight(x, z) {
  let h = -14;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 < 4) h += isl.h * Math.exp(-d2 * 1.35);
  }
  // Gentle ridging so hills are not perfect cones.
  h += 5.5 * Math.sin(x * 0.004 + z * 0.0021) * Math.cos(z * 0.0034 - x * 0.0016)
     + 2.6 * Math.sin(x * 0.013) * Math.sin(z * 0.011);
  // Flatten the town plateau and the runway bench.
  const td = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
  h = h * (1 - smoothstep(330, 150, td)) + 7 * smoothstep(330, 150, td);
  const rw = WORLD.runway;
  const rd = Math.max(Math.abs(x - rw.x) - 60, Math.max(rw.z0 - 90 - z, z - (rw.z1 + 90)));
  const rk = smoothstep(190, 0, rd);
  h = h * (1 - rk) + rw.elev * rk;
  return h;
}

/** Deterministic RNG so every visit sees the same coast. */
export function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Colour for a terrain cell, by height, slope and a patchwork-field tint. */
export function terrainColour(x, z, h, slope) {
  if (h < 1.2) return '#e8c98f';                       // wet sand
  if (h < 3.2) return '#f2dcab';                       // dry beach
  if (slope > 0.62) return h > 70 ? '#8d7d74' : '#7a6a5c'; // rocky faces
  if (h > 95) return '#9aa08e';                        // high moor
  // Patchwork fields on the low ground near town, pine-green elsewhere.
  const field = Math.sin(x * 0.021) * Math.sin(z * 0.017) > 0.45 && h < 26;
  if (field) return ((x + z) / 90 | 0) % 2 ? '#bfa55c' : '#93a95e';
  if (h < 14) return '#6fae5e';
  if (h < 42) return '#4e8f52';
  return '#3c7350';
}

/** Sea colour with a sunset glitter lane toward the sun azimuth. */
export function seaColour(x, z, camX, camZ, time) {
  const bearing = Math.atan2(x - camX, z - camZ);
  let d = Math.abs(bearing - WORLD.sunAzimuth);
  if (d > Math.PI) d = Math.PI * 2 - d;
  const lane = Math.exp(-d * d * 14);
  const sparkle = Math.sin(x * 0.55 + time * 2.6) * Math.sin(z * 0.47 - time * 2.1);
  if (lane > 0.35 && sparkle > 0.55) return '#ffb45e';
  if (lane > 0.55) return '#e07f4a';
  if (lane > 0.28) return '#7d6a72';
  return sparkle > 0.86 ? '#2e7d8c' : '#1d5f74';
}

/** Build the fixed scenery lists once: pines, town houses, boats, clouds, birds. */
export function buildScenery() {
  const rng = seededRng(20261219);
  const pines = [];
  for (let i = 0; i < 900 && pines.length < 420; i++) {
    const x = -1900 + rng() * 3800, z = -700 + rng() * 4300;
    const h = terrainHeight(x, z);
    if (h > 6 && h < 78 && Math.hypot(x - WORLD.town.x, z - WORLD.town.z) > 190
        && Math.abs(x - WORLD.runway.x) > 90) {
      pines.push({ x, z, h, s: 0.8 + rng() * 0.9, tone: rng() });
    }
  }
  const houses = [];
  const wallTones = ['#f4e3c2', '#eec9a8', '#f7efe0', '#e8b4a0', '#dfe6d8', '#f2d49b'];
  for (let i = 0; i < 130; i++) {
    const a = rng() * Math.PI * 2, r = 30 + Math.pow(rng(), 0.6) * 205;
    const x = WORLD.town.x + Math.cos(a) * r, z = WORLD.town.z + Math.sin(a) * r * 0.8;
    const h = terrainHeight(x, z);
    if (h < 2.5) continue;
    houses.push({
      x, z, h, w: 14 + rng() * 14, d: 12 + rng() * 10, tall: 9 + rng() * 13,
      wall: wallTones[(rng() * wallTones.length) | 0],
      roof: rng() < 0.6 ? '#b3502e' : '#6e4a3a',
      lit: 0.45 + rng() * 0.55, seed: rng() * 100,
    });
  }
  // A church tower and the harbour warehouse row give the town a skyline.
  houses.push({ x: 285, z: 150, h: terrainHeight(285, 150), w: 16, d: 16, tall: 42, wall: '#f7efe0', roof: '#4a5a6a', lit: 0.9, seed: 7, tower: true });
  const boats = [];
  for (let i = 0; i < 16; i++) {
    const x = 430 + rng() * 260, z = -260 + rng() * 300;
    if (terrainHeight(x, z) < -2) boats.push({ x, z, a: rng() * Math.PI * 2, s: 0.8 + rng() * 0.8 });
  }
  boats.push({ x: -620, z: 1050, a: 0.7, s: 1.5 }, { x: 820, z: 1500, a: -0.4, s: 1.3 });
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: -2600 + rng() * 5200, y: 330 + rng() * 260, z: -900 + rng() * 5200,
      s: 90 + rng() * 190, tone: rng(),
    });
  }
  const birds = [];
  for (let i = 0; i < 5; i++) {
    birds.push({ cx: -500 + rng() * 1200, cz: 600 + rng() * 1600, cy: 150 + rng() * 90, r: 90 + rng() * 120, ph: rng() * 9, n: 5 + (rng() * 4 | 0) });
  }
  return { pines, houses, boats, clouds, birds };
}
