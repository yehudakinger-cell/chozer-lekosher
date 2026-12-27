// Stick-figure demo animations rendered as SVG, driven by keyframes from exercises.js.
const LEN = { torso: 48, ua: 27, fa: 25, th: 33, sh: 33, neck: 14, head: 10, foot: 11 };
const SVGNS = 'http://www.w3.org/2000/svg';

function dirv(a) { const r = a * Math.PI / 180; return [Math.sin(r), Math.cos(r)]; }

function ik(root, target, l1, l2, s) {
  const dx = target[0] - root[0], dy = target[1] - root[1];
  let d = Math.hypot(dx, dy);
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const th = Math.atan2(dy, dx);
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const a = th + s * Math.acos(Math.max(-1, Math.min(1, c)));
  const j = [root[0] + l1 * Math.cos(a), root[1] + l1 * Math.sin(a)];
  const ex = target[0] - j[0], ey = target[1] - j[1];
  const el = Math.hypot(ex, ey) || 1;
  return [j, [j[0] + ex / el * l2, j[1] + ey / el * l2]];
}

function lerp(a, b, k) {
  if (Array.isArray(a)) return a.map((v, i) => v + ((b ? b[i] : v) - v) * k);
  if (typeof a === 'number') return a + ((typeof b === 'number' ? b : a) - a) * k;
  return k < 0.5 ? a : b;
}

// Minimum-jerk profile (Flash & Hogan 1985): the speed curve of real human point-to-point movement.
function ease(k) { return k * k * k * (10 + k * (6 * k - 15)); }

// angle (0 = down, 90 = right, as in dirv) of the vector a->b, and the shortest blend between two angles
function angOf(a, b) { return Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; }
function angLerp(a, b, k) { return a + ((((b - a) % 360) + 540) % 360 - 180) * k; }
function fk(root, a1, a2, l1, l2) {
  const v1 = dirv(a1), j = [root[0] + v1[0] * l1, root[1] + v1[1] * l1];
  const v2 = dirv(a2);
  return [j, [j[0] + v2[0] * l2, j[1] + v2[1] * l2]];
}

// A limb segment as a tapered capsule with round ends, so the body has volume and joints read as joints.
function capsule(a, b, r1, r2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 0.001;
  const nx = L < .01 ? 1 : -dy / L, ny = L < .01 ? 0 : dx / L, f = v => v.toFixed(1);
  return `M${f(a[0] + nx * r1)},${f(a[1] + ny * r1)}L${f(b[0] + nx * r2)},${f(b[1] + ny * r2)}A${r2},${r2} 0 0 0 ${f(b[0] - nx * r2)},${f(b[1] - ny * r2)}L${f(a[0] - nx * r1)},${f(a[1] - ny * r1)}A${r1},${r1} 0 0 0 ${f(a[0] + nx * r1)},${f(a[1] + ny * r1)}Z`;
}

// Shared gradients: light from the upper left, so every limb looks round, not flat.
function ensureFigDefs() {
  if (document.getElementById('figDefs')) return;
  const s = document.createElementNS(SVGNS, 'svg');
  s.id = 'figDefs'; s.setAttribute('aria-hidden', 'true');
  s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  s.innerHTML = `<defs>
    <linearGradient id="figNear" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6ffa3"/><stop offset=".42" stop-color="#b6f23c"/><stop offset="1" stop-color="#6c9616"/></linearGradient>
    <linearGradient id="figFar" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6f8f30"/><stop offset="1" stop-color="#36491a"/></linearGradient>
    <radialGradient id="figHead" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#f2ffd0"/><stop offset=".45" stop-color="#b6f23c"/><stop offset="1" stop-color="#5f8513"/></radialGradient>
    <radialGradient id="figShadow"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>`;
  document.body.appendChild(s);
}
const FLOOR_Y = 191;
// drawn from the front, not the side: left and right limbs stay close together in depth
const FLAT3D = ['sideleg', 'sideplank', 'extrot', 'armcircle', 'copenhagen'];

function blend(p, q, k) {
  const out = {};
  for (const key in p) {
    if (key === 'd' || key === 'w' || key === 'label') continue;
    out[key] = lerp(p[key], q[key], k);
  }
  return out;
}

function solve(p, oy) {
  const off = pt => [pt[0], pt[1] + oy];
  const hip = off(p.h);
  const td = dirv(p.t);
  const sh = [hip[0] + td[0] * LEN.torso, hip[1] + td[1] * LEN.torso];
  const hdv = dirv(p.t + (p.hd || 0));
  const head = [sh[0] + hdv[0] * LEN.neck, sh[1] + hdv[1] * LEN.neck];
  const eb = p.eb == null ? 1 : p.eb, kb = p.kb == null ? -1 : p.kb;
  // sw: lying on the side and seen from the front, the top shoulder and hip sit above the bottom ones
  // (near = top), instead of side by side in depth
  let n = [td[1], -td[0]]; if (n[1] > 0) n = [-n[0], -n[1]];
  const sw = p.sw || 0, at = (q, k) => [q[0] + n[0] * k, q[1] + n[1] * k];
  const shN = at(sh, sw), shF = at(sh, -sw), hipN = at(hip, sw * .6), hipF = at(hip, -sw * .6);
  const arm = (root, tgt, rot, hz) => {
    if (rot != null) {
      // forearm turned out of the picture: tgt is the elbow, the forearm swings in depth (0 = toward the viewer, 90 = up)
      const v = [tgt[0] - root[0], tgt[1] - root[1]], L = Math.hypot(v[0], v[1]) || 1, r = rot * Math.PI / 180;
      const j = [root[0] + v[0] / L * LEN.ua, root[1] + v[1] / L * LEN.ua];
      const out = [j, [j[0], j[1] - Math.sin(r) * LEN.fa]];
      out.ez = 0; out.hz = Math.cos(r) * LEN.fa;
      return out;
    }
    if (!hz) return ik(root, tgt, LEN.ua, LEN.fa, eb);
    // hand reaching out in depth too (arms in a Y): the bones seen in the picture are shorter
    const k = Math.sqrt(Math.max(.05, 1 - (hz / (LEN.ua + LEN.fa)) ** 2));
    const out = ik(root, tgt, LEN.ua * k, LEN.fa * k, eb);
    out.ez = hz * LEN.ua / (LEN.ua + LEN.fa); out.hz = hz;
    return out;
  };
  const hz = p.hz || [0, 0];
  const armN = arm(shN, off(p.hn), p.rn, hz[0]);
  const armF = arm(shF, off(p.hf || p.hn), p.rf, hz[1]);
  if (p.hw != null) armN.hw = p.hw;  // wrist: hand angle from the forearm line, + = back of the hand up
  const legN = ik(hipN, off(p.fn), LEN.th, LEN.sh, kb);
  const legF = ik(hipF, off(p.ff || p.fn), LEN.th, LEN.sh, kb);
  const fa = p.fa == null ? 90 : p.fa, ffa = p.ffa == null ? fa : p.ffa;
  const toe = (ank, a) => { const v = dirv(a); return [ank[1][0] + v[0] * LEN.foot, ank[1][1] + v[1] * LEN.foot]; };
  return { hip, sh, head, shN, shF, hipN, hipF, armN, armF, legN, legF, toeN: toe(legN, fa), toeF: toe(legF, ffa) };
}

function el(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

class DemoAnim {
  constructor(container, exKey, opts) {
    this.ex = EX[exKey];
    this.a = this.ex.anim;
    this.container = container;
    this.showLabel = !(opts && opts.noLabel);
    container.innerHTML = '';
    const svg = el('svg', { viewBox: '0 0 200 200', class: 'demo-svg' }, container);
    this.svg = svg;
    if (this.showLabel) {
      this.labelEl = document.createElement('div');
      this.labelEl.className = 'demo-label';
      container.appendChild(this.labelEl);
    }
    // 3D body when WebGL is there (fig3d.js); the 2D figure otherwise, and always for the foot diagram
    this.g3 = !this.a.custom && typeof Fig3D !== 'undefined' && Fig3D ? Fig3D.create(container, this.a, FLAT3D.includes(exKey), exKey) : null;
    if (this.g3) {
      svg.remove();
      if (!container.matches('.lib-thumb, .v3-stage') && typeof open3d === 'function') this.addOpen(container, exKey);
    } else {
      this.buildProps();
      if (this.a.custom === 'foot') this.buildFoot(); else this.buildFigure();
    }
    // Real tempo: a slow move that lowers the body (the eccentric) takes longer, and a slow move
    // ends with a short pause at the end of the range instead of bouncing straight back.
    // every frame carries every key, so a value one frame leaves out blends instead of popping at the end
    const fr = this.frames = this.a.custom ? this.a.frames : this.a.frames.map(f => {
      const fa = f.fa == null ? 90 : f.fa;
      return Object.assign({ hd: 0, eb: 1, kb: -1, hf: f.hn, ff: f.fn, ffa: fa }, f, { fa });
    });
    this.dur = fr.map((f, i) => {
      const prev = fr[(i - 1 + fr.length) % fr.length], d = f.d || 500;
      const lowers = f.h && prev.h && f.h[1] - prev.h[1] > 6;
      return d >= 700 && lowers ? Math.round(d * 1.3) : d;
    });
    this.hold = fr.map((f, i) => (f.w || 0) + (!f.w && this.dur[i] >= 700 ? 160 : 0));
    // Cyclic motion sampled densely (walking, running, arm circles) already carries its own timing: it plays
    // linearly, with no tempo, pauses or secondary motion added.
    this.lin = !!this.a.lin;
    if (this.lin) this.hold = fr.map(f => f.w || 0);
    this.total = this.dur.reduce((s, d, i) => s + d + this.hold[i], 0);
    this.tSm = null; this.vSm = 0; this.lastNow = 0; this.lastHipY = null;
    this.t0 = performance.now();
    this.tick = this.tick.bind(this);
    if (opts && opts.still) {
      const f = this.frames[this.frames.length - 1];
      const pose = blend(f, f, 1);
      if (this.a.custom === 'foot') this.drawFoot(pose); else this.drawFigure({ pose, a: f, b: f, k: 1 }, 0);
      return;
    }
    this.running = true;
    requestAnimationFrame(this.tick);
  }
  // a tap on the demo, or on its corner button, opens it on the whole screen
  addOpen(container, exKey) {
    const cv = this.g3.canvas, b = document.createElement('button');
    b.type = 'button'; b.className = 'v3-open'; b.innerHTML = ic('expand'); b.setAttribute('aria-label', 'לפתוח את ההדגמה על כל המסך, לסובב ולקרב');
    b.onclick = () => open3d(exKey); cv.onclick = () => { if (!cv.dragged) open3d(exKey); };
    container.appendChild(b);
  }
  togglePause() {
    const now = performance.now();
    if (this.frozen == null) this.frozen = now - this.t0; else { this.t0 = now - this.frozen; this.frozen = null; }
    return this.frozen != null;
  }
  buildProps() {
    const g = el('g', { class: 'props' }, this.svg);
    (this.a.props || []).forEach(p => {
      if (p === 'floor') el('line', { x1: 4, y1: 191, x2: 196, y2: 191, class: 'prop' }, g);
      if (p === 'wall') el('line', { x1: 141, y1: 60, x2: 141, y2: 191, class: 'prop' }, g);
      if (p === 'wallB') el('line', { x1: 59, y1: 60, x2: 59, y2: 191, class: 'prop' }, g);  // wall behind the body
      if (p === 'step') el('path', { d: 'M70,191 L70,176 L112,176 L112,191', class: 'prop', fill: 'none' }, g);
      if (p === 'lowbench') { // knee-high bench for the Copenhagen plank, open underneath
        el('line', { x1: 148, y1: 159, x2: 198, y2: 159, class: 'prop bar' }, g);
        el('line', { x1: 192, y1: 159, x2: 192, y2: 191, class: 'prop thin' }, g);
      }
      if (p === 'tableL') {
        el('line', { x1: 69, y1: 116, x2: 141, y2: 116, class: 'prop bar' }, g);
        el('line', { x1: 137, y1: 116, x2: 137, y2: 191, class: 'prop thin' }, g);
      }
      if (p === 'bench') el('path', { d: 'M70,191 L70,164 L112,164 L112,191', class: 'prop', fill: 'none' }, g);
      if (p === 'table') {
        el('line', { x1: 136, y1: 132, x2: 198, y2: 132, class: 'prop bar' }, g);
        el('line', { x1: 192, y1: 132, x2: 192, y2: 191, class: 'prop thin' }, g);
      }
      if (p === 'dip') { // parallel bar (or a counter edge) at hand height, seen from the side
        el('line', { x1: 78, y1: 116, x2: 140, y2: 116, class: 'prop bar' }, g);
        el('line', { x1: 134, y1: 116, x2: 134, y2: 198, class: 'prop thin' }, g);
      }
      if (p === 'bar') {
        el('line', { x1: 50, y1: 20, x2: 160, y2: 20, class: 'prop bar' }, g);
        el('line', { x1: 56, y1: 20, x2: 56, y2: 198, class: 'prop thin' }, g);
        el('line', { x1: 154, y1: 20, x2: 154, y2: 198, class: 'prop thin' }, g);
      }
    });
  }
  buildFigure() {
    ensureFigDefs();
    // contact shadow on the floor: darker and tighter the closer the body is to it
    if ((this.a.props || []).includes('floor')) this.shadow = el('ellipse', { class: 'fshadow', cy: FLOOR_Y, ry: 3.6 }, this.svg);
    const far = el('g', { class: 'fig far' }, this.svg);
    const near = el('g', { class: 'fig near' }, this.svg);
    const seg = g => el('path', { class: 'seg' }, g);
    const mk = (g) => ({ up: seg(g), lo: seg(g), end: seg(g) });
    this.farArm = mk(far); this.farLeg = mk(far);
    this.neck = seg(near);
    this.torso = seg(near);
    this.head = el('circle', { r: LEN.head, class: 'head' }, near);
    this.nearLeg = mk(near); this.nearArm = mk(near);
  }
  buildFoot() {
    el('line', { x1: 10, y1: 150, x2: 190, y2: 150, class: 'prop' }, this.svg);
    this.footPath = el('path', { class: 'foot' }, this.svg);
    this.archArrow = el('path', { class: 'arrow' }, this.svg);
    const t = el('text', { x: 100, y: 180, class: 'svgtxt', 'text-anchor': 'middle' }, this.svg);
    t.textContent = 'מבט מהצד הפנימי של כף הרגל';
  }
  frameAt(ms) {
    const fr = this.frames;
    let t = ms % this.total;
    for (let i = 0; i < fr.length; i++) {
      const f = fr[i], prev = fr[(i - 1 + fr.length) % fr.length];
      const d = this.dur[i];
      if (t < d) { const k = this.lin || f.lin ? t / d : ease(t / d); return { pose: blend(prev, f, k), a: prev, b: f, k, label: f.label }; }
      t -= d;
      const w = this.hold[i];
      if (t < w) return { pose: blend(f, f, 1), a: f, b: f, k: 1, label: f.label };
      t -= w;
    }
    const last = fr[fr.length - 1];
    return { pose: blend(last, last, 1), a: last, b: last, k: 1, label: last.label };
  }
  tick(now) {
    if (!this.running) return;
    if (!document.body.contains(this.g3 ? this.g3.canvas : this.svg)) { this.running = false; return; }
    const solo = this.g3 && Fig3D.solo; // a demo open on the whole screen: the one behind it waits
    if (solo && solo !== this.g3 && document.body.contains(solo.canvas)) { requestAnimationFrame(this.tick); return; }
    const fr = this.frameAt(this.frozen != null ? this.frozen : now - this.t0);
    if (this.a.custom === 'foot') this.drawFoot(fr.pose); else this.drawFigure(fr, now);
    if (this.labelEl && fr.label && this.labelEl.textContent !== fr.label) this.labelEl.textContent = fr.label;
    requestAnimationFrame(this.tick);
  }
  // Free limbs swing from their joints (arcs, like a real arm), limbs that stay on the floor or the bar
  // keep inverse kinematics so the hand or foot stays planted.
  // A moving limb swings through the joint angles a body really has: shoulder and hip measured from the body's
  // down axis (extension at most 60 degrees, the rest is flexion), elbow and knee from straight (bending only
  // the way the joint bends). Taking the shortest turn instead can swing an arm back through the torso or
  // bend a knee backward halfway through a move.
  limbAt(sA, sB, sM, key, root, l1, l2, k, tA, tB, tM) {
    const A = sA[key], B = sB[key];
    if (Math.hypot(A[1][0] - B[1][0], A[1][1] - B[1][1]) < 4 || sM[key].hz != null || A.hz != null || B.hz != null) return sM[key];
    const rk = { armN: 'shN', armF: 'shF', legN: 'hipN', legF: 'hipF' }[key], rA = sA[rk], rB = sB[rk];
    const arm = key[0] === 'a';
    const wrap = (x, lo) => ((x - lo) % 360 + 360) % 360 + lo;
    const rel = (r, L, t) => { const a1 = angOf(r, L[0]), a2 = angOf(L[0], L[1]); return [wrap(a1 - t - 180, -60), wrap(arm ? a2 - a1 : a1 - a2, -30)]; };
    const [pA, jA] = rel(rA, A, tA), [pB, jB] = rel(rB, B, tB);
    const a1 = tM + 180 + pA + (pB - pA) * k, j = jA + (jB - jA) * k;
    return fk(root, a1, arm ? a1 + j : a1 - j, l1, l2);
  }
  drawFigure(fr, now) {
    const oy = this.a.oy || 0;
    const p = Object.assign({}, fr.pose);
    // secondary motion, live only: the head trails the torso when it turns and nods with fast vertical moves
    if (now && !this.lin) {
      const dt = Math.min(64, now - (this.lastNow || now)) || 16; this.lastNow = now;
      if (this.tSm == null) this.tSm = p.t;
      this.tSm = angLerp(this.tSm, p.t, 1 - Math.exp(-dt / 110));
      const vy = this.lastHipY == null ? 0 : (p.h[1] - this.lastHipY) / dt; this.lastHipY = p.h[1];
      this.vSm += (vy - this.vSm) * (1 - Math.exp(-dt / 90));
      const lag = Math.max(-9, Math.min(9, angLerp(0, this.tSm - p.t, 1) * 0.7));
      p.hd = (p.hd || 0) + lag + Math.max(-6, Math.min(6, -this.vSm * 50));
    }
    const s = solve(p, oy);
    if (fr.k < 1 && fr.a !== fr.b) {
      const sA = solve(fr.a, oy), sB = solve(fr.b, oy);
      const hw = s.armN.hw;
      const tt = [fr.a.t, fr.b.t, p.t];
      s.armN = this.limbAt(sA, sB, s, 'armN', s.shN, LEN.ua, LEN.fa, fr.k, ...tt);
      s.armF = this.limbAt(sA, sB, s, 'armF', s.shF, LEN.ua, LEN.fa, fr.k, ...tt);
      // fp: the toes stay on the floor on the way into this frame (heels rising), so the legs follow the feet
      if (!fr.b.fp) {
        s.legN = this.limbAt(sA, sB, s, 'legN', s.hipN, LEN.th, LEN.sh, fr.k, ...tt);
        s.legF = this.limbAt(sA, sB, s, 'legF', s.hipF, LEN.th, LEN.sh, fr.k, ...tt);
      }
      if (hw != null) s.armN.hw = hw;
      const fa = p.fa == null ? 90 : p.fa, ffa = p.ffa == null ? fa : p.ffa;
      const toe = (leg, a) => { const v = dirv(a); return [leg[1][0] + v[0] * LEN.foot, leg[1][1] + v[1] * LEN.foot]; };
      s.toeN = toe(s.legN, fa); s.toeF = toe(s.legF, ffa);
    }
    if ((this.a.props || []).includes('floor')) {
      const lim = FLOOR_Y - 2;
      for (const [L, tk] of [[s.legN, 'toeN'], [s.legF, 'toeF']]) {
        const an = L[1], cur = angOf(an, s[tk]);
        if (s[tk][1] <= lim) continue;
        const b = Math.acos(Math.max(-1, Math.min(1, (lim - an[1]) / LEN.foot))) * 180 / Math.PI;
        const pick = Math.abs(angLerp(0, b - cur, 1)) <= Math.abs(angLerp(0, -b - cur, 1)) ? b : -b;
        const v = dirv(pick); s[tk] = [an[0] + v[0] * LEN.foot, an[1] + v[1] * LEN.foot];
      }
    }
    if (this.g3) { this.g3.draw(s, p, now); return; }
    // breathing: the chest swells a little, about 15 breaths a minute
    const br = now && !this.lin ? 1 + 0.06 * Math.sin(now / 4000 * Math.PI * 2) : 1;
    const setArm = (L, ik, root) => {
      L.up.setAttribute('d', capsule(root, ik[0], 4.3, 3.5));
      L.lo.setAttribute('d', capsule(ik[0], ik[1], 3.4, 2.7));
      L.end.setAttribute('d', capsule(ik[1], ik[1], 3.3, 3.3));
    };
    const setLeg = (L, ik, toe, root) => {
      L.up.setAttribute('d', capsule(root, ik[0], 6.4, 4.4));
      L.lo.setAttribute('d', capsule(ik[0], ik[1], 4.3, 3));
      L.end.setAttribute('d', capsule(ik[1], toe, 3.2, 2.3));
    };
    setArm(this.farArm, s.armF, s.shF); setLeg(this.farLeg, s.legF, s.toeF, s.hipF);
    setLeg(this.nearLeg, s.legN, s.toeN, s.hipN); setArm(this.nearArm, s.armN, s.shN);
    // torso stops short of the shoulder point so the arm hangs from the shoulder, not from above it
    const td = dirv(p.t), top = [s.sh[0] - td[0] * 3, s.sh[1] - td[1] * 3];
    this.torso.setAttribute('d', capsule(s.hip, top, 7.4, 8.6 * br));
    this.neck.setAttribute('d', capsule(s.sh, s.head, 3.6, 3.6));
    this.head.setAttribute('cx', s.head[0].toFixed(1)); this.head.setAttribute('cy', s.head[1].toFixed(1));
    if (this.shadow) {
      const xs = [s.hip, s.sh, s.head, s.armN[1], s.armF[1], s.legN[1], s.legF[1], s.toeN, s.toeF];
      const lo = Math.max(...xs.map(q => q[1])), minX = Math.min(...xs.map(q => q[0])), maxX = Math.max(...xs.map(q => q[0]));
      const gap = Math.max(0, FLOOR_Y - lo - 3), near = Math.max(0, 1 - gap / 45);
      this.shadow.setAttribute('cx', ((minX + maxX) / 2).toFixed(1));
      this.shadow.setAttribute('rx', ((maxX - minX) / 2 + 8).toFixed(1));
      this.shadow.style.opacity = (0.35 + 0.65 * near).toFixed(2);
    }
  }
  drawFoot(p) {
    const toe = p.toe, arch = p.arch;
    const d = `M58,150 L44,150 Q30,148 32,132 Q36,110 56,96 L58,30 L92,30 L94,96 Q104,112 ${toe - 40},126 Q${toe - 8},134 ${toe},142 Q${toe + 2},150 ${toe - 6},150 L${toe - 30},150 Q${(toe - 30 + 58) / 2},${150 - arch * 2.2} 58,150 Z`;
    this.footPath.setAttribute('d', d);
    const mx = (toe - 30 + 58) / 2, top = 150 - arch * 1.1;
    this.archArrow.setAttribute('d', `M${mx},160 L${mx},${top + 6} M${mx - 5},${top + 12} L${mx},${top + 5} L${mx + 5},${top + 12}`);
    this.archArrow.style.opacity = Math.min(1, Math.max(0, (arch - 8) / 14));
  }
  stop() { this.running = false; }
}
