// flight.js — the Emberwing's flight model: throttle, banked turns,
// stall, fuel, hull and the landing verdict. Pure state in, state out;
// render.js only ever reads what is computed here.
"use strict";

const FLIGHT = (() => {
  const KT = 0.514444;              // knots to metres per second
  const STALL_KT = 62;              // below this the wing lets go
  const VNE_KT = 188;               // never-exceed: shake, then damage

  function newSortie(mission) {
    return {
      mission,
      x: 0, y: -1500, alt: 300,          // airborne south of Ember Cay
      heading: 0,                          // radians, 0 = north, clockwise
      speedKt: 108, throttle: 0.62,
      pitch: 0, roll: 0, climbFpm: 0,
      fuel: mission.fuel, hull: 100,
      ringIndex: 0, parcelsLeft: mission.pads.length + 2,
      score: 0, ringScore: 0, parcelScore: 0, landingScore: 0,
      time: 0, state: "flying", verdict: "", detail: "",
      stall: false, overspeed: false, warning: "",
      parcels: [],                        // falling parcels {x,y,alt,vx,vy}
      log: [],                            // debrief lines, newest last
    };
  }

  // One physics step. input: {pitch:-1..1, roll:-1..1, throttleDelta, drop}
  function stepPlane(p, input, dt) {
    if (p.state !== "flying") return;
    p.time += dt;
    const m = p.mission;

    // Throttle lever moves at a human pace; engine spools behind it.
    p.throttle = clamp(p.throttle + input.throttleDelta * dt, 0, 1);

    // Banked turn: roll builds with input, eases back to level, and the
    // turn rate follows tan(bank) over speed like a real aeroplane.
    const targetRoll = input.roll * 0.92;
    p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.4);
    const speedMs = Math.max(18, p.speedKt * KT);
    p.heading += (Math.tan(p.roll) * 9.81 / speedMs) * dt * 0.82;

    // Pitch: stick sets a climb attitude; gravity trades speed for height.
    const targetPitch = input.pitch * 0.34;
    p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.8);
    const thrustKt = p.throttle * 196;
    const dragKt = 34 + Math.abs(p.roll) * 26 + Math.max(0, p.pitch) * 88;
    p.speedKt += ((thrustKt - dragKt - p.speedKt) * 0.16
      - Math.sin(p.pitch) * 26) * dt;
    p.speedKt = clamp(p.speedKt, 28, 232);

    p.stall = p.speedKt < STALL_KT;
    p.overspeed = p.speedKt > VNE_KT;
    let climbMs = Math.sin(p.pitch) * speedMs * 0.62
      + (p.throttle - 0.42) * 7.5 - Math.abs(p.roll) * 3.2;
    if (p.stall) climbMs = Math.min(climbMs, -7.5);   // nose drops, sink bites
    if (p.fuel <= 0) climbMs = Math.min(climbMs, -4.5);
    p.climbFpm = climbMs * 196.85;
    p.alt += climbMs * dt;

    // Wind pushes the ground track; gusts roll the wings in the storm.
    const gust = Math.sin(p.time * 0.9) * Math.sin(p.time * 0.37 + 2) * m.gust;
    p.roll += gust * dt * 0.05;
    const windMs = m.wind + gust;
    p.x += (Math.sin(p.heading) * speedMs + windMs * 0.7) * dt;
    p.y += (Math.cos(p.heading) * speedMs - windMs * 0.25) * dt;

    // Fuel burn follows the throttle; empty tanks are a decision, not a timer.
    p.fuel = Math.max(0, p.fuel - dt * (0.22 + p.throttle * p.throttle * 1.15));
    if (p.overspeed) p.hull = Math.max(0, p.hull - dt * 2.4);

    p.warning = p.stall ? "STALL — nose down, add power"
      : p.overspeed ? "OVERSPEED — ease the throttle"
      : p.fuel <= 0 ? "TANKS DRY — glide to a strip"
      : p.fuel < 14 ? "FUEL LOW" : "";

    stepParcels(p, dt);
    checkRings(p);
    checkGround(p);
  }

  function stepParcels(p, dt) {
    for (const parcel of p.parcels) {
      if (parcel.landed) continue;
      parcel.alt -= 26 * dt;                       // parachute sink
      parcel.x += parcel.vx * dt + p.mission.wind * 0.55 * dt;
      parcel.y += parcel.vy * dt;
      parcel.vx *= (1 - dt * 0.5); parcel.vy *= (1 - dt * 0.5);
      const ground = Math.max(0, WORLD.terrainHeight(parcel.x, parcel.y));
      if (parcel.alt <= ground + 2) {
        parcel.alt = ground + 2; parcel.landed = true;
        scoreParcel(p, parcel);
      }
    }
  }

  function dropParcel(p) {
    if (p.parcelsLeft <= 0 || p.state !== "flying") return false;
    p.parcelsLeft--;
    const speedMs = p.speedKt * KT;
    p.parcels.push({ x: p.x, y: p.y, alt: p.alt - 4,
      vx: Math.sin(p.heading) * speedMs * 0.55,
      vy: Math.cos(p.heading) * speedMs * 0.55, landed: false });
    return true;
  }

  function scoreParcel(p, parcel) {
    let best = null, bestDist = 1e9;
    for (const pad of p.mission.pads) {
      const d = Math.hypot(parcel.x - pad.x, parcel.y - pad.y);
      if (d < bestDist) { bestDist = d; best = pad; }
    }
    if (best && !best.hit && bestDist < 420) {
      const pts = Math.round(220 - bestDist * 0.42);
      best.hit = true; best.best = pts;
      p.parcelScore += pts; p.score += pts;
      p.log.push(`Parcel on ${best.name}: ${Math.round(bestDist)} m from the pad centre, +${pts}.`);
      parcel.result = `+${pts}`;
    } else {
      p.log.push(`Parcel splashed ${Math.round(bestDist)} m from the nearest pad.`);
      parcel.result = "miss";
    }
  }

  // A ring counts when the plane crosses its plane inside the hoop;
  // threading the middle pays a centre bonus the debrief can show.
  function checkRings(p) {
    const ring = p.mission.rings[p.ringIndex];
    if (!ring) return;
    const d = Math.hypot(p.x - ring.x, p.y - ring.y);
    const dz = p.alt - ring.alt;
    if (d < 150 && Math.abs(dz) < ring.r) {
      const off = Math.hypot(d * 0.55, dz);
      if (off < ring.r) {
        ring.passed = true;
        ring.centre = Math.max(0, Math.round(60 - off * 0.6));
        const pts = 100 + ring.centre;
        p.ringScore += pts; p.score += pts;
        p.log.push(`Ring ${p.ringIndex + 1} threaded${ring.centre > 34 ? " dead centre" : ""}, +${pts}.`);
        p.ringIndex++;
        p.justRing = p.time;
      }
    }
  }

  function runwayById(id) { return WORLD.runways.find((r) => r.id === id); }

  // Where the plane sits against a runway: along-track, cross-track, angle.
  function runwayFrame(p, rw) {
    const h = rw.hdg * Math.PI / 180;
    const dx = p.x - rw.x, dy = p.y - rw.y;
    return {
      along: dx * Math.sin(h) + dy * Math.cos(h),
      cross: dx * Math.cos(h) - dy * Math.sin(h),
      angleOff: Math.abs(wrapAngle(p.heading - h)),
      heightAbove: p.alt - rw.alt,
    };
  }

  function checkGround(p) {
    const rw = runwayById(p.mission.landAt);
    const f = runwayFrame(p, rw);
    const overStrip = Math.abs(f.along) < rw.len / 2 && Math.abs(f.cross) < 46;
    if (overStrip && f.heightAbove <= 3) { landPlane(p, rw, f); return; }

    const ground = WORLD.terrainHeight(p.x, p.y);
    if (p.alt <= Math.max(2, ground + 2)) {
      const gentle = p.climbFpm > -420 && p.speedKt < 96 && Math.abs(p.roll) < 0.3;
      if (ground <= 3 && gentle) {
        p.state = "ditched";
        p.verdict = "Ditched in the shallows";
        p.detail = "The Emberwing floats, the mail is wet, and the harbour launch is already coming. Hull "
          + Math.round(p.hull) + "%, fuel " + Math.round(p.fuel) + "%.";
        p.hull = Math.max(8, p.hull - 34);
      } else {
        p.state = "crashed";
        p.verdict = ground > 3 ? "Into the hillside" : "Hard arrival";
        p.detail = `Touched at ${Math.round(p.speedKt)} kt sinking ${Math.round(-p.climbFpm)} fpm. `
          + "Slow to 78 kt, wings level, sink under 350 fpm, and the strip will take you.";
        p.hull = 0;
      }
      p.alt = Math.max(2, ground + 2);
    }
    if (p.hull <= 0 && p.state === "flying") {
      p.state = "crashed"; p.verdict = "Airframe gave up";
      p.detail = "Overspeed shook something loose that mattered. Keep her under 188 kt.";
    }
  }

  function landPlane(p, rw, f) {
    const sink = -p.climbFpm;
    const objectivesDone = p.ringIndex >= p.mission.rings.length
      && p.mission.pads.every((pad) => pad.hit);
    let pts = 300
      - Math.max(0, sink - 180) * 0.55
      - Math.abs(f.cross) * 2.6
      - Math.max(0, p.speedKt - 86) * 3.4
      - f.angleOff * 160;
    pts = Math.max(0, Math.round(pts));
    if (sink > 950 || p.speedKt > 138) {
      p.state = "crashed"; p.verdict = "Bounced off the strip";
      p.detail = `Down at ${Math.round(p.speedKt)} kt and ${Math.round(sink)} fpm — the gear folded. `
        + "Aim for 78 kt and a sink under 350 fpm.";
      p.hull = 0; return;
    }
    p.landingScore = pts; p.score += pts;
    p.state = "landed";
    p.verdict = !objectivesDone ? "Down safe, mail incomplete"
      : pts > 240 ? "Greased it on" : pts > 150 ? "A tidy arrival" : "Down, with remarks";
    p.detail = `${rw.name}: ${Math.round(p.speedKt)} kt, sink ${Math.round(sink)} fpm, `
      + `${Math.abs(Math.round(f.cross))} m ${f.cross >= 0 ? "right" : "left"} of centreline. `
      + `Fuel ${Math.round(p.fuel)}%, hull ${Math.round(p.hull)}%.`;
    p.log.push(`Landed ${rw.name}, +${pts}.`);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Bearing/distance to the current objective, for banner and minimap.
  function objective(p) {
    const ring = p.mission.rings[p.ringIndex];
    if (ring) return { kind: "ring", x: ring.x, y: ring.y, alt: ring.alt,
      label: `RING ${p.ringIndex + 1} OF ${p.mission.rings.length}` };
    const pad = p.mission.pads.find((q) => !q.hit);
    if (pad) return { kind: "pad", x: pad.x, y: pad.y, alt: pad.alt,
      label: `PARCEL PAD · ${pad.name.toUpperCase()}` };
    const rw = runwayById(p.mission.landAt);
    return { kind: "runway", x: rw.x, y: rw.y, alt: rw.alt,
      label: `LAND · ${rw.name.toUpperCase()}` };
  }

  return { newSortie, stepPlane, dropParcel, objective, runwayFrame, runwayById,
    wrapAngle, clamp, STALL_KT, VNE_KT };
})();
