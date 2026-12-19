// world.js — the Emberwing archipelago: islands, runways, rings, parcel
// pads and the three sorties. Everything is placed by hand in metres
// (x east, y north, altitude up) so every run flies the same dawn.
"use strict";

const WORLD = (() => {
  // name, x, y, radius, peak height, kind, seed for its coastline wobble
  const islands = [
    { name: "Ember Cay",    x: 0,     y: 0,     r: 1500, h: 90,  kind: "home",    seed: 11 },
    { name: "Lantern Holm", x: 2600,  y: 3400,  r: 1100, h: 150, kind: "village", seed: 23 },
    { name: "Gull Rock",    x: -3400, y: 5200,  r: 900,  h: 210, kind: "rock",    seed: 37 },
    { name: "Palm Sisters", x: 5200,  y: 7600,  r: 1300, h: 120, kind: "palms",   seed: 41 },
    { name: "Mount Cinder", x: -1200, y: 9800,  r: 2100, h: 640, kind: "volcano", seed: 53 },
    { name: "Harbour Town", x: 4600,  y: 11800, r: 1700, h: 110, kind: "town",    seed: 67 },
    { name: "Widow's Tooth",x: -5600, y: 12400, r: 800,  h: 330, kind: "rock",    seed: 71 },
    { name: "Dusk Strip",   x: 900,   y: 15200, r: 1400, h: 80,  kind: "strip",   seed: 83 },
    { name: "Far Lantern",  x: 8200,  y: 4200,  r: 1000, h: 170, kind: "village", seed: 97 },
    { name: "South Shoal",  x: -4200, y: -2600, r: 1200, h: 60,  kind: "palms",   seed: 103 },
  ];

  // Runways: centre, heading degrees (direction of landing travel), length.
  const runways = [
    { id: "ember",   name: "Ember Cay 36",   x: 0,    y: 0,     hdg: 0,   len: 1100, alt: 14 },
    { id: "harbour", name: "Harbour Town 04",x: 4600, y: 11800, hdg: 40,  len: 1200, alt: 16 },
    { id: "dusk",    name: "Dusk Strip 18",  x: 900,  y: 15200, hdg: 180, len: 1000, alt: 12 },
  ];

  // Deterministic wobble so coastlines never change between runs.
  function wobble(seed, i) {
    const s = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  // Coastline + ridge profile points for one island, in world metres.
  function islandOutline(isle, steps) {
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const rr = isle.r * (0.78 + 0.34 * wobble(isle.seed, i));
      pts.push({ x: isle.x + Math.sin(a) * rr, y: isle.y + Math.cos(a) * rr, a });
    }
    return pts;
  }

  // Terrain height under a point: smooth island bumps over open sea (0).
  function terrainHeight(x, y) {
    let top = 0;
    for (const isle of islands) {
      const d = Math.hypot(x - isle.x, y - isle.y);
      if (d < isle.r * 1.25) {
        const t = Math.max(0, 1 - d / (isle.r * 1.05));
        top = Math.max(top, isle.h * t * t * (3 - 2 * t));
      }
    }
    return top;
  }

  function ring(x, y, alt, r) { return { x, y, alt, r: r || 95, passed: false, centre: 0 }; }
  function pad(x, y, name) { return { x, y, name, alt: terrainHeight(x, y), hit: false, best: 0 }; }

  const missions = [
    {
      id: "rings", title: "Sortie 1 · Lantern Rings",
      brief: "Thread 8 lantern rings in order, then land back at Ember Cay.",
      fuel: 100, wind: 0, gust: 0, dusk: 0,
      rings: [
        ring(500, 1900, 260), ring(1500, 3200, 340), ring(2600, 4300, 300),
        ring(2100, 5800, 430), ring(700, 7100, 380), ring(-900, 8300, 520),
        ring(-1700, 6600, 420), ring(-700, 4200, 320),
      ],
      pads: [], landAt: "ember", par: 420,
    },
    {
      id: "parcels", title: "Sortie 2 · Parcel Run",
      brief: "Drop a parcel on each marked pad (Space). Low and slow scores; then land at Harbour Town.",
      fuel: 88, wind: 4, gust: 2, dusk: 0.35,
      rings: [ring(1200, 2400, 300), ring(3300, 5200, 360)],
      pads: [pad(2600, 3400, "Lantern Holm"), pad(5200, 7600, "Palm Sisters"), pad(4600, 11200, "Harbour Town")],
      landAt: "harbour", par: 520,
    },
    {
      id: "storm", title: "Sortie 3 · Storm Post",
      brief: "Crosswind and squalls to Dusk Strip. 6 rings, thin fuel, land before dark.",
      fuel: 72, wind: 11, gust: 9, dusk: 0.8,
      rings: [
        ring(800, 2600, 300), ring(-600, 5400, 460), ring(1500, 7800, 380),
        ring(3400, 10200, 440), ring(2300, 12800, 340), ring(1200, 14200, 260),
      ],
      pads: [], landAt: "dusk", par: 480,
    },
  ];

  // Puffs of dawn cloud, scattered once from a fixed seed.
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: -9000 + wobble(7, i * 3) * 19000,
      y: -4000 + wobble(13, i * 3 + 1) * 22000,
      alt: 680 + wobble(19, i * 3 + 2) * 760,
      r: 170 + wobble(29, i) * 300,
      shade: wobble(31, i),
    });
  }

  // Birds that wheel over Gull Rock and the harbour.
  const birds = [];
  for (let i = 0; i < 14; i++) {
    birds.push({ cx: i < 7 ? -3400 : 4600, cy: i < 7 ? 5200 : 11800,
      r: 260 + i * 55, alt: 300 + (i % 5) * 46, phase: i * 0.83, speed: 0.05 + (i % 3) * 0.012 });
  }

  return { islands, runways, missions, clouds, birds, islandOutline, terrainHeight, wobble };
})();
