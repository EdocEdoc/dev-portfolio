/* The mind: a small neural network that learns one photograph, from random numbers.
   Runs in a Web Worker started by js/cosmos.js. No libraries.

   Input  (x, y) in the picture, spread into FEATS waves
   Hidden LAYERS layers of WIDTH neurons, sine activation
   Output red, green, blue and coverage at that point

   It is trained with Adam on random points of the photo. Nothing is pre-trained: every
   visit starts from different random weights, so no two visits hold the same network. */
"use strict";

const FEATS = 32; // half sine, half cosine
const WIDTH = 48;
const LAYERS = 3;
const OUT = 4;

function createMind(seed) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(6.283185307 * rand());

  // The waves are fixed; the weights between neurons are what it learns
  const waves = new Float32Array(FEATS); // pairs (fx, fy)
  for (let i = 0; i < FEATS / 2; i++) {
    const scale = i < 4 ? 1.1 : i < 10 ? 3.2 : 7;
    waves[i * 2] = gauss() * scale;
    waves[i * 2 + 1] = gauss() * scale;
  }
  const sizes = [FEATS, ...Array(LAYERS).fill(WIDTH), OUT];
  const net = sizes.slice(1).map((o, l) => {
    const i = sizes[l];
    const w = new Float32Array(i * o); // w[input * o + output]
    const b = new Float32Array(o);
    const k = l === sizes.length - 2 ? 0.4 / Math.sqrt(i) : 1.5 / Math.sqrt(i);
    for (let n = 0; n < w.length; n++) w[n] = gauss() * k;
    for (let n = 0; n < o; n++) b[n] = l === sizes.length - 2 ? 0 : (rand() * 2 - 1) * 1.5;
    const zeros = (n) => new Float32Array(n);
    return { i, o, w, b, gw: zeros(i * o), gb: zeros(o), mw: zeros(i * o), vw: zeros(i * o), mb: zeros(o), vb: zeros(o) };
  });
  const params = net.reduce((n, l) => n + l.w.length + l.b.length, 0);
  let step = 0;
  let age = 0; // steps since birth or the last injury, for the learning rate
  let acts = null;
  const kept = {};

  const setup = (B) => {
    acts = kept[B];
    if (acts) return;
    acts = kept[B] = sizes.map((n) => ({ x: new Float32Array(B * n), z: new Float32Array(B * n), d: new Float32Array(B * n) }));
    acts.B = B;
  };

  function forward(xy, B) {
    if (!acts || acts.B !== B) setup(B);
    const h = FEATS / 2;
    const f = acts[0].x;
    for (let b = 0; b < B; b++) {
      const x = xy[b * 2];
      const y = xy[b * 2 + 1];
      for (let i = 0; i < h; i++) {
        const p = 3.14159265 * (waves[i * 2] * x + waves[i * 2 + 1] * y);
        f[b * FEATS + i] = Math.sin(p);
        f[b * FEATS + h + i] = Math.cos(p);
      }
    }
    net.forEach((L, l) => {
      const { i: I, o: O, w, b: bias } = L;
      const X = acts[l].x;
      const Z = acts[l + 1].z;
      const Y = acts[l + 1].x;
      for (let b = 0; b < B; b++) {
        const zo = b * O;
        for (let o = 0; o < O; o++) Z[zo + o] = bias[o];
        for (let i = 0; i < I; i += 4) {
          const x0 = X[b * I + i], x1 = X[b * I + i + 1], x2 = X[b * I + i + 2], x3 = X[b * I + i + 3];
          const a = i * O, c = a + O, d = c + O, e = d + O;
          for (let o = 0; o < O; o++) Z[zo + o] += x0 * w[a + o] + x1 * w[c + o] + x2 * w[d + o] + x3 * w[e + o];
        }
      }
      const last = l === net.length - 1;
      for (let k = 0; k < B * O; k++) Y[k] = last ? 1 / (1 + Math.exp(-Z[k])) : Math.sin(Z[k]);
    });
    return acts[net.length].x;
  }

  function train(xy, want, B) {
    const Y = forward(xy, B);
    const D = acts[net.length].d;
    let loss = 0;
    for (let k = 0; k < B * OUT; k++) {
      const e = Y[k] - want[k];
      loss += e * e;
      D[k] = (2 * e * Y[k] * (1 - Y[k])) / B;
    }
    for (let l = net.length - 1; l >= 0; l--) {
      const { i: I, o: O, w, gw, gb } = net[l];
      const X = acts[l].x;
      const Dn = acts[l + 1].d;
      const Dp = acts[l].d;
      const Zp = acts[l].z;
      gw.fill(0);
      gb.fill(0);
      // Four points at a time: less memory traffic, about twice as fast
      for (let b = 0; b < B; b += 4) {
        const n0 = b * O, n1 = n0 + O, n2 = n1 + O, n3 = n2 + O;
        const p0 = b * I, p1 = p0 + I, p2 = p1 + I, p3 = p2 + I;
        for (let o = 0; o < O; o++) gb[o] += Dn[n0 + o] + Dn[n1 + o] + Dn[n2 + o] + Dn[n3 + o];
        for (let i = 0; i < I; i++) {
          const x0 = X[p0 + i], x1 = X[p1 + i], x2 = X[p2 + i], x3 = X[p3 + i];
          const row = i * O;
          let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
          for (let o = 0; o < O; o++) {
            const d0 = Dn[n0 + o], d1 = Dn[n1 + o], d2 = Dn[n2 + o], d3 = Dn[n3 + o];
            const k = w[row + o];
            gw[row + o] += x0 * d0 + x1 * d1 + x2 * d2 + x3 * d3;
            s0 += k * d0;
            s1 += k * d1;
            s2 += k * d2;
            s3 += k * d3;
          }
          if (l) {
            Dp[p0 + i] = s0 * Math.cos(Zp[p0 + i]);
            Dp[p1 + i] = s1 * Math.cos(Zp[p1 + i]);
            Dp[p2 + i] = s2 * Math.cos(Zp[p2 + i]);
            Dp[p3 + i] = s3 * Math.cos(Zp[p3 + i]);
          }
        }
      }
    }
    step++;
    age++;
    const lr = 0.0009 + 0.0075 * Math.exp(-age / 900);
    const c1 = 1 - 0.9 ** Math.min(step, 2000);
    const c2 = 1 - 0.99 ** Math.min(step, 2000);
    const adam = (p, g, m, v) => {
      for (let n = 0; n < p.length; n++) {
        m[n] += 0.1 * (g[n] - m[n]);
        v[n] += 0.01 * (g[n] * g[n] - v[n]);
        p[n] -= (lr * (m[n] / c1)) / (Math.sqrt(v[n] / c2) + 1e-8);
      }
    };
    net.forEach((L) => {
      adam(L.w, L.gw, L.mw, L.vw);
      adam(L.b, L.gb, L.mb, L.vb);
    });
    return loss / (B * OUT);
  }

  /* An injury: a share of the connections is overwritten with noise */
  function wound(force) {
    let hit = 0;
    net.forEach((L, l) => {
      if (l === net.length - 1) return;
      for (let n = 0; n < L.w.length; n++) {
        if (rand() > force) continue;
        L.w[n] += gauss() * 0.42;
        L.mw[n] = 0;
        hit++;
      }
    });
    age = Math.min(age, 500);
    return hit;
  }

  /* How strongly the first eight neurons of the last hidden layer fire at one point */
  function fire(x, y) {
    forward(new Float32Array([x, y]), 1);
    return Array.from(acts[LAYERS].x.subarray(0, 8));
  }

  return { waves, net, params, train, forward, wound, fire, rand, get step() { return step; } };
}

/* ---------- Worker ---------- */

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  let mind = null;
  let photo = null;
  let awake = true;
  let loss = 1;
  let rest = 0;
  const LIFE = 7000; // enough steps; after this it only works when it is hurt
  let until = LIFE;

  const send = () => {
    const w = mind.net.map((L) => L.w.slice());
    const b = mind.net.map((L) => L.b.slice());
    postMessage({ type: "weights", w, b, step: mind.step, loss, resting: mind.step >= until }, [...w, ...b].map((a) => a.buffer));
  };

  const B = 320;
  const xy = new Float32Array(B * 2);
  const want = new Float32Array(B * OUT);
  // Small lessons first, so a face appears quickly; larger ones once it has the idea
  const size = () => (mind.step < 260 ? 192 : B);
  const batch = (n) => {
    const { w, h, data } = photo;
    for (let b = 0; b < n; b++) {
      let u = mind.rand();
      let v = mind.rand();
      // Most of the attention goes to the face, as ours does
      if (b % 2) {
        u = 0.27 + u * 0.5;
        v = 0.12 + v * 0.55;
      }
      const px = Math.min(w - 1, Math.floor(u * w));
      const py = Math.min(h - 1, Math.floor(v * h));
      const i = (py * w + px) * 4;
      const a = data[i + 3] / 255;
      xy[b * 2] = u * 2 - 1;
      xy[b * 2 + 1] = v * 2 - 1;
      for (let k = 0; k < 3; k++) want[b * OUT + k] = (data[i + k] / 255) * a;
      want[b * OUT + 3] = a;
    }
  };

  const live = () => {
    if (awake && mind && mind.step < until) {
      const t = performance.now();
      while (performance.now() - t < 36) {
        const n = size();
        batch(n);
        const l = mind.train(xy, want, n);
        loss += (l - loss) * (mind.step < 20 ? 0.5 : 0.04);
      }
      send();
    }
    setTimeout(live, awake ? rest : 300);
  };

  onmessage = ({ data }) => {
    if (data.type === "born") {
      photo = data.photo;
      rest = data.rest;
      mind = createMind(data.seed);
      postMessage({ type: "born", waves: mind.waves, params: mind.params });
      send();
      live();
    } else if (data.type === "wound" && mind) {
      const hit = mind.wound(data.force);
      until = Math.max(until, mind.step + 5000);
      postMessage({ type: "wounded", hit });
      send();
    } else if (data.type === "probe" && mind) {
      postMessage({ type: "probe", fire: mind.fire(data.x, data.y) });
    } else if (data.type === "awake") {
      awake = data.awake;
    }
  };
}

if (typeof module !== "undefined") module.exports = { createMind, FEATS, WIDTH, LAYERS, OUT };
