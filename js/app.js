/* =====================================================================
   Orbital Mechanics Playground  —  app.js
   Real two-body physics (Earth-centered), rendered in 2D canvas.
   By Hunter Billie.
   ===================================================================== */

"use strict";

// ---------- Constants (real values) ----------
const MU = 398600.4418;     // Earth's gravitational parameter, km^3/s^2
const R_EARTH = 6371;       // Earth mean radius, km
const TWO_PI = Math.PI * 2;

// ---------- Canvas setup ----------
const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
let cssW = 0, cssH = 0, dpr = 1;

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  cssW = rect.width;
  cssH = rect.height;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buildStars();
}
window.addEventListener("resize", resize);

// ---------- Background starfield ----------
let stars = [];
function buildStars() {
  stars = [];
  const n = Math.floor((cssW * cssH) / 6500);
  for (let i = 0; i < n; i++) {
    stars.push({
      x: Math.random() * cssW,
      y: Math.random() * cssH,
      r: Math.random() * 1.2 + 0.2,
      a: Math.random() * 0.5 + 0.2,
      tw: Math.random() * TWO_PI,
    });
  }
}
function drawStars(t) {
  for (const s of stars) {
    const a = s.a * (0.6 + 0.4 * Math.sin(t * 0.001 + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = "#cdd6e6";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TWO_PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- Physics helpers ----------
// Solve Kepler's equation M = E - e*sin(E) for E (eccentric anomaly).
function solveKepler(M, e) {
  M = ((M % TWO_PI) + TWO_PI) % TWO_PI;
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 60; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

// period (s) from semi-major axis (km)
const period = (a) => TWO_PI * Math.sqrt((a * a * a) / MU);
// vis-viva speed (km/s) at distance r for semi-major axis a
const visViva = (r, a) => Math.sqrt(MU * (2 / r - 1 / a));
// circular orbital speed (km/s)
const vCirc = (r) => Math.sqrt(MU / r);

function fmtTime(sec) {
  if (sec < 90) return sec.toFixed(0) + " s";
  if (sec < 3600) return (sec / 60).toFixed(1) + " min";
  if (sec < 86400) return (sec / 3600).toFixed(2) + " hr";
  return (sec / 86400).toFixed(2) + " days";
}
const fmtKm = (km) =>
  km >= 10000 ? Math.round(km).toLocaleString() + " km" : km.toFixed(0) + " km";

// ---------- Drawing the Earth ----------
function drawEarth(cx, cy, rPx) {
  // glow
  const glow = ctx.createRadialGradient(cx, cy, rPx * 0.7, cx, cy, rPx * 1.8);
  glow.addColorStop(0, "rgba(79,182,232,0.22)");
  glow.addColorStop(1, "rgba(79,182,232,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 1.8, 0, TWO_PI);
  ctx.fill();

  // body
  const g = ctx.createRadialGradient(cx - rPx * 0.35, cy - rPx * 0.35, rPx * 0.15, cx, cy, rPx);
  g.addColorStop(0, "#3f7fb0");
  g.addColorStop(0.55, "#21618f");
  g.addColorStop(1, "#0c2c46");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, TWO_PI);
  ctx.fill();

  // lat/long blueprint lines
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, TWO_PI);
  ctx.clip();
  ctx.strokeStyle = "rgba(180,220,255,0.16)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const ry = rPx * (i / 4);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rPx, ry, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, ry, rPx, 0, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();

  // rim
  ctx.strokeStyle = "rgba(140,200,255,0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, TWO_PI);
  ctx.stroke();
}

// =====================================================================
//  MODE 1 — ORBIT EXPLORER
// =====================================================================
const ex = {
  periAlt: 418,     // km altitude at periapsis
  ecc: 0.0,
  secPerOrbit: 6,   // animation: seconds of wall-clock per full orbit
  showSweep: true,
  M: 0,             // current mean anomaly
  trail: [],
};

const EX_PRESETS = {
  // periapsis altitude (km), eccentricity
  iss:     { periAlt: 418,   ecc: 0.0007 },
  gps:     { periAlt: 20180, ecc: 0.0 },
  geo:     { periAlt: 35786, ecc: 0.0 },
  molniya: { periAlt: 600,   ecc: 0.74 },
  moon:    { periAlt: 378000, ecc: 0.0549 },
};

function exDerive() {
  const rp = R_EARTH + ex.periAlt;       // periapsis radius
  const a = rp / (1 - ex.ecc);           // semi-major axis
  const ra = a * (1 + ex.ecc);           // apoapsis radius
  return { rp, ra, a };
}

function exUpdateReadouts() {
  const { rp, ra, a } = exDerive();
  const T = period(a);
  const vPeri = visViva(rp, a);
  const vApo = visViva(ra, a);

  setText("ex-period", fmtTime(T));
  setText("ex-apo", fmtKm(ra - R_EARTH));
  setText("ex-peri-alt", fmtKm(rp - R_EARTH));
  setHTML("ex-sma", Math.round(a).toLocaleString() + ' <small>km</small>');
  setText("ex-vrange", vApo.toFixed(2) + "–" + vPeri.toFixed(2) + " km/s");
}

function exDraw(dt, t) {
  const { rp, ra, a } = exDerive();
  const e = ex.ecc;
  const b = a * Math.sqrt(1 - e * e);
  const T = period(a);

  // advance mean anomaly so one orbit = secPerOrbit seconds
  ex.M += (TWO_PI / ex.secPerOrbit) * dt;
  const E = solveKepler(ex.M, e);
  const r = a * (1 - e * Math.cos(E));               // current radius (km)
  const nu = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e); // true anomaly

  // ---- scale: fit apoapsis into the canvas ----
  const margin = 46;
  const maxR = ra; // largest distance from focus (periapsis points +x)
  const half = Math.min(cssW, cssH) / 2 - margin;
  // Earth focus sits where? center the ellipse's bounding box.
  // Periapsis is along +x at distance rp from focus; apoapsis along -x at ra.
  // Ellipse spans [-ra, rp] in x  => width = a*2. Center the major axis.
  const scale = half / a; // a maps to half (so the ellipse major radius fits)
  const cx = cssW / 2 + (a * e) * scale; // shift so focus is offset; focus is +c from center
  const cy = cssH / 2;
  const rEarthPx = Math.max(7, Math.min(34, R_EARTH * scale));

  // satellite position relative to focus (Earth). periapsis at +x.
  const satX = cx + r * Math.cos(nu) * scale;
  const satY = cy - r * Math.sin(nu) * scale;

  // ---- orbit ellipse (centered at geometric center, not focus) ----
  const centerX = cx - a * e * scale; // geometric center = focus - c
  ctx.strokeStyle = "rgba(79,182,232,0.85)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(centerX, cy, a * scale, b * scale, 0, 0, TWO_PI);
  ctx.stroke();

  // apsis markers
  drawApsis(cx + rp * scale, cy, "#E6B450", "PERI");
  if (e > 0.02) drawApsis(cx - ra * scale, cy, "#4FB6E8", "APO");

  drawEarth(cx, cy, rEarthPx);

  // ---- equal-area sweep wedge ----
  if (ex.showSweep) {
    const dAng = 0.55; // fixed true-anomaly-ish window via small time step
    // sweep from current nu backward by a small TIME, to show equal area
    const Mback = ex.M - (TWO_PI / ex.secPerOrbit) * (ex.secPerOrbit * 0.06);
    const Eb = solveKepler(Mback, e);
    const rb = a * (1 - e * Math.cos(Eb));
    const nub = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(Eb), Math.cos(Eb) - e);
    const bx = cx + rb * Math.cos(nub) * scale;
    const by = cy - rb * Math.sin(nub) * scale;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * scale);
    grad.addColorStop(0, "rgba(230,180,80,0.32)");
    grad.addColorStop(1, "rgba(230,180,80,0.06)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(bx, by);
    // arc-ish along orbit between the two anomalies
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const Mi = Mback + (ex.M - Mback) * f;
      const Ei = solveKepler(Mi, e);
      const ri = a * (1 - e * Math.cos(Ei));
      const nui = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(Ei), Math.cos(Ei) - e);
      ctx.lineTo(cx + ri * Math.cos(nui) * scale, cy - ri * Math.sin(nui) * scale);
    }
    ctx.closePath();
    ctx.fill();
    void dAng;
  }

  // ---- trail ----
  ex.trail.push({ x: satX, y: satY });
  if (ex.trail.length > 60) ex.trail.shift();
  for (let i = 0; i < ex.trail.length; i++) {
    const p = ex.trail[i];
    ctx.globalAlpha = (i / ex.trail.length) * 0.5;
    ctx.fillStyle = "#E6B450";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.6, 0, TWO_PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // ---- velocity vector ----
  const vNow = visViva(r, a);
  // velocity direction (perpendicular-ish): derivative of position
  const vdir = velocityDir(nu, e);
  const vlen = 26 + vNow * 3.2;
  ctx.strokeStyle = "#5BAE7E";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(satX, satY);
  const vx = satX + vdir.x * vlen;
  const vy = satY - vdir.y * vlen;
  ctx.lineTo(vx, vy);
  ctx.stroke();
  arrowHead(satX, satY, vx, vy, "#5BAE7E");

  // ---- satellite ----
  ctx.fillStyle = "#E6B450";
  ctx.shadowColor = "#E6B450";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(satX, satY, 5, 0, TWO_PI);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#0B1220";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // live speed readout
  setText("ex-vnow", vNow.toFixed(2) + " km/s");
  void t;
}

// unit velocity direction in orbit frame (periapsis +x, counterclockwise motion)
function velocityDir(nu, e) {
  // For an ellipse, velocity ∝ (-sin nu, e + cos nu) in perifocal frame.
  let vx = -Math.sin(nu);
  let vy = e + Math.cos(nu);
  const m = Math.hypot(vx, vy) || 1;
  return { x: vx / m, y: vy / m };
}

function drawApsis(x, y, color, label) {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, TWO_PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.font = "10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - 9);
  ctx.textAlign = "left";
}

function arrowHead(x0, y0, x1, y1, color) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const s = 6;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - s * Math.cos(ang - 0.4), y1 - s * Math.sin(ang - 0.4));
  ctx.lineTo(x1 - s * Math.cos(ang + 0.4), y1 - s * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();
}

// =====================================================================
//  MODE 2 — HOHMANN TRANSFER
// =====================================================================
const ho = {
  alt1: 400,        // start circular altitude (km)
  alt2: 35786,      // target circular altitude (km)
  secScale: 8,      // animation speed
  phase: "idle",    // idle | coast1 | transfer | coast2
  angle: 0,         // angle on current circle (rad)
  transferM: 0,     // mean anomaly along transfer ellipse (0..PI)
  trail: [],
};

const HO_PRESETS = {
  "leo-geo":  { alt1: 400,  alt2: 35786 },
  "iss-gps":  { alt1: 418,  alt2: 20180 },
  "leo-moon": { alt1: 400,  alt2: 384400 },
};

function hoDerive() {
  const r1 = R_EARTH + ho.alt1;
  const r2 = R_EARTH + ho.alt2;
  const at = (r1 + r2) / 2;                  // transfer semi-major axis
  const dv1 = vCirc(r1) * (Math.sqrt((2 * r2) / (r1 + r2)) - 1);
  const dv2 = vCirc(r2) * (1 - Math.sqrt((2 * r1) / (r1 + r2)));
  const tTransfer = Math.PI * Math.sqrt((at * at * at) / MU);
  return { r1, r2, at, dv1: Math.abs(dv1), dv2: Math.abs(dv2), tTransfer };
}

function hoUpdateReadouts() {
  const d = hoDerive();
  setText("ho-dv1", d.dv1.toFixed(3) + " km/s");
  setText("ho-dv2", d.dv2.toFixed(3) + " km/s");
  setText("ho-dvt", (d.dv1 + d.dv2).toFixed(3) + " km/s");
  setText("ho-time", fmtTime(d.tTransfer));
}

function hoLaunch() {
  ho.phase = "transfer";
  ho.transferM = 0;
  ho.trail = [];
}
function hoReset() {
  ho.phase = "idle";
  ho.angle = 0;
  ho.transferM = 0;
  ho.trail = [];
}

function hoDraw(dt) {
  const { r1, r2, at } = hoDerive();
  const rmax = Math.max(r1, r2);
  const margin = 50;
  const half = Math.min(cssW, cssH) / 2 - margin;
  const scale = half / rmax;
  const cx = cssW / 2, cy = cssH / 2;
  const rEarthPx = Math.max(7, Math.min(30, R_EARTH * scale));

  // start orbit (inner-ish) blue, target green
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(79,182,232,0.7)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r1 * scale, 0, TWO_PI);
  ctx.stroke();

  ctx.strokeStyle = "rgba(91,174,126,0.75)";
  ctx.beginPath();
  ctx.arc(cx, cy, r2 * scale, 0, TWO_PI);
  ctx.stroke();

  // transfer ellipse: periapsis at r1 (angle 0, +x), apoapsis at r2 (-x)
  const et = (r2 - r1) / (r2 + r1);
  const bt = at * Math.sqrt(1 - et * et);
  const centerX = cx + (at - r1) * scale; // geometric center shifted from Earth focus
  // draw faint full transfer ellipse as a guide while transferring or idle-hover
  ctx.strokeStyle = "rgba(216,107,51,0.55)";
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.ellipse(centerX, cy, at * scale, bt * scale, 0, 0, TWO_PI);
  ctx.stroke();
  ctx.setLineDash([]);

  drawEarth(cx, cy, rEarthPx);

  // ---- animate spacecraft ----
  let sx, sy, label, lcolor;
  const speed = (15 - ho.secScale); // higher slider = slower? keep simple

  if (ho.phase === "transfer") {
    // advance along transfer ellipse from periapsis (M=0) to apoapsis (M=PI)
    ho.transferM += (Math.PI / (ho.secScale)) * dt;
    if (ho.transferM >= Math.PI) {
      ho.transferM = Math.PI;
      ho.phase = "coast2";
      ho.angle = Math.PI; // arrive at apoapsis = -x side = angle PI
    }
    const E = solveKepler(ho.transferM, et);
    const r = at * (1 - et * Math.cos(E));
    const nu = Math.atan2(Math.sqrt(1 - et * et) * Math.sin(E), Math.cos(E) - et);
    sx = cx + r * Math.cos(nu) * scale;
    sy = cy - r * Math.sin(nu) * scale;
    label = "TRANSFER"; lcolor = "#D86B33";
  } else if (ho.phase === "coast2") {
    ho.angle += (TWO_PI / (ho.secScale * 1.6)) * dt;
    sx = cx + r2 * Math.cos(ho.angle) * scale;
    sy = cy - r2 * Math.sin(ho.angle) * scale;
    label = "TARGET ORBIT"; lcolor = "#5BAE7E";
  } else {
    // idle / coast1: orbit on start circle
    ho.angle += (TWO_PI / (ho.secScale * 1.2)) * dt;
    sx = cx + r1 * Math.cos(ho.angle) * scale;
    sy = cy - r1 * Math.sin(ho.angle) * scale;
    label = "START ORBIT"; lcolor = "#4FB6E8";
  }
  void speed;

  // burn flashes
  if (ho.phase === "transfer" && ho.transferM < 0.18) burnFlash(cx + r1 * scale, cy, "Δv₁");
  if (ho.phase === "coast2" && Math.abs(ho.angle - Math.PI) < 0.18) burnFlash(cx - r2 * scale, cy, "Δv₂");

  // trail
  ho.trail.push({ x: sx, y: sy, c: lcolor });
  if (ho.trail.length > 70) ho.trail.shift();
  for (let i = 0; i < ho.trail.length; i++) {
    const p = ho.trail[i];
    ctx.globalAlpha = (i / ho.trail.length) * 0.45;
    ctx.fillStyle = p.c;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.5, 0, TWO_PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // spacecraft
  ctx.fillStyle = lcolor;
  ctx.shadowColor = lcolor;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, TWO_PI);
  ctx.fill();
  ctx.shadowBlur = 0;

  // status label
  ctx.fillStyle = lcolor;
  ctx.font = "11px 'JetBrains Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText(label, 14, 22);
}

function burnFlash(x, y, txt) {
  ctx.fillStyle = "rgba(230,180,80,0.9)";
  ctx.shadowColor = "#E6B450";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, TWO_PI);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#E6B450";
  ctx.font = "bold 11px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(txt, x, y - 12);
  ctx.textAlign = "left";
}

// =====================================================================
//  MAIN LOOP
// =====================================================================
let mode = "explorer";
let last = performance.now();

function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); // clamp to avoid jumps
  last = now;

  ctx.clearRect(0, 0, cssW, cssH);
  drawStars(now);

  if (mode === "explorer") exDraw(dt, now);
  else hoDraw(dt);

  requestAnimationFrame(loop);
}

// =====================================================================
//  UI WIRING
// =====================================================================
function setText(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }
function setHTML(id, html) { const el = document.getElementById(id); if (el) el.innerHTML = html; }
function fillRange(input) {
  const min = +input.min, max = +input.max, v = +input.value;
  const pct = ((v - min) / (max - min)) * 100;
  input.style.setProperty("--fill", pct + "%");
}

// ---- tab switching ----
function activateTab(name) {
  const btn = document.querySelector('.tab[data-tab="' + name + '"]');
  if (btn) selectTab(btn);
}
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => selectTab(btn));
});
function selectTab(btn) {
  {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    mode = btn.dataset.tab;
    if (history.replaceState) history.replaceState(null, "", "#" + mode);
    const isEx = mode === "explorer";
    document.getElementById("explorer-controls").hidden = !isEx;
    document.getElementById("hohmann-controls").hidden = isEx;
    setText("ctl-mode", isEx ? "Explorer" : "Transfer");
    setText("canvas-title", isEx ? "Orbit Visualization" : "Transfer Visualization");
    setText("hint", isEx ? "Drag the sliders →" : "Press Launch transfer ▶");
    if (isEx) {
      document.getElementById("hero-sub").innerHTML =
        "Shape an orbit with the sliders and watch <b>Kepler's laws</b> play out in real time — the satellite speeds up at periapsis and slows at apoapsis, sweeping equal areas in equal times. Every readout is computed from real physics.";
    } else {
      document.getElementById("hero-sub").innerHTML =
        "Plan a <b>Hohmann transfer</b> — the most fuel-efficient hop between two circular orbits. Set the start and target altitudes, hit launch, and watch the two burns. The <b>Δv</b> figures are the real fuel budget engineers use.";
    }
  }
}

// ---- Explorer controls ----
const exPeri = document.getElementById("ex-peri");
const exEcc = document.getElementById("ex-ecc");
const exSpeed = document.getElementById("ex-speed");
const exSweep = document.getElementById("ex-sweep");

function exSync() {
  ex.periAlt = +exPeri.value;
  ex.ecc = +exEcc.value;
  ex.secPerOrbit = +exSpeed.value;
  ex.showSweep = exSweep.checked;
  setText("ex-peri-val", fmtKm(ex.periAlt));
  setText("ex-ecc-val", ex.ecc.toFixed(3));
  setText("ex-speed-val", "1 orbit / " + ex.secPerOrbit + "s");
  [exPeri, exEcc, exSpeed].forEach(fillRange);
  exUpdateReadouts();
}
[exPeri, exEcc, exSpeed].forEach((el) => el.addEventListener("input", () => { exSync(); clearActive("ex-presets"); }));
exSweep.addEventListener("change", exSync);

document.querySelectorAll("#ex-presets .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const p = EX_PRESETS[chip.dataset.preset];
    if (!p) return;
    exPeri.value = p.periAlt;
    exEcc.value = p.ecc;
    setActive("ex-presets", chip);
    exSync();
    ex.M = 0; ex.trail = [];
  });
});

// ---- Hohmann controls ----
const hoR1 = document.getElementById("ho-r1");
const hoR2 = document.getElementById("ho-r2");
const hoSpeed = document.getElementById("ho-speed");

function hoSync() {
  ho.alt1 = +hoR1.value;
  ho.alt2 = +hoR2.value;
  ho.secScale = 17 - +hoSpeed.value; // higher slider => faster (smaller scale)
  setText("ho-r1-val", fmtKm(ho.alt1));
  setText("ho-r2-val", fmtKm(ho.alt2));
  setText("ho-speed-val", hoSpeed.value >= 11 ? "Fast" : hoSpeed.value <= 5 ? "Slow" : "Normal");
  [hoR1, hoR2, hoSpeed].forEach(fillRange);
  hoUpdateReadouts();
}
[hoR1, hoR2, hoSpeed].forEach((el) => el.addEventListener("input", () => { hoSync(); clearActive("ho-presets"); hoReset(); }));

document.querySelectorAll("#ho-presets .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const p = HO_PRESETS[chip.dataset.preset];
    if (!p) return;
    hoR1.value = p.alt1;
    hoR2.value = p.alt2;
    setActive("ho-presets", chip);
    hoSync();
    hoReset();
  });
});

document.getElementById("ho-launch").addEventListener("click", hoLaunch);
document.getElementById("ho-reset").addEventListener("click", hoReset);

function setActive(groupId, chip) {
  document.querySelectorAll("#" + groupId + " .chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
}
function clearActive(groupId) {
  document.querySelectorAll("#" + groupId + " .chip").forEach((c) => c.classList.remove("active"));
}

// ---- init ----
resize();
exSync();
hoSync();
if (location.hash === "#hohmann") activateTab("hohmann");
requestAnimationFrame((t) => { last = t; loop(t); });
