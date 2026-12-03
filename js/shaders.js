// =============================================================================
// CHROME FLUID — SECTION 4: VISUAL & OPTICAL MASTER SHADERS + WEBGL2 RENDERER
// Zero-dependency ES Module
// - 4 Studio Lighting Rigs (512x512x6 HDR Cubemaps with instant <2ms GPU re-bake)
// - 4 Physical Materials (MERCURY, IRIDESCENT, CRYSTAL, OBSIDIAN)
// - Live Camera AR Reflection Blending (Mirror-Ball Projection + Studio Sheen)
// - 160x64 GPU-Displaced Bishop-Frame Manifold + C-infinity Softplus Anti-Pinch
// - Matching High-Gloss MSAA Orbiting Chrome Droplet Renderer (28x20 UV-Sphere)
// =============================================================================

export const MATERIALS = ['MERCURY', 'IRIDESCENT', 'CRYSTAL', 'OBSIDIAN'];
export const LIGHT_RIGS = ['SOFTBOX', 'RING', 'LOUVERS', 'ECLIPSE'];

const MESH_U = 160;   // High-density around ring (2.25 deg/step -> razor-smooth silhouettes)
const MESH_V = 64;    // High-density around tube cross-section -> glass-smooth reflections
const NUM_SPINE = 20; // Coupled plastic-elastic macro physics spine nodes
const WAVE_U = 40;    // Periodic 2D liquid-surface wave simulation grid U
const WAVE_V = 20;    // Periodic 2D liquid-surface wave simulation grid V
const CUBE_SIZE = 512;
const DROP_SEG_U = 28;
const DROP_SEG_V = 20;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, (2 * far * near) * nf, 0
  ]);
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  let yx = zy * xz - zz * xy;
  let yy = zz * xx - zx * xz;
  let yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1
  ]);
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// =============================================================================
// SHADER 1: FULLSCREEN TRIANGLE VERTEX SHADER (FOR CUBEMAP RIG BAKING)
// =============================================================================
const VS_QUAD = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// =============================================================================
// SHADER 2: 4 STUDIO LIGHTING RIG CUBEMAP BAKER (512x512x6 HDR-ENCODED)
//   0: SOFTBOX — Perfected Cinema4D superelliptical monochrome softboxes (zero yellow)
//   1: RING    — Luxury circular studio ring-light halo + crisp side hairlights
//   2: LOUVERS — High-contrast architectural Venetian light slits (chrome zebra bands)
//   3: ECLIPSE — High-drama lunar eclipse crescent rim light & cool silver corona
// =============================================================================
const FS_BAKE_STUDIO_CUBE = `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 fragColor;

uniform int uFace;
uniform int uRig;

vec3 safeNorm(vec3 v, vec3 fb) {
  float l = length(v);
  return l > 1e-6 ? v / l : fb;
}

vec3 cubeDir(int face, vec2 uv) {
  vec2 st = uv * 2.0 - 1.0;
  if (face == 0) return normalize(vec3( 1.0, -st.y, -st.x));
  if (face == 1) return normalize(vec3(-1.0, -st.y,  st.x));
  if (face == 2) return normalize(vec3( st.x,  1.0,  st.y));
  if (face == 3) return normalize(vec3( st.x, -1.0, -st.y));
  if (face == 4) return normalize(vec3( st.x, -st.y,  1.0));
  return                normalize(vec3(-st.x, -st.y, -1.0));
}

// Pole-free superelliptical rounded studio softbox (ZERO sharp 90-degree box corners!)
float softbox(vec3 d, vec3 c, vec3 u, vec3 v, float wu, float wv, float feather) {
  float facing = dot(d, c);
  if (facing <= 0.04) return 0.0;
  vec2 q = vec2(dot(d, u), dot(d, v)) / (0.34 + facing * 0.66);
  float cornerR = min(wu, wv) * 0.72;
  vec2 b = max(vec2(wu, wv) - cornerR, vec2(0.01));
  vec2 p = abs(q) - b;
  float dist = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - cornerR;
  float mask = smoothstep(feather, -feather, dist);
  vec2 nq = q / (vec2(wu, wv) + 0.12);
  float grad = pow(clamp(1.0 - 0.36 * dot(nq, nq), 0.28, 1.0), 1.2);
  return mask * grad * smoothstep(0.04, 0.24, facing);
}

// Rig 0: Perfected Cinema4D / Octane monochrome studio softbox tent (ZERO yellow)
vec3 evalRigSoftbox(vec3 d) {
  // Deep pitch-black negative-fill studio tent (~70% pure obsidian for crisp chrome contrast)
  vec3 col = vec3(0.002, 0.0022, 0.0028);

  // Subtle dark-gunmetal horizon sweep so shadowed curves keep rich 3D volume
  float cyc = exp(-pow((d.y + 0.08) * 3.4, 2.0));
  col += vec3(0.042, 0.045, 0.052) * cyc * (0.35 + 0.65 * smoothstep(-0.5, 0.85, d.z));

  // Delicate curved horizon rim ribbon for sleek liquid contour lines
  float rimBand = exp(-pow((d.y + 0.36) * 28.0, 2.0)) * smoothstep(-0.15, 0.65, d.z);
  col += vec3(0.92, 0.94, 0.98) * rimBand * 0.95;

  // 1. HERO OVERHEAD STUDIO SOFTBOX — giant creamy curved white crest!
  vec3 cTop = normalize(vec3(-0.14, 0.85, 0.51));
  vec3 uTop = safeNorm(cross(vec3(0.0, 0.0, 1.0), cTop), vec3(1.0, 0.0, 0.0));
  vec3 vTop = cross(cTop, uTop);
  float bTop = softbox(d, cTop, uTop, vTop, 0.68, 0.30, 0.085);
  col += vec3(0.99, 0.995, 1.00) * bTop * 2.45;

  // 2. LOWER-FRONT SWEEPING CRESCENT SOFTBOX (bold curved white reflection on lower belly)
  vec3 cLow = normalize(vec3(-0.22, -0.58, 0.78));
  vec3 uLow = normalize(vec3(0.93, -0.20, 0.30));
  vec3 vLow = safeNorm(cross(cLow, uLow), vec3(0.0, 1.0, 0.0));
  uLow = cross(vLow, cLow);
  float bLow = softbox(d, cLow, uLow, vLow, 0.60, 0.21, 0.065);
  // Soft dark studio negative-fill ellipse inside lower curve
  float flag = 1.0 - 0.88 * smoothstep(0.15, 0.05, length(vec2(dot(d, uLow) + 0.14, (dot(d, vLow) + 0.02) * 1.7)));
  col += vec3(0.98, 0.99, 1.00) * bLow * flag * 2.15;

  // 3. RIGHT-SIDE CRISP PLATINUM-SILVER RIM SOFTBOX
  vec3 cRight = normalize(vec3(0.90, 0.14, 0.41));
  vec3 vRight = normalize(vec3(-0.12, 0.98, -0.08));
  vec3 uRight = safeNorm(cross(vRight, cRight), vec3(0.0, 0.0, 1.0));
  vRight = cross(cRight, uRight);
  float bRight = softbox(d, cRight, uRight, vRight, 0.13, 0.54, 0.048);
  col += vec3(0.93, 0.96, 1.00) * bRight * 2.10;

  // 4. LEFT-SIDE CRISP SILVER EDGE KICKER (100% monochrome, ZERO yellow!)
  vec3 cLeft = normalize(vec3(-0.89, 0.12, 0.44));
  vec3 vLeft = normalize(vec3(0.10, 0.99, -0.06));
  vec3 uLeft = safeNorm(cross(vLeft, cLeft), vec3(0.0, 0.0, 1.0));
  vLeft = cross(cLeft, uLeft);
  float bLeft = softbox(d, cLeft, uLeft, vLeft, 0.13, 0.48, 0.052);
  col += vec3(0.96, 0.98, 1.00) * bLeft * 1.65;

  // 5. BACK-TOP CAVITY SOFTBOX (smooth liquid highlights inside central hollow)
  vec3 cBack = normalize(vec3(0.16, 0.58, -0.80));
  vec3 uBack = safeNorm(cross(vec3(0.0, 1.0, 0.0), cBack), vec3(1.0, 0.0, 0.0));
  vec3 vBack = cross(cBack, uBack);
  float bBack = softbox(d, cBack, uBack, vBack, 0.54, 0.20, 0.075);
  col += vec3(0.96, 0.98, 1.00) * bBack * 1.80;

  // 6. VELVETY SILVER-GRAY GRADIENT CARDS (creamy white -> silver -> obsidian transitions)
  vec3 cFill1 = normalize(vec3(0.42, 0.42, 0.80));
  vec3 uF1 = safeNorm(cross(vec3(0.0, 1.0, 0.0), cFill1), vec3(1.0, 0.0, 0.0));
  vec3 vF1 = cross(cFill1, uF1);
  col += vec3(0.28, 0.30, 0.34) * softbox(d, cFill1, uF1, vF1, 0.56, 0.36, 0.32) * 0.45;

  vec3 cFill2 = normalize(vec3(-0.58, -0.22, 0.78));
  vec3 uF2 = safeNorm(cross(vec3(0.0, 1.0, 0.0), cFill2), vec3(1.0, 0.0, 0.0));
  vec3 vF2 = cross(cFill2, uF2);
  col += vec3(0.22, 0.24, 0.27) * softbox(d, cFill2, uF2, vF2, 0.50, 0.32, 0.28) * 0.38;

  return col;
}

// Rig 1: Iconic luxury circular ring-light studio halo facing front-top + crisp side hairlights + deep obsidian negative fill
vec3 evalRigRing(vec3 d) {
  vec3 col = vec3(0.0016, 0.0018, 0.0024);

  // Subtle architectural obsidian-silver floor falloff
  float cyc = exp(-pow((d.y + 0.14) * 4.0, 2.0));
  col += vec3(0.026, 0.029, 0.035) * cyc * (0.25 + 0.75 * smoothstep(-0.4, 0.9, d.z));

  // 1. HERO FRONT-TOP CIRCULAR STUDIO RING-LIGHT HALO (abs(length(q) - r))
  vec3 cRing = normalize(vec3(0.0, 0.34, 0.94));
  vec3 uRing = safeNorm(cross(vec3(0.0, 1.0, 0.0), cRing), vec3(1.0, 0.0, 0.0));
  vec3 vRing = cross(cRing, uRing);
  float facing = dot(d, cRing);
  if (facing > 0.05) {
    vec2 q = vec2(dot(d, uRing), dot(d, vRing)) / (0.36 + facing * 0.64);
    float ringDist = abs(length(q) - 0.52);
    float ringCore = smoothstep(0.072, 0.014, ringDist);
    float ringBloom = exp(-ringDist * 9.5) * 0.34;
    float fMask = smoothstep(0.05, 0.24, facing);
    col += vec3(0.985, 0.992, 1.0) * (ringCore * 2.85 + ringBloom) * fMask;
  }

  // 2. SECONDARY BACK-TOP CAVITY RING HALO (sculpts interior hollow walls)
  vec3 cBackRing = normalize(vec3(0.0, 0.56, -0.83));
  vec3 uBR = safeNorm(cross(vec3(0.0, 1.0, 0.0), cBackRing), vec3(1.0, 0.0, 0.0));
  vec3 vBR = cross(cBackRing, uBR);
  float backFacing = dot(d, cBackRing);
  if (backFacing > 0.05) {
    vec2 qb = vec2(dot(d, uBR), dot(d, vBR)) / (0.38 + backFacing * 0.62);
    float bDist = abs(length(qb) - 0.42);
    float bCore = smoothstep(0.075, 0.018, bDist);
    col += vec3(0.92, 0.95, 1.0) * bCore * 1.65 * smoothstep(0.05, 0.25, backFacing);
  }

  // 3. RIGHT-SIDE CRISP VERTICAL HAIRLIGHT STRIP
  vec3 cHR = normalize(vec3(0.93, 0.16, 0.33));
  vec3 vHR = normalize(vec3(-0.10, 0.99, -0.06));
  vec3 uHR = safeNorm(cross(vHR, cHR), vec3(0.0, 0.0, 1.0));
  vHR = cross(cHR, uHR);
  col += vec3(0.95, 0.98, 1.0) * softbox(d, cHR, uHR, vHR, 0.072, 0.58, 0.032) * 2.35;

  // 4. LEFT-SIDE CRISP VERTICAL HAIRLIGHT STRIP
  vec3 cHL = normalize(vec3(-0.93, 0.14, 0.34));
  vec3 vHL = normalize(vec3(0.10, 0.99, -0.06));
  vec3 uHL = safeNorm(cross(vHL, cHL), vec3(0.0, 0.0, 1.0));
  vHL = cross(cHL, uHL);
  col += vec3(0.94, 0.97, 1.0) * softbox(d, cHL, uHL, vHL, 0.072, 0.54, 0.034) * 2.05;

  // 5. SUBTLE LOWER-FRONT BEAUTY BOUNCE ARC
  vec3 cBot = normalize(vec3(0.0, -0.82, 0.57));
  vec3 uBot = safeNorm(cross(vec3(0.0, 0.0, 1.0), cBot), vec3(1.0, 0.0, 0.0));
  vec3 vBot = cross(cBot, uBot);
  col += vec3(0.62, 0.66, 0.72) * softbox(d, cBot, uBot, vBot, 0.44, 0.12, 0.07) * 0.72;

  return col;
}

// Rig 2: High-contrast architectural Venetian studio light slits (parallel razor-clean curved white louvers)
vec3 evalRigLouvers(vec3 d) {
  vec3 col = vec3(0.0012, 0.0014, 0.0018);

  // Tilted architectural louver normal for graceful sweeping zebra ribbons across the toroid
  vec3 louverAxis = normalize(vec3(0.28, 0.92, 0.27));
  float proj = clamp(dot(d, louverAxis), -1.0, 1.0);
  // Equal-angle latitude coord -> zero distortion, parallel curved slits from pole to pole
  float latAngle = asin(proj);

  // 13 razor-clean parallel Venetian slits separated by deep obsidian gaps
  float wave = cos(latAngle * 26.0);
  float slit = smoothstep(0.32, 0.54, wave);
  // Crisp soft-edged inner luminance gradient inside each louver slat
  float slatCore = smoothstep(0.32, 0.95, wave);

  // Smooth polar-cap taper prevents dot pinching at the two louver poles
  float polarMask = smoothstep(0.985, 0.86, abs(proj));

  // Studio key-to-fill directional hierarchy (front-top slats brighter than back-bottom)
  float keyWeight = mix(0.44, 1.0, smoothstep(-0.65, 0.75, d.z * 0.8 + d.y * 0.45));
  vec3 louverLight = vec3(0.97, 0.985, 1.0) * slit * (0.72 + 0.28 * slatCore) * polarMask * keyWeight * 2.55;
  col += louverLight;

  // Faint secondary grazing architectural bounce between slats so dark bands feel metallic, not flat
  float subtleGap = (1.0 - slit) * polarMask * smoothstep(-0.3, 0.8, d.z) * 0.025;
  col += vec3(0.55, 0.60, 0.68) * subtleGap;

  // Crisp orthogonal side kicker slit to carve silhouette separation
  vec3 cKicker = normalize(vec3(-0.92, 0.08, 0.38));
  vec3 vK = normalize(vec3(0.06, 0.99, -0.05));
  vec3 uK = safeNorm(cross(vK, cKicker), vec3(0.0, 0.0, 1.0));
  vK = cross(cKicker, uK);
  col += vec3(0.94, 0.97, 1.0) * softbox(d, cKicker, uK, vK, 0.055, 0.56, 0.024) * 1.45;

  return col;
}

// Rig 3: High-drama lunar eclipse lighting — pitch-black void + razor-bright curved crescent rim + cool silver corona
vec3 evalRigEclipse(vec3 d) {
  vec3 col = vec3(0.0008, 0.0010, 0.0015);

  // Off-center celestial eclipse axis for sculptural chiaroscuro across the chrome curves
  vec3 cEcl = normalize(vec3(0.24, 0.50, 0.83));
  vec3 uEcl = safeNorm(cross(vec3(0.0, 1.0, 0.0), cEcl), vec3(1.0, 0.0, 0.0));
  vec3 vEcl = cross(cEcl, uEcl);

  float facing = dot(d, cEcl);
  if (facing > -0.15) {
    // Tangent-plane coordinates around the eclipsed sun/moon disc
    vec2 p = vec2(dot(d, uEcl), dot(d, vEcl));
    float rSun = 0.45;
    float rMoon = 0.425;
    vec2 moonOffset = vec2(-0.078, -0.056);

    float dSun = length(p) - rSun;
    float dMoon = length(p - moonOffset) - rMoon;
    float hemi = smoothstep(-0.15, 0.25, facing);

    // 1. Razor-bright curved crescent light (inside bright limb, outside occluding moon disc)
    float crescent = smoothstep(0.024, -0.012, dSun) * smoothstep(-0.010, 0.026, dMoon);
    // Diamond-ring peak on the thickest arc of the crescent
    float diamond = exp(-pow(length(p - normalize(-moonOffset) * rSun) * 4.2, 2.0));
    col += vec3(1.0, 1.0, 1.0) * (crescent * 3.35 + diamond * crescent * 1.45) * hemi;

    // 2. Razor-thin continuous eclipse limb halo around the dark moon edge
    float limb = exp(-pow(abs(dSun) / 0.020, 2.0)) * smoothstep(-0.025, 0.015, dMoon);
    col += vec3(0.90, 0.95, 1.0) * limb * 2.05 * hemi;

    // 3. Subtle cool silver atmospheric corona fanning outward from the eclipse limb
    float outsideMoon = smoothstep(-0.02, 0.06, dMoon);
    float corona = exp(-max(dSun, 0.0) * 5.2) * outsideMoon;
    float outerVeil = exp(-max(dSun, 0.0) * 2.1) * outsideMoon * 0.16;
    col += vec3(0.30, 0.36, 0.48) * (corona * 0.68 + outerVeil) * hemi;
  }

  // 4. Whisper-thin opposite-side silver counter-rim so the shadowed obsidian edge separates cleanly off #000000
  vec3 cCounter = normalize(vec3(-0.78, -0.44, 0.44));
  vec3 vC = normalize(vec3(-0.48, 0.86, 0.16));
  vec3 uC = safeNorm(cross(vC, cCounter), vec3(0.0, 0.0, 1.0));
  vC = cross(cCounter, uC);
  col += vec3(0.76, 0.83, 0.94) * softbox(d, cCounter, uC, vC, 0.052, 0.44, 0.028) * 1.25;

  // 5. Subtle back-cavity silver glint so inner torus curvature catches a fine lunar sheen
  vec3 cBack = normalize(vec3(-0.18, 0.64, -0.75));
  vec3 uB = safeNorm(cross(vec3(0.0, 1.0, 0.0), cBack), vec3(1.0, 0.0, 0.0));
  vec3 vB = cross(cBack, uB);
  col += vec3(0.72, 0.78, 0.88) * softbox(d, cBack, uB, vB, 0.28, 0.08, 0.055) * 0.95;

  return col;
}

void main() {
  vec3 d = cubeDir(uFace, vUv);
  vec3 col;

  if (uRig == 0) {
    col = evalRigSoftbox(d);
  } else if (uRig == 1) {
    col = evalRigRing(d);
  } else if (uRig == 2) {
    col = evalRigLouvers(d);
  } else {
    col = evalRigEclipse(d);
  }

  // Soft HDR compression (exact inverse decoded in FS_CHROME_MESH)
  vec3 enc = col / (1.0 + col * 0.35);
  fragColor = vec4(clamp(enc, 0.0, 1.0), 1.0);
}`;

// =============================================================================
// SHADER 3: 160x64 GPU-DISPLACED BISHOP-FRAME CHROME MANIFOLD VERTEX SHADER
// Preserves C2 periodic cubic B-spline spine, twist-free closed-loop Bishop frame,
// and C-infinity softplus anti-pinch softening (ZERO focal cusps or seams!)
// =============================================================================
const VS_CHROME_MESH = `#version 300 es
precision highp float;
precision highp int;

#define NUM_SPINE 20
#define TWO_PI 6.28318530718

layout(location = 0) in vec2 aUV;

uniform mat4 uViewProj;
uniform vec4 uSpinePos[NUM_SPINE];  // xyz = pos, w = rad
uniform vec4 uSpineMeta[NUM_SPINE]; // xyz = Bishop parallel-transport normal, w = flatAmt
uniform sampler2D uWaveTex;
uniform float uTime;
uniform float uFluteAmp;
uniform float uFluteFreq;
uniform float uFlutePhase;
uniform float uRippleAmp;

out vec3 vWorldPos;
out vec3 vNormal;
out float vInnerMask;
out float vCurvCrevice;

vec3 safeNorm(vec3 v, vec3 fb) {
  float l = length(v);
  return l > 1e-6 ? v / l : fb;
}

void sampleSpine(float u, out vec3 pos, out float rad, out vec3 frameN, out float flatAmt) {
  float f = fract(u) * float(NUM_SPINE);
  int i1 = int(floor(f));
  float t = f - float(i1);

  int i0 = (i1 - 1 + NUM_SPINE) % NUM_SPINE;
  int i2 = (i1 + 1) % NUM_SPINE;
  int i3 = (i1 + 2) % NUM_SPINE;

  float t2 = t * t;
  float t3 = t2 * t;
  float b0 = (1.0 - 3.0 * t + 3.0 * t2 - t3) * (1.0 / 6.0);
  float b1 = (4.0 - 6.0 * t2 + 3.0 * t3) * (1.0 / 6.0);
  float b2 = (1.0 + 3.0 * t + 3.0 * t2 - 3.0 * t3) * (1.0 / 6.0);
  float b3 = t3 * (1.0 / 6.0);

  vec4 p = uSpinePos[i0] * b0 + uSpinePos[i1] * b1 + uSpinePos[i2] * b2 + uSpinePos[i3] * b3;
  pos = p.xyz;
  rad = p.w;

  vec4 m = uSpineMeta[i0] * b0 + uSpineMeta[i1] * b1 + uSpineMeta[i2] * b2 + uSpineMeta[i3] * b3;
  frameN = m.xyz;
  flatAmt = m.w;
}

vec3 evalSurface(float u, float v, out float innerMask, out float foldVal) {
  vec3 cPos, frameHint; float rad, flatAmt;
  sampleSpine(u, cPos, rad, frameHint, flatAmt);

  float hU = 0.012;
  vec3 cNext, cPrev, hN, hP; float rN, fN;
  sampleSpine(u + hU, cNext, rN, hN, fN);
  sampleSpine(u - hU, cPrev, rN, hP, fN);

  vec3 T = safeNorm(cNext - cPrev, vec3(0.0, 1.0, 0.0));
  // Discrete spine curvature vector pointing toward the center of curvature of tight bends
  float ds = max(length(cNext - cPrev) * 0.5, 1e-4);
  vec3 curvVec = (cNext + cPrev - 2.0 * cPos) / (ds * ds);

  // Twist-free orthogonal Bishop frame
  vec3 nFallback = abs(T.x) < 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 N = safeNorm(frameHint - T * dot(frameHint, T), safeNorm(nFallback - T * dot(nFallback, T), vec3(1.0, 0.0, 0.0)));
  vec3 B = safeNorm(cross(T, N), vec3(0.0, 0.0, 1.0));

  float angV = v * TWO_PI;
  float cv = cos(angV);
  float sv = sin(angV);

  // Seamless periodic sculpted cross-section
  float angU = u * TWO_PI;
  float ct = cos(angU + uFlutePhase), st = sin(angU + uFlutePhase);
  vec2 ell = vec2(cv * (1.0 + flatAmt * 0.45), sv * (1.0 - flatAmt * 0.24));
  vec2 rotEll = vec2(ct * ell.x - st * ell.y, st * ell.x + ct * ell.y);

  float flute = sin(angV * uFluteFreq + angU * 2.0 + uFlutePhase) * 0.65
              + cos(angV * 2.0 - angU * 3.0 + uTime * 0.32) * 0.35;
  float dispFlute = flute * uFluteAmp;

  float organic = sin(angU * 3.0 + angV * 2.0 + uTime * 0.42) * 0.011
                + cos(angU * 2.0 - angV * 2.0 - uTime * 0.30) * 0.008;

  float waveSample = (texture(uWaveTex, vec2(fract(u), fract(v))).r - 0.5) * 0.38 * uRippleAmp;

  foldVal = dispFlute + waveSample;
  float baseR = max(0.12, rad + dispFlute + organic + waveSample);

  vec3 rawDir = N * rotEll.x + B * rotEll.y;
  vec3 unitDir = safeNorm(rawDir, N);

  // C-infinity smooth softplus anti-pinch softening (zero derivative kinks or crease lines!)
  float kRaw = dot(unitDir, curvVec);
  float kappaIn = 0.5 * (kRaw + sqrt(kRaw * kRaw + 0.85));
  float antiPinch = 1.0 / (1.0 + kappaIn * baseR * 0.42);
  vec3 offset = rawDir * (baseR * antiPinch);
  vec3 worldP = cPos + offset;

  vec3 toCenter = safeNorm(-cPos, vec3(0.0, 1.0, 0.0));
  innerMask = smoothstep(-0.1, 0.8, dot(unitDir, toCenter));

  return worldP;
}

void main() {
  float innerMask, foldVal;
  vec3 pos = evalSurface(aUV.x, aUV.y, innerMask, foldVal);

  float du = 0.0026;
  float dv = 0.0052;
  float tmp1, tmp2;
  vec3 pU1 = evalSurface(aUV.x + du, aUV.y, tmp1, tmp2);
  vec3 pU0 = evalSurface(aUV.x - du, aUV.y, tmp1, tmp2);
  vec3 pV1 = evalSurface(aUV.x, aUV.y + dv, tmp1, tmp2);
  vec3 pV0 = evalSurface(aUV.x, aUV.y - dv, tmp1, tmp2);

  vec3 cPos, fh; float r0, f0;
  sampleSpine(aUV.x, cPos, r0, fh, f0);
  vec3 outwardFallback = safeNorm(pos - cPos, vec3(0.0, 1.0, 0.0));
  vec3 n = safeNorm(cross(pU1 - pU0, pV1 - pV0), outwardFallback);

  if (dot(n, pos - cPos) < 0.0) n = -n;

  vWorldPos = pos;
  vNormal = n;
  vInnerMask = innerMask;
  vCurvCrevice = clamp(-foldVal * 5.0, 0.0, 1.0);

  gl_Position = uViewProj * vec4(pos, 1.0);
}`;

// =============================================================================
// SHADER 4: LIGHTWEIGHT DROPLET VERTEX SHADER (SHARES FS_CHROME_MESH!)
// Renders orbiting/detached liquid droplets with volume-preserving velocity stretch
// =============================================================================
const VS_DROPLET = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;

uniform mat4 uViewProj;
uniform vec4 uDropPosRad; // xyz = world center, w = radius
uniform vec4 uDropVel;    // xyz = unit velocity axis, w = stretch factor (>= 1.0)

out vec3 vWorldPos;
out vec3 vNormal;
out float vInnerMask;
out float vCurvCrevice;

vec3 safeNorm(vec3 v, vec3 fb) {
  float l = length(v);
  return l > 1e-6 ? v / l : fb;
}

void main() {
  float stretch = max(1.0, uDropVel.w);
  vec3 localPos = aPos;
  vec3 localNorm = aPos;

  if (stretch > 1.001) {
    vec3 dir = safeNorm(uDropVel.xyz, vec3(0.0, 1.0, 0.0));
    float invSqrtS = inversesqrt(stretch);
    vec3 pPar = dir * dot(aPos, dir);
    vec3 pPerp = aPos - pPar;
    localPos = pPar * stretch + pPerp * invSqrtS;
    // Exact inverse-transpose surface normal for volume-preserving liquid ellipsoid
    localNorm = safeNorm(pPar / stretch + pPerp / invSqrtS, aPos);
  }

  vec3 worldPos = uDropPosRad.xyz + localPos * uDropPosRad.w;
  vWorldPos = worldPos;
  vNormal = localNorm;
  vInnerMask = 0.0;
  vCurvCrevice = 0.0;

  gl_Position = uViewProj * vec4(worldPos, 1.0);
}`;

// =============================================================================
// SHADER 5: MASTER OPTICAL FRAGMENT SHADER (SHARED BY MAIN MESH & DROPLETS)
// - 4 Physical Materials: 0=MERCURY, 1=IRIDESCENT, 2=CRYSTAL, 3=OBSIDIAN
// - Inner-Cavity Double-Bounce Self-Reflection
// - Live Camera AR Mirror-Ball Reflection Blending + 22% Studio Sheen
// - ACES Filmic Tone Mapping + 1-LSB Dithering
// =============================================================================
const FS_CHROME_MESH = `#version 300 es
precision highp float;
precision highp int;

#define TWO_PI 6.28318530718

in vec3 vWorldPos;
in vec3 vNormal;
in float vInnerMask;
in float vCurvCrevice;

uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamFwd;
uniform samplerCube uStudioCube;
uniform sampler2D uCamTex;
uniform float uCamMix;
uniform float uLightRot;
uniform float uChromeExposure;
uniform int uMaterial;
uniform float uTime;

out vec4 fragColor;

vec3 safeNorm(vec3 v, vec3 fb) {
  float l = length(v);
  return l > 1e-6 ? v / l : fb;
}

vec3 rotY(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

vec3 sampleStudioHDR(vec3 dir, float lod) {
  vec3 rDir = safeNorm(rotY(dir, uLightRot), vec3(0.0, 1.0, 0.0));
  vec3 enc = textureLod(uStudioCube, rDir, lod).rgb;
  // Exact inverse of soft HDR compression from cubemap baker
  return enc / max(1.0 - enc * 0.35, 0.08);
}

// Distortion-free spherical/mirror-ball projection of live webcam feed
// Horizontally mirrored for natural selfie/room reflection + metallic S-curve contrast
vec3 sampleCamHDR(vec3 dir, float lod) {
  // Transform reflected ray into camera-facing frame (+z points toward viewer/camera)
  vec3 vDir = safeNorm(
    vec3(dot(dir, uCamRight), dot(dir, uCamUp), dot(dir, -uCamFwd)),
    vec3(0.0, 0.0, 1.0)
  );
  float zp = vDir.z + 1.05;
  float m = 2.0 * sqrt(vDir.x * vDir.x + vDir.y * vDir.y + zp * zp);

  // Horizontal mirror (selfie reflection) + top-down WebGL2 video texture Y orientation
  vec2 uv = vec2(0.5 - (vDir.x / m) * 1.18, 0.5 - (vDir.y / m) * 1.18);
  uv = clamp(uv, vec2(0.01), vec2(0.99));

  // Soft 4-tap filter when glossy mip-level is requested (live video textures often lack mipmaps)
  vec3 srgb;
  if (lod > 0.75) {
    float r = 0.011 * clamp(lod, 0.75, 2.5);
    srgb = (
      texture(uCamTex, clamp(uv + vec2( r,  r), 0.01, 0.99)).rgb +
      texture(uCamTex, clamp(uv + vec2(-r,  r), 0.01, 0.99)).rgb +
      texture(uCamTex, clamp(uv + vec2( r, -r), 0.01, 0.99)).rgb +
      texture(uCamTex, clamp(uv + vec2(-r, -r), 0.01, 0.99)).rgb
    ) * 0.25;
  } else {
    srgb = texture(uCamTex, uv).rgb;
  }

  // sRGB -> linear with subtle luxury metallic S-curve contrast
  vec3 lin = pow(max(srgb, vec3(0.0)), vec3(2.2));
  float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  vec3 refined = mix(vec3(lum), lin, 0.88);
  vec3 scurve = smoothstep(vec3(0.02), vec3(0.96), pow(max(refined, vec3(0.0)), vec3(0.86)));
  vec3 camHDR = scurve * (1.28 + 1.65 * pow(clamp(lum, 0.0, 1.0), 1.55));

  // Gentle attenuation on rays pointing away from viewer so shadow-side keeps depth
  float frontMask = smoothstep(-0.85, 0.15, vDir.z);
  return camHDR * mix(0.32, 1.0, frontMask);
}

vec3 sampleEnv(vec3 dir, float lod) {
  vec3 studio = sampleStudioHDR(dir, lod);
  if (uCamMix <= 0.005) {
    return studio;
  }
  vec3 camCol = sampleCamHDR(dir, lod);
  // Keep 22% crisp studio highlight sheen blended on top so even dim rooms still gleam like liquid chrome
  float sLum = dot(studio, vec3(0.2126, 0.7152, 0.0722));
  vec3 studioGleam = studio * smoothstep(0.45, 1.85, sLum);
  vec3 arChrome = camCol * 0.88 + studio * 0.22 + studioGleam * 0.12;
  return mix(studio, arChrome, clamp(uCamMix, 0.0, 1.0));
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 N = safeNorm(vNormal, vec3(0.0, 1.0, 0.0));
  vec3 V = safeNorm(uCamPos - vWorldPos, vec3(0.0, 0.0, 1.0));
  float ndv = clamp(dot(N, V), 0.0, 1.0);

  vec3 R = reflect(-V, N);

  // 1. Primary mirror studio/AR reflection + subtle silky clearcoat sheen
  vec3 envMirror = sampleEnv(R, 0.0);
  vec3 envSheen  = sampleEnv(R, 2.2);
  vec3 envPrimary = mix(envMirror, envSheen, 0.09);

  // 2. Simulated Double-Bounce Inner-Cavity Self-Reflection
  // Inside the central hollow (vInnerMask -> 1), rays bounce off the opposite inner chrome wall!
  vec3 worldDir = safeNorm(vWorldPos, vec3(0.0, 1.0, 0.0));
  vec3 oppNormal = safeNorm(-vWorldPos + N * 0.35, -N);
  vec3 R2 = reflect(R, oppNormal);
  vec3 envBounce = sampleEnv(R2, 0.6) * 0.78;
  float inwardRay = smoothstep(0.25, -0.55, dot(R, worldDir));
  float bounceMix = vInnerMask * inwardRay * 0.78;
  vec3 refl = mix(envPrimary, envBounce, bounceMix);

  // Crevice ambient occlusion deepens liquid folds & inner void walls cleanly
  float ao = 1.0 - vInnerMask * 0.28 - vCurvCrevice * 0.22;
  ao = clamp(ao, 0.42, 1.0);

  vec3 hdr = vec3(0.0);

  if (uMaterial == 0) {
    // -------------------------------------------------------------------------
    // MATERIAL 0: MERCURY — Perfected Pure Monochrome Liquid Platinum-Chrome
    // -------------------------------------------------------------------------
    float f0Base = mix(0.42, 0.96, uChromeExposure);
    vec3 F0 = vec3(f0Base * 0.985, f0Base * 0.992, f0Base * 1.00);
    vec3 fresnel = F0 + (1.0 - F0) * pow(1.0 - ndv, 4.5);

    hdr = refl * fresnel * ao;

    // Crisp pure-silver grazing edge separation so dark curves pop cleanly off #000000
    float rim = pow(1.0 - ndv, 4.8);
    hdr += vec3(0.32, 0.34, 0.38) * rim * (0.45 + 0.55 * uChromeExposure);

  } else if (uMaterial == 1) {
    // -------------------------------------------------------------------------
    // MATERIAL 1: IRIDESCENT — Physical Thin-Film Interference over Dark PVD Titanium
    // cos(2*pi * opticalPath / lambda_RGB) -> sleek pearlescent cyan/violet/silver sheen
    // -------------------------------------------------------------------------
    float nFilm = 1.82;
    float thickness = 435.0
                    + 95.0 * sin(vWorldPos.x * 1.25 + vWorldPos.y * 1.05 - vWorldPos.z * 0.85 + uTime * 0.16)
                    + 45.0 * cos(vWorldPos.y * 1.65 - vWorldPos.x * 0.95 - uTime * 0.12)
                    + vInnerMask * 55.0;
    float sin2T = (1.0 - ndv * ndv) / (nFilm * nFilm);
    float cosThetaT = sqrt(max(1.0 - sin2T, 0.04));
    float opticalPath = 2.0 * nFilm * thickness * cosThetaT;

    vec3 lambdaRGB = vec3(650.0, 532.0, 460.0);
    vec3 interference = 0.5 + 0.5 * cos(TWO_PI * opticalPath / lambdaRGB);

    // Calibrate into refined PVD titanium palette: dark gunmetal -> pearlescent cyan/violet/silver
    vec3 pearlescent = vec3(
      0.56 + 0.36 * interference.r + 0.16 * interference.b,
      0.60 + 0.34 * interference.g + 0.12 * interference.b,
      0.72 + 0.32 * interference.b + 0.10 * interference.g
    );
    // Keep subtle dark-titanium sophistication (never garish neon!)
    float grazing = pow(1.0 - ndv, 3.6);
    float curveSheen = smoothstep(0.08, 0.88, 1.0 - ndv);
    float reflLum = dot(refl, vec3(0.2126, 0.7152, 0.0722));
    // Pure white crisp specular peaks break cleanly through the thin-film interference
    float specPurity = smoothstep(0.95, 2.35, reflLum);

    vec3 pvdTint = mix(vec3(0.66, 0.70, 0.78), pearlescent, 0.42 + 0.44 * curveSheen);
    pvdTint = mix(pvdTint, vec3(0.97, 0.985, 1.0), specPurity * 0.72);

    float f0Ti = mix(0.26, 0.64, uChromeExposure);
    vec3 F_irid = mix(vec3(f0Ti) * pvdTint, mix(vec3(0.96, 0.98, 1.0), pearlescent * 1.12, 0.52), grazing);

    hdr = refl * F_irid * ao;

    // Crisp white specular accent + delicate pearlescent grazing rim
    hdr += envMirror * smoothstep(1.15, 2.45, dot(envMirror, vec3(0.2126, 0.7152, 0.0722))) * 0.28 * ao;
    float rim = pow(1.0 - ndv, 4.4);
    hdr += mix(vec3(0.34, 0.38, 0.48), pearlescent * 0.48, 0.68) * rim * (0.50 + 0.55 * uChromeExposure);

  } else if (uMaterial == 2) {
    // -------------------------------------------------------------------------
    // MATERIAL 2: CRYSTAL — Blown Liquid Crystal Glass with Snell RGB Prism Dispersion
    // F0 = 0.06 -> 1.0 Fresnel + IOR(1.41, 1.45, 1.50) + Internal Caustic Edge Brightening
    // -------------------------------------------------------------------------
    float F_glass = 0.06 + 0.94 * pow(1.0 - ndv, 4.2);

    // Snell refraction with subtle RGB chromatic dispersion (IOR = 1.41, 1.45, 1.50)
    vec3 tR = refract(-V, N, 1.0 / 1.41);
    vec3 tG = refract(-V, N, 1.0 / 1.45);
    vec3 tB = refract(-V, N, 1.0 / 1.50);
    if (dot(tR, tR) < 1e-4) tR = R;
    if (dot(tG, tG) < 1e-4) tG = R;
    if (dot(tB, tB) < 1e-4) tB = R;

    // Primary refracted studio/AR transmission
    vec3 refrPrimary = vec3(
      sampleEnv(tR, 0.15).r,
      sampleEnv(tG, 0.15).g,
      sampleEnv(tB, 0.15).b
    );

    // Second internal curved-wall bounce gives authentic thick blown-crystal depth
    vec3 exitNorm = safeNorm(-worldDir - N * 0.28, -N);
    vec3 tIntR = reflect(tR, exitNorm);
    vec3 tIntG = reflect(tG, exitNorm);
    vec3 tIntB = reflect(tB, exitNorm);
    vec3 refrInternal = vec3(
      sampleEnv(tIntR, 0.35).r,
      sampleEnv(tIntG, 0.35).g,
      sampleEnv(tIntB, 0.35).b
    );

    // Internal caustic edge brightening concentrated along curved glass walls
    float causticCurve = pow(1.0 - ndv, 2.3) * smoothstep(0.01, 0.34, ndv);
    vec3 causticEnv = vec3(
      sampleEnv(safeNorm(tR + N * 0.28, tR), 0.45).r,
      sampleEnv(safeNorm(tG + N * 0.28, tG), 0.45).g,
      sampleEnv(safeNorm(tB + N * 0.28, tB), 0.45).b
    );
    vec3 glassTint = vec3(0.94, 0.98, 1.00);
    vec3 transmission = (refrPrimary * 0.76 + refrInternal * 0.48 + causticEnv * causticCurve * 1.15) * glassTint;

    // Crisp mirror specular highlights gleaming on the outer polished crystal skin
    float mirrorLum = dot(envMirror, vec3(0.2126, 0.7152, 0.0722));
    vec3 crystalSpec = envMirror * smoothstep(0.55, 1.85, mirrorLum) * 0.62;

    float glassAO = mix(0.68, 1.0, ao);
    hdr = ((1.0 - F_glass) * transmission + F_glass * refl * 1.12 + crystalSpec) * glassAO;

    // Luminous optical glass rim with subtle prismatic sheen against #000000
    float rim = pow(1.0 - ndv, 4.2);
    float prismEdge = pow(1.0 - ndv, 6.2);
    hdr += (vec3(0.46, 0.51, 0.58) * rim + vec3(0.16, 0.08, 0.24) * prismEdge) * (0.55 + 0.55 * uChromeExposure);

  } else {
    // -------------------------------------------------------------------------
    // MATERIAL 3: OBSIDIAN — Stealth Ultra-Dark Smoked Volcanic Liquid Chrome
    // Deep mirror-black core (F0 = 0.22) + razor-bright pure-white grazing rims & speculars
    // -------------------------------------------------------------------------
    float f0Obs = mix(0.13, 0.28, uChromeExposure); // ~0.22 at default exposure 0.62
    float fresObs = pow(1.0 - ndv, 3.8);
    float F_obs = f0Obs + (1.0 - f0Obs) * fresObs;

    // Sink midtone reflections into velvety volcanic mirror-black while preserving crisp high-key blades
    vec3 smokedRefl = pow(max(refl, vec3(0.0)), vec3(1.38)) * vec3(0.93, 0.96, 1.0);

    // Knife-sharp pure-white specular highlights
    float mLum = dot(envMirror, vec3(0.2126, 0.7152, 0.0722));
    vec3 knifeSpec = envMirror * smoothstep(0.88, 2.05, mLum) * 1.15;

    hdr = (smokedRefl * F_obs + knifeSpec) * ao;

    // Razor-bright pure-white grazing Fresnel rim
    float rim = pow(1.0 - ndv, 4.6);
    hdr += (vec3(0.58, 0.62, 0.70) + envMirror * 0.72) * rim * (0.60 + 0.55 * uChromeExposure);
  }

  // Exposure calibration + Filmic ACES tone mapping + sRGB gamma
  float expGain = mix(0.68, 1.38, uChromeExposure);
  vec3 col = acesToneMap(hdr * expGain);
  col = pow(col, vec3(1.0 / 2.2));

  // 1-LSB dithering eliminates any 8-bit gradient banding in dark obsidian chrome
  float dither = (hash12(gl_FragCoord.xy + fract(uTime) * 41.0) - 0.5) / 255.0;
  col = clamp(col + dither, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}`;

// =============================================================================
// CHROME SCENE RENDERER — HARDWARE 4x MSAA WEBGL2 ENGINE
// =============================================================================
export class ChromeSceneRenderer {
  constructor(canvas, physics) {
    this.canvas = canvas;
    this.physics = physics;

    const gl = canvas.getContext('webgl2', {
      antialias: true, // Hardware 4x MSAA -> razor-sharp, silky silhouettes
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('WebGL2 not supported');
    this.gl = gl;

    const initRig = (physics && physics.params && typeof physics.params.lightRig === 'number')
      ? physics.params.lightRig
      : 0;
    const initMat = (physics && physics.params && typeof physics.params.material === 'number')
      ? physics.params.material
      : 0;

    this.lightRig = ((initRig | 0) % LIGHT_RIGS.length + LIGHT_RIGS.length) % LIGHT_RIGS.length;
    this.material = ((initMat | 0) % MATERIALS.length + MATERIALS.length) % MATERIALS.length;
    this._lastParamLightRig = physics && physics.params ? physics.params.lightRig : undefined;
    this._lastParamMaterial = physics && physics.params ? physics.params.material : undefined;

    this.progBake = this._createProgram(VS_QUAD, FS_BAKE_STUDIO_CUBE);
    this.progMesh = this._createProgram(VS_CHROME_MESH, FS_CHROME_MESH);
    this.progDrop = this._createProgram(VS_DROPLET, FS_CHROME_MESH);

    this.uBake = {
      uFace: gl.getUniformLocation(this.progBake, 'uFace'),
      uRig: gl.getUniformLocation(this.progBake, 'uRig')
    };

    this.uMesh = this._getSharedUniforms(this.progMesh);
    this.uMesh.uSpinePos = gl.getUniformLocation(this.progMesh, 'uSpinePos');
    this.uMesh.uSpineMeta = gl.getUniformLocation(this.progMesh, 'uSpineMeta');
    this.uMesh.uWaveTex = gl.getUniformLocation(this.progMesh, 'uWaveTex');
    this.uMesh.uFluteAmp = gl.getUniformLocation(this.progMesh, 'uFluteAmp');
    this.uMesh.uFluteFreq = gl.getUniformLocation(this.progMesh, 'uFluteFreq');
    this.uMesh.uFlutePhase = gl.getUniformLocation(this.progMesh, 'uFlutePhase');
    this.uMesh.uRippleAmp = gl.getUniformLocation(this.progMesh, 'uRippleAmp');

    this.uDrop = this._getSharedUniforms(this.progDrop);
    this.uDrop.uDropPosRad = gl.getUniformLocation(this.progDrop, 'uDropPosRad');
    this.uDrop.uDropVel = gl.getUniformLocation(this.progDrop, 'uDropVel');

    this.width = 1;
    this.height = 1;

    this._initStudioCubemap();
    this.waveTex = this._createWaveTexture();
    this.dummyCamTex = this._createDummyTexture();
    this._buildMeshGeometry();
    this._buildDropletGeometry();

    this.spinePosBuf = new Float32Array(NUM_SPINE * 4);
    this.spineMetaBuf = new Float32Array(NUM_SPINE * 4);
    this._camRight = new Float32Array(3);
    this._camUp = new Float32Array(3);
    this._camFwd = new Float32Array(3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);

    this.resize();
    this.setLightRig(this.lightRig);
  }

  _getSharedUniforms(prog) {
    const gl = this.gl;
    const loc = (n) => gl.getUniformLocation(prog, n);
    return {
      uViewProj: loc('uViewProj'),
      uCamPos: loc('uCamPos'),
      uCamRight: loc('uCamRight'),
      uCamUp: loc('uCamUp'),
      uCamFwd: loc('uCamFwd'),
      uStudioCube: loc('uStudioCube'),
      uCamTex: loc('uCamTex'),
      uCamMix: loc('uCamMix'),
      uLightRot: loc('uLightRot'),
      uChromeExposure: loc('uChromeExposure'),
      uMaterial: loc('uMaterial'),
      uTime: loc('uTime')
    };
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile error: ' + log);
    }
    return sh;
  }

  _createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const p = gl.createProgram();
    const vs = this._compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compile(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error('Program link error: ' + log);
    }
    return p;
  }

  _initStudioCubemap() {
    const gl = this.gl;
    const cube = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
    for (let f = 0; f < 6; f++) {
      gl.texImage2D(
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, gl.RGBA8,
        CUBE_SIZE, CUBE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null
      );
    }
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

    this.studioCube = cube;
    this.bakeFbo = gl.createFramebuffer();
    this.emptyVao = gl.createVertexArray();
  }

  _createWaveTexture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, WAVE_U, WAVE_V, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  _createDummyTexture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  _buildMeshGeometry() {
    const gl = this.gl;
    const uVerts = MESH_U + 1;
    const vVerts = MESH_V + 1;
    const uvs = new Float32Array(uVerts * vVerts * 2);

    let ptr = 0;
    for (let j = 0; j < vVerts; j++) {
      const v = j / MESH_V;
      for (let i = 0; i < uVerts; i++) {
        uvs[ptr++] = i / MESH_U;
        uvs[ptr++] = v;
      }
    }

    const indices = new Uint32Array(MESH_U * MESH_V * 6);
    let idx = 0;
    for (let j = 0; j < MESH_V; j++) {
      for (let i = 0; i < MESH_U; i++) {
        const a = j * uVerts + i;
        const b = a + 1;
        const c = a + uVerts;
        const d = c + 1;
        indices[idx++] = a; indices[idx++] = c; indices[idx++] = b;
        indices[idx++] = b; indices[idx++] = c; indices[idx++] = d;
      }
    }
    this.indexCount = indices.length;

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
  }

  _buildDropletGeometry() {
    const gl = this.gl;
    const segU = DROP_SEG_U;
    const segV = DROP_SEG_V;
    const verts = new Float32Array((segU + 1) * (segV + 1) * 3);

    let ptr = 0;
    for (let j = 0; j <= segV; j++) {
      const theta = (j / segV) * Math.PI;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      for (let i = 0; i <= segU; i++) {
        const phi = (i / segU) * Math.PI * 2;
        verts[ptr++] = sinT * Math.cos(phi);
        verts[ptr++] = cosT;
        verts[ptr++] = sinT * Math.sin(phi);
      }
    }

    const row = segU + 1;
    const indices = new Uint16Array(segU * segV * 6);
    let idx = 0;
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        const a = j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices[idx++] = a; indices[idx++] = b; indices[idx++] = c;
        indices[idx++] = b; indices[idx++] = d; indices[idx++] = c;
      }
    }
    this.dropIndexCount = indices.length;

    this.dropVao = gl.createVertexArray();
    gl.bindVertexArray(this.dropVao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
  }

  /**
   * Instantly re-bakes all 6 faces of the 512x512 studio HDR cubemap (< 2ms on GPU)
   * and regenerates trilinear mipmaps for silky clearcoat sheen & inner-cavity bounces.
   * @param {number} index - 0: SOFTBOX, 1: RING, 2: LOUVERS, 3: ECLIPSE
   */
  setLightRig(index) {
    const gl = this.gl;
    const rig = ((index | 0) % LIGHT_RIGS.length + LIGHT_RIGS.length) % LIGHT_RIGS.length;
    this.lightRig = rig;

    if (this.physics && this.physics.params && 'lightRig' in this.physics.params) {
      this.physics.params.lightRig = rig;
      this._lastParamLightRig = rig;
    }

    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bakeFbo);
    gl.viewport(0, 0, CUBE_SIZE, CUBE_SIZE);
    gl.useProgram(this.progBake);
    gl.bindVertexArray(this.emptyVao);
    gl.uniform1i(this.uBake.uRig, rig);

    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.studioCube, 0
      );
      gl.uniform1i(this.uBake.uFace, f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.studioCube);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);

    gl.enable(gl.DEPTH_TEST);
    gl.viewport(0, 0, this.width, this.height);
  }

  /**
   * Switches the active physical optical material shader mode.
   * @param {number} index - 0: MERCURY, 1: IRIDESCENT, 2: CRYSTAL, 3: OBSIDIAN
   */
  setMaterial(index) {
    const mat = ((index | 0) % MATERIALS.length + MATERIALS.length) % MATERIALS.length;
    this.material = mat;

    if (this.physics && this.physics.params && 'material' in this.physics.params) {
      this.physics.params.material = mat;
      this._lastParamMaterial = mat;
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth);
    const cssH = Math.max(1, rect.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.width = Math.max(1, Math.floor(cssW * dpr));
    this.height = Math.max(1, Math.floor(cssH * dpr));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  _bindSharedUniforms(u, viewProj, camPos, camMix, lightRot, chromeExposure, time) {
    const gl = this.gl;
    gl.uniformMatrix4fv(u.uViewProj, false, viewProj);
    gl.uniform3fv(u.uCamPos, camPos);
    gl.uniform3fv(u.uCamRight, this._camRight);
    gl.uniform3fv(u.uCamUp, this._camUp);
    gl.uniform3fv(u.uCamFwd, this._camFwd);
    gl.uniform1i(u.uStudioCube, 1);
    gl.uniform1i(u.uCamTex, 2);
    gl.uniform1f(u.uCamMix, camMix);
    gl.uniform1f(u.uLightRot, lightRot);
    gl.uniform1f(u.uChromeExposure, chromeExposure);
    gl.uniform1i(u.uMaterial, this.material);
    gl.uniform1f(u.uTime, time);
  }

  /**
   * Renders the GPU-displaced liquid chrome manifold and all active detached droplets.
   * @param {{ texture?: WebGLTexture|null, mix?: number } | null} [cameraReflector=null]
   */
  render(cameraReflector = null) {
    const gl = this.gl;
    const ph = this.physics;
    const params = ph.params || {};

    // Auto-sync if caller directly mutated physics.params.lightRig or physics.params.material
    if (typeof params.lightRig === 'number' && params.lightRig !== this._lastParamLightRig) {
      this.setLightRig(params.lightRig);
    }
    if (typeof params.material === 'number' && params.material !== this._lastParamMaterial) {
      this.setMaterial(params.material);
    }

    for (let i = 0; i < NUM_SPINE; i++) {
      const n = ph.nodes[i];
      const o = i * 4;
      this.spinePosBuf[o] = n.x;
      this.spinePosBuf[o + 1] = n.y;
      this.spinePosBuf[o + 2] = n.z;
      this.spinePosBuf[o + 3] = n.rad;

      this.spineMetaBuf[o] = n.nx;
      this.spineMetaBuf[o + 1] = n.ny;
      this.spineMetaBuf[o + 2] = n.nz;
      this.spineMetaBuf[o + 3] = n.flat;
    }

    // Texture unit 0: 40x20 2D fluid wave heightfield
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.waveTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WAVE_U, WAVE_V, gl.RGBA, gl.UNSIGNED_BYTE, ph.waveTexBytes);

    // Texture unit 1: 512x512x6 HDR studio lighting rig cubemap
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.studioCube);

    // Texture unit 2: Optional live AR camera reflection texture
    const hasCam = Boolean(cameraReflector && cameraReflector.texture && cameraReflector.mix > 0.005);
    const camMix = hasCam ? clamp(cameraReflector.mix, 0.0, 1.0) : 0.0;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, hasCam ? cameraReflector.texture : this.dummyCamTex);

    const aspect = this.width / Math.max(1, this.height);
    const proj = mat4Perspective(ph.cam.fovRad, aspect, 0.1, 30.0);
    const view = mat4LookAt(ph.cam.pos, [0, 0, 0], [0, 1, 0]);
    const viewProj = mat4Mul(proj, view);

    // Extract orthonormal camera basis directly from view matrix for mirror-ball AR reflection
    this._camRight[0] = view[0];  this._camRight[1] = view[4];  this._camRight[2] = view[8];
    this._camUp[0]    = view[1];  this._camUp[1]    = view[5];  this._camUp[2]    = view[9];
    this._camFwd[0]   = -view[2]; this._camFwd[1]   = -view[6]; this._camFwd[2]   = -view[10];

    const lightDeg = typeof params.lightDeg === 'number' ? params.lightDeg : 0;
    const chromeExposure = typeof params.chrome === 'number' ? params.chrome : 0.62;
    const rippleAmp = typeof params.ripple === 'number' ? params.ripple : 0.75;
    const lightRot = (ph.lightRigAngle || 0) + (lightDeg * Math.PI) / 180;

    gl.viewport(0, 0, this.width, this.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // -------------------------------------------------------------------------
    // PASS 1: 160x64 GPU-DISPLACED LIQUID CHROME MANIFOLD
    // -------------------------------------------------------------------------
    const u = this.uMesh;
    gl.useProgram(this.progMesh);
    this._bindSharedUniforms(u, viewProj, ph.cam.pos, camMix, lightRot, chromeExposure, ph.time);
    gl.uniform4fv(u.uSpinePos, this.spinePosBuf);
    gl.uniform4fv(u.uSpineMeta, this.spineMetaBuf);
    gl.uniform1i(u.uWaveTex, 0);
    gl.uniform1f(u.uFluteAmp, ph.fluteAmp);
    gl.uniform1f(u.uFluteFreq, ph.fluteFreq);
    gl.uniform1f(u.uFlutePhase, ph.flutePhase);
    gl.uniform1f(u.uRippleAmp, rippleAmp);

    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0);

    // -------------------------------------------------------------------------
    // PASS 2: MATCHING HIGH-GLOSS CHROME ORBITING DROPLETS (SHARED FS_CHROME_MESH)
    // -------------------------------------------------------------------------
    const drops = ph.drops;
    if (drops && drops.length > 0) {
      let boundDropPass = false;
      const ud = this.uDrop;

      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!d || !d.active || d.rad <= 0.005) continue;

        if (!boundDropPass) {
          boundDropPass = true;
          gl.useProgram(this.progDrop);
          this._bindSharedUniforms(ud, viewProj, ph.cam.pos, camMix, lightRot, chromeExposure, ph.time);
          gl.bindVertexArray(this.dropVao);
        }

        const vx = d.vx || 0;
        const vy = d.vy || 0;
        const vz = d.vz || 0;
        const speed = Math.hypot(vx, vy, vz);
        let dx = 0, dy = 1, dz = 0, stretch = 1.0;
        if (speed > 0.08) {
          dx = vx / speed;
          dy = vy / speed;
          dz = vz / speed;
          stretch = 1.0 + clamp(speed * 0.065, 0.0, 0.28);
        }

        gl.uniform4f(ud.uDropPosRad, d.x, d.y, d.z, d.rad);
        gl.uniform4f(ud.uDropVel, dx, dy, dz, stretch);
        gl.drawElements(gl.TRIANGLES, this.dropIndexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    gl.bindVertexArray(null);
  }
}
