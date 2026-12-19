// render.js — dawn over the archipelago, drawn fresh every frame:
// sky, sea, projected islands and runways, lantern rings, the
// Emberwing herself in chase view, lit instruments and the HUD.
"use strict";

const RENDER = (() => {
  const W = 1280, H = 800, CX = 640, FOCAL = 730;

  // World point -> screen point, through the pilot's heading and pitch.
  function project(p, x, y, alt) {
    const dx = x - p.x, dy = y - p.y;
    const sin = Math.sin(p.heading), cos = Math.cos(p.heading);
    const fwd = dx * sin + dy * cos;
    const right = dx * cos - dy * sin;
    const horizon = horizonY(p);
    if (fwd < 24) return null;
    return {
      sx: CX + (right / fwd) * FOCAL,
      sy: horizon + ((p.alt - alt) / fwd) * FOCAL,
      scale: FOCAL / fwd, fwd,
    };
  }
  function horizonY(p) {
    return 348 + p.pitch * 560 - FLIGHT.clamp(p.alt - 300, -260, 900) * 0.045;
  }
  function distTo(p, x, y) { return Math.hypot(x - p.x, y - p.y); }

  function drawScene(ctx, p, ui, time) {
    const dusk = p.mission.dusk;
    drawSky(ctx, p, dusk, time);
    ctx.save();
    ctx.translate(CX, 400);
    ctx.rotate(-p.roll * 0.34);             // horizon banks against the wing
    ctx.translate(-CX, -400);
    drawRidges(ctx, p, dusk);
    drawSea(ctx, p, dusk, time);
    drawIslands(ctx, p, time);
    drawRunways(ctx, p, time);
    drawPads(ctx, p, time);
    drawRings(ctx, p, time, ui);
    drawParcels(ctx, p);
    drawClouds(ctx, p, dusk);
    drawBirds(ctx, p, time);
    ctx.restore();
    drawContrails(ctx, ui);
    drawPlane(ctx, p, time, ui.cam);
    if (ui.mode === "flying" || ui.mode === "paused") {
      drawHud(ctx, p, ui, time);
      drawPanel(ctx, p, time);
    }
  }

  function drawSky(ctx, p, dusk, time) {
    const horizon = horizonY(p);
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizon + 60));
    g.addColorStop(0, dusk > 0.6 ? "#1d2447" : "#33406e");
    g.addColorStop(0.42, dusk > 0.6 ? "#4a3a63" : "#7a5a8c");
    g.addColorStop(0.74, "#e2704e");
    g.addColorStop(1, "#ffd9a0");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun fixed in the east; it slides across the canopy as you turn.
    const rel = FLIGHT.wrapAngle(Math.PI / 2 - p.heading);
    const sunX = CX + Math.tan(FLIGHT.clamp(rel, -1.2, 1.2)) * FOCAL;
    const sunY = horizon - 46 + dusk * 30;
    if (Math.abs(rel) < 1.35) {
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 300);
      glow.addColorStop(0, "rgba(255,236,190,0.95)");
      glow.addColorStop(0.18, "rgba(255,190,110,0.55)");
      glow.addColorStop(1, "rgba(255,150,80,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - 310, sunY - 310, 620, 620);
      ctx.fillStyle = "#fff3d6";
      ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, 7); ctx.fill();
    }
    // First stars linger up top, more of them as dusk deepens.
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (let i = 0; i < 46; i++) {
      const sx = WORLD.wobble(41, i) * W;
      const sy = WORLD.wobble(43, i) * 190;
      ctx.globalAlpha = (0.25 + dusk * 0.65) * (1 - sy / 220);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    void time;
  }

  function drawRidges(ctx, p, dusk) {
    const horizon = horizonY(p);
    for (const layer of [{ amp: 64, base: 26, col: "#5b4a72", par: 1.6 },
                         { amp: 40, base: 8, col: "#43355c", par: 2.6 }]) {
      ctx.fillStyle = dusk > 0.6 ? "#332a4e" : layer.col;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(-80, horizon + 4);
      for (let sx = -80; sx <= W + 80; sx += 32) {
        const a = p.heading * layer.par + sx * 0.0042;
        const hgt = layer.base + Math.abs(Math.sin(a * 2.1) + Math.sin(a * 5.3) * 0.5) * layer.amp;
        ctx.lineTo(sx, horizon - hgt);
      }
      ctx.lineTo(W + 80, horizon + 4);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawSea(ctx, p, dusk, time) {
    const horizon = horizonY(p);
    const g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, dusk > 0.6 ? "#274b63" : "#3d7f8c");
    g.addColorStop(0.25, "#256b78");
    g.addColorStop(1, "#143d4d");
    ctx.fillStyle = g;
    ctx.fillRect(-160, horizon, W + 320, H - horizon + 160);
    // Sun glitter: short bright dashes that stream past with speed.
    ctx.strokeStyle = "rgba(255,205,140,0.5)";
    ctx.lineWidth = 2;
    const drift = (time * (6 + p.speedKt * 0.14)) % 46;
    for (let i = 0; i < 130; i++) {
      const row = WORLD.wobble(53, i);
      const sy = horizon + 14 + row * row * (H - horizon);
      const spread = 60 + row * 620;
      const sx = CX + (WORLD.wobble(59, i) - 0.5) * 2 * spread
        + Math.sin(p.heading * 3 + i) * 24;
      const len = 8 + row * 42;
      ctx.globalAlpha = 0.16 + row * 0.5;
      ctx.beginPath();
      ctx.moveTo(sx - len / 2, sy + drift * row * 0.4);
      ctx.lineTo(sx + len / 2, sy + drift * row * 0.4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function islandPath(ctx, p, isle, shrink, altScale) {
    const outline = WORLD.islandOutline(isle, 26);
    let started = false, any = false;
    ctx.beginPath();
    for (const pt of outline) {
      const x = isle.x + (pt.x - isle.x) * shrink;
      const y = isle.y + (pt.y - isle.y) * shrink;
      const alt = isle.h * altScale * (1 - shrink * 0.55);
      const s = project(p, x, y, Math.max(2, alt));
      if (!s) continue;
      if (!started) { ctx.moveTo(s.sx, s.sy); started = true; }
      else ctx.lineTo(s.sx, s.sy);
      any = true;
    }
    if (any) ctx.closePath();
    return any;
  }

  function drawIslands(ctx, p, time) {
    const sorted = [...WORLD.islands].sort((a, b) => distTo(p, b.x, b.y) - distTo(p, a.x, a.y));
    for (const isle of sorted) {
      const d = distTo(p, isle.x, isle.y);
      if (d > 26000) continue;
      const centre = project(p, isle.x, isle.y, isle.h);
      // Sandy shore, then green shoulder, then the lit ridge.
      if (islandPath(ctx, p, isle, 1.04, 0.06)) { ctx.fillStyle = "#e8c98a"; ctx.fill(); }
      if (islandPath(ctx, p, isle, 0.92, 0.42)) {
        ctx.fillStyle = isle.kind === "volcano" ? "#6d5a4e" : "#4a8a52"; ctx.fill();
      }
      if (islandPath(ctx, p, isle, 0.58, 0.92)) {
        ctx.fillStyle = isle.kind === "volcano" ? "#85705f"
          : isle.kind === "rock" ? "#7d7a72" : "#63a85e";
        ctx.fill();
      }
      if (!centre || d > 15000) continue;
      const s = centre.scale;
      if (isle.kind === "volcano") drawVolcano(ctx, centre, s, time);
      if (isle.kind === "town" || isle.kind === "village") drawSettlement(ctx, p, isle, time);
      if (isle.name === "Lantern Holm") drawLighthouse(ctx, p, isle, time);
      if (isle.kind === "palms" || isle.kind === "home") drawPalms(ctx, p, isle);
      if (d < 9000 && s > 0.05) {
        ctx.fillStyle = "rgba(255,244,220,0.92)";
        ctx.font = "600 15px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(isle.name, centre.sx, centre.sy - 26 - isle.h * s * 0.4);
      }
    }
  }

  function drawVolcano(ctx, c, s, time) {
    const w = Math.max(30, 620 * s), hgt = Math.max(24, 640 * s);
    ctx.fillStyle = "#5d4c42";
    ctx.beginPath();
    ctx.moveTo(c.sx - w, c.sy + hgt * 0.4);
    ctx.lineTo(c.sx - w * 0.16, c.sy - hgt * 0.55);
    ctx.lineTo(c.sx + w * 0.16, c.sy - hgt * 0.55);
    ctx.lineTo(c.sx + w, c.sy + hgt * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ff8a4a";                       // ember crater
    ctx.beginPath();
    ctx.ellipse(c.sx, c.sy - hgt * 0.55, w * 0.15, hgt * 0.045, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "rgba(240,230,225,0.55)";        // smoke puffs
    for (let i = 0; i < 5; i++) {
      const t = (time * 0.14 + i / 5) % 1;
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.beginPath();
      ctx.ellipse(c.sx + t * w * 0.9, c.sy - hgt * (0.62 + t * 0.55),
        w * (0.1 + t * 0.22), hgt * (0.05 + t * 0.1), 0, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSettlement(ctx, p, isle, time) {
    const n = isle.kind === "town" ? 26 : 12;
    for (let i = 0; i < n; i++) {
      const a = WORLD.wobble(isle.seed + 5, i) * Math.PI * 2;
      const rr = isle.r * (0.18 + WORLD.wobble(isle.seed + 9, i) * 0.42);
      const x = isle.x + Math.sin(a) * rr, y = isle.y + Math.cos(a) * rr;
      const s = project(p, x, y, WORLD.terrainHeight(x, y) + 18);
      if (!s || s.scale < 0.03) continue;
      const w = Math.max(3, 46 * s.scale), hgt = Math.max(3, 34 * s.scale);
      ctx.fillStyle = i % 3 ? "#f2e3c8" : "#e8b48a";
      ctx.fillRect(s.sx - w / 2, s.sy - hgt, w, hgt);
      ctx.fillStyle = "#b5523c";                     // terracotta roofs
      ctx.beginPath();
      ctx.moveTo(s.sx - w * 0.62, s.sy - hgt);
      ctx.lineTo(s.sx, s.sy - hgt * 1.55);
      ctx.lineTo(s.sx + w * 0.62, s.sy - hgt);
      ctx.closePath(); ctx.fill();
      if (Math.sin(time * 2 + i * 2.4) > 0.2) {      // lit windows
        ctx.fillStyle = "#ffd977";
        ctx.fillRect(s.sx - w * 0.18, s.sy - hgt * 0.55, Math.max(1.5, w * 0.16), Math.max(1.5, hgt * 0.2));
      }
    }
  }

  function drawLighthouse(ctx, p, isle, time) {
    const x = isle.x + 420, y = isle.y - 300;
    const base = project(p, x, y, WORLD.terrainHeight(x, y));
    const top = project(p, x, y, WORLD.terrainHeight(x, y) + 95);
    if (!base || !top) return;
    const w = Math.max(4, 26 * base.scale);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#e8e2d4" : "#c94f3d";
      const y0 = base.sy + (top.sy - base.sy) * (i / 4);
      const y1 = base.sy + (top.sy - base.sy) * ((i + 1) / 4);
      ctx.fillRect(top.sx - w / 2, y1, w, y0 - y1);
    }
    const sweep = Math.sin(time * 0.7) * 0.9;
    const beam = ctx.createLinearGradient(top.sx, top.sy, top.sx + Math.sin(sweep) * 420, top.sy + 60);
    beam.addColorStop(0, "rgba(255,240,180,0.5)");
    beam.addColorStop(1, "rgba(255,240,180,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(top.sx, top.sy);
    ctx.lineTo(top.sx + Math.sin(sweep) * 430, top.sy + 26);
    ctx.lineTo(top.sx + Math.sin(sweep) * 430, top.sy + 96);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff2b8";
    ctx.beginPath(); ctx.arc(top.sx, top.sy, Math.max(2.5, w * 0.34), 0, 7); ctx.fill();
  }

  function drawPalms(ctx, p, isle) {
    for (let i = 0; i < 16; i++) {
      const a = WORLD.wobble(isle.seed + 21, i) * Math.PI * 2;
      const rr = isle.r * (0.55 + WORLD.wobble(isle.seed + 27, i) * 0.3);
      const x = isle.x + Math.sin(a) * rr, y = isle.y + Math.cos(a) * rr;
      const s = project(p, x, y, WORLD.terrainHeight(x, y) + 26);
      if (!s || s.scale < 0.04) continue;
      const hgt = Math.max(4, 30 * s.scale);
      ctx.strokeStyle = "#2e6b3e"; ctx.lineWidth = Math.max(1, 3 * s.scale);
      for (let f = -2; f <= 2; f++) {
        ctx.beginPath();
        ctx.moveTo(s.sx, s.sy);
        ctx.quadraticCurveTo(s.sx + f * hgt * 0.5, s.sy - hgt * 0.7,
          s.sx + f * hgt * 0.85, s.sy - hgt * 0.25);
        ctx.stroke();
      }
    }
  }

  function runwayCorners(rw) {
    const h = rw.hdg * Math.PI / 180;
    const dir = { x: Math.sin(h), y: Math.cos(h) };
    const side = { x: Math.cos(h), y: -Math.sin(h) };
    const half = rw.len / 2, width = 34;
    const corner = (along, cross) => ({
      x: rw.x + dir.x * along + side.x * cross,
      y: rw.y + dir.y * along + side.y * cross, alt: rw.alt,
    });
    return { dir, side, corner, half, width };
  }

  function drawRunways(ctx, p, time) {
    for (const rw of WORLD.runways) {
      if (distTo(p, rw.x, rw.y) > 20000) continue;
      const { corner, half, width } = runwayCorners(rw);
      const pts = [corner(-half, -width), corner(-half, width),
                   corner(half, width), corner(half, -width)]
        .map((c) => project(p, c.x, c.y, c.alt));
      if (pts.some((s) => !s)) continue;
      ctx.fillStyle = "#3c414d";
      ctx.beginPath();
      pts.forEach((s, i) => i ? ctx.lineTo(s.sx, s.sy) : ctx.moveTo(s.sx, s.sy));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,240,210,0.85)"; ctx.lineWidth = 2;
      ctx.stroke();
      // Centreline dashes and threshold piano keys.
      ctx.fillStyle = "#f5eedd";
      for (let a = -half + 70; a < half - 40; a += 130) {
        const c1 = corner(a, -3.4), c2 = corner(a + 62, 3.4);
        const s1 = project(p, c1.x, c1.y, c1.alt), s2 = project(p, c2.x, c2.y, c2.alt);
        if (s1 && s2) ctx.fillRect(Math.min(s1.sx, s2.sx), Math.min(s1.sy, s2.sy),
          Math.max(1.5, Math.abs(s2.sx - s1.sx)), Math.max(1.5, Math.abs(s2.sy - s1.sy)));
      }
      for (let k = -3; k <= 3; k++) {
        const c = corner(-half + 34, k * 8.4);
        const s = project(p, c.x, c.y, c.alt);
        if (s) ctx.fillRect(s.sx - Math.min(5, Math.max(1, 3 * s.scale)),
          s.sy - Math.min(13, Math.max(1, 9 * s.scale)),
          Math.min(10, Math.max(2, 5 * s.scale)),
          Math.min(24, Math.max(2, 16 * s.scale)));
      }
      // Edge lights, green threshold, red far end — lit, always.
      for (let a = -half; a <= half; a += 110) {
        for (const sideSign of [-1, 1]) {
          const c = corner(a, sideSign * (width + 5));
          const s = project(p, c.x, c.y, c.alt + 2);
          if (!s) continue;
          ctx.fillStyle = a <= -half + 1 ? "#54ff9a" : a >= half - 1 ? "#ff5a4a" : "#ffd977";
          ctx.beginPath(); ctx.arc(s.sx, s.sy, Math.min(6, Math.max(1.4, 3.4 * s.scale)), 0, 7); ctx.fill();
        }
      }
      drawPapi(ctx, p, rw, corner, half, width);
      const label = project(p, rw.x, rw.y, rw.alt + 30);
      if (label && distTo(p, rw.x, rw.y) < 8000) {
        ctx.fillStyle = "rgba(20,24,40,0.55)";
        const text = rw.name;
        ctx.font = "700 15px 'Trebuchet MS', sans-serif";
        const w = ctx.measureText(text).width + 18;
        roundRect(ctx, label.sx - w / 2, label.sy - 34, w, 24, 12); ctx.fill();
        ctx.fillStyle = "#ffe9c4"; ctx.textAlign = "center";
        ctx.fillText(text, label.sx, label.sy - 17);
      }
      void time;
    }
  }

  // Four PAPI lights beside the threshold: two white, two red = on glide.
  function drawPapi(ctx, p, rw, corner, half, width) {
    const frame = FLIGHT.runwayFrame(p, rw);
    const ideal = Math.max(0, (-frame.along - half) * 0.052);
    const err = frame.heightAbove - ideal;
    const whites = err > 26 ? 4 : err > 9 ? 3 : err > -9 ? 2 : err > -26 ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const c = corner(-half + 90, -(width + 26 + i * 13));
      const s = project(p, c.x, c.y, c.alt + 4);
      if (!s) continue;
      ctx.fillStyle = i < whites ? "#ffffff" : "#ff4030";
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.arc(s.sx, s.sy, Math.max(2, 4.6 * s.scale), 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawPads(ctx, p, time) {
    for (const pad of p.mission.pads) {
      const s = project(p, pad.x, pad.y, pad.alt + 4);
      if (!s) continue;
      const r = Math.max(6, 150 * s.scale);
      ctx.strokeStyle = pad.hit ? "#54ff9a" : "#ffb347";
      ctx.lineWidth = Math.max(2, 7 * s.scale);
      ctx.beginPath(); ctx.ellipse(s.sx, s.sy, r, r * 0.34, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(s.sx, s.sy, r * 0.45, r * 0.16, 0, 0, 7); ctx.stroke();
      // Beacon column so the pad reads from a long way out.
      const top = project(p, pad.x, pad.y, pad.alt + 320);
      if (top && !pad.hit) {
        const g = ctx.createLinearGradient(0, top.sy, 0, s.sy);
        g.addColorStop(0, "rgba(255,179,71,0)");
        g.addColorStop(1, "rgba(255,179,71,0.4)");
        ctx.fillStyle = g;
        ctx.fillRect(s.sx - Math.max(2, r * 0.1), top.sy, Math.max(4, r * 0.2), s.sy - top.sy);
      }
      ctx.fillStyle = "#fff2d8";
      ctx.font = "700 14px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
      ctx.fillText(pad.hit ? `${pad.name} ✓ +${pad.best}` : pad.name, s.sx, s.sy - r * 0.5 - 8);
      void time;
    }
  }

  function drawRings(ctx, p, time, ui) {
    const rings = p.mission.rings;
    const order = rings.map((r, i) => i)
      .sort((a, b) => distTo(p, rings[b].x, rings[b].y) - distTo(p, rings[a].x, rings[a].y));
    for (const i of order) {
      const ring = rings[i];
      if (ring.passed && distTo(p, ring.x, ring.y) > 2600) continue;
      const s = project(p, ring.x, ring.y, ring.alt);
      if (!s) continue;
      const isNext = i === p.ringIndex;
      const r = Math.max(7, ring.r * s.scale * (isNext ? 1 + Math.sin(time * 4) * 0.03 : 1));
      const col = ring.passed ? "#54ff9a" : isNext ? "#ffc44d" : "#6fe3e0";
      // Lanterns strung around the hoop.
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = isNext ? 26 : 12;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2.5, 9 * s.scale);
      ctx.globalAlpha = ring.passed ? 0.55 : 1;
      ctx.beginPath(); ctx.ellipse(s.sx, s.sy, r, r * 0.94, 0, 0, 7); ctx.stroke();
      ctx.lineWidth = Math.max(1.2, 3.4 * s.scale);
      ctx.strokeStyle = "rgba(255,250,235,0.95)";
      ctx.beginPath(); ctx.ellipse(s.sx, s.sy, r * 0.93, r * 0.87, 0, 0, 7); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + time * (isNext ? 0.7 : 0.12);
        ctx.fillStyle = k % 2 ? "#fff3d6" : col;
        ctx.beginPath();
        ctx.arc(s.sx + Math.cos(a) * r, s.sy + Math.sin(a) * r * 0.94,
          Math.max(1.6, 5.2 * s.scale), 0, 7);
        ctx.fill();
      }
      if (isNext && ui.mode !== "title") {
        const top = project(p, ring.x, ring.y, ring.alt + 420);
        if (top) {
          const g = ctx.createLinearGradient(0, top.sy, 0, s.sy);
          g.addColorStop(0, "rgba(255,196,77,0)");
          g.addColorStop(1, "rgba(255,196,77,0.34)");
          ctx.fillStyle = g;
          ctx.fillRect(s.sx - 5, top.sy, 10, s.sy - top.sy);
        }
        ctx.fillStyle = "#fff2d8";
        ctx.font = "800 17px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
        ctx.fillText(`RING ${i + 1} · ${Math.round(distTo(p, ring.x, ring.y))} m`,
          s.sx, s.sy - r - 16);
        // Chevron pointing into the hoop.
        const bob = Math.sin(time * 5) * 5;
        ctx.fillStyle = "#ffc44d";
        ctx.beginPath();
        ctx.moveTo(s.sx - 13, s.sy - r - 52 + bob);
        ctx.lineTo(s.sx + 13, s.sy - r - 52 + bob);
        ctx.lineTo(s.sx, s.sy - r - 34 + bob);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawParcels(ctx, p) {
    for (const parcel of p.parcels) {
      const s = project(p, parcel.x, parcel.y, parcel.alt);
      if (!s) continue;
      const w = Math.max(4, 15 * s.scale);
      ctx.fillStyle = "#ff8a4a";                    // parachute canopy
      ctx.beginPath(); ctx.ellipse(s.sx, s.sy - w * 1.15, w, w * 0.42, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s.sx - w, s.sy - w * 1.15); ctx.lineTo(s.sx, s.sy);
      ctx.moveTo(s.sx + w, s.sy - w * 1.15); ctx.lineTo(s.sx, s.sy);
      ctx.stroke();
      ctx.fillStyle = "#a9743f";
      ctx.fillRect(s.sx - w * 0.42, s.sy, w * 0.84, w * 0.7);
      if (parcel.result) {
        ctx.fillStyle = "#fff2d8";
        ctx.font = "800 16px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
        ctx.fillText(parcel.result, s.sx, s.sy - w * 1.9);
      }
    }
  }

  function drawClouds(ctx, p, dusk) {
    const sorted = [...WORLD.clouds].sort((a, b) => distTo(p, b.x, b.y) - distTo(p, a.x, a.y));
    for (const cloud of sorted) {
      const s = project(p, cloud.x, cloud.y, cloud.alt);
      if (!s || s.fwd > 22000 || s.fwd < 850) continue;
      const r = Math.min(185, cloud.r * s.scale);
      if (r < 8) continue;
      const warm = cloud.shade > 0.5;
      for (const [ox, oy, rr] of [[-0.55, 0.08, 0.62], [0, -0.12, 0.85], [0.55, 0.1, 0.6], [0.1, 0.22, 0.7]]) {
        const g = ctx.createRadialGradient(s.sx + ox * r, s.sy + oy * r * 0.4, 2,
          s.sx + ox * r, s.sy + oy * r * 0.4, rr * r);
        g.addColorStop(0, warm ? "rgba(255,224,196,0.52)" : "rgba(244,238,248,0.5)");
        g.addColorStop(1, "rgba(255,210,190,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(s.sx + ox * r, s.sy + oy * r * 0.4, rr * r, rr * r * 0.42, 0, 0, 7);
        ctx.fill();
      }
      void dusk;
    }
  }

  function drawBirds(ctx, p, time) {
    ctx.strokeStyle = "rgba(30,30,50,0.75)";
    ctx.lineWidth = 2;
    for (const bird of WORLD.birds) {
      const a = bird.phase + time * bird.speed * Math.PI * 2;
      const x = bird.cx + Math.sin(a) * bird.r;
      const y = bird.cy + Math.cos(a) * bird.r;
      const s = project(p, x, y, bird.alt + Math.sin(time * 2 + bird.phase) * 9);
      if (!s || s.scale < 0.02) continue;
      const w = Math.max(3, 15 * s.scale);
      const flap = Math.sin(time * 9 + bird.phase * 7) * w * 0.55;
      ctx.beginPath();
      ctx.moveTo(s.sx - w, s.sy - flap);
      ctx.quadraticCurveTo(s.sx - w * 0.3, s.sy + w * 0.24, s.sx, s.sy);
      ctx.quadraticCurveTo(s.sx + w * 0.3, s.sy + w * 0.24, s.sx + w, s.sy - flap);
      ctx.stroke();
    }
  }

  function drawContrails(ctx, ui) {
    for (const puff of ui.puffs) {
      ctx.globalAlpha = puff.life * 0.34;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(puff.x, puff.y, puff.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The Emberwing in chase view: cream and ember-orange, built, lit.
  function drawPlane(ctx, p, time, cam) {
    const bob = Math.sin(time * 2.1) * 3 + (p.stall ? Math.sin(time * 31) * 3 : 0);
    const shake = p.overspeed ? Math.sin(time * 47) * 2.4 : 0;
    ctx.save();
    if (cam === 1) {                        // low chase, over the right wing
      ctx.translate(CX + 120 + shake, 548 + bob - p.pitch * 40);
      ctx.scale(0.8, 0.8);
    } else {
      ctx.translate(CX + shake, 492 + bob - p.pitch * 46);
    }
    ctx.rotate(p.roll * 0.66);
    const gearDown = p.alt < 170 || p.speedKt < 98;

    // Tailplane and fin (nearest the camera).
    ctx.fillStyle = "#e2704e";
    wingShape(ctx, -118, 96, 118, 96, 30, 14);
    ctx.fillStyle = "#f6ead2";
    ctx.beginPath();
    ctx.moveTo(-7, 108); ctx.lineTo(0, 26); ctx.lineTo(9, 108);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c94f3d";
    ctx.beginPath();
    ctx.moveTo(-4, 78); ctx.lineTo(0, 34); ctx.lineTo(5, 78);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.font = "800 13px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("7", 0, 66);

    // Main wing with dihedral, stripes, aileron lines, nav lights.
    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(0, 0, side * 252, 0);
      grad.addColorStop(0, "#f8efdb");
      grad.addColorStop(0.72, "#f2ddba");
      grad.addColorStop(1, "#e8b48a");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * 26, -34);
      ctx.lineTo(side * 252, -58);
      ctx.quadraticCurveTo(side * 264, -44, side * 250, -22);
      ctx.lineTo(side * 30, 16);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(120,80,50,0.4)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = "#e2704e";                    // ember stripe
      ctx.beginPath();
      ctx.moveTo(side * 176, -50); ctx.lineTo(side * 206, -53);
      ctx.lineTo(side * 204, -16); ctx.lineTo(side * 174, -10);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#2e6f79";
      ctx.beginPath();
      ctx.moveTo(side * 214, -54); ctx.lineTo(side * 232, -56);
      ctx.lineTo(side * 230, -18); ctx.lineTo(side * 212, -15);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(120,80,50,0.45)";
      ctx.beginPath();
      ctx.moveTo(side * 120, -6); ctx.lineTo(side * 238, -26); ctx.stroke();
      // Roundel + registration on the wing.
      ctx.fillStyle = "#2e6f79";
      ctx.beginPath(); ctx.ellipse(side * 132, -26, 21, 12, side * -0.09, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffc44d";
      ctx.beginPath(); ctx.ellipse(side * 132, -26, 10, 5.6, side * -0.09, 0, 7); ctx.fill();
      // Nav light: red left, green right, strobing white tip.
      const blink = Math.sin(time * 5.4) > 0.72;
      ctx.fillStyle = side < 0 ? "#ff4030" : "#2eff7a";
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(side * 256, -42, 5, 0, 7); ctx.fill();
      if (blink) {
        ctx.fillStyle = "#ffffff"; ctx.shadowColor = "#ffffff";
        ctx.beginPath(); ctx.arc(side * 256, -42, 3.2, 0, 7); ctx.fill();
      }
      ctx.shadowBlur = 0;
      if (gearDown) {                               // fixed gear legs + spats
        ctx.strokeStyle = "#4a4038"; ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(side * 74, 4); ctx.lineTo(side * 88, 44); ctx.stroke();
        ctx.fillStyle = "#33302c";
        ctx.beginPath(); ctx.ellipse(side * 90, 52, 10, 14, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#e2704e";
        ctx.beginPath(); ctx.ellipse(side * 90, 46, 11, 8, 0, Math.PI, 0); ctx.fill();
      }
    }

    // Fuselage: tapered body, spine stripe, canopy glass with dawn on it.
    const body = ctx.createLinearGradient(-34, 0, 34, 0);
    body.addColorStop(0, "#e3c9a4");
    body.addColorStop(0.5, "#fbf3df");
    body.addColorStop(1, "#dfc096");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -148);
    ctx.quadraticCurveTo(30, -118, 32, -40);
    ctx.quadraticCurveTo(30, 44, 13, 104);
    ctx.lineTo(-13, 104);
    ctx.quadraticCurveTo(-30, 44, -32, -40);
    ctx.quadraticCurveTo(-30, -118, 0, -148);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(120,80,50,0.35)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#e2704e";
    ctx.beginPath();
    ctx.moveTo(-4.5, 100); ctx.lineTo(0, -60); ctx.lineTo(4.5, 100);
    ctx.closePath(); ctx.fill();
    const glass = ctx.createLinearGradient(-18, -92, 18, -30);
    glass.addColorStop(0, "#bfe6ef");
    glass.addColorStop(0.45, "#3d7f96");
    glass.addColorStop(1, "#1d4258");
    ctx.fillStyle = glass;
    ctx.beginPath(); ctx.ellipse(0, -62, 19, 40, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "#8a6a48"; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = "rgba(255,240,210,0.75)";       // dawn glint
    ctx.beginPath(); ctx.ellipse(-7, -80, 6, 17, 0.35, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(20,40,60,0.55)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-18, -58); ctx.lineTo(18, -58); ctx.stroke();
    // Exhaust stubs and the mail satchel bulge.
    ctx.fillStyle = "#5a4a3c";
    ctx.fillRect(-34, -96, 7, 20); ctx.fillRect(27, -96, 7, 20);
    ctx.fillStyle = "#a9743f";
    roundRect(ctx, -17, 34, 34, 30, 8); ctx.fill();
    ctx.fillStyle = "#ffc44d";
    ctx.font = "800 12px 'Trebuchet MS', sans-serif";
    ctx.fillText("POST", 0, 53);

    // Propeller: blurred disc, two blades, spinner.
    const propA = time * (14 + p.throttle * 46);
    ctx.fillStyle = "rgba(240,235,225,0.16)";
    ctx.beginPath(); ctx.ellipse(0, -142, 104, 21, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(240,235,225,0.3)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -142, 104, 21, 0, 0, 7); ctx.stroke();
    ctx.save();
    ctx.translate(0, -142);
    ctx.scale(1, 0.2);
    ctx.rotate(propA);
    ctx.fillStyle = "rgba(52,42,36,0.88)";
    for (const a of [0, Math.PI]) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.lineTo(4, -102); ctx.lineTo(-4, -102);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffc44d";
      ctx.fillRect(-4, -102, 8, 13);
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = "#c94f3d";
    ctx.beginPath(); ctx.ellipse(0, -142, 11, 8, 0, 0, 7); ctx.fill();
    ctx.restore();
  }

  function wingShape(ctx, x1, y1, x2, y2, chord, taper) {
    ctx.beginPath();
    ctx.moveTo(x1, y1 - taper);
    ctx.lineTo(x2, y2 - taper);
    ctx.lineTo(x2 - Math.sign(x2) * 8, y2 + chord - taper);
    ctx.lineTo(x1 + Math.sign(x1) * 8, y1 + chord - taper);
    ctx.closePath(); ctx.fill();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function chip(ctx, x, y, label, value, accent) {
    ctx.fillStyle = "rgba(16,20,38,0.66)";
    roundRect(ctx, x, y, 132, 52, 10); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,120,0.35)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#ffc98a";
    ctx.font = "700 11px 'Trebuchet MS', sans-serif"; ctx.textAlign = "left";
    ctx.fillText(label, x + 12, y + 18);
    ctx.fillStyle = accent || "#fff6e6";
    ctx.font = "800 24px 'Trebuchet MS', sans-serif";
    ctx.fillText(value, x + 12, y + 44);
  }

  function drawHud(ctx, p, ui, time) {
    const altFt = Math.round(p.alt * 3.28084);
    const hdg = Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360);
    chip(ctx, 18, 16, "ALTITUDE", `${altFt.toLocaleString()} ft`);
    chip(ctx, 18, 76, "AIRSPEED", `${Math.round(p.speedKt)} kt`,
      p.stall ? "#ff7a5c" : p.overspeed ? "#ffb347" : null);
    chip(ctx, 18, 136, "HEADING", `${String(hdg).padStart(3, "0")}°`);
    chip(ctx, 18, 196, "VERT SPEED",
      `${p.climbFpm >= 0 ? "+" : ""}${Math.round(p.climbFpm / 10) * 10} fpm`);

    // Objective banner with a bearing arrow that points the way.
    const obj = FLIGHT.objective(p);
    const d = distTo(p, obj.x, obj.y);
    const bearing = Math.atan2(obj.x - p.x, obj.y - p.y);
    const rel = FLIGHT.wrapAngle(bearing - p.heading);
    ctx.fillStyle = "rgba(16,20,38,0.72)";
    roundRect(ctx, CX - 238, 16, 476, 56, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,77,0.55)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save();
    ctx.translate(CX - 196, 44);
    ctx.rotate(rel);
    ctx.fillStyle = "#ffc44d";
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(10, 9); ctx.lineTo(0, 3); ctx.lineTo(-10, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#fff2d8"; ctx.textAlign = "left";
    ctx.font = "800 21px 'Trebuchet MS', sans-serif";
    ctx.fillText(obj.label, CX - 172, 42);
    ctx.fillStyle = "#ffc98a";
    ctx.font = "700 15px 'Trebuchet MS', sans-serif";
    const altNote = obj.kind === "runway" ? "final approach: 78 kt, sink < 350 fpm"
      : `target alt ${Math.round(obj.alt * 3.28)} ft · you ${altFt.toLocaleString()} ft`;
    ctx.fillText(`${Math.round(d)} m · ${altNote}`, CX - 172, 63);

    // Score, clock, sortie name.
    ctx.fillStyle = "rgba(16,20,38,0.66)";
    roundRect(ctx, W - 258, 16, 240, 52, 10); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,120,0.35)"; ctx.stroke();
    ctx.fillStyle = "#fff6e6"; ctx.textAlign = "right";
    ctx.font = "800 24px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${p.score} pts`, W - 32, 44);
    ctx.fillStyle = "#ffc98a";
    ctx.font = "700 12.5px 'Trebuchet MS', sans-serif";
    const mm = Math.floor(p.time / 60), ss = Math.floor(p.time % 60);
    ctx.fillText(`${p.mission.title} · ${mm}:${String(ss).padStart(2, "0")}`, W - 32, 62);

    drawMinimap(ctx, p, obj);

    if (p.warning && Math.sin(time * 7) > -0.35) {
      ctx.fillStyle = p.stall || p.fuel <= 0 ? "rgba(160,30,20,0.85)" : "rgba(150,90,10,0.85)";
      roundRect(ctx, CX - 210, 86, 420, 40, 10); ctx.fill();
      ctx.fillStyle = "#fff6e6"; ctx.textAlign = "center";
      ctx.font = "800 19px 'Trebuchet MS', sans-serif";
      ctx.fillText(`! ${p.warning}`, CX, 112);
    }
    if (ui.toast && time < ui.toastUntil) {
      ctx.fillStyle = "rgba(16,20,38,0.78)";
      roundRect(ctx, CX - 320, 132, 640, 38, 10); ctx.fill();
      ctx.fillStyle = "#ffe9c4"; ctx.textAlign = "center";
      ctx.font = "700 17px 'Trebuchet MS', sans-serif";
      ctx.fillText(ui.toast, CX, 157);
    }
    ctx.fillStyle = "rgba(255,244,220,0.85)";
    ctx.font = "600 13.5px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("←→ / A D bank · ↑↓ pitch · Shift/Ctrl throttle · Space parcel · C camera · P pause · H help · M mute",
      CX, 668);
  }

  function drawMinimap(ctx, p, obj) {
    const mx = W - 118, my = 176, mr = 92;
    ctx.save();
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.clip();
    ctx.fillStyle = "rgba(18,52,66,0.88)";
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    const toMap = (x, y) => ({
      sx: mx + (x - p.x) * 0.0085,
      sy: my - (y - p.y) * 0.0085,
    });
    for (const isle of WORLD.islands) {
      const s = toMap(isle.x, isle.y);
      ctx.fillStyle = isle.kind === "volcano" ? "#9a7a5e" : "#5da463";
      ctx.beginPath(); ctx.arc(s.sx, s.sy, Math.max(3, isle.r * 0.0085), 0, 7); ctx.fill();
    }
    for (const rw of WORLD.runways) {
      const s = toMap(rw.x, rw.y);
      ctx.fillStyle = "#f5eedd";
      ctx.fillRect(s.sx - 2, s.sy - 7, 4, 14);
    }
    p.mission.rings.forEach((ring, i) => {
      const s = toMap(ring.x, ring.y);
      ctx.strokeStyle = ring.passed ? "#54ff9a" : i === p.ringIndex ? "#ffc44d" : "#6fe3e0";
      ctx.lineWidth = i === p.ringIndex ? 3 : 2;
      ctx.beginPath(); ctx.arc(s.sx, s.sy, i === p.ringIndex ? 7 : 5, 0, 7); ctx.stroke();
    });
    for (const pad of p.mission.pads) {
      const s = toMap(pad.x, pad.y);
      ctx.fillStyle = pad.hit ? "#54ff9a" : "#ffb347";
      ctx.beginPath(); ctx.arc(s.sx, s.sy, 5, 0, 7); ctx.fill();
    }
    const os = toMap(obj.x, obj.y);
    ctx.strokeStyle = "rgba(255,196,77,0.8)"; ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(os.sx, os.sy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,201,138,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.stroke();
    ctx.fillStyle = "#ffe9c4";
    ctx.font = "800 14px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("N", mx, my - mr + 18);
    // Own ship, pointing along heading.
    ctx.save();
    ctx.translate(mx, my); ctx.rotate(p.heading);
    ctx.fillStyle = "#ffc44d";
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Lit instrument panel: five round gauges and the fuel/hull bars.
  function drawPanel(ctx, p, time) {
    const top = 682;
    const g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, "#232a44");
    g.addColorStop(1, "#12172a");
    ctx.fillStyle = g;
    roundRect(ctx, 150, top, W - 300, H - top + 16, 22); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,120,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#ffc98a";
    ctx.font = "800 12px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("EMBERWING · EMB-7", CX, top + 20);

    gauge(ctx, 372, 746, 38, "KT", p.speedKt / 220,
      `${Math.round(p.speedKt)}`, p.stall ? "#ff7a5c" : "#ffd977");
    gauge(ctx, 486, 746, 38, "ALT FT", (p.alt * 3.28 % 1000) / 1000,
      `${Math.round(p.alt * 3.28).toLocaleString()}`, "#ffd977");
    horizonBall(ctx, CX, 746, 40, p);
    const hdgDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    gauge(ctx, 794, 746, 38, "HDG", hdgDeg / 360,
      `${String(Math.round(hdgDeg)).padStart(3, "0")}°`, "#ffd977");
    gauge(ctx, 908, 746, 38, "THR", p.throttle,
      `${Math.round(p.throttle * 100)}%`, "#ffb347");

    barMeter(ctx, 178, 720, "FUEL", p.fuel / 100, p.fuel < 14 ? "#ff7a5c" : "#ffc44d",
      `${Math.round(p.fuel)}%`);
    barMeter(ctx, 178, 762, "HULL", p.hull / 100, p.hull < 40 ? "#ff7a5c" : "#54d9a0",
      `${Math.round(p.hull)}%`);
    barMeter(ctx, 968, 720, "PARCELS", p.mission.pads.length
      ? p.parcelsLeft / (p.mission.pads.length + 2) : 0, "#6fe3e0",
      p.mission.pads.length ? `${p.parcelsLeft}` : "—");
    barMeter(ctx, 968, 762, "RINGS", p.mission.rings.length
      ? p.ringIndex / p.mission.rings.length : 0, "#ffc44d",
      `${p.ringIndex}/${p.mission.rings.length}`);
    void time;
  }

  function gauge(ctx, x, y, r, label, frac, value, needleCol) {
    ctx.fillStyle = "#0d1122";
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,201,138,0.75)"; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = i % 5 === 0 ? "#ffe9c4" : "rgba(255,233,196,0.5)";
      ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
      ctx.lineTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3));
      ctx.stroke();
    }
    const a = Math.PI * 0.75 + FLIGHT.clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = needleCol; ctx.lineWidth = 3.4;
    ctx.shadowColor = needleCol; ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(a) * 8, y - Math.sin(a) * 8);
    ctx.lineTo(x + Math.cos(a) * (r - 11), y + Math.sin(a) * (r - 11));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f5eedd";
    ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffc98a";
    ctx.font = "800 10.5px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, x, y - r + 17);
    ctx.fillStyle = "#fff6e6";
    ctx.font = "800 14px 'Trebuchet MS', sans-serif";
    ctx.fillText(value, x, y + r - 9);
  }

  function horizonBall(ctx, x, y, r, p) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(-p.roll);
    const pitchPx = p.pitch * 90;
    ctx.fillStyle = "#7db8d9";
    ctx.fillRect(-r - 8, -r - 8, (r + 8) * 2, r + 8 + pitchPx);
    ctx.fillStyle = "#a9743f";
    ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,201,138,0.75)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = "#ffc44d"; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x - 24, y); ctx.lineTo(x - 8, y); ctx.lineTo(x, y + 6);
    ctx.lineTo(x + 8, y); ctx.lineTo(x + 24, y);
    ctx.stroke();
    ctx.fillStyle = "#ffc98a";
    ctx.font = "800 10.5px 'Trebuchet MS', sans-serif"; ctx.textAlign = "center";
    ctx.fillText("HORIZON", x, y + r - 13);
  }

  function barMeter(ctx, x, y, label, frac, col, value) {
    ctx.fillStyle = "#ffc98a";
    ctx.font = "800 11px 'Trebuchet MS', sans-serif"; ctx.textAlign = "left";
    ctx.fillText(label, x, y - 8);
    ctx.fillStyle = "#fff6e6";
    ctx.font = "800 13px 'Trebuchet MS', sans-serif"; ctx.textAlign = "right";
    ctx.fillText(value, x + 132, y - 8);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    roundRect(ctx, x, y, 132, 12, 6); ctx.fill();
    ctx.fillStyle = col;
    if (frac > 0.01) { roundRect(ctx, x, y, Math.max(9, 132 * FLIGHT.clamp(frac, 0, 1)), 12, 6); ctx.fill(); }
  }

  function drawTitle(ctx, ui, time) {
    ctx.fillStyle = "rgba(12,16,34,0.42)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffc44d";
    ctx.font = "800 19px 'Trebuchet MS', sans-serif";
    ctx.fillText("—  THE DAWN MAIL RUNS ON WINGS  —", 64, 92);
    ctx.fillStyle = "#fff6e6";
    ctx.font = "900 84px 'Trebuchet MS', sans-serif";
    ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 18;
    ctx.fillText("EMBERWING", 60, 172);
    ctx.fillText("COURIER", 60, 252);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffe9c4";
    ctx.font = "600 21px 'Trebuchet MS', sans-serif";
    ctx.fillText("Thread lantern rings, drop parcels on island pads,", 64, 296);
    ctx.fillText("mind your fuel, and grease the landing before dark.", 64, 326);

    WORLD.missions.forEach((m, i) => {
      const y = 362 + i * 104;
      const hover = ui.hoverMission === i;
      ctx.fillStyle = hover ? "rgba(255,170,80,0.92)" : "rgba(18,24,46,0.78)";
      roundRect(ctx, 52, y, 528, 96, 16); ctx.fill();
      ctx.strokeStyle = "rgba(255,196,120,0.65)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = hover ? "#2a1c10" : "#fff2d8";
      ctx.font = "800 25px 'Trebuchet MS', sans-serif";
      ctx.fillText(`${i + 1}   ${m.title}`, 80, y + 38);
      ctx.font = "600 16.5px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = hover ? "#4a2c14" : "#ffc98a";
      wrapText(ctx, m.brief, 80, y + 64, 478, 21);
      ui.missionRects[i] = { x: 52, y, w: 528, h: 96 };
    });

    ctx.fillStyle = "rgba(18,24,46,0.78)";
    roundRect(ctx, 52, 682, 528, 92, 16); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,120,0.4)"; ctx.stroke();
    ctx.fillStyle = "#ffe9c4";
    ctx.font = "700 16px 'Trebuchet MS', sans-serif";
    ctx.fillText("Bank ←→ / A D · Pitch ↑↓ · Throttle Shift / Ctrl", 76, 714);
    ctx.fillText("Drag mouse to steer · Space parcel · P pause · M mute", 76, 742);
    ctx.fillStyle = "#ffc44d";
    ctx.font = "800 17px 'Trebuchet MS', sans-serif";
    ctx.fillText("Press 1, 2 or 3 — or click a sortie — to take off", 76, 768);
    void time;
  }

  function drawDebrief(ctx, p, ui) {
    ctx.fillStyle = "rgba(10,13,28,0.55)";
    ctx.fillRect(0, 0, W, H);
    const x = CX - 330, y = 82, w = 660, h = 606;
    ctx.fillStyle = "rgba(20,26,48,0.94)";
    roundRect(ctx, x, y, w, h, 22); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,120,0.7)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffc44d";
    ctx.font = "800 17px 'Trebuchet MS', sans-serif";
    ctx.fillText(p.mission.title.toUpperCase() + " · DEBRIEF", CX, y + 44);
    ctx.fillStyle = "#fff6e6";
    ctx.font = "900 46px 'Trebuchet MS', sans-serif";
    ctx.fillText(p.verdict, CX, y + 98);
    ctx.fillStyle = "#ffe9c4";
    ctx.font = "600 18px 'Trebuchet MS', sans-serif";
    wrapText(ctx, p.detail, CX - 290, y + 134, 580, 25, true);

    const bonus = p.state === "landed"
      ? Math.max(0, Math.round((p.mission.par - p.time) * 0.4)) + Math.round(p.fuel * 1.2) : 0;
    const rows = [
      ["Lantern rings", p.ringScore],
      ["Parcel drops", p.parcelScore],
      ["Landing", p.landingScore],
      ["Time + fuel bonus", bonus],
    ];
    let ry = y + 222;
    ctx.font = "700 20px 'Trebuchet MS', sans-serif";
    for (const [label, pts] of rows) {
      ctx.fillStyle = "#ffc98a"; ctx.textAlign = "left";
      ctx.fillText(label, x + 70, ry);
      ctx.fillStyle = "#fff6e6"; ctx.textAlign = "right";
      ctx.fillText(`${pts}`, x + w - 70, ry);
      ctx.strokeStyle = "rgba(255,201,138,0.25)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 70, ry + 10); ctx.lineTo(x + w - 70, ry + 10); ctx.stroke();
      ry += 38;
    }
    const total = p.score + bonus;
    ctx.fillStyle = "#ffc44d"; ctx.textAlign = "left";
    ctx.font = "900 30px 'Trebuchet MS', sans-serif";
    ctx.fillText("TOTAL", x + 70, ry + 14);
    ctx.textAlign = "right";
    ctx.fillText(`${total} pts`, x + w - 70, ry + 14);
    const stars = p.state !== "landed" ? 0 : total > 1050 ? 3 : total > 720 ? 2 : total > 380 ? 1 : 0;
    ctx.textAlign = "center";
    ctx.font = "900 40px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffc44d";
    ctx.fillText("★★★".slice(0, stars) + "☆☆☆".slice(0, 3 - stars), CX, ry + 62);
    ctx.fillStyle = "#ffe9c4";
    ctx.font = "600 15.5px 'Trebuchet MS', sans-serif";
    p.log.slice(-3).forEach((line, i) => ctx.fillText(line, CX, ry + 96 + i * 23));
    ctx.fillStyle = "#ffc44d";
    ctx.font = "800 18px 'Trebuchet MS', sans-serif";
    ctx.fillText("R fly it again · 1/2/3 another sortie · Esc title", CX, y + h - 30);
    ui.debriefTotal = total;
  }

  function drawOverlay(ctx, title, lines) {
    ctx.fillStyle = "rgba(10,13,28,0.55)";
    ctx.fillRect(0, 0, W, H);
    const w = 640, h = 120 + lines.length * 34;
    const x = CX - w / 2, y = 400 - h / 2;
    ctx.fillStyle = "rgba(20,26,48,0.95)";
    roundRect(ctx, x, y, w, h, 20); ctx.fill();
    ctx.strokeStyle = "rgba(255,196,120,0.7)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#fff6e6"; ctx.textAlign = "center";
    ctx.font = "900 38px 'Trebuchet MS', sans-serif";
    ctx.fillText(title, CX, y + 58);
    ctx.fillStyle = "#ffe9c4";
    ctx.font = "600 18.5px 'Trebuchet MS', sans-serif";
    lines.forEach((line, i) => ctx.fillText(line, CX, y + 104 + i * 34));
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, centre) {
    const words = text.split(" ");
    let line = "", yy = y;
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, centre ? CX : x, yy);
        line = word; yy += lineHeight;
      } else line = test;
    }
    if (line) ctx.fillText(line, centre ? CX : x, yy);
    return yy;
  }

  return { drawScene, drawTitle, drawDebrief, drawOverlay, project };
})();
