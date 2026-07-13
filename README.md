# Orbital Mechanics Playground

An interactive, browser-based **orbital mechanics simulator**. Shape an orbit
with sliders and watch **Kepler's laws** play out live, then plan a
**Hohmann transfer** between two orbits with the real **delta-v** math.

Built by Hunter Billie as an aerospace side project — plain HTML/CSS/JS, no
build step, no dependencies, no API keys.

![Orbital Mechanics Playground](preview.png)

---

## Two modes

### 1. Orbit Explorer
- Drag **periapsis altitude** and **eccentricity** to reshape the orbit.
- The satellite visibly **speeds up at periapsis, slows at apoapsis** — that's
  Kepler's 2nd law. The gold wedge sweeps **equal areas in equal times**.
- Live readouts: orbital period, apoapsis/periapsis altitude, semi-major axis,
  and current speed (from the vis-viva equation).
- Real presets: **ISS, GPS, GEO, Molniya, Moon**.

### 2. Hohmann Transfer
- Set a **start** and **target** circular altitude, hit **Launch**, and watch
  the spacecraft burn onto an elliptical transfer orbit, then circularize.
- Real outputs: **Δv₁, Δv₂, total Δv, and transfer time** — the actual fuel
  budget engineers plan around.
- Presets: **LEO → GEO, ISS → GPS, LEO → Moon**.

---

## The physics (real, just rendered in 2D)

| Quantity | Equation |
|---|---|
| Speed anywhere in an orbit (vis-viva) | `v = √( μ · (2/r − 1/a) )` |
| Orbital period (Kepler's 3rd law) | `T = 2π · √( a³ / μ )` |
| Position over time | solve Kepler's equation `M = E − e·sin E` each frame |
| Hohmann Δv₁ | `√(μ/r₁) · (√(2r₂/(r₁+r₂)) − 1)` |
| Hohmann Δv₂ | `√(μ/r₂) · (1 − √(2r₁/(r₁+r₂)))` |

`μ = 398,600 km³/s²` (Earth), `R⊕ = 6,371 km`.

**Honest limits:** 2D, two-body, instantaneous burns; no inclination changes,
drag, or n-body perturbations. Directionally correct and great for intuition —
not a mission-planning tool.

---

## Run it locally

It's static files, so just serve the folder:

```bash
cd orbital-playground
python3 -m http.server 8000
```

Then open <http://localhost:8000>. (Opening `index.html` directly works too.)

## Deploy to a domain (same flow as your portfolio & "8 Minutes")

1. Go to <https://app.netlify.com/drop>.
2. Drag the **`orbital-playground` folder** onto the page.
3. You get a live URL instantly (e.g. `orbital-playground.netlify.app`).
4. Rename the site / attach a custom domain in **Site settings → Domain management**.

## Files

```
orbital-playground/
├─ index.html        # layout: tabs + canvas + controls + physics notes
├─ css/style.css     # navy / gold / electric-blue blueprint styling
├─ js/app.js         # orbital math, Kepler solver, canvas animation
└─ favicon.svg
```

## Ideas to extend

- Add a 3rd tab: **launch window / phase angle** calculator for the transfer.
- Plane-change Δv (inclination) and combined maneuvers.
- A real 3D view with `three.js` once you want to show inclination.
- Pull live ISS TLE data and overlay the real current orbit.
