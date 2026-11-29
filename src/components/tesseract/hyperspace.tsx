"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import {
  heroEnergy,
  heroPointerMove,
  heroPointerReset,
  pulseGains,
  updateHeroEnergy,
} from "./hero-energy";

/* ==================================================================
   GROVE — deep-void energy field behind the marketing hero.
   Ported from the breathing-tesseract prototype: the 4D math
   (edges4, rot4, project, rand) and the per-frame loops are kept
   verbatim; only the mount/render shell changed for Next.js + R3F v9.
   ================================================================== */

/* ------------------------------------------------------------------
   4D MATH  —  rotation / breathing / projection pipeline preserved
   ------------------------------------------------------------------ */
/** one tesseract edge: two 4D endpoints + the axis they differ on */
type Edge = [number[], number[], number];

function edges4(): Edge[] {
  const edges: Edge[] = [];
  for (let axis = 0; axis < 4; axis++)
    for (let mask = 0; mask < 8; mask++) {
      const base = [-1, -1, -1, -1];
      let bit = 0;
      for (let d = 0; d < 4; d++)
        if (d !== axis) base[d] = (mask >> bit++ & 1) ? 1 : -1;
      const a = [...base],
        b = [...base];
      a[axis] = -1;
      b[axis] = 1;
      edges.push([a, b, axis]);
    }
  return edges;
}
const EDGES = edges4();

/* eslint-disable-next-line @typescript-eslint/no-unused-vars -- reference
   implementations, preserved verbatim from the prototype. The per-frame loop
   uses the inlined copies (spin / proj) instead. */
function rot4(v: number[], t: number, s: number): number[] {
  let [x, y, z, w] = v;
  const a = t * s * 0.45,
    b = t * s * 0.33 + 0.5,
    c = t * s * 0.21;
  let C = Math.cos(a),
    S = Math.sin(a),
    q = x * C - w * S;
  w = x * S + w * C;
  x = q;
  C = Math.cos(b);
  S = Math.sin(b);
  q = y * C - z * S;
  z = y * S + z * C;
  y = q;
  C = Math.cos(c);
  S = Math.sin(c);
  q = z * C - w * S;
  w = z * S + w * C;
  z = q;
  return [x, y, z, w];
}
/* eslint-disable-next-line @typescript-eslint/no-unused-vars -- see rot4 */
function project(v: number[], persp: number, scale: number): number[] {
  const d = persp + 3,
    f = d / Math.max(d - v[3], 0.42);
  return [v[0] * f * scale * 0.035, v[1] * f * scale * 0.035, v[2] * f * scale * 0.035, f];
}
function rand(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* the 16 tesseract vertices (-1/-1/-1/-1 .. 1/1/1/1) */
const VERTS: number[][] = (() => {
  const v: number[][] = [];
  for (let m = 0; m < 16; m++) {
    const p: number[] = [];
    for (let d = 0; d < 4; d++) p.push((m >> d & 1) ? 1 : -1);
    v.push(p);
  }
  return v;
})();

/* ------------------------------------------------------------------
   ENERGY-FIELD LOOK CONSTANTS
   ------------------------------------------------------------------ */
const VOID = "#0a0320"; // deep indigo void backdrop
const SHELL_R = 2.62; // 3-sphere radius — tesseract corners sit at |v|=2
const SHELL_N = 1600; // fine dust motes on the boundary shell
const BEADS = 170; // twinkling particle beads per edge
const RSEG = 22; // segments per curved energy ribbon
const RW = 0.045; // ribbon width (world units)
const SPARK_NEAR = 300; // point-size attenuation constant

/* per-frame scratch buffers — the hot loop runs allocation-free */
const R = [0, 0, 0, 0],
  P = [0, 0, 0, 0],
  A4 = [0, 0, 0, 0],
  B4 = [0, 0, 0, 0],
  C4 = [0, 0, 0, 0];
const RIBPTS = new Float64Array((RSEG + 1) * 3);

/* inlined rot4() — writes the rotated 4D point into `o` */
function spin(
  x: number,
  y: number,
  z: number,
  w: number,
  cA: number,
  sA: number,
  cB: number,
  sB: number,
  cC: number,
  sC: number,
  o: number[],
) {
  const nx = x * cA - w * sA,
    w0 = x * sA + w * cA;
  const ny = y * cB - z * sB,
    z1 = y * sB + z * cB;
  o[0] = nx;
  o[1] = ny;
  o[2] = z1 * cC - w0 * sC;
  o[3] = z1 * sC + w0 * cC;
}
/* inlined project() — writes the projected 3D point + depth factor into `o` */
/* pointer tilt — rotates the XW / YW planes in place, allocation-free, so the
   cursor leans the whole field the way it leans the tesseract core */
function tilt4(o: number[], cXW: number, sXW: number, cYW: number, sYW: number) {
  const x = o[0],
    w = o[3];
  o[0] = x * cXW - w * sXW;
  o[3] = x * sXW + w * cXW;
  const y = o[1],
    w2 = o[3];
  o[1] = y * cYW - w2 * sYW;
  o[3] = y * sYW + w2 * cYW;
}
function proj(v: number[], d: number, sk: number, o: number[]) {
  const f = d / Math.max(d - v[3], 0.42);
  o[0] = v[0] * f * sk;
  o[1] = v[1] * f * sk;
  o[2] = v[2] * f * sk;
  o[3] = f;
}

/* soft additive glow sprite texture for the radial aura */
function auraTexture(): THREE.CanvasTexture {
  const s = 256,
    c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d");
  if (!g) return new THREE.CanvasTexture(c);
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, "rgba(255,255,255,0.60)");
  grd.addColorStop(0.22, "rgba(196,176,255,0.24)");
  grd.addColorStop(0.52, "rgba(96,120,255,0.075)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* additive spark material — round, colour-mapped, per-point size + twinkle */
function sparkMaterial({
  tw,
  fall,
  boost,
}: {
  tw: boolean;
  fall: number;
  boost: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixel: { value: 1 },
      uTime: { value: 0 },
      uTw: { value: tw ? 1 : 0 },
      uFall: { value: fall },
      uBoost: { value: boost },
    },
    vertexShader: `
      attribute float aSize;
      attribute vec2 aPhase;
      attribute vec3 aCol;
      uniform float uPixel, uTime, uTw;
      varying vec3 vColor;
      varying float vTw;
      void main(){
        vColor = aCol;
        float s = 0.5 + 0.5 * sin(uTime * (1.9 + aPhase.y * 0.22) + aPhase.x + aPhase.y);
        vTw = mix(1.0, 0.32 + 0.68 * pow(s, 2.4), uTw);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixel * (${SPARK_NEAR.toFixed(1)} / max(0.001, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uFall, uBoost;
      varying vec3 vColor;
      varying float vTw;
      void main(){
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float a = pow(max(0.0, 1.0 - d), uFall);
        gl_FragColor = vec4(vColor * vTw * uBoost * a, a);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
}

/* billboarded energy-ribbon material — soft gaussian across the strip */
function ribbonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aside;
      attribute vec3 aCol;
      varying vec3 vCol;
      varying float vSide;
      void main(){
        vCol = aCol;
        vSide = aside;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vCol;
      varying float vSide;
      void main(){
        float w = 1.0 - vSide * vSide;
        gl_FragColor = vec4(vCol * w * w, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function pointGeometry(
  pos3: Float32Array,
  col: Float32Array,
  size: Float32Array,
  phase: Float32Array,
): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos3, 3));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 2));
  const fill = new THREE.Vector3(0, 0, 0);
  g.boundingSphere = new THREE.Sphere(fill, 14); // generous: everything is frustumCulled={false}
  return g;
}

/* live "hover-capable pointer" probe — drag-to-orbit only where a mouse
   exists, so touch devices keep ordinary page scrolling over the hero */
function useFinePointer(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    if (typeof window.matchMedia !== "function") return () => {};
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const getSnapshot = useCallback(
    () =>
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
        : false,
    [],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/* ==================================================================
   the whole energy field — one render loop for all layers
   ================================================================== */
function Hyperspace({
  size,
  speed: speedBase,
  breath: breathBase,
  persp,
  haze,
  reduced,
}: {
  size: number;
  speed: number;
  breath: number;
  persp: number;
  haze: number;
  reduced: boolean;
}) {
  const tex = useMemo(() => auraTexture(), []);

  /* ---- 1. outer hypersphere boundary shell (3-sphere dust) ---- */
  const shell = useMemo(() => {
    const N = SHELL_N;
    const base = new Float32Array(N * 4),
      pos = new Float32Array(N * 3),
      col = new Float32Array(N * 3),
      sz = new Float32Array(N),
      ph = new Float32Array(N * 2);
    const palette = [new THREE.Color("#38bdf8"), new THREE.Color("#818cf8"), new THREE.Color("#a855f7")];
    for (let i = 0; i < N; i++) {
      /* w biased toward 0 => dust crowds the projected spherical rim;
         a quarter of the motes spread deeper for translucent interior depth */
      const rim = i % 4 !== 0,
        u = rand(i * 3.0 + 2.0) * 2 - 1;
      const w = Math.sign(u) * Math.pow(Math.abs(u), rim ? 3.0 : 1.5) * SHELL_R;
      const rr = Math.sqrt(Math.max(0, SHELL_R * SHELL_R - w * w)) * (0.965 + 0.07 * rand(i * 5.0 + 11.0));
      const a = rand(i * 7.0 + 21.0) * Math.PI * 2,
        b = Math.asin(2 * rand(i * 11.0 + 31.0) - 1);
      base[i * 4] = Math.cos(b) * Math.cos(a) * rr;
      base[i * 4 + 1] = Math.cos(b) * Math.sin(a) * rr;
      base[i * 4 + 2] = Math.sin(b) * rr;
      base[i * 4 + 3] = w;
      const c = palette[Math.floor(rand(i * 3.0 + 2.5) * 3) % 3],
        k = (rim ? 0.5 : 0.3) + 0.5 * rand(i * 13.0 + 41.0);
      col[i * 3] = c.r * k;
      col[i * 3 + 1] = c.g * k;
      col[i * 3 + 2] = c.b * k;
      sz[i] = (0.7 + 1.1 * rand(i * 17.0 + 51.0)) * (rim ? 0.072 : 0.056);
      ph[i * 2] = rand(i * 19.0 + 61.0) * 6.283;
      ph[i * 2 + 1] = rand(i * 23.0 + 71.0) * 6.283;
    }
    return { N, base, pos, col, sz, ph };
  }, []);
  const shellGeo = useMemo(() => pointGeometry(shell.pos, shell.col, shell.sz, shell.ph), [shell]);

  /* ---- 2a. curved energy ribbons along all 32 edges ---- */
  const ribbon = useMemo(() => {
    const E = EDGES.length,
      V = E * (RSEG + 1) * 2;
    const pos = new Float32Array(V * 3),
      col = new Float32Array(V * 3),
      aside = new Float32Array(V);
    const idx = new Uint32Array(E * RSEG * 6);
    let ii = 0;
    EDGES.forEach(([, , axis], ei) => {
      const c = new THREE.Color().setHSL(0.56 + axis * 0.075, 0.9, 0.42);
      const base = ei * (RSEG + 1) * 2;
      for (let j = 0; j <= RSEG; j++) {
        const u = j / RSEG;
        const taper = 0.14 + 0.86 * Math.pow(Math.sin(Math.PI * u), 0.6);
        const v0 = base + j * 2,
          v1 = v0 + 1;
        for (const v of [v0, v1]) {
          pos[v * 3] = 0;
          pos[v * 3 + 1] = 0;
          pos[v * 3 + 2] = 0;
          col[v * 3] = c.r * taper * 0.9;
          col[v * 3 + 1] = c.g * taper * 0.9;
          col[v * 3 + 2] = c.b * taper * 0.9;
        }
        aside[v0] = -1;
        aside[v1] = 1;
      }
      for (let j = 0; j < RSEG; j++) {
        const v0 = base + j * 2,
          v1 = v0 + 1,
          v2 = base + (j + 1) * 2,
          v3 = v2 + 1;
        idx[ii++] = v0;
        idx[ii++] = v1;
        idx[ii++] = v2;
        idx[ii++] = v1;
        idx[ii++] = v3;
        idx[ii++] = v2;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aside", new THREE.BufferAttribute(aside, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 14);
    return { V, pos, col, aside, idx, geo: g };
  }, []);

  /* ---- 2b. twinkling particle beads along every edge ---- */
  const beads = useMemo(() => {
    const N = EDGES.length * BEADS;
    const base = new Float32Array(N * 4),
      pos = new Float32Array(N * 3),
      col = new Float32Array(N * 3),
      sz = new Float32Array(N),
      ph = new Float32Array(N * 2);
    let i = 0;
    EDGES.forEach(([a, b, axis], ei) => {
      const c = new THREE.Color().setHSL(0.56 + axis * 0.075, 0.95, 0.62);
      for (let j = 0; j < BEADS; j++, i++) {
        const u = j / (BEADS - 1);
        for (let k = 0; k < 4; k++) base[i * 4 + k] = a[k] + (b[k] - a[k]) * u;
        const v = 0.7 + 0.45 * rand(i * 3.0 + 7.0);
        col[i * 3] = c.r * v;
        col[i * 3 + 1] = c.g * v;
        col[i * 3 + 2] = c.b * v;
        sz[i] = (0.65 + 0.85 * rand(i * 5.0 + 13.0)) * 0.05;
        ph[i * 2] = u * 15;
        ph[i * 2 + 1] = ei * 0.7;
      }
    });
    return { N, base, pos, col, sz, ph };
  }, []);
  const beadGeo = useMemo(() => pointGeometry(beads.pos, beads.col, beads.sz, beads.ph), [beads]);

  /* ---- 3. high-intensity vertex node flares (16 projected 4D vertices) ---- */
  const nodes = useMemo(() => {
    const pos = new Float32Array(48),
      csz = new Float32Array(16),
      hsz = new Float32Array(16),
      ccol = new Float32Array(48),
      hcol = new Float32Array(48);
    const shared = new THREE.BufferAttribute(pos, 3);
    const mk = (szArr: Float32Array, colArr: Float32Array) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", shared); // shared => one GPU buffer for both layers
      g.setAttribute("aSize", new THREE.BufferAttribute(szArr, 1));
      g.setAttribute("aCol", new THREE.BufferAttribute(colArr, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 14);
      return g;
    };
    return { pos, csz, hsz, ccol, hcol, coreGeo: mk(csz, ccol), haloGeo: mk(hsz, hcol) };
  }, []);

  const shellMat = useMemo(() => sparkMaterial({ tw: true, fall: 1.6, boost: 1.45 }), []);
  const beadMat = useMemo(() => sparkMaterial({ tw: true, fall: 2.6, boost: 1.3 }), []);
  const coreMat = useMemo(() => sparkMaterial({ tw: false, fall: 3.4, boost: 2.1 }), []);
  const haloMat = useMemo(() => sparkMaterial({ tw: false, fall: 0.85, boost: 0.55 }), []);
  const ribMat = useMemo(() => ribbonMaterial(), []);

  const auraA = useRef<THREE.Sprite>(null),
    auraB = useRef<THREE.Sprite>(null);

  useFrame(({ clock, camera, gl }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1); // clamp after tab-switch stalls
    updateHeroEnergy(dt);
    const t = clock.getElapsedTime();
    const rm = reduced ? 0.12 : 1; // prefers-reduced-motion
    const ts = t * rm;
    /* interaction pulse: hovering a primary CTA / the sample card spins the
       field faster and deepens the breathing wave; it decays on its own */
    const gains = pulseGains(heroEnergy.pulse);
    const speed = speedBase * gains.speed,
      breath = breathBase * gains.breath;
    const bs = 1 + breath * (reduced ? 0.16 : 0.32) * Math.sin(ts * 0.9); // breathing cycle
    /* pointer tilt: leans the XW / YW planes toward the cursor. Reduced motion
       damps it so the field stays calm for visitors who asked for that. */
    const tiltScale = reduced ? 0.35 : 1;
    const txw = heroEnergy.tiltX * tiltScale,
      tyw = heroEnergy.tiltY * tiltScale;
    const cXW = Math.cos(txw),
      sXW = Math.sin(txw),
      cYW = Math.cos(tyw),
      sYW = Math.sin(tyw);
    const cA = Math.cos(ts * speed * 0.45),
      sA = Math.sin(ts * speed * 0.45);
    const cB = Math.cos(ts * speed * 0.33 + 0.5),
      sB = Math.sin(ts * speed * 0.33 + 0.5);
    const cC = Math.cos(ts * speed * 0.21),
      sC = Math.sin(ts * speed * 0.21);
    const hs = 0.2,
      ss = speed * 0.3; // slow shell spin
    const hcA = Math.cos(ts * hs * ss * 0.45),
      hsA = Math.sin(ts * hs * ss * 0.45);
    const hcB = Math.cos(ts * hs * ss * 0.33 + 0.5),
      hsB = Math.sin(ts * hs * ss * 0.33 + 0.5);
    const hcC = Math.cos(ts * hs * ss * 0.21),
      hsC = Math.sin(ts * hs * ss * 0.21);
    const d = persp + 3 + heroEnergy.focal,
      sk = size * 0.035,
      pix = gl.getPixelRatio();

    /* ---------- 1. outer hypersphere boundary shell ---------- */
    {
      const p = shellGeo.attributes.position.array as Float32Array,
        b = shell.base;
      for (let i = 0; i < SHELL_N; i++) {
        const i4 = i * 4,
          i3 = i * 3;
        spin(b[i4] * bs, b[i4 + 1] * bs, b[i4 + 2] * bs, b[i4 + 3] * bs, hcA, hsA, hcB, hsB, hcC, hsC, R);
        tilt4(R, cXW, sXW, cYW, sYW);
        proj(R, d, sk * 1.02, P);
        p[i3] = P[0];
        p[i3 + 1] = P[1];
        p[i3 + 2] = P[2];
      }
      shellGeo.attributes.position.needsUpdate = true;
    }

    /* ---------- 2a. curved energy ribbons ---------- */
    {
      const p = ribbon.pos,
        cxx = camera.position.x,
        cxy = camera.position.y,
        cxz = camera.position.z;
      let vi = 0;
      for (let ei = 0; ei < EDGES.length; ei++) {
        const [a, b, axis] = EDGES[ei],
          ph = ei * 0.9;
        /* arc bulges perpendicular to its own edge, and drifts over time */
        const amp = 0.22 * bs * (0.55 * Math.sin(ts * 1.1 + ph) + 0.3 * Math.sin(ts * 1.9 + ph * 1.7));
        const n = [rand(ei * 3.0 + 0.7) - 0.5, rand(ei * 5.0 + 1.3) - 0.5, rand(ei * 7.0 + 2.9) - 0.5];
        n[axis] = 0;
        let nl = Math.hypot(n[0], n[1], n[2]);
        if (nl < 1e-4) {
          n[0] = 1;
          n[1] = 0;
          n[2] = 0;
          nl = 1;
        }
        const nx0 = n[0] / nl,
          ny0 = n[1] / nl,
          nz0 = n[2] / nl;
        spin(a[0] * bs, a[1] * bs, a[2] * bs, a[3] * bs, cA, sA, cB, sB, cC, sC, A4);
        tilt4(A4, cXW, sXW, cYW, sYW);
        spin(b[0] * bs, b[1] * bs, b[2] * bs, b[3] * bs, cA, sA, cB, sB, cC, sC, B4);
        tilt4(B4, cXW, sXW, cYW, sYW);
        spin(
          (a[0] + b[0]) * 0.5 * bs + nx0 * amp,
          (a[1] + b[1]) * 0.5 * bs + ny0 * amp,
          (a[2] + b[2]) * 0.5 * bs + nz0 * amp,
          (a[3] + b[3]) * 0.5 * bs,
          cA,
          sA,
          cB,
          sB,
          cC,
          sC,
          C4,
        );
        tilt4(C4, cXW, sXW, cYW, sYW);
        /* bezier in 4D first, project each sample afterwards */
        for (let j = 0; j <= RSEG; j++) {
          const u = j / RSEG,
            u0 = (1 - u) * (1 - u),
            u1 = 2 * (1 - u) * u,
            u2 = u * u;
          R[0] = A4[0] * u0 + B4[0] * u1 + C4[0] * u2;
          R[1] = A4[1] * u0 + B4[1] * u1 + C4[1] * u2;
          R[2] = A4[2] * u0 + B4[2] * u1 + C4[2] * u2;
          R[3] = A4[3] * u0 + B4[3] * u1 + C4[3] * u2;
          proj(R, d, sk, P);
          RIBPTS[j * 3] = P[0];
          RIBPTS[j * 3 + 1] = P[1];
          RIBPTS[j * 3 + 2] = P[2];
        }
        for (let j = 0; j <= RSEG; j++) {
          const x = RIBPTS[j * 3],
            y = RIBPTS[j * 3 + 1],
            z = RIBPTS[j * 3 + 2];
          const jp = Math.min(RSEG, j + 1),
            jm = Math.max(0, j - 1);
          const tx = RIBPTS[jp * 3] - RIBPTS[jm * 3],
            ty = RIBPTS[jp * 3 + 1] - RIBPTS[jm * 3 + 1],
            tz = RIBPTS[jp * 3 + 2] - RIBPTS[jm * 3 + 2];
          const vx = cxx - x,
            vy = cxy - y,
            vz = cxz - z;
          let sx = ty * vz - tz * vy,
            sy = tz * vx - tx * vz,
            sz = tx * vy - ty * vx;
          let sl = Math.hypot(sx, sy, sz);
          if (sl < 1e-6) {
            sx = 1;
            sy = 0;
            sz = 0;
            sl = 1;
          }
          sx /= sl;
          sy /= sl;
          sz /= sl;
          for (const s of [-1, 1]) {
            const o = vi * 3;
            p[o] = x + sx * s * RW;
            p[o + 1] = y + sy * s * RW;
            p[o + 2] = z + sz * s * RW;
            vi++;
          }
        }
      }
      ribbon.geo.attributes.position.needsUpdate = true;
    }

    /* ---------- 2b. twinkling particle beads ---------- */
    {
      const p = beadGeo.attributes.position.array as Float32Array,
        b = beads.base;
      for (let i = 0; i < beads.N; i++) {
        const i4 = i * 4,
          i3 = i * 3;
        spin(b[i4] * bs, b[i4 + 1] * bs, b[i4 + 2] * bs, b[i4 + 3] * bs, cA, sA, cB, sB, cC, sC, R);
        tilt4(R, cXW, sXW, cYW, sYW);
        proj(R, d, sk, P);
        p[i3] = P[0];
        p[i3 + 1] = P[1];
        p[i3 + 2] = P[2];
      }
      beadGeo.attributes.position.needsUpdate = true;
    }

    /* ---------- 3. vertex node flares, scaled by 4D depth ---------- */
    {
      const p = nodes.pos,
        csz = nodes.csz,
        hsz = nodes.hsz,
        ccol = nodes.ccol,
        hcol = nodes.hcol;
      const kFar = 1 / (d + 1),
        kNear = 1 / (d - 1); // w = -1 .. +1  =>  far .. near
      for (let i = 0; i < 16; i++) {
        const v = VERTS[i];
        spin(v[0] * bs, v[1] * bs, v[2] * bs, v[3] * bs, cA, sA, cB, sB, cC, sC, R);
        tilt4(R, cXW, sXW, cYW, sYW);
        proj(R, d, sk, P);
        p[i * 3] = P[0];
        p[i * 3 + 1] = P[1];
        p[i * 3 + 2] = P[2];
        const n01 = (P[3] / d - kFar) / (kNear - kFar); // 0 => deep in w, 1 => near in w
        const ks = 0.45 + 1.1 * Math.min(1, Math.max(0, n01)); // depth-driven flare scaling
        csz[i] = 0.3 * ks;
        hsz[i] = 1.3 * ks;
        const cb = 0.7 + 0.9 * n01,
          hb = 0.3 + 0.45 * n01;
        ccol[i * 3] = cb * 0.86;
        ccol[i * 3 + 1] = cb * 0.97;
        ccol[i * 3 + 2] = cb; // white-cyan core
        hcol[i * 3] = hb * 0.64;
        hcol[i * 3 + 1] = hb * 0.38;
        hcol[i * 3 + 2] = hb; // violet / blue bloom
      }
      nodes.coreGeo.attributes.position.needsUpdate = true;
      nodes.coreGeo.attributes.aSize.needsUpdate = true;
      nodes.coreGeo.attributes.aCol.needsUpdate = true;
      nodes.haloGeo.attributes.aSize.needsUpdate = true;
      nodes.haloGeo.attributes.aCol.needsUpdate = true;
    }

    /* ---------- uniforms + aura breathing ---------- */
    shellMat.uniforms.uTime.value = ts;
    beadMat.uniforms.uTime.value = ts;
    shellMat.uniforms.uPixel.value = pix;
    beadMat.uniforms.uPixel.value = pix;
    coreMat.uniforms.uPixel.value = pix;
    haloMat.uniforms.uPixel.value = pix;
    const matA = auraA.current?.material as THREE.SpriteMaterial | undefined;
    if (matA) matA.opacity = haze * 0.46 * (0.9 + 0.1 * Math.sin(ts * 0.9));
    const matB = auraB.current?.material as THREE.SpriteMaterial | undefined;
    if (matB) matB.opacity = haze * 0.13;
  });

  return (
    <>
      {/* soft radial aura behind the boundary shell */}
      <sprite ref={auraA} scale={[7.4, 7.4, 1]} position={[0, 0, -0.6]}>
        <spriteMaterial
          map={tex}
          color={0x8ea2ff}
          transparent
          opacity={haze * 0.46}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
      <sprite ref={auraB} scale={[10.5, 10.5, 1]} position={[0, 0, -1.2]}>
        <spriteMaterial
          map={tex}
          color={0xa855f7}
          transparent
          opacity={haze * 0.1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>

      {/* 1 — outer hypersphere boundary shell */}
      <points frustumCulled={false}>
        <primitive object={shellGeo} attach="geometry" />
        <primitive object={shellMat} attach="material" />
      </points>

      {/* 2a — curved energy ribbons */}
      <mesh frustumCulled={false}>
        <primitive object={ribbon.geo} attach="geometry" />
        <primitive object={ribMat} attach="material" />
      </mesh>

      {/* 2b — particle-beaded edges */}
      <points frustumCulled={false}>
        <primitive object={beadGeo} attach="geometry" />
        <primitive object={beadMat} attach="material" />
      </points>

      {/* 3 — high-intensity vertex node flares */}
      <points frustumCulled={false}>
        <primitive object={nodes.haloGeo} attach="geometry" />
        <primitive object={haloMat} attach="material" />
      </points>
      <points frustumCulled={false}>
        <primitive object={nodes.coreGeo} attach="geometry" />
        <primitive object={coreMat} attach="material" />
      </points>
    </>
  );
}

function Scene({ reduced, orbit }: { reduced: boolean; orbit: boolean }) {
  /* the prototype's Leva panel values, fixed for production */
  const size = 45,
    speed = 0.7,
    breath = 0.35,
    persp = 2.5,
    haze = 0.65;
  return (
    <>
      <color attach="background" args={[VOID]} />
      <Stars
        radius={100}
        depth={60}
        count={2600}
        factor={2.2}
        saturation={0.35}
        fade={!reduced}
        speed={reduced ? 0 : 0.35}
      />
      <Hyperspace size={size} speed={speed} breath={breath} persp={persp} haze={haze} reduced={reduced} />
      <EffectComposer>
        <Bloom intensity={1.5} luminanceThreshold={0.12} luminanceSmoothing={0.25} mipmapBlur />
      </EffectComposer>
      {/* Hero variant: no pan, no zoom (page scrolling must win), drag-to-orbit
          only on hover-capable pointers. */}
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        enableRotate={orbit}
        minDistance={3}
        maxDistance={15}
      />
    </>
  );
}

/**
 * Deep-void hyperspace field for the marketing hero.
 *
 * Renders as a client-only canvas (`next/dynamic` + `ssr: false`) so the
 * marketing route stays a server component, and pauses its frame loop while
 * the hero is scrolled out of view.
 */
export function HyperspaceField({ reduced }: { reduced: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const finePointer = useFinePointer();

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: "12% 0px" },
    );
    io.observe(host);
    return () => io.disconnect();
  }, []);

  /* Passive window-level pointer tracking: the field leans toward the cursor
     wherever it moves across the hero. Values land on the render-free energy
     channel, so a pointermove never re-renders this component. */
  useEffect(() => {
    const onMove = (event: PointerEvent) => heroPointerMove(event.clientX, event.clientY);
    const onLeave = () => heroPointerReset();
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      onLeave();
    };
  }, []);

  return (
    <div className="tesseract-field" ref={hostRef}>
      <Canvas
        camera={{ position: [0, 0, 9], fov: 55 }}
        dpr={[1, 2]}
        frameloop={inView ? "always" : "never"}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <Scene reduced={reduced} orbit={finePointer} />
      </Canvas>
    </div>
  );
}