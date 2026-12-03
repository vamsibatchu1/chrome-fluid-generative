// ============================================================================
// LIQUID CHROME PHYSICS ENGINE + PLAYABLE PHYSICS TOYS + 9 GENERATIVE TOPOLOGIES
// Zero-dependency ES module for WebGL2 Generative Liquid Chrome
// ============================================================================

export const NUM_SPINE = 20; // Coupled plastic-elastic macro physics spine nodes
export const WAVE_U = 40;    // Periodic 2D liquid-surface wave simulation grid U
export const WAVE_V = 20;    // Periodic 2D liquid-surface wave simulation grid V
export const MAX_DROPS = 6;  // Orbiting & re-fusing detached liquid mercury droplets

export const ARCHETYPES = [
  'LIQUID_TOROID',
  'SCULPTED_CROWN',
  'MOLTEN_LOOP',
  'INFINITY_RIBBON',
  'TREFOIL_KNOT',
  'MERCURY_RING',
  'BRAIDED_HELIX',
  'FERRO_CROWN',
  'ORBITAL_KNOT'
];

// ============================================================================
// 1. INTERNAL MATH & PRNG UTILITIES
// ============================================================================

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function createSeed() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }
  return ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rotateXYZ(x, y, z, rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
  const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
  return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
}

// ============================================================================
// 2. GENERATIVE SCULPTURAL TOPOLOGY ENGINE (9 CINEMA4D-STYLE ARCHETYPES)
// ============================================================================

export function generateSculpture(seed, forcedArch = -1) {
  const rng = mulberry32(seed);
  const rand = (lo, hi) => lo + rng() * (hi - lo);

  let archIdx;
  if (forcedArch >= 0) {
    archIdx = ((Math.floor(forcedArch) % ARCHETYPES.length) + ARCHETYPES.length) % ARCHETYPES.length;
  } else {
    const roll = rng();
    if (roll < 0.16) archIdx = 0;      // LIQUID_TOROID
    else if (roll < 0.28) archIdx = 1; // SCULPTED_CROWN
    else if (roll < 0.39) archIdx = 2; // MOLTEN_LOOP
    else if (roll < 0.49) archIdx = 3; // INFINITY_RIBBON
    else if (roll < 0.59) archIdx = 4; // TREFOIL_KNOT
    else if (roll < 0.69) archIdx = 5; // MERCURY_RING
    else if (roll < 0.80) archIdx = 6; // BRAIDED_HELIX
    else if (roll < 0.91) archIdx = 7; // FERRO_CROWN
    else archIdx = 8;                  // ORBITAL_KNOT
  }

  const name = ARCHETYPES[archIdx];
  const rx = rand(-0.42, 0.42);
  const ry = rand(-0.48, 0.48);
  const rz = rand(-0.60, 0.60);

  const ph1 = rand(0, Math.PI * 2);
  const ph2 = rand(0, Math.PI * 2);
  const ph3 = rand(0, Math.PI * 2);

  const spine = [];

  // Evaluate parametric 3D sculptural spine at NUM_SPINE nodes
  for (let i = 0; i < NUM_SPINE; i++) {
    const u = i / NUM_SPINE;
    const a = u * Math.PI * 2;
    let x = 0, y = 0, z = 0;
    let rad = 0.42;  // Base tube radius
    let flat = 0.26; // Cross-section anisotropy (sculpted ribbon fullness)
    let twist = 0.0; // Cross-section twist angle

    if (archIdx === 0) {
      // LIQUID_TOROID — wide organic hollow, voluptuous asymmetric cheeks, graceful 3D saddle wave
      const R = 1.06 + 0.17 * Math.sin(2 * a + ph1) + 0.11 * Math.cos(3 * a + ph2) + 0.05 * Math.sin(4 * a + ph3);
      x = R * Math.cos(a) * rand(0.99, 1.01);
      y = R * Math.sin(a) * (0.94 + 0.08 * Math.cos(ph3));
      z = 0.26 * Math.sin(2 * a + ph2) + 0.13 * Math.cos(3 * a + ph1);
      rad = 0.42 + 0.12 * Math.sin(3 * a + ph1) + 0.06 * Math.cos(2 * a + ph3);
      flat = 0.28 + 0.10 * Math.sin(2 * a + ph2);
      twist = a + ph2;
    } else if (archIdx === 1) {
      // SCULPTED_CROWN — high-amplitude cresting liquid crown with deep curved valleys
      const R = 1.08 + 0.22 * Math.sin(3 * a + ph1) + 0.09 * Math.cos(2 * a + ph2);
      x = R * Math.cos(a);
      y = R * Math.sin(a);
      z = 0.36 * Math.sin(3 * a + ph2) + 0.14 * Math.cos(2 * a + ph3);
      rad = 0.39 + 0.13 * Math.sin(3 * a + ph3) + 0.05 * Math.cos(4 * a + ph1);
      flat = 0.32;
      twist = 2 * a + ph1;
    } else if (archIdx === 2) {
      // MOLTEN_LOOP — asymmetric heavy mercury loop with pinched saddle & fat lobe
      const squash = rand(0.86, 1.12);
      const R = 1.04 + 0.24 * Math.sin(2 * a + ph1) + 0.10 * Math.sin(a + ph2);
      x = R * Math.cos(a) * squash;
      y = R * Math.sin(a) / Math.sqrt(squash);
      z = 0.32 * Math.sin(2 * a + ph3) + 0.16 * Math.sin(a + ph1);
      rad = 0.44 + 0.13 * Math.sin(2 * a + ph2) + 0.05 * Math.cos(3 * a + ph3);
      flat = 0.24;
      twist = a + ph3;
    } else if (archIdx === 3) {
      // INFINITY_RIBBON — sculpted 3D figure-8 liquid ribbon crossing in Z depth
      const denom = 1.0 + 0.45 * Math.sin(a) * Math.sin(a);
      x = 1.38 * Math.cos(a) / denom;
      y = 1.12 * Math.sin(a) * Math.cos(a) / denom + 0.16 * Math.sin(a + ph1);
      z = 0.44 * Math.sin(a) + 0.15 * Math.cos(3 * a + ph2);
      rad = 0.35 + 0.10 * Math.abs(Math.cos(a + ph3 * 0.2)) + 0.04 * Math.sin(2 * a + ph1);
      flat = 0.30;
      twist = a * 2.0 + ph2;
    } else if (archIdx === 4) {
      // TREFOIL_KNOT — lush interwoven (2,3) liquid chrome knot with glossy tunnels
      const s = 0.49;
      x = s * (Math.sin(a + ph1) + 2.0 * Math.sin(2 * a + ph1));
      y = s * (Math.cos(a + ph1) - 2.0 * Math.cos(2 * a + ph1));
      z = -0.44 * Math.sin(3 * a + ph1);
      rad = 0.31 + 0.07 * Math.sin(3 * a + ph2) + 0.04 * Math.cos(2 * a + ph3);
      flat = 0.22;
      twist = 3 * a + ph1;
    } else if (archIdx === 5) {
      // MERCURY_RING — sleek undulating liquid mercury loop with sculpted liquid ridges
      const R = 1.10 + 0.18 * Math.cos(2 * a + ph1) + 0.14 * Math.sin(3 * a + ph2);
      x = R * Math.cos(a);
      y = R * Math.sin(a);
      z = 0.28 * Math.cos(2 * a + ph3) + 0.16 * Math.sin(4 * a + ph1);
      rad = 0.40 + 0.11 * Math.cos(4 * a + ph2) + 0.06 * Math.sin(2 * a + ph3);
      flat = 0.30;
      twist = a + ph1;
    } else if (archIdx === 6) {
      // BRAIDED_HELIX — graceful (2,5)-like organic braided wave torus with dramatic undulating Z-weave
      const R = 1.12 + 0.20 * Math.cos(5 * a + ph1) + 0.11 * Math.sin(2 * a + ph2);
      x = R * Math.cos(a);
      y = R * Math.sin(a) * (0.95 + 0.06 * Math.sin(ph3));
      z = 0.38 * Math.sin(5 * a + ph1) + 0.20 * Math.cos(2 * a + ph2);
      rad = 0.34 + 0.08 * Math.sin(5 * a + ph1) + 0.05 * Math.cos(2 * a + ph3);
      flat = 0.26 + 0.06 * Math.cos(2 * a + ph2);
      twist = 2.0 * a + ph1;
    } else if (archIdx === 7) {
      // FERRO_CROWN — sculptural magnetic ferrofluid ring with lush smooth glossy ferro-ridges
      const R = 1.10 + 0.19 * Math.cos(4 * a + ph1) + 0.09 * Math.sin(2 * a + ph2);
      x = R * Math.cos(a);
      y = R * Math.sin(a);
      z = 0.30 * Math.sin(4 * a + ph1) + 0.13 * Math.cos(2 * a + ph3);
      rad = 0.40 + 0.11 * Math.cos(4 * a + ph1) + 0.05 * Math.sin(3 * a + ph2);
      flat = 0.28 + 0.08 * Math.sin(4 * a + ph2);
      twist = 2.0 * a + ph3;
    } else {
      // ORBITAL_KNOT — sweeping asymmetric dual-arch sculptural loop
      const R = 1.12 + 0.20 * Math.cos(2 * a + ph1) + 0.10 * Math.sin(a + ph2);
      x = R * Math.cos(a) * 1.06 + 0.08 * Math.sin(2 * a + ph3);
      y = R * Math.sin(a) * 0.92 + 0.10 * Math.cos(2 * a + ph1);
      z = 0.48 * Math.sin(2 * a + ph1) + 0.22 * Math.cos(a + ph2) - 0.07 * Math.sin(3 * a + ph3);
      rad = 0.36 + 0.09 * Math.cos(2 * a + ph2) + 0.05 * Math.sin(a + ph3);
      flat = 0.29 + 0.08 * Math.sin(2 * a + ph1);
      twist = 2.0 * a + ph2;
    }

    const [tx, ty, tz] = rotateXYZ(x, y, z, rx, ry, rz);
    spine.push({ x: tx, y: ty, z: tz, rad, flat, twist });
  }

  // Recenter exact centroid to origin & normalize bounding radius so EVERY topology frames cleanly!
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < NUM_SPINE; i++) {
    mx += spine[i].x;
    my += spine[i].y;
    mz += spine[i].z;
  }
  mx /= NUM_SPINE;
  my /= NUM_SPINE;
  mz /= NUM_SPINE;

  let maxExtent = 0.01;
  for (let i = 0; i < NUM_SPINE; i++) {
    spine[i].x -= mx;
    spine[i].y -= my;
    spine[i].z -= mz;
    const ext = Math.hypot(spine[i].x, spine[i].y, spine[i].z) + spine[i].rad;
    if (ext > maxExtent) maxExtent = ext;
  }

  const normScale = 1.44 / maxExtent;
  for (let i = 0; i < NUM_SPINE; i++) {
    spine[i].x *= normScale;
    spine[i].y *= normScale;
    spine[i].z *= normScale;
    spine[i].rad = clamp(spine[i].rad * normScale * 0.90, 0.24, 0.39);
    spine[i].flat = clamp(spine[i].flat * 0.62, 0.08, 0.20);
  }

  const isFerro = archIdx === 7;
  return {
    seed,
    name,
    archIdx,
    spine,
    fluteAmp: isFerro ? rand(0.032, 0.048) : rand(0.014, 0.024),
    fluteFreq: isFerro ? 5.0 : 3.0,
    flutePhase: rand(0, Math.PI * 2),
    lightRigAngle: rand(-0.38, 0.38)
  };
}

// ============================================================================
// 3. DUAL-LAYER FLUID PHYSICS + SECTION 3 PLAYABLE PHYSICS TOYS
//    - 120Hz Plastic-Elastic Spine + Closed-Loop Bishop Frame + Poisson Radii
//    - Periodic 40x20 2D Liquid-Surface Wave Equation
//    - Bullet-Time Freeze / Slow-Mo, Shockwave Detonation, Magnetic Vortex,
//      Orbiting & Re-Fusing Mercury Droplets, Gyroscope Tilt Slosh, Auto-Morph
// ============================================================================

export class LiquidChromePhysics {
  constructor() {
    this.params = {
      memory: 0.72,
      viscosity: 0.44,
      tension: 0.58,
      ripple: 0.75,
      chrome: 0.62,
      lightDeg: 0
    };

    this.cam = {
      yaw: 0,
      pitch: 0,
      dist: 5.55,
      targetYaw: 0,
      targetPitch: 0,
      targetDist: 5.55,
      pos: [0, 0, 5.55],
      right: [1, 0, 0],
      up: [0, 1, 0],
      fwd: [0, 0, -1],
      fovRad: (35 * Math.PI) / 180,
      aspect: 1.77
    };

    this.time = 0;
    this.flux = 0;
    this.deformRatio = 0;
    this.reformTimer = 0;
    this.sculpture = null;

    this.fluteAmp = 0.018;
    this.fluteFreq = 3.0;
    this.flutePhase = 0.0;
    this.lightRigAngle = 0.0;

    // Section 3 Toy State: Bullet-Time Freeze & Slow-Mo
    this.timeScale = 1.0;

    // Section 3 Toy State: Long-Press Magnetic Vortex
    this.vortex = {
      active: false,
      pos: [0, 0, 0],
      strength: 0
    };

    // Section 3 Toy State: Gyroscope Tilt Slosh
    this.tiltX = 0;
    this.tiltY = 0;
    this._prevTiltX = 0;
    this._prevTiltY = 0;

    // Section 3 Toy State: Auto-Morph Gallery Mode
    this.autoMorph = false;
    this.autoMorphInterval = 5.5;
    this.autoMorphTimer = 0;
    this.onAutoReform = null;

    // Section 3 Toy State: Shockwave & Internal Timers
    this.shockwaveEnergy = 0;
    this._waveAccum = 0;
    this._dropCooldown = 0;
    this._vortexWaveTimer = 0;

    // Layer 1: 20 coupled 3D spine nodes with plastic-elastic liquid memory + Bishop frame
    this.nodes = [];
    for (let i = 0; i < NUM_SPINE; i++) {
      this.nodes.push({
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        bx: 0, by: 0, bz: 0,
        px: 0, py: 0, pz: 0,
        nx: 1, ny: 0, nz: 0, // Rotation-minimizing Parallel-Transport (Bishop) normal!
        rad: 0.4, brad: 0.4,
        flat: 0.16, bflat: 0.16,
        twist: 0, btwist: 0,
        restLenNext: 0.35
      });
    }

    // Layer 2: Periodic 2D wave-equation heightfield on the curved torus skin
    const N = WAVE_U * WAVE_V;
    this.waveH = new Float32Array(N);
    this.wavePrev = new Float32Array(N);
    this.waveNext = new Float32Array(N);
    this.waveTexBytes = new Uint8Array(N * 4);
    for (let k = 0; k < N; k++) {
      const o = k * 4;
      this.waveTexBytes[o] = 128;
      this.waveTexBytes[o + 1] = 128;
      this.waveTexBytes[o + 2] = 128;
      this.waveTexBytes[o + 3] = 255;
    }

    // Layer 3: Detaching & Re-Fusing Liquid Mercury Droplets
    this.drops = [];
    for (let i = 0; i < MAX_DROPS; i++) {
      this.drops.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rad: 0,
        targetRad: 0.12,
        age: 0,
        maxAge: 3.4
      });
    }

    this.pointer = {
      active: false,
      down: false,
      button: 0,
      mode: 'touch',
      ndcX: 0, ndcY: 0,
      velNdcX: 0, velNdcY: 0,
      hit: false,
      hitNode: -1,
      hitV: 0,
      hitPos: [0, 0, 0],
      grabIdx: -1,
      grabDepth: 5.55
    };
  }

  // --------------------------------------------------------------------------
  // SECTION 3 PLAYABLE TOYS CONTROL APIs
  // --------------------------------------------------------------------------

  setTimeScale(val) {
    const num = Number(val);
    this.timeScale = Number.isFinite(num) ? clamp(num, 0.0, 2.0) : 1.0;
    return this.timeScale;
  }

  cycleTimeScale() {
    if (this.timeScale > 0.5) {
      this.timeScale = 0.15;
    } else if (this.timeScale > 0.01) {
      this.timeScale = 0.0;
    } else {
      this.timeScale = 1.0;
    }
    return this.timeScale;
  }

  setVortex(active, worldPos = null, strength = 1.0) {
    this.vortex.active = Boolean(active);
    if (worldPos && worldPos.length >= 3) {
      this.vortex.pos = [worldPos[0], worldPos[1], worldPos[2]];
    }
    if (this.vortex.active) {
      this.vortex.strength = clamp(Number(strength) || 1.0, 0.1, 2.5);
    } else {
      this.vortex.strength = 0;
    }
  }

  setTilt(tiltX, tiltY) {
    this.tiltX = clamp(Number(tiltX) || 0, -1.5, 1.5);
    this.tiltY = clamp(Number(tiltY) || 0, -1.5, 1.5);
  }

  setAutoMorph(enabled, onAutoReform = undefined) {
    this.autoMorph = Boolean(enabled);
    if (typeof onAutoReform === 'function' || onAutoReform === null) {
      this.onAutoReform = onAutoReform;
    }
    if (this.autoMorph) {
      this.autoMorphTimer = 0;
    }
    return this.autoMorph;
  }

  toggleAutoMorph() {
    return this.setAutoMorph(!this.autoMorph);
  }

  detachDroplet(pos, vel, rad = 0.12) {
    // Pick first inactive slot, or recycle the oldest active droplet
    let slot = null;
    let oldestAge = -1;
    for (let i = 0; i < MAX_DROPS; i++) {
      const d = this.drops[i];
      if (!d.active) {
        slot = d;
        break;
      }
      if (d.age > oldestAge) {
        oldestAge = d.age;
        slot = d;
      }
    }

    const targetRad = clamp(Number(rad) || 0.12, 0.09, 0.17);
    slot.active = true;
    slot.x = pos[0];
    slot.y = pos[1];
    slot.z = pos[2];
    slot.vx = vel[0];
    slot.vy = vel[1];
    slot.vz = vel[2];
    slot.targetRad = targetRad;
    slot.rad = targetRad * 0.35; // Swells rapidly out of the chrome skin
    slot.age = 0;
    slot.maxAge = 3.0 + Math.random() * 1.1;
    return slot;
  }

  triggerShockwave(worldPos = [0, 0, 0], strength = 1.0) {
    const cx = (worldPos && worldPos[0]) || 0;
    const cy = (worldPos && worldPos[1]) || 0;
    const cz = (worldPos && worldPos[2]) || 0;
    const str = clamp(Number(strength) || 1.0, 0.2, 2.5);

    this.shockwaveEnergy = Math.min(1.8, this.shockwaveEnergy + str);

    // Find closest spine node for centered wave detonation
    let closestIdx = 0;
    let closestDist = 1e9;

    // 1. Blast all 20 spine nodes outward radially + organic tangential kick
    for (let i = 0; i < NUM_SPINE; i++) {
      const n = this.nodes[i];
      let dx = n.x - cx;
      let dy = n.y - cy;
      let dz = n.z - cz;
      let dist = Math.hypot(dx, dy, dz);

      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }

      if (dist < 0.06) {
        const a = (i / NUM_SPINE) * Math.PI * 2;
        dx = Math.cos(a);
        dy = Math.sin(a);
        dz = 0.25;
        dist = Math.hypot(dx, dy, dz);
      }

      const invD = 1.0 / dist;
      const nx = dx * invD, ny = dy * invD, nz = dz * invD;
      const falloff = 1.0 / (0.45 + dist * 0.52);
      const radialImp = 5.4 * str * falloff;
      const swirlImp = 1.35 * str * falloff;

      n.vx += nx * radialImp - ny * swirlImp;
      n.vy += ny * radialImp + nx * swirlImp;
      n.vz += nz * radialImp + Math.sin(i * 1.7 + this.time * 3.0) * 0.85 * str;

      const vMag = Math.hypot(n.vx, n.vy, n.vz);
      if (vMag > 13.0) {
        const sc = 13.0 / vMag;
        n.vx *= sc;
        n.vy *= sc;
        n.vz *= sc;
      }
    }

    // 2. Inject concentric high-energy ripples into the 2D wave heightfield
    const u0 = closestIdx / NUM_SPINE;
    this.injectWaveImpulse(u0, 0.25, 0.22 * str);
    this.injectWaveImpulse((u0 + 0.25) % 1, 0.75, -0.20 * str);
    this.injectWaveImpulse((u0 + 0.50) % 1, 0.35, 0.20 * str);
    this.injectWaveImpulse((u0 + 0.75) % 1, 0.85, -0.18 * str);

    // 3. Fling off 2-3 orbiting mercury droplets from well-spaced crest nodes
    const dropCount = str >= 0.8 ? 3 : 2;
    const stepIdx = Math.floor(NUM_SPINE / dropCount);
    for (let k = 0; k < dropCount; k++) {
      const idx = (closestIdx + k * stepIdx + 2) % NUM_SPINE;
      const n = this.nodes[idx];
      let dx = n.x - cx;
      let dy = n.y - cy;
      let dz = n.z - cz;
      const d = Math.hypot(dx, dy, dz) || 1;
      dx /= d; dy /= d; dz /= d;

      // Tangential orbital component around Y axis
      const tx = -dz;
      const tz = dx;
      const speed = (2.4 + Math.random() * 1.2) * Math.min(str, 1.5);
      const rad = 0.10 + Math.random() * 0.06;

      this.detachDroplet(
        [n.x + dx * (n.rad * 0.85), n.y + dy * (n.rad * 0.85), n.z + dz * (n.rad * 0.85)],
        [dx * speed + tx * 1.15, dy * speed + (Math.random() - 0.5) * 0.9, dz * speed + tz * 1.15],
        rad
      );
    }
  }

  // --------------------------------------------------------------------------
  // PARALLEL-TRANSPORT (BISHOP) CLOSED-LOOP FRAME
  // --------------------------------------------------------------------------

  // Computes an exact twist-free closed-loop Parallel-Transport (Bishop) Frame around the spine.
  // Eliminates 100% of 180-degree frame flips, pinched flanges, and candy-wrapper kinks!
  computeBishopFrames() {
    const N = NUM_SPINE;
    const tx = new Float32Array(N), ty = new Float32Array(N), tz = new Float32Array(N);
    const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);

    // 1. Compute smooth unit tangents
    for (let i = 0; i < N; i++) {
      const prev = this.nodes[(i - 1 + N) % N];
      const next = this.nodes[(i + 1) % N];
      const dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      tx[i] = dx / len;
      ty[i] = dy / len;
      tz[i] = dz / len;
    }

    // 2. Seed initial frame vector perpendicular to T[0] (temporally coherent with previous frame)
    let sx = this.nodes[0].nx, sy = this.nodes[0].ny, sz = this.nodes[0].nz;
    let dot0 = sx * tx[0] + sy * ty[0] + sz * tz[0];
    sx -= tx[0] * dot0;
    sy -= ty[0] * dot0;
    sz -= tz[0] * dot0;
    let slen = Math.hypot(sx, sy, sz);
    if (slen < 1e-3) {
      if (Math.abs(tx[0]) < 0.8) { sx = 1; sy = 0; sz = 0; }
      else { sx = 0; sy = 1; sz = 0; }
      dot0 = sx * tx[0] + sy * ty[0] + sz * tz[0];
      sx -= tx[0] * dot0;
      sy -= ty[0] * dot0;
      sz -= tz[0] * dot0;
      slen = Math.hypot(sx, sy, sz) || 1;
    }
    nx[0] = sx / slen;
    ny[0] = sy / slen;
    nz[0] = sz / slen;

    // 3. Parallel-transport frame around the closed loop via minimal Rodrigues rotation
    const transport = (ax, ay, az, bx, by, bz, vx, vy, vz) => {
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      const s = Math.hypot(cx, cy, cz);
      const c = clamp(ax * bx + ay * by + az * bz, -1, 1);
      if (s < 1e-5) {
        const d = vx * bx + vy * by + vz * bz;
        const rx = vx - bx * d, ry = vy - by * d, rz = vz - bz * d;
        const rl = Math.hypot(rx, ry, rz) || 1;
        return [rx / rl, ry / rl, rz / rl];
      }
      const kx = cx / s, ky = cy / s, kz = cz / s;
      const kdv = kx * vx + ky * vy + kz * vz;
      const kxvX = ky * vz - kz * vy;
      const kxvY = kz * vx - kx * vz;
      const kxvZ = kx * vy - ky * vx;
      let rx = vx * c + kxvX * s + kx * kdv * (1 - c);
      let ry = vy * c + kxvY * s + ky * kdv * (1 - c);
      let rz = vz * c + kxvZ * s + kz * kdv * (1 - c);
      const d = rx * bx + ry * by + rz * bz;
      rx -= bx * d;
      ry -= by * d;
      rz -= bz * d;
      const rl = Math.hypot(rx, ry, rz) || 1;
      return [rx / rl, ry / rl, rz / rl];
    };

    for (let i = 0; i < N - 1; i++) {
      const [rx, ry, rz] = transport(tx[i], ty[i], tz[i], tx[i + 1], ty[i + 1], tz[i + 1], nx[i], ny[i], nz[i]);
      nx[i + 1] = rx;
      ny[i + 1] = ry;
      nz[i + 1] = rz;
    }

    // 4. Close the loop seamlessly: cancel holonomy angle linearly around the ring (0.0000° seam!)
    const [endX, endY, endZ] = transport(tx[N - 1], ty[N - 1], tz[N - 1], tx[0], ty[0], tz[0], nx[N - 1], ny[N - 1], nz[N - 1]);
    const bx0 = ty[0] * nz[0] - tz[0] * ny[0];
    const by0 = tz[0] * nx[0] - tx[0] * nz[0];
    const bz0 = tx[0] * ny[0] - ty[0] * nx[0];
    const cosHol = clamp(endX * nx[0] + endY * ny[0] + endZ * nz[0], -1, 1);
    const sinHol = endX * bx0 + endY * by0 + endZ * bz0;
    const holonomy = Math.atan2(sinHol, cosHol);

    for (let i = 0; i < N; i++) {
      const corr = -holonomy * (i / N);
      const cc = Math.cos(corr), ss = Math.sin(corr);
      const bxi = ty[i] * nz[i] - tz[i] * ny[i];
      const byi = tz[i] * nx[i] - tx[i] * nz[i];
      const bzi = tx[i] * ny[i] - ty[i] * nx[i];
      this.nodes[i].nx = nx[i] * cc + bxi * ss;
      this.nodes[i].ny = ny[i] * cc + byi * ss;
      this.nodes[i].nz = nz[i] * cc + bzi * ss;
    }
  }

  // --------------------------------------------------------------------------
  // SCULPTURE LOADING, PLASTIC MEMORY & WAVE IMPULSES
  // --------------------------------------------------------------------------

  loadSculpture(sc, isInitial = false) {
    this.sculpture = sc;
    this.reformTimer = isInitial ? 0.55 : 0.95;
    this.autoMorphTimer = 0;

    if (isInitial) {
      this.fluteAmp = sc.fluteAmp;
      this.fluteFreq = sc.fluteFreq;
      this.flutePhase = sc.flutePhase;
      this.lightRigAngle = sc.lightRigAngle;
      for (let i = 0; i < MAX_DROPS; i++) {
        this.drops[i].active = false;
        this.drops[i].rad = 0;
        this.drops[i].age = 0;
      }
    }

    for (let i = 0; i < NUM_SPINE; i++) {
      const t = sc.spine[i];
      const n = this.nodes[i];
      n.bx = t.x; n.by = t.y; n.bz = t.z;
      n.brad = t.rad; n.bflat = t.flat; n.btwist = t.twist;
      n.px = 0; n.py = 0; n.pz = 0;

      if (isInitial) {
        const ang = (i / NUM_SPINE) * Math.PI * 2;
        n.x = t.x * 1.16 + Math.cos(ang + 1.0) * 0.14;
        n.y = t.y * 1.16 + Math.sin(ang + 1.0) * 0.14;
        n.z = t.z * 1.16;
        n.vx = -Math.sin(ang) * 1.4;
        n.vy = Math.cos(ang) * 1.4;
        n.vz = 0;
        n.rad = t.rad; n.flat = t.flat; n.twist = t.twist;
      } else {
        const ang = Math.atan2(n.y, n.x) + Math.PI * 0.5;
        n.vx += Math.cos(ang) * 2.2 + (t.x - n.x) * 1.5;
        n.vy += Math.sin(ang) * 2.2 + (t.y - n.y) * 1.5;
        n.vz += (t.z - n.z) * 1.5;
      }
    }

    for (let i = 0; i < NUM_SPINE; i++) {
      const a = sc.spine[i];
      const b = sc.spine[(i + 1) % NUM_SPINE];
      this.nodes[i].restLenNext = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }

    this.computeBishopFrames();

    // Inject a graceful concentric fluid ripple on reform
    this.injectWaveImpulse(0.25, 0.25, 0.08);
    this.injectWaveImpulse(0.75, 0.65, -0.08);
  }

  resetPlasticMemory() {
    for (let i = 0; i < NUM_SPINE; i++) {
      this.nodes[i].px = 0;
      this.nodes[i].py = 0;
      this.nodes[i].pz = 0;
    }
  }

  injectWaveImpulse(uNorm, vNorm, strength) {
    if (this.params.ripple <= 0.01) return;
    const amp = clamp(strength * this.params.ripple, -0.22, 0.22);
    const cu = ((uNorm % 1) + 1) % 1 * WAVE_U;
    const cv = ((vNorm % 1) + 1) % 1 * WAVE_V;

    for (let j = 0; j < WAVE_V; j++) {
      let dv = Math.abs(j - cv);
      if (dv > WAVE_V * 0.5) dv = WAVE_V - dv;
      if (dv > 3.2) continue;
      for (let i = 0; i < WAVE_U; i++) {
        let du = Math.abs(i - cu);
        if (du > WAVE_U * 0.5) du = WAVE_U - du;
        if (du > 3.8) continue;
        const d2 = (du * du) / 4.2 + (dv * dv) / 2.8;
        const w = Math.exp(-d2);
        const idx = j * WAVE_U + i;
        this.waveH[idx] = clamp(this.waveH[idx] + amp * w, -0.28, 0.28);
      }
    }
  }

  // --------------------------------------------------------------------------
  // CAMERA & RAYCASTING (ALWAYS RUNS AT FULL 60-120FPS EVEN IN BULLET-TIME FREEZE)
  // --------------------------------------------------------------------------

  updateCamera(dt, aspect) {
    const smooth = 1.0 - Math.exp(-10.0 * dt);
    this.cam.yaw = lerp(this.cam.yaw, this.cam.targetYaw, smooth);
    this.cam.pitch = lerp(this.cam.pitch, this.cam.targetPitch, smooth);
    this.cam.dist = lerp(this.cam.dist, this.cam.targetDist, smooth);

    const cp = Math.cos(this.cam.pitch), sp = Math.sin(this.cam.pitch);
    const cy = Math.cos(this.cam.yaw), sy = Math.sin(this.cam.yaw);

    const px = this.cam.dist * cp * sy;
    const py = this.cam.dist * sp;
    const pz = this.cam.dist * cp * cy;
    this.cam.pos = [px, py, pz];

    const invD = 1.0 / Math.max(this.cam.dist, 1e-4);
    const fx = -px * invD, fy = -py * invD, fz = -pz * invD;
    this.cam.fwd = [fx, fy, fz];

    let rx = -fz, ry = 0, rz = fx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    rz /= rLen;
    this.cam.right = [rx, ry, rz];

    this.cam.up = [
      ry * fz - rz * fy,
      rz * fx - rx * fz,
      rx * fy - ry * fx
    ];
    this.cam.aspect = aspect;
  }

  getRayFromNDC(ndcX, ndcY) {
    const c = this.cam;
    const fovTan = Math.tan(c.fovRad * 0.5);
    const sx = ndcX * c.aspect * fovTan;
    const sy = ndcY * fovTan;
    const dx = c.fwd[0] + c.right[0] * sx + c.up[0] * sy;
    const dy = c.fwd[1] + c.right[1] * sx + c.up[1] * sy;
    const dz = c.fwd[2] + c.right[2] * sx + c.up[2] * sy;
    const len = Math.hypot(dx, dy, dz) || 1;
    return {
      ox: c.pos[0], oy: c.pos[1], oz: c.pos[2],
      dx: dx / len, dy: dy / len, dz: dz / len
    };
  }

  // Ultra-fast exact ray-sphere hit test against the 20 spine nodes (< 0.02ms)
  hitTestPointer(ndcX, ndcY) {
    const ray = this.getRayFromNDC(ndcX, ndcY);
    let bestT = 1e9;
    let bestIdx = -1;
    let bestHitPos = null;
    let bestV = 0;

    for (let i = 0; i < NUM_SPINE; i++) {
      const n = this.nodes[i];
      const ocx = ray.ox - n.x, ocy = ray.oy - n.y, ocz = ray.oz - n.z;
      const b = ocx * ray.dx + ocy * ray.dy + ocz * ray.dz;
      const rad = n.rad * 1.15;
      const c = (ocx * ocx + ocy * ocy + ocz * ocz) - rad * rad;
      const h = b * b - c;
      if (h >= 0) {
        const t = -b - Math.sqrt(h);
        if (t > 0.1 && t < bestT) {
          bestT = t;
          bestIdx = i;
          const hx = ray.ox + ray.dx * t;
          const hy = ray.oy + ray.dy * t;
          const hz = ray.oz + ray.dz * t;
          bestHitPos = [hx, hy, hz];
          bestV = (Math.atan2(hz - n.z, Math.hypot(hx - n.x, hy - n.y)) / (Math.PI * 2) + 1) % 1;
        }
      }
    }

    if (bestIdx >= 0) {
      return { hit: true, idx: bestIdx, t: bestT, pos: bestHitPos, vNorm: bestV, ray };
    }
    return { hit: false, idx: -1, t: this.cam.dist, pos: [0, 0, 0], vNorm: 0, ray };
  }

  // --------------------------------------------------------------------------
  // INTERNAL DROPLET STEPPER (ORBIT, POINTER BATTING, VORTEX, TILT, RE-FUSION)
  // --------------------------------------------------------------------------

  _stepDroplets(simDt, ptr, sweepVx, sweepVy, sweepVz, vortexOn, vPos, vStr, sloshX, sloshY, sloshZ) {
    const ray = ptr.active && ptr.mode !== 'orbit' && ptr.button !== 2
      ? this.getRayFromNDC(ptr.ndcX, ptr.ndcY)
      : null;

    const dropDamp = Math.exp(-lerp(0.85, 2.05, this.params.viscosity) * simDt);
    const swellRate = 1.0 - Math.exp(-14.0 * simDt);
    const axis = this.cam.fwd;

    for (let dIdx = 0; dIdx < MAX_DROPS; dIdx++) {
      const d = this.drops[dIdx];
      if (!d.active) continue;

      d.age += simDt;

      // Locate nearest spine node
      let nearestIdx = 0;
      let minDist = 1e9;
      let toX = 0, toY = 0, toZ = 0;
      for (let i = 0; i < NUM_SPINE; i++) {
        const n = this.nodes[i];
        const dx = n.x - d.x;
        const dy = n.y - d.y;
        const dz = n.z - d.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < minDist) {
          minDist = dist;
          nearestIdx = i;
          toX = dx; toY = dy; toZ = dz;
        }
      }

      const nearest = this.nodes[nearestIdx];
      const invMinD = 1.0 / Math.max(minDist, 1e-4);
      const dirX = toX * invMinD, dirY = toY * invMinD, dirZ = toZ * invMinD;

      let ax = sloshX * 0.65;
      let ay = sloshY * 0.65;
      let az = sloshZ * 0.65;

      if (d.age < 2.2) {
        // Free orbiting phase: gentle gravity toward nearest spine node + smooth orbital drift
        const grav = 2.8 + Math.max(0, minDist - 1.1) * 4.2;
        ax += dirX * grav;
        ay += dirY * grav;
        az += dirZ * grav;

        // Subtle orbital swirl around Y axis so droplets glide gracefully around the sculpture
        const rXZ = Math.hypot(d.x, d.z) || 1;
        ax += (-d.z / rXZ) * 1.15;
        az += (d.x / rXZ) * 1.15;
      } else {
        // Return & re-fusion phase: smoothly accelerate back into the nearest spine node
        const ret = clamp((d.age - 2.2) / 1.1, 0, 1);
        const pull = lerp(8.5, 28.0, ret);
        ax += dirX * pull;
        ay += dirY * pull;
        az += dirZ * pull;
        // Bleed off tangential orbit velocity so it homes directly into the chrome surface
        const vDot = d.vx * dirX + d.vy * dirY + d.vz * dirZ;
        const tanX = d.vx - dirX * vDot;
        const tanY = d.vy - dirY * vDot;
        const tanZ = d.vz - dirZ * vDot;
        ax -= tanX * (2.5 + 4.0 * ret);
        ay -= tanY * (2.5 + 4.0 * ret);
        az -= tanZ * (2.5 + 4.0 * ret);
      }

      // Magnetic vortex captures & swirls nearby droplets
      if (vortexOn) {
        const rx = d.x - vPos[0], ry = d.y - vPos[1], rz = d.z - vPos[2];
        const vDist = Math.hypot(rx, ry, rz);
        const vw = Math.exp(-(vDist * vDist) / 4.2);
        const tx = axis[1] * rz - axis[2] * ry;
        const ty = axis[2] * rx - axis[0] * rz;
        const tz = axis[0] * ry - axis[1] * rx;
        const tLen = Math.hypot(tx, ty, tz) + 0.12;
        ax += ((tx / tLen) * 18.0 - rx * 6.5) * vStr * vw;
        ay += ((ty / tLen) * 18.0 - ry * 6.5) * vStr * vw;
        az += ((tz / tLen) * 18.0 - rz * 6.5) * vStr * vw;
      }

      // Pointer batting / pushing droplets
      if (ray) {
        const ox = d.x - ray.ox, oy = d.y - ray.oy, oz = d.z - ray.oz;
        const proj = ox * ray.dx + oy * ray.dy + oz * ray.dz;
        if (proj > 0.2) {
          const px = ray.ox + ray.dx * proj;
          const py = ray.oy + ray.dy * proj;
          const pz = ray.oz + ray.dz * proj;
          const pdx = d.x - px, pdy = d.y - py, pdz = d.z - pz;
          const pDist = Math.hypot(pdx, pdy, pdz);
          const batR = d.rad + 0.44;
          if (pDist < batR) {
            const w = 1.0 - pDist / batR;
            const invP = 1.0 / Math.max(pDist, 0.05);
            ax += (pdx * invP * 10.0 + sweepVx * 28.0) * w;
            ay += (pdy * invP * 10.0 + sweepVy * 28.0) * w;
            az += (pdz * invP * 10.0 + sweepVz * 28.0) * w;
          }
        }
      }

      // Integrate droplet velocity & position
      d.vx = (d.vx + ax * simDt) * dropDamp;
      d.vy = (d.vy + ay * simDt) * dropDamp;
      d.vz = (d.vz + az * simDt) * dropDamp;

      const spd = Math.hypot(d.vx, d.vy, d.vz);
      if (spd > 9.0) {
        const sc = 9.0 / spd;
        d.vx *= sc;
        d.vy *= sc;
        d.vz *= sc;
      }

      d.x += d.vx * simDt;
      d.y += d.vy * simDt;
      d.z += d.vz * simDt;

      // Soft outer leash so droplets stay framed inside the studio viewport
      const origDist = Math.hypot(d.x, d.y, d.z);
      if (origDist > 2.45) {
        const sc = 2.45 / origDist;
        d.x *= sc; d.y *= sc; d.z *= sc;
        d.vx *= 0.65; d.vy *= 0.65; d.vz *= 0.65;
      }

      // Recompute distance to nearest node after motion for seamless shrink & re-fusion
      const postDist = Math.hypot(nearest.x - d.x, nearest.y - d.y, nearest.z - d.z);
      const fuseStart = nearest.rad + d.targetRad * 1.15;
      const fuseDone = nearest.rad * 0.90 + d.targetRad * 0.25;

      if (d.age > 0.45 && postDist < fuseStart) {
        const shrinkT = clamp((postDist - fuseDone) / Math.max(fuseStart - fuseDone, 0.05), 0, 1);
        d.rad = lerp(d.rad, d.targetRad * shrinkT, 1.0 - Math.exp(-18.0 * simDt));
      } else {
        d.rad = lerp(d.rad, d.targetRad, swellRate);
      }

      const shouldFuse =
        (d.age > 0.45 && (postDist <= fuseDone || d.rad < 0.018)) ||
        d.age > d.maxAge + 1.8;

      if (shouldFuse) {
        // Impart tactile liquid momentum & splash a wave ripple into the surface!
        nearest.vx += d.vx * 0.14;
        nearest.vy += d.vy * 0.14;
        nearest.vz += d.vz * 0.14;
        const uNorm = nearestIdx / NUM_SPINE;
        const vNorm = (Math.atan2(d.z - nearest.z, Math.hypot(d.x - nearest.x, d.y - nearest.y)) / (Math.PI * 2) + 1) % 1;
        this.injectWaveImpulse(uNorm, vNorm, 0.16);

        d.active = false;
        d.rad = 0;
        d.age = 0;
        d.vx = 0; d.vy = 0; d.vz = 0;
      }
    }
  }

  // --------------------------------------------------------------------------
  // MAIN SIMULATION STEP (120HZ SPINE + 2D WAVE + PLAYABLE TOYS)
  // --------------------------------------------------------------------------

  step(dt) {
    const ptr = this.pointer;

    // Bullet-Time Freeze: skip physics integration, droplets & wave stepping so chrome stays
    // frozen in mid-splash while updateCamera(dt, aspect) still orbits smoothly at 60fps!
    if (this.timeScale <= 0.0001) {
      ptr.velNdcX *= 0.62;
      ptr.velNdcY *= 0.62;
      return;
    }

    const simDt = dt * this.timeScale;
    this.time += simDt;
    if (this.reformTimer > 0) this.reformTimer = Math.max(0, this.reformTimer - simDt);
    if (this.shockwaveEnergy > 0) this.shockwaveEnergy = Math.max(0, this.shockwaveEnergy - simDt * 1.4);
    if (this._dropCooldown > 0) this._dropCooldown = Math.max(0, this._dropCooldown - simDt);

    if (this.sculpture) {
      const mk = 1.0 - Math.exp(-5.0 * simDt);
      this.fluteAmp = lerp(this.fluteAmp, this.sculpture.fluteAmp, mk);
      this.fluteFreq = lerp(this.fluteFreq, this.sculpture.fluteFreq, mk);
      this.flutePhase = lerp(this.flutePhase, this.sculpture.flutePhase, mk);
      this.lightRigAngle = lerp(this.lightRigAngle, this.sculpture.lightRigAngle, mk);
    }

    // Auto-Morph Gallery Mode: gentle slow turntable drift + periodic sculpture reform every 5.5s
    if (this.autoMorph) {
      const userInteracting = ptr.down || this.vortex.active;
      if (!userInteracting) {
        this.cam.targetYaw += 0.22 * simDt;
        this.autoMorphTimer += simDt;
        if (this.autoMorphTimer >= this.autoMorphInterval) {
          this.autoMorphTimer = 0;
          if (typeof this.onAutoReform === 'function') {
            this.onAutoReform(this);
          } else {
            const curArch = this.sculpture ? this.sculpture.archIdx : -1;
            const nextArch = (curArch + 1 + Math.floor(Math.random() * (ARCHETYPES.length - 1))) % ARCHETYPES.length;
            const sc = generateSculpture(createSeed(), nextArch);
            this.loadSculpture(sc, false);
          }
        }
      } else {
        this.autoMorphTimer = Math.min(this.autoMorphTimer, this.autoMorphInterval * 0.5);
      }
    }

    // Pointer hit testing & hover/press surface wave ripples
    let hitInfo = null;
    if (ptr.active && ptr.mode !== 'orbit' && ptr.button !== 2) {
      hitInfo = this.hitTestPointer(ptr.ndcX, ptr.ndcY);
      ptr.hit = hitInfo.hit;
      ptr.hitNode = hitInfo.idx;
      ptr.hitV = hitInfo.vNorm;
      if (hitInfo.hit) ptr.hitPos = hitInfo.pos;

      const speed = Math.hypot(ptr.velNdcX, ptr.velNdcY);
      if (hitInfo.hit && (speed > 0.0025 || ptr.down)) {
        const uNorm = hitInfo.idx / NUM_SPINE;
        const imp = clamp(speed * 1.8 + (ptr.down ? 0.06 : 0.025), 0.02, 0.14);
        this.injectWaveImpulse(uNorm, hitInfo.vNorm, -imp);
      }
    } else {
      ptr.hit = false;
    }

    let dragWorld = null;
    if (ptr.down && ptr.button === 0 && ptr.mode !== 'orbit') {
      const ray = this.getRayFromNDC(ptr.ndcX, ptr.ndcY);
      dragWorld = [
        ray.ox + ray.dx * ptr.grabDepth,
        ray.oy + ray.dy * ptr.grabDepth,
        ray.oz + ray.dz * ptr.grabDepth
      ];
    }

    const fovTan = Math.tan(this.cam.fovRad * 0.5);
    const sweepScale = this.cam.dist * fovTan * 2.1;
    const sweepVx = (this.cam.right[0] * ptr.velNdcX * this.cam.aspect + this.cam.up[0] * ptr.velNdcY) * sweepScale;
    const sweepVy = (this.cam.right[1] * ptr.velNdcX * this.cam.aspect + this.cam.up[1] * ptr.velNdcY) * sweepScale;
    const sweepVz = (this.cam.right[2] * ptr.velNdcX * this.cam.aspect + this.cam.up[2] * ptr.velNdcY) * sweepScale;
    const sweepSpeed = Math.hypot(sweepVx, sweepVy, sweepVz);

    // Aggressive fast pointer swipe across the sculpture flings off glossy mercury droplets
    if (hitInfo && hitInfo.hit && ptr.mode !== 'vortex' && this._dropCooldown <= 0) {
      const swipeThreshold = ptr.down ? 0.48 : 0.56;
      if (sweepSpeed > swipeThreshold) {
        const hn = this.nodes[hitInfo.idx];
        let outX = hitInfo.pos[0] - hn.x;
        let outY = hitInfo.pos[1] - hn.y;
        let outZ = hitInfo.pos[2] - hn.z;
        const outLen = Math.hypot(outX, outY, outZ) || 1;
        outX /= outLen; outY /= outLen; outZ /= outLen;

        const rad = clamp(0.095 + sweepSpeed * 0.045, 0.09, 0.17);
        const fling = clamp(sweepSpeed * 2.7, 1.8, 4.4) / Math.max(sweepSpeed, 1e-4);
        this.detachDroplet(
          [hitInfo.pos[0] + outX * 0.08, hitInfo.pos[1] + outY * 0.08, hitInfo.pos[2] + outZ * 0.08],
          [sweepVx * fling + outX * 1.1, sweepVy * fling + outY * 1.1, sweepVz * fling + outZ * 1.1],
          rad
        );
        this.injectWaveImpulse(hitInfo.idx / NUM_SPINE, hitInfo.vNorm, 0.14);
        this._dropCooldown = 0.18;
      }
    }

    // Resolve Magnetic Vortex state (active via pointer.mode === 'vortex' OR setVortex())
    const pointerVortex = ptr.active && ptr.down && ptr.button === 0 && ptr.mode === 'vortex' && dragWorld !== null;
    const vortexOn = this.vortex.active || pointerVortex;
    if (pointerVortex) {
      this.vortex.pos = [dragWorld[0], dragWorld[1], dragWorld[2]];
      this.vortex.strength = 1.0;
    }
    const vPos = this.vortex.pos;
    const vStr = vortexOn ? (this.vortex.strength > 0 ? this.vortex.strength : 1.0) : 0;

    // Continuous surface wave stirring while Magnetic Vortex is spinning
    if (vortexOn) {
      this._vortexWaveTimer += simDt;
      if (this._vortexWaveTimer >= 0.055) {
        this._vortexWaveTimer = 0;
        let bestI = 0, bestD = 1e9;
        for (let i = 0; i < NUM_SPINE; i++) {
          const n = this.nodes[i];
          const d = Math.hypot(n.x - vPos[0], n.y - vPos[1], n.z - vPos[2]);
          if (d < bestD) { bestD = d; bestI = i; }
        }
        const phaseV = (this.time * 1.6) % 1;
        this.injectWaveImpulse(bestI / NUM_SPINE, phaseV, 0.11 * vStr);
        this.injectWaveImpulse(((bestI + 2) % NUM_SPINE) / NUM_SPINE, (phaseV + 0.5) % 1, -0.09 * vStr);
      }
    }

    // Gyroscope Tilt Slosh world-space acceleration (camera-aligned)
    const sloshScale = 6.2;
    const sloshX = (this.cam.right[0] * this.tiltX + this.cam.up[0] * this.tiltY) * sloshScale;
    const sloshY = (this.cam.right[1] * this.tiltX + this.cam.up[1] * this.tiltY) * sloshScale;
    const sloshZ = (this.cam.right[2] * this.tiltX + this.cam.up[2] * this.tiltY) * sloshScale;

    const tiltDelta = Math.hypot(this.tiltX - this._prevTiltX, this.tiltY - this._prevTiltY);
    if (tiltDelta > 0.14) {
      const sloshU = (Math.atan2(this.tiltY, this.tiltX) / (Math.PI * 2) + 1) % 1;
      this.injectWaveImpulse(sloshU, 0.5, clamp(tiltDelta * 0.25, 0.03, 0.12));
    }
    this._prevTiltX = this.tiltX;
    this._prevTiltY = this.tiltY;

    // --- LAYER 1: 120HZ COUPLED SPINE PHYSICS + PLASTIC-ELASTIC LIQUID MEMORY ---
    const subDt = 1 / 120;
    const steps = Math.min(4, Math.max(1, Math.round(simDt / subDt)));
    const h = simDt / steps;

    const dampingRate = lerp(2.0, 8.2, this.params.viscosity);
    const shapeStiff = lerp(11.0, 22.0, 1.0 - this.params.memory * 0.45);
    const neighborStiff = lerp(20.0, 52.0, this.params.tension);
    const waveCouple = lerp(4.0, 13.0, this.params.tension);
    const plasticity = this.params.memory;
    const axis = this.cam.fwd;

    const fx = new Float32Array(NUM_SPINE);
    const fy = new Float32Array(NUM_SPINE);
    const fz = new Float32Array(NUM_SPINE);

    for (let s = 0; s < steps; s++) {
      const t = this.time;
      fx.fill(0);
      fy.fill(0);
      fz.fill(0);

      for (let i = 0; i < NUM_SPINE; i++) {
        const n = this.nodes[i];
        const prev = this.nodes[(i - 1 + NUM_SPINE) % NUM_SPINE];
        const next = this.nodes[(i + 1) % NUM_SPINE];

        // Gentle living liquid breathing
        const bx = n.bx + n.px + 0.022 * Math.sin(t * 0.72 + i * 0.62);
        const by = n.by + n.py + 0.022 * Math.cos(t * 0.64 + i * 0.78);
        const bz = n.bz + n.pz + 0.026 * Math.sin(t * 0.56 + i * 1.05);

        fx[i] += (bx - n.x) * shapeStiff;
        fy[i] += (by - n.y) * shapeStiff;
        fz[i] += (bz - n.z) * shapeStiff;

        // Gyroscope tilt gravity-slosh acceleration (organically weighted along ring)
        if (sloshX !== 0 || sloshY !== 0 || sloshZ !== 0) {
          const sloshMod = 1.0 + 0.22 * Math.sin(i * 0.94 + t * 0.5);
          fx[i] += sloshX * sloshMod;
          fy[i] += sloshY * sloshMod;
          fz[i] += sloshZ * sloshMod;
        }

        // Neighbor distance tension
        const dx = next.x - n.x, dy = next.y - n.y, dz = next.z - n.z;
        const dist = Math.hypot(dx, dy, dz) || 1e-4;
        const springF = neighborStiff * (dist - n.restLenNext) / dist;
        fx[i] += dx * springF;
        fy[i] += dy * springF;
        fz[i] += dz * springF;
        fx[(i + 1) % NUM_SPINE] -= dx * springF;
        fy[(i + 1) % NUM_SPINE] -= dy * springF;
        fz[(i + 1) % NUM_SPINE] -= dz * springF;

        // Viscous traveling momentum wave coupling
        fx[i] += ((prev.vx + next.vx) * 0.5 - n.vx) * waveCouple;
        fy[i] += ((prev.vy + next.vy) * 0.5 - n.vy) * waveCouple;
        fz[i] += ((prev.vz + next.vz) * 0.5 - n.vz) * waveCouple;

        // Curvature smoothness so the liquid ring never kinks sharply
        const midX = (prev.x + next.x) * 0.5;
        const midY = (prev.y + next.y) * 0.5;
        const midZ = (prev.z + next.z) * 0.5;
        const restMidX = (prev.bx + prev.px + next.bx + next.px) * 0.5;
        const restMidY = (prev.by + prev.py + next.by + next.py) * 0.5;
        const restMidZ = (prev.bz + prev.pz + next.bz + next.pz) * 0.5;
        const bendK = 8.5 * this.params.tension;
        fx[i] += ((midX - n.x) - (restMidX - (n.bx + n.px))) * bendK;
        fy[i] += ((midY - n.y) - (restMidY - (n.by + n.py))) * bendK;
        fz[i] += ((midZ - n.z) - (restMidZ - (n.bz + n.pz))) * bendK;
      }

      // Non-adjacent repulsion so ring keeps clean sculptural voids
      for (let i = 0; i < NUM_SPINE; i++) {
        const a = this.nodes[i];
        for (let j = i + 3; j < NUM_SPINE; j++) {
          if (i === 0 && j >= NUM_SPINE - 2) continue;
          const b = this.nodes[j];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          const minD = (a.rad + b.rad) * 0.92;
          if (d2 < minD * minD && d2 > 1e-5) {
            const dist = Math.sqrt(d2);
            const push = (minD - dist) * 24.0 / dist;
            fx[i] -= dx * push; fy[i] -= dy * push; fz[i] -= dz * push;
            fx[j] += dx * push; fy[j] += dy * push; fz[j] += dz * push;
          }
        }
      }

      // Magnetic Vortex Force: swirling tangential + gentle inward gravitational spiral
      if (vortexOn) {
        const vortexR = 2.35;
        const invR2 = 1.0 / (vortexR * vortexR * 0.45);
        for (let i = 0; i < NUM_SPINE; i++) {
          const n = this.nodes[i];
          const rx = n.x - vPos[0];
          const ry = n.y - vPos[1];
          const rz = n.z - vPos[2];
          const dist = Math.hypot(rx, ry, rz);
          const w = Math.exp(-(dist * dist) * invR2);
          if (w > 0.02) {
            // Tangential swirl vector = cross(camFwd, r)
            const tx = axis[1] * rz - axis[2] * ry;
            const ty = axis[2] * rx - axis[0] * rz;
            const tz = axis[0] * ry - axis[1] * rx;
            const tLen = Math.hypot(tx, ty, tz) + 0.14;

            // Gentle inward spiral toward a tight vortex core radius (0.34)
            const radialFactor = dist > 0.34
              ? (dist - 0.34) / Math.max(dist, 0.1)
              : -0.35 * (0.34 - dist) / 0.34;

            const swirlMag = 38.0 * vStr * w;
            const pullMag = 17.5 * vStr * w * radialFactor;
            fx[i] += (tx / tLen) * swirlMag - rx * pullMag;
            fy[i] += (ty / tLen) * swirlMag - ry * pullMag;
            fz[i] += (tz / tLen) * swirlMag - rz * pullMag;
          }
        }
      }

      // Pointer hydrodynamic forces (touch/pull)
      if (ptr.active && ptr.mode !== 'orbit' && ptr.mode !== 'vortex' && ptr.button !== 2) {
        if (ptr.down && dragWorld && !this.vortex.active) {
          const isPull = ptr.mode === 'pull';
          const influenceR = isPull ? 1.35 : 1.15;
          for (let i = 0; i < NUM_SPINE; i++) {
            const n = this.nodes[i];
            let w = 0;
            if (ptr.grabIdx >= 0) {
              const ringD = Math.min(Math.abs(i - ptr.grabIdx), NUM_SPINE - Math.abs(i - ptr.grabIdx));
              const dWorld = Math.hypot(n.x - dragWorld[0], n.y - dragWorld[1], n.z - dragWorld[2]);
              w = Math.max(
                Math.exp(-ringD * ringD * (isPull ? 0.14 : 0.22)),
                Math.exp(-dWorld * dWorld / (influenceR * influenceR)) * 0.65
              );
            } else {
              const dWorld = Math.hypot(n.x - dragWorld[0], n.y - dragWorld[1], n.z - dragWorld[2]);
              w = Math.exp(-dWorld * dWorld / (influenceR * influenceR));
            }
            if (w > 0.03) {
              const pullK = isPull ? 68.0 : 56.0;
              fx[i] += (dragWorld[0] - n.x) * pullK * w;
              fy[i] += (dragWorld[1] - n.y) * pullK * w;
              fz[i] += (dragWorld[2] - n.z) * pullK * w;
            }
          }
        } else if (hitInfo && hitInfo.hit && !this.vortex.active) {
          const hx = hitInfo.pos[0], hy = hitInfo.pos[1], hz = hitInfo.pos[2];
          const brushR = 1.05;
          const boost = 1.0 + clamp(sweepSpeed * 3.5, 0, 3.5);
          for (let i = 0; i < NUM_SPINE; i++) {
            const n = this.nodes[i];
            const dx = n.x - hx, dy = n.y - hy, dz = n.z - hz;
            const dist = Math.hypot(dx, dy, dz);
            if (dist < brushR) {
              const falloff = Math.pow(1.0 - dist / brushR, 1.7);
              const invD = 1.0 / Math.max(dist, 0.1);
              fx[i] += (dx * invD * 13.0 * boost + sweepVx * 15.0) * falloff;
              fy[i] += (dy * invD * 13.0 * boost + sweepVy * 15.0) * falloff;
              fz[i] += (dz * invD * 13.0 * boost + sweepVz * 15.0 - this.cam.fwd[2] * 14.0 * boost) * falloff;
            }
          }
        }
      }

      // Integrate + Plastic-Elastic Liquid Memory
      const damp = Math.exp(-dampingRate * h);
      for (let i = 0; i < NUM_SPINE; i++) {
        const n = this.nodes[i];
        n.vx = (n.vx + fx[i] * h) * damp;
        n.vy = (n.vy + fy[i] * h) * damp;
        n.vz = (n.vz + fz[i] * h) * damp;

        const vMag = Math.hypot(n.vx, n.vy, n.vz);
        if (vMag > 13.0) {
          const sc = 13.0 / vMag;
          n.vx *= sc; n.vy *= sc; n.vz *= sc;
        }
        n.x += n.vx * h;
        n.y += n.vy * h;
        n.z += n.vz * h;

        if (plasticity > 0.005 && this.reformTimer <= 0.05) {
          const dx = n.x - (n.bx + n.px);
          const dy = n.y - (n.by + n.py);
          const dz = n.z - (n.bz + n.pz);
          const disp = Math.hypot(dx, dy, dz);
          const yieldThresh = lerp(0.18, 0.025, plasticity);
          if (disp > yieldThresh) {
            const excess = (disp - yieldThresh) / disp;
            const rate = plasticity * (ptr.down || vortexOn ? 4.8 : 2.0) * h;
            n.px += dx * excess * rate;
            n.py += dy * excess * rate;
            n.pz += dz * excess * rate;
            const pMag = Math.hypot(n.px, n.py, n.pz);
            if (pMag > 0.85) {
              const sc = 0.85 / pMag;
              n.px *= sc; n.py *= sc; n.pz *= sc;
            }
          }
        } else if (plasticity <= 0.005) {
          const decay = Math.exp(-4.5 * h);
          n.px *= decay; n.py *= decay; n.pz *= decay;
        }
      }

      // Smooth plastic offsets across neighbors & softly recenter
      if (plasticity > 0.005) {
        let cmx = 0, cmy = 0, cmz = 0;
        const tpx = new Float32Array(NUM_SPINE);
        const tpy = new Float32Array(NUM_SPINE);
        const tpz = new Float32Array(NUM_SPINE);
        const sk = 0.42 * h;
        for (let i = 0; i < NUM_SPINE; i++) {
          const n = this.nodes[i];
          const a = this.nodes[(i - 1 + NUM_SPINE) % NUM_SPINE];
          const b = this.nodes[(i + 1) % NUM_SPINE];
          tpx[i] = n.px + ((a.px + b.px) * 0.5 - n.px) * sk;
          tpy[i] = n.py + ((a.py + b.py) * 0.5 - n.py) * sk;
          tpz[i] = n.pz + ((a.pz + b.pz) * 0.5 - n.pz) * sk;
          cmx += tpx[i]; cmy += tpy[i]; cmz += tpz[i];
        }
        cmx /= NUM_SPINE; cmy /= NUM_SPINE; cmz /= NUM_SPINE;
        for (let i = 0; i < NUM_SPINE; i++) {
          this.nodes[i].px = tpx[i] - cmx * 0.35 * h;
          this.nodes[i].py = tpy[i] - cmy * 0.35 * h;
          this.nodes[i].pz = tpz[i] - cmz * 0.35 * h;
        }
      }
    }

    // --- LAYER 3: ORBITING & RE-FUSING LIQUID MERCURY DROPLETS ---
    this._stepDroplets(simDt, ptr, sweepVx, sweepVy, sweepVz, vortexOn, vPos, vStr, sloshX, sloshY, sloshZ);

    // --- LAYER 2: REAL 2D LIQUID-SURFACE WAVE EQUATION ON TORUS SKIN ---
    // Accumulator ensures 2 steps/frame at 60fps & 1.0x, and genuine silky slow-mo at 0.15x
    this._waveAccum = Math.min(this._waveAccum + simDt * 120.0, 4.0);
    const wSteps = Math.floor(this._waveAccum);
    this._waveAccum -= wSteps;

    if (wSteps > 0) {
      const c2 = lerp(0.14, 0.23, this.params.tension);
      const wDamp = lerp(0.965, 0.915, this.params.viscosity);
      for (let ws = 0; ws < wSteps; ws++) {
        for (let j = 0; j < WAVE_V; j++) {
          const jm = ((j - 1 + WAVE_V) % WAVE_V) * WAVE_U;
          const jc = j * WAVE_U;
          const jp = ((j + 1) % WAVE_V) * WAVE_U;
          for (let i = 0; i < WAVE_U; i++) {
            const im = (i - 1 + WAVE_U) % WAVE_U;
            const ip = (i + 1) % WAVE_U;
            const idx = jc + i;
            const lap =
              this.waveH[jc + im] + this.waveH[jc + ip] +
              this.waveH[jm + i] + this.waveH[jp + i] -
              4.0 * this.waveH[idx];
            const hNext = (2.0 * this.waveH[idx] - this.wavePrev[idx]) * wDamp + c2 * lap;
            this.waveNext[idx] = clamp(hNext, -0.32, 0.32);
          }
        }
        const tmp = this.wavePrev;
        this.wavePrev = this.waveH;
        this.waveH = this.waveNext;
        this.waveNext = tmp;
      }
    }

    // Pack heightfield into RGBA8 bytes (0..255 centered at 128)
    for (let k = 0; k < WAVE_U * WAVE_V; k++) {
      const v = clamp(Math.round((this.waveH[k] * 2.4 + 0.5) * 255), 0, 255);
      const o = k * 4;
      this.waveTexBytes[o] = v;
      this.waveTexBytes[o + 1] = v;
      this.waveTexBytes[o + 2] = v;
      this.waveTexBytes[o + 3] = 255;
    }

    // Update incompressible radii (Poisson radial bulging) & telemetry
    let totalSpeed = 0, totalDeform = 0;
    const radSmooth = 1.0 - Math.exp(-12.0 * simDt);
    for (let i = 0; i < NUM_SPINE; i++) {
      const n = this.nodes[i];
      const prev = this.nodes[(i - 1 + NUM_SPINE) % NUM_SPINE];
      const next = this.nodes[(i + 1) % NUM_SPINE];
      const dPrev = Math.hypot(n.x - prev.x, n.y - prev.y, n.z - prev.z);
      const dNext = Math.hypot(next.x - n.x, next.y - n.y, next.z - n.z);
      const restAvg = (prev.restLenNext + n.restLenNext) * 0.5;
      const stretch = clamp((dPrev + dNext) / Math.max(2 * restAvg, 0.1), 0.68, 1.50);

      const targetR = clamp(n.brad / Math.sqrt(stretch), 0.20, 0.58);
      n.rad = lerp(n.rad, targetR, radSmooth);
      n.flat = lerp(n.flat, n.bflat, radSmooth);
      n.twist = lerp(n.twist, n.btwist, radSmooth);

      totalSpeed += Math.hypot(n.vx, n.vy, n.vz);
      totalDeform += Math.hypot(n.px, n.py, n.pz);
    }

    this.computeBishopFrames();

    this.flux = lerp(this.flux, totalSpeed / NUM_SPINE, 0.16);
    this.deformRatio = clamp((totalDeform / NUM_SPINE) / 0.30, 0, 1);
    ptr.velNdcX *= 0.62;
    ptr.velNdcY *= 0.62;
  }
}
