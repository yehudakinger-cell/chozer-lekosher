// 3D figure: a skinned human body (fig-body.js) driven by the side-view pose that anim.js solves
// (hip, shoulder, elbows, knees, hands, ankles, toes). The 2D pose says where the contacts and joints are; this file
// turns it into a real skeleton: a spine that curves, shoulder blades that move, 3D elbows and knees, a grip, feet
// that roll over the toes. Units are the pose's own (about 1 cm). three.js r159 UMD build, because the Android
// WebView will not load ES modules from file://.
// One renderer, scene and body are shared by every demo on screen; each demo poses the body, renders,
// and copies the frame into its own 2D canvas. Without WebGL the app keeps the 2D figure.
const Fig3D = (() => {
  if (typeof THREE === 'undefined' || typeof FIG_BODY === 'undefined') return null;
  const T = THREE, V3 = T.Vector3, Q4 = T.Quaternion;
  let R = null, scene, cam, props = {}, gear = {}, sun, sk = null, ready = false;
  const waiting = new Set();  // demos drawn before the textures were decoded: drawn again when they are

  const SCALE = 81;           // pose units per metre
  const HIP_UP = 6;           // the pose's hip point sits below a real hip joint
  const ANKLE_UP = 3;         // and its ankle is closer to the floor than a real ankle in a shoe
  const v3 = (x, y, z) => new V3(x, y, z);
  // world: x right, y up, z toward the viewer's side of the body (near limbs +z, far limbs -z)
  const W = (p, z) => v3(p[0] - 100, 100 - p[1], z || 0);
  const UP = v3(0, 1, 0), FL = 100 - FLOOR_Y, rad = Math.PI / 180;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // how each exercise is really set up, where the side view cannot say: hand and foot width, elbow and knee flare, toes out
  const SET = {
    squat: { foot: 14, toe: 20, knee: .55 }, wallsit: { foot: 12, toe: 8, knee: .2 }, broadjump: { foot: 11, toe: 6, knee: .25 },
    pushup: { hand: 24, elbow: .75, foot: 6 }, pushplus: { hand: 22, elbow: .4, foot: 6 }, bearcrawl: { hand: 19, elbow: .3 }, pike: { hand: 22, elbow: .5, foot: 7 },
    pullup: { hand: 24, elbow: .8, foot: 5 }, wpullup: { hand: 24, elbow: .8, foot: 5 }, negative: { hand: 24, elbow: .8, foot: 5 }, hang: { hand: 22, elbow: .6, foot: 6 }, scappull: { hand: 22, elbow: .6, foot: 6 },
    dips: { hand: 25, elbow: .35, foot: 6 }, wdips: { hand: 25, elbow: .35, foot: 6 }, tablerow: { hand: 22, elbow: .5, back: 7 }, plank: { hand: 17, elbow: .1, foot: 7 },
    run: { foot: 4, curl: .7 }, fifarun: { foot: 4, curl: .7 }, fifacut: { foot: 5, curl: .7 }, walk: { foot: 6 }, carry: { foot: 6, hand: 27 }, ruck: { foot: 7 }, march: { foot: 8, curl: .5 }, extender: { hand: 11 },
    catcamel: { up: 3 }, birddog: { up: 3 }, wristprep: { up: 3 }, hipflex: { up: 2.4 }, nordic: { up: 2.4 }, revnordic: { up: 2.4 }, sideplank: { stack: 1 }, extrot: { stack: 1 }
  };

  // ---------- body ----------
  function decode() {
    const M = FIG_BODY, bin = atob(M.data), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const arr = (C, [o, n]) => new C(buf.buffer, o, n);
    return { bones: M.bones, parts: M.parts.map(p => {
      const g = new T.BufferGeometry(), q = arr(Int16Array, p.pos), pos = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) pos[i] = q[i] / 30000 + (i % 3 === 1 ? .9 : 0);
      const ao = arr(Uint8Array, p.ao), col = new Float32Array(p.n * 3);
      for (let i = 0; i < p.n; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = .35 + .65 * Math.min(1, ao[i] / 215);
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(arr(Int8Array, p.nor), 3, true));
      g.setAttribute('uv', new T.BufferAttribute(arr(Uint16Array, p.uv), 2, true));
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      g.setAttribute('skinIndex', new T.BufferAttribute(arr(Uint8Array, p.si), 4));
      g.setAttribute('skinWeight', new T.BufferAttribute(arr(Uint8Array, p.sw), 4, true));
      g.setIndex(new T.BufferAttribute(arr(Uint16Array, p.ix), 1));
      return [p.name, g];
    }) };
  }
  function buildBody() {
    const D = decode();
    let left = Object.keys(FIG_BODY.tex).length;
    const go = () => { if (ready) return; ready = true; const w = [...waiting]; waiting.clear(); w.forEach(f => f()); };
    // shaders compile beside the app (KHR_parallel_shader_compile), not in the middle of a tap; nothing is drawn before that
    const done = () => { if (--left) return; try { R.compileAsync(scene, cam).then(go, go); } catch (e) { go(); } setTimeout(go, 6000); };
    const tx = (name, srgb) => { const t = new T.TextureLoader().load(FIG_BODY.tex[name], done, undefined, done);
      t.flipY = false; t.anisotropy = 4; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; return t; };
    const clothN = tx('cloth_n');
    const std = o => new T.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o));
    const skin = std({ map: tx('skin', 1), roughness: .58, envMapIntensity: .75 });
    // light that enters skin comes out red around the shadow edge: a cheap wrap term instead of real scattering
    skin.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float nl = dot( normal, directionalLights[0].direction ); float w = clamp( (nl + .45) / 1.45, 0., 1. ) - clamp( nl, 0., 1. );
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3( .55, .16, .09 ) * directionalLights[0].color * w * .16; }
      #endif`); };
    const mats = {
      skin,
      shirt: std({ color: 0xa4dc35, normalMap: clothN, normalScale: new T.Vector2(1.1, 1.1), roughness: .82, envMapIntensity: .55, side: T.DoubleSide }),
      shorts: std({ color: 0x2f3744, normalMap: clothN, normalScale: new T.Vector2(1.2, 1.2), roughness: .8, envMapIntensity: .7, side: T.DoubleSide }),
      shoes: std({ map: tx('shoes', 1), roughness: .6, envMapIntensity: .8 }),
      hair: std({ map: tx('hair', 1), roughness: .62, alphaTest: .2, alphaToCoverage: true, side: T.DoubleSide, envMapIntensity: .7 }),
      brow: std({ map: tx('brow', 1), roughness: .9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
      lash: std({ map: tx('lash', 1), roughness: .9, transparent: true, depthWrite: false, side: T.DoubleSide }),
      eyes: std({ map: tx('eyes', 1), roughness: .12, envMapIntensity: 1.2 })
    };
    FIG_BODY.data = null; // decoded: half a megabyte of text that is no longer needed
    const bones = D.bones.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    const skel = new T.Skeleton(bones, bones.map(() => new T.Matrix4()));
    D.parts.forEach(([n, g]) => { const m = new T.SkinnedMesh(g, mats[n]); m.bindMode = 'detached'; m.frustumCulled = false; m.bind(skel, new T.Matrix4());
      m.castShadow = !/brow|lash|eyes/.test(n); m.receiveShadow = !/brow|lash/.test(n); if (n === 'brow' || n === 'lash') m.renderOrder = 2; scene.add(m); });
    // rest pose, metres: +y up, +z the way the body faces, +x its left
    const ix = {}, rest = [], tail = [], par = [];
    D.bones.forEach(([n, p, h, t], i) => { ix[n] = i; par.push(p); rest.push(v3(...h)); tail.push(v3(...t)); });
    sk = { bones, ix, rest, tail, par, q: bones.map(() => new Q4()), p: bones.map(() => v3()), st: bones.map(() => v3(1, 1, 1)) };
    const at = n => rest[ix[n]];
    sk.hipC = at('thigh_l').clone().add(at('thigh_r')).multiplyScalar(.5);
    sk.shC = at('upperarm_l').clone().add(at('upperarm_r')).multiplyScalar(.5);
    sk.side = {};
    for (const s of ['l', 'r']) {
      const S = sk.side[s] = {};
      const ua = at('lowerarm_' + s).clone().sub(at('upperarm_' + s)), fa = at('hand_' + s).clone().sub(at('lowerarm_' + s));
      S.ua = ua.length(); S.fa = fa.length(); S.uaD = ua.normalize(); S.faD = fa.normalize(); S.armN = S.uaD.clone().cross(S.faD).normalize();
      const th = at('calf_' + s).clone().sub(at('thigh_' + s)), sh = at('foot_' + s).clone().sub(at('calf_' + s));
      S.th = th.length(); S.sh = sh.length(); S.thD = th.normalize(); S.shD = sh.normalize();
      S.fin = at('middle_01_' + s).clone().sub(at('hand_' + s)); S.palm = S.fin.length() * .8; S.fin.normalize();
      const wd = at('index_01_' + s).clone().sub(at('pinky_01_' + s));
      S.pn = S.fin.clone().cross(wd).normalize(); if (S.pn.y > 0) S.pn.negate();
      S.curl = S.fin.clone().cross(S.pn).normalize();
      // the body was modelled with spread fingers: this brings each one back beside its neighbour
      S.close = {}; for (const n of ['index', 'middle', 'ring', 'pinky']) S.close[n] = new Q4().slerp(new Q4().setFromUnitVectors(tail[ix[n + '_01_' + s]].clone().sub(at(n + '_01_' + s)).normalize(), S.fin.clone().addScaledVector(S.pn, .12).normalize()), .8);
      const f = at('ball_' + s).clone().sub(at('foot_' + s)); f.y = 0; S.ftD = f.normalize();
    }
  }

  // ---------- skeleton maths ----------
  const mA = new T.Matrix4(), mB = new T.Matrix4();
  // rotation that takes the frame (a0 along, n0 across) onto (a, n)
  function frameQ(a0, n0, a, n) {
    const y0 = a0, z0 = n0.clone().addScaledVector(a0, -n0.dot(a0)).normalize(), x0 = y0.clone().cross(z0);
    const y1 = a, z1 = n.clone().addScaledVector(a, -n.dot(a)).normalize(), x1 = y1.clone().cross(z1);
    mA.makeBasis(x0, y0, z0); mB.makeBasis(x1, y1, z1);
    return new Q4().setFromRotationMatrix(mB.multiply(mA.transpose()));
  }
  const axQ = (a, r) => new Q4().setFromAxisAngle(a, r);
  const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
  const id = n => sk.ix[n];
  // the world place of a rest point carried by bone i
  const carry = (i, pt) => pt.clone().sub(sk.rest[i]).multiply(sk.st[i]).multiplyScalar(SCALE).applyQuaternion(sk.q[i]).add(sk.p[i]);
  const setB = (n, q, p) => { const i = id(n); sk.q[i].copy(q); sk.p[i].copy(p || carry(sk.par[i], sk.rest[i])); return i; };
  // two bones from a root to a target in 3D, bending toward the pole; the bones give up to a few percent so a limb the
  // pose draws straight is straight here too
  function ik3(root, target, l1, l2, pole, ext) {
    const line = target.clone().sub(root); let d = line.length() || .01; line.divideScalar(d);
    const k = clamp(d / (ext * (l1 + l2)), .9, 1.1); l1 *= k; l2 *= k;
    d = clamp(d, Math.abs(l1 - l2) + .05, (l1 + l2) * .9998);
    const p = pole.clone().addScaledVector(line, -pole.dot(line)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1).addScaledVector(line, -line.z); p.normalize();
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
    const j = root.clone().addScaledVector(line, l1 * c).addScaledVector(p, l1 * s), e = root.clone().addScaledVector(line, d);
    return { j, e, k, n: p.clone().cross(line).normalize(), d1: j.clone().sub(root).normalize(), d2: e.clone().sub(j).normalize() };
  }
  // the side the pose bends a joint to, stable when the limb is straight
  function bendDir(r, j, e, s) {
    const lx = e.x - r.x, ly = e.y - r.y, L = Math.hypot(lx, ly) || 1, ux = lx / L, uy = ly / L;
    const t = (j.x - r.x) * ux + (j.y - r.y) * uy, off = v3(j.x - r.x - ux * t, j.y - r.y - uy * t, (j.z || 0) - (r.z + ((e.z || 0) - r.z) * .5));
    // anim.js ik(): y points down there, so its positive turn is clockwise here
    const q = v3(s * uy, -s * ux, 0), w = clamp(off.length() / 3, 0, 1);
    return off.multiplyScalar(w / (off.length() || 1)).addScaledVector(q, 1 - w).normalize();
  }

  function pose(s, p, o, now) {
    const c = o.set, flat = o.flat, has = o.want;
    const hipA = W(s.hip), shA = W(s.sh), headA = W(s.head);
    const U = shA.clone().sub(hipA).normalize(), F = flat ? v3(0, 0, 1) : v3(U.y, -U.x, 0), Lf = U.clone().cross(F).normalize();
    const base = new Q4().setFromRotationMatrix(mA.makeBasis(Lf, U, F));
    // which real side is the near one: always the right in side view; from the front, the side that lies that way in the picture
    if (o.near == null) {
      if (!flat) o.near = 'r';
      else { const dv = W(s.shN || s.sh).sub(W(s.shF || s.sh)).add(W(s.armN[1]).sub(W(s.armF[1])).multiplyScalar(.2)); o.near = dv.dot(Lf) > 0 ? 'l' : 'r'; }
    }
    const nr = o.near, fr = nr === 'l' ? 'r' : 'l', out = { l: Lf.clone(), r: Lf.clone().negate() };
    const live = now && !o.lin;

    // --- trunk: the pelvis tucks under when the hips fold, the spine curves, the ends stay where the pose puts them
    const fold = L => { const a = W(L[0]).sub(W(L === s.legN ? s.hipN || s.hip : s.hipF || s.hip)).normalize(); return flat ? 0 : Math.atan2(a.dot(F), -a.dot(U)) / rad; };
    const hf = (fold(s.legN) + fold(s.legF)) / 2;
    let cv = clamp((hf - 60) / 70, 0, 1) * .2 - clamp(-hf / 40, 0, 1) * .08 + (p.sp || 0) * 4 / 44;
    cv = clamp(cv, -.62, .62);
    // walking and running: the pelvis turns with the leading leg, the chest turns against it with the arms
    let yp = 0, ys = 0, roll = 0;
    if (o.lin && !flat) {
      const dx = (s.legN[1][0] - s.legF[1][0]) / 60; yp = clamp(dx, -1, 1) * .16; ys = -clamp((s.armN[1][0] - s.armF[1][0]) / -40, -1, 1) * -.17;
      roll = clamp((s.legN[1][1] - s.legF[1][1]) / 24, -1, 1) * .05;
    }
    const ang = [['pelvis', -1, yp], ['spine_01', -.45, yp * .4], ['spine_02', .15, ys * .4], ['spine_03', 1, ys]];
    let hipW = hipA.clone().addScaledVector(U, HIP_UP), shW = shA.clone();
    if (c.up) { hipW.y += c.up; shW.y += c.up; } // kneeling: a real knee has thickness
    if (c.back) { shW.addScaledVector(F, -c.back); hipW.addScaledVector(F, -c.back * .4); } // under a table: a real chest is deeper than the pose's
    const sw = p.sw || 0;
    if (flat && sw) { // on the side: a real body is wider than the pose's, so it rests on the floor instead of in it
      const up = v3(0, 1, 0), wide = Math.abs(Lf.y);
      shW.addScaledVector(up, wide * Math.max(0, 15 - sw)); hipW.addScaledVector(up, wide * Math.max(0, 12 - sw * .6));
    }
    // weight moves over the leg that carries it; a body that holds still is never perfectly still
    if (o.lin && !flat) { const dz = clamp((s.legF[1][1] - s.legN[1][1]) / 16, -1, 1) * -1.5; hipW.z += dz; shW.z += dz * .6; }
    if (live) {
      const w = (a, b, c) => Math.sin(now / a) * .6 + Math.sin(now / b + c) * .4;
      hipW.add(v3(w(1310, 870, 1) * .28, 0, w(1730, 1090, 2) * .4)); shW.add(v3(w(1510, 990, 3) * .4, w(2100, 1270, 0) * .15, w(1870, 1210, 4) * .5));
    }
    const want = shW.clone().sub(hipW), wl = want.length(); let kt = 1, fix = new Q4();
    for (let pass = 0; pass < 3; pass++) {
      ang.forEach(([n, f, y], i) => {
        const q = fix.clone().multiply(base).multiply(axQ(Y, y)).multiply(axQ(X, cv * f)); if (!i && roll) q.multiply(axQ(Z, roll));
        const b = id(n); sk.st[b].set(1, kt, 1); sk.q[b].copy(q);
        if (i) sk.p[b].copy(carry(sk.par[b], sk.rest[b]));
        else { sk.p[b].set(0, 0, 0); const h0 = carry(b, sk.hipC); sk.p[b].copy(hipW).sub(h0); }
      });
      const ch = carry(id('spine_03'), sk.shC).sub(hipW), cl = ch.length();
      kt = clamp(kt * wl / cl, .85, 1.25);
      fix = new Q4().setFromUnitVectors(ch.divideScalar(cl), want.clone().normalize()).multiply(fix);
    }
    const b3 = id('spine_03');
    if (live) { const br = Math.sin(now / 4000 * Math.PI * 2); sk.st[b3].x = 1 + .008 * br; sk.st[b3].z = 1 + .022 * br; } // breathing

    // --- head and neck
    const hu = headA.clone().sub(shA).normalize(), hF = flat ? v3(0, 0, 1) : v3(hu.y, -hu.x, 0);
    const hq = new Q4().setFromRotationMatrix(mA.makeBasis(hu.clone().cross(hF).normalize(), hu, hF));
    setB('neck_01', sk.q[b3].clone().slerp(hq, .5)); setB('head', hq);

    // --- arms
    const parts = [[nr, 1, s.shN || s.sh, s.armN], [fr, -1, s.shF || s.sh, s.armF]];
    for (const [sd, zs, rootA, A] of parts) {
      const S = sk.side[sd], O = out[sd], hz = A.hz || 0, ez = A.ez || 0;
      const r2 = W(rootA), j2 = W(A[0], ez), e2 = W(A[1], hz);
      const dir = e2.clone().sub(r2).normalize();
      // the shoulder blade: up when the arm goes overhead, forward when it reaches forward
      const el = Math.acos(clamp(-dir.dot(U), -1, 1)), fw = dir.dot(F) * .45 + j2.clone().sub(r2).normalize().dot(F) * .55; // a blade also slides back with an elbow that goes behind the body
      const lift = clamp((el - .6) / 2.4, 0, 1) * .34 - (has.has('dip') ? .12 : 0), prot = clamp(fw, -1, 1) * .22 * Math.sin(el);
      const sg = sd === 'l' ? 1 : -1;
      const ci = setB('clavicle_' + sd, sk.q[b3].clone().multiply(axQ(Z, sg * lift)).multiply(axQ(Y, -sg * prot)));
      const root = carry(ci, sk.rest[id('upperarm_' + sd)]);
      // 0 = the hand is in the air, 1 = it bears on the floor; in between it is on its way there
      const fl = has.has('floor') && !(A.ez === 0 && A[0][1] < 178) ? T.MathUtils.smoothstep(A[1][1], 164, 183) : 0, onFloor = fl > .5;
      const grip = has.has('bar') || has.has('dip') || (has.has('tableL') && Math.abs(A[1][1] - 116) < 3);
      const onWall = has.has('wall') && Math.abs(A[1][0] - 141) < 9;
      const bag = o.carry.has('bags');
      const front = flat && Math.abs(Lf.y) < .5; // standing, seen from the front: both arms mirror each other
      const fore = front ? dir.clone() : e2.clone().sub(j2).normalize();
      // where the palm goes, which way the fingers point, which way the palm faces, how closed the fist is
      const w0 = (c.hand || 21) - (o.lin && !bag ? clamp((e2.x - r2.x) / 30, 0, 1) * 9 : 0);
      const tgt = flat ? root.clone().add(e2.clone().sub(r2)).setZ(root.z + hz) : e2.clone().setZ(0).addScaledVector(O, w0).add(v3(0, 0, zs * Math.abs(hz)));
      let fd, pn, curl, lift2 = 0;
      if (grip) {
        curl = 1;
        if (has.has('dip')) { fd = O.clone().multiplyScalar(.8).add(v3(0, -.6, 0)); pn = v3(0, -1, 0).addScaledVector(O, -.4); lift2 = 3; }
        else { fd = v3(0, 1, 0).addScaledVector(F, .25); pn = has.has('tableL') ? F.clone().setY(0).multiplyScalar(-1).add(v3(U.x, 0, 0)) : v3(1, 0, 0); lift2 = 1.4; }
      } else if (onWall) { fd = v3(0, 1, 0); pn = v3(1, 0, 0); curl = .08; tgt.x = 41 - 2; }
      else {
        fd = fore.clone(); if (!flat) fd.addScaledVector(O, .05); if (A.hw) fd.applyAxisAngle(Z, A.hw * rad * (fd.x < 0 ? -1 : 1));
        pn = O.clone().negate().addScaledVector(U, -.3 - 2 * Math.abs(dir.dot(O))); curl = bag ? 1 : p.hw != null ? .75 : c.curl || .36;
        if (bag) fd = v3(0, -1, 0);
      }
      const ortho = () => { fd.normalize(); pn.addScaledVector(fd, -pn.dot(fd)).normalize(); };
      ortho();
      if (fl > 0 && !grip && !onWall) {
        // flat on the floor: fingers go on along a lying forearm, or toward the head under an upright one (decided once per exercise)
        const lie = v3(fore.x, 0, flat ? fore.z : 0), k = 'lie' + sd; if (o[k] == null && fl > .9) o[k] = lie.length() > .7;
        const f1 = o[k] || (o[k] == null && lie.length() > .7) ? lie.normalize() : v3(flat ? .3 : shA.x - hipA.x < -4 ? -1 : 1, 0, flat ? 1 : 0).normalize();
        const q = frameQ(S.fin, S.pn, fd, pn).slerp(frameQ(S.fin, S.pn, f1, v3(0, -1, 0)), fl);
        fd.copy(S.fin).applyQuaternion(q); pn.copy(S.pn).applyQuaternion(q); curl += (.06 - curl) * fl;
        const t1 = flat ? e2.clone() : e2.clone().setZ(0).addScaledVector(O, c.hand || 19); t1.y = Math.max(FL + 2.2, Math.min(t1.y, FL + 9)); if (onFloor && A[1][1] >= 183) t1.y = FL + 2.2;
        tgt.lerp(t1, fl);
      }
      const wrist = tgt.clone().addScaledVector(fd, -S.palm * SCALE * (grip ? .95 : .55)).addScaledVector(pn, -lift2 - .6 * fl);
      const pole = bendDir(r2, j2, e2, p.eb == null ? 1 : p.eb).addScaledVector(O, c.elbow != null ? c.elbow : .22);
      if (front) pole.set(0, -.6, -1); else if (flat) pole.addScaledVector(O, -.22);
      const ext = r2.distanceTo(e2) / (LEN.ua + LEN.fa);
      const reach = root.distanceTo(wrist) / ((S.ua + S.fa) * SCALE); // an arm the pose draws straight is straight here
      let K;
      if (flat && A.ez === 0 && A.hz != null) { // upper arm to a known elbow, forearm turned out of the picture
        const d1 = onFloor ? j2.clone().setY(FL + 4).setX(root.x + (j2.x - r2.x)).sub(root) : j2.clone().sub(r2);
        const L1 = onFloor ? d1.length() : S.ua * SCALE, d2 = fore.clone(); if (onFloor) d2.y = 0; d1.normalize(); d2.normalize();
        const j = root.clone().addScaledVector(d1, L1); fd.copy(d2); if (!onFloor) { curl = .75; pn = Lf.clone().cross(d2).negate(); } pn.addScaledVector(fd, -pn.dot(fd)).normalize();
        K = { j, e: j.clone().addScaledVector(d2, S.fa * SCALE), n: d1.clone().cross(d2).normalize(), d1, d2, k: L1 / S.ua / SCALE };
      } else K = ik3(root, wrist, S.ua * SCALE, S.fa * SCALE, pole, reach / (1 + (clamp(reach, .9, 1.1) - 1) * (grip ? 0 : T.MathUtils.smoothstep(ext, .9, .99) * (1 - fl))));
      sk.p[id('upperarm_' + sd)].copy(root); const ui = id('upperarm_' + sd), li = id('lowerarm_' + sd), hi = id('hand_' + sd);
      sk.q[ui].copy(frameQ(S.uaD, S.armN, K.d1, K.n)); sk.p[li].copy(K.j);
      const q2 = frameQ(S.faD, S.armN, K.d2, K.n), qh = frameQ(S.fin, S.pn, fd, pn);
      // the forearm takes half of the hand's turn, as the two forearm bones do
      const rel = q2.clone().invert().multiply(qh), tw = 2 * Math.atan2(rel.x * S.faD.x + rel.y * S.faD.y + rel.z * S.faD.z, rel.w);
      const twn = ((tw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      sk.q[li].copy(q2).multiply(axQ(S.faD, clamp(twn, -2.4, 2.4) * .55));
      sk.q[hi].copy(qh); sk.p[hi].copy(K.e);
      for (const f of ['index', 'middle', 'ring', 'pinky']) {
        const w = f === 'index' ? .9 : f === 'pinky' ? 1.08 : 1; let a = 0;
        [1.15, 1.45, .9].forEach((m, i) => { a += m * curl * w; setB(`${f}_0${i + 1}_${sd}`, qh.clone().multiply(axQ(S.curl, a)).multiply(S.close[f])); });
      }
      let a = 0; [.35, .5, .6].forEach((m, i) => { a += m * curl; setB(`thumb_0${i + 1}_${sd}`, qh.clone().multiply(axQ(S.curl, a)).multiply(axQ(S.fin, (sd === 'l' ? -1 : 1) * (.55 * clamp((curl - .06) / .2, 0, 1) + curl * .7)))); });
      if (bag) { const g = gear.bags[sd === nr ? 0 : 1]; g.position.copy(tgt).add(v3(0, -1, 0)); }
    }

    // --- legs
    for (const [sd, zs, rootA, A, toe] of [[nr, 1, s.hipN || s.hip, s.legN, s.toeN], [fr, -1, s.hipF || s.hip, s.legF, s.toeF]]) {
      const S = sk.side[sd], O = out[sd];
      const root = carry(id('pelvis'), sk.rest[id('thigh_' + sd)]);
      const r2 = W(rootA), j2 = W(A[0]), e2 = W(A[1]);
      let ff, fu;
      if (flat) { ff = v3(0, 0, 1); fu = j2.clone().sub(e2).normalize(); }
      else { ff = W(toe).sub(e2).normalize(); fu = v3(-ff.y, ff.x, 0); }
      const low = has.has('floor') && A[1][1] > 180;
      let ank;
      if (flat) ank = low && Math.abs(Lf.y) > .5 ? e2.clone().setY(Math.max(e2.y, FL + 4.5 + (sd === nr ? 7 : 0))) : Math.abs(Lf.y) > .5 ? e2.clone().setY(e2.y + root.y - r2.y - HIP_UP * U.y) : v3(root.x + e2.x - r2.x, e2.y + ANKLE_UP, 0);
      if (c.stack && sd === nr) { ank = W(s.legF[1]).setY(Math.max(FL + 4.5, W(s.legF[1]).y) + 8.5); ank.x += 2; }
      else if (!flat) ank = e2.clone().addScaledVector(O, c.foot || 9.5).addScaledVector(fu, ANKLE_UP).add(v3(0, (c.up || 0) * clamp(1 - fu.y * 2, 0, 1), 0));
      const yaw = flat ? 0 : (c.toe != null ? c.toe : o.lin ? 4 : 9) * rad * Math.max(0, fu.y);
      const pole = flat ? v3(0, 0, 1) : bendDir(r2, j2, e2, p.kb == null ? -1 : p.kb).addScaledVector(O, c.knee != null ? c.knee : .12);
      const ext = r2.distanceTo(e2) / (LEN.th + LEN.sh);
      const K = ik3(root, ank, S.th * SCALE, S.sh * SCALE, pole, flat ? Math.min(ext, 1) : ext);
      const ti = id('thigh_' + sd), ci = id('calf_' + sd), fi = id('foot_' + sd), bi = id('ball_' + sd);
      sk.p[ti].copy(root); sk.st[ti].set(1, K.k, 1); sk.q[ti].copy(frameQ(S.thD, X, K.d1, K.n));
      sk.p[ci].copy(K.j); sk.st[ci].set(1, K.k, 1); sk.q[ci].copy(frameQ(S.shD, X, K.d2, K.n));
      const fwd = ff.clone().applyAxisAngle(fu, sd === 'l' ? yaw : -yaw);
      sk.q[fi].copy(frameQ(S.ftD, Y, fwd, fu)); sk.p[fi].copy(K.e);
      // heel up, toes on the floor: the foot bends at the ball
      sk.p[bi].copy(carry(fi, sk.rest[bi])); const down = Math.asin(clamp(-ff.y, 0, 1));
      const near = has.has('floor') || has.has('step') ? clamp(1 - (sk.p[bi].y - FL - 2) / 6, 0, 1) : 0;
      sk.q[bi].copy(sk.q[fi]).multiply(axQ(X, -Math.min(down, 1.25) * near * .95));
    }

    if (o.carry.has('pack')) { gear.pack[0].position.copy(carry(id('spine_01'), v3(0, 1.063, 0))); gear.pack[0].quaternion.copy(sk.q[b3]); }
    sk.bones.forEach((b, i) => {
      b.matrixWorld.compose(sk.p[i], sk.q[i], v3(SCALE, SCALE, SCALE).multiply(sk.st[i]));
      b.matrixWorld.multiply(mA.makeTranslation(-sk.rest[i].x, -sk.rest[i].y, -sk.rest[i].z));
    });
  }

  // ---------- studio ----------
  function envMap(r) {
    const s = new T.Scene();
    s.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'varying vec3 v; void main(){ float h = v.y*.5+.5; gl_FragColor = vec4(mix(vec3(.09,.095,.11), vec3(.62,.66,.72), smoothstep(.25,.95,h)), 1.); }'
    })));
    const box = (x, y, z, w, h, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    box(-25, 20, 25, 30, 20, new T.Color(3, 2.9, 2.7));
    box(30, 14, -14, 14, 30, new T.Color(2.6, 2.9, 3.2));
    const pm = new T.PMREMGenerator(r), tex = pm.fromScene(s, 0.04).texture; pm.dispose();
    return tex;
  }
  const canvasTex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return Object.assign(new T.CanvasTexture(c), { colorSpace: T.SRGBColorSpace, anisotropy: 4 }); };
  // a box with rounded edges: hard machine edges are what makes a prop look like a placeholder
  function rbox(w, h, d, r) {
    r = Math.min(r, w / 2 - .01, h / 2 - .01, d / 2 - .01); const g = new T.BoxGeometry(w, h, d, 6, 6, 6), a = g.attributes.position, n = g.attributes.normal, v = v3(), q = v3();
    const hx = w / 2, hy = h / 2, hz = d / 2, snap = (x, H) => { const t = Math.round((x / H + 1) * 3); return [-H, -H + r * .45, -H + r, 0, H - r, H - r * .45, H][t]; };
    for (let i = 0; i < a.count; i++) {
      v.set(snap(a.getX(i), hx), snap(a.getY(i), hy), snap(a.getZ(i), hz)); q.set(clamp(v.x, -hx + r, hx - r), clamp(v.y, -hy + r, hy - r), clamp(v.z, -hz + r, hz - r));
      v.sub(q); if (v.lengthSq() > 1e-8) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } q.addScaledVector(v, r); a.setXYZ(i, q.x, q.y, q.z);
    }
    return g;
  }

  // built in steps, so the warm-up leaves the app free between them; a demo that cannot wait runs what is left at once
  let steps = null;
  const build = () => { steps = steps || studio(); while (!steps.next().done); };
  const warm = () => { if (R === false) return; steps = steps || studio(); if (!steps.next().done) setTimeout(warm, 80); };
  function* studio() {
    const c = document.createElement('canvas');
    try {
      R = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch (e) { R = false; return; }
    R.outputColorSpace = T.SRGBColorSpace;
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.setClearColor(0x000000, 0);
    scene = new T.Scene(); yield;
    scene.environment = envMap(R); yield;
    // Android may drop the GL context when the app goes to the background; three.js restores buffers itself,
    // the environment map is a render target and has to be made again
    c.addEventListener('webglcontextlost', e => e.preventDefault());
    c.addEventListener('webglcontextrestored', () => { scene.environment = envMap(R); });
    cam = new T.PerspectiveCamera(28, 1, 50, 2000);

    scene.add(new T.HemisphereLight(0xdfe8ff, 0x2a2622, .55));
    sun = new T.DirectionalLight(0xfff0e0, 3.1);
    sun.position.set(-60, 170, 140); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -125, right: 125, top: 125, bottom: -125, near: 10, far: 500 });
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005; sun.shadow.normalBias = .5; sun.shadow.radius = 4;
    scene.add(sun); scene.add(sun.target);
    const rim = new T.DirectionalLight(0xcfe2ff, 1.7); rim.position.set(110, 90, -130); scene.add(rim);

    yield;
    try { buildBody(); } catch (e) { console.error(e); R = false; return; }

    yield;
    const sh = new T.Mesh(new T.PlaneGeometry(600, 600), new T.ShadowMaterial({ opacity: .5 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = FL; sh.receiveShadow = true; scene.add(sh);
    const pool = new T.Mesh(new T.PlaneGeometry(270, 150), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false,
      map: canvasTex(128, 128, g => { const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        rg.addColorStop(0, 'rgba(66,76,94,.85)'); rg.addColorStop(.55, 'rgba(46,54,68,.38)'); rg.addColorStop(1, 'rgba(40,47,60,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128); }) }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = FL - .2; pool.renderOrder = -1; scene.add(pool);
    props.floor = [sh, pool];

    const M = o => new T.MeshStandardMaterial(o);
    const steel = M({ color: 0xaeb6c0, roughness: .32, metalness: .9 }), post = M({ color: 0x2b313b, roughness: .5, metalness: .55 }), rubber = M({ color: 0x1a1d22, roughness: .9 });
    const wood = M({ roughness: .62, envMapIntensity: .7, map: canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#a57b50'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const y = (i * 37.7) % h; g.strokeStyle = `rgba(${i % 3 ? '84,54,28' : '214,170,120'},${.08 + (i % 5) * .035})`; g.lineWidth = .6 + (i % 4) * .6; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + Math.sin(i) * 5, w * .6, y - Math.cos(i * 2) * 5, w, y + Math.sin(i * 3) * 3); g.stroke(); } }) });
    const wallM = M({ color: 0x394252, roughness: .95 });
    const add = (g, m, x, y, z, par) => { const q = new T.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; (par || scene).add(q); return q; };
    const cyl = (r, a, b, m) => { const v = b.clone().sub(a), q = add(new T.CylinderGeometry(r, r, v.length(), 20), m, 0, 0, 0); q.position.copy(a).addScaledVector(v, .5); q.quaternion.setFromUnitVectors(UP, v.normalize()); return q; };
    const boxM = (w, h, d, x, y, z, m, r) => add(rbox(w, h, d, r == null ? .8 : r), m, x, y, z);
    const y2 = y => 100 - y;
    // pull-up bar runs across the body (hands grip a little wider than the shoulders), on two posts with feet
    props.bar = [cyl(1.6, W([106, 20], -92), W([106, 20], 92), steel)];
    for (const z of [-90, 90]) props.bar.push(boxM(5, FLOOR_Y - 14, 5, 6, y2((14 + FLOOR_Y) / 2), z, post), boxM(46, 3, 7, 6, FL + 1.5, z, post), cyl(2.6, W([106, 20], z - 3.4), W([106, 20], z + 3.4), post));
    // dip: two parallel bars along the body at hand height
    props.dip = [];
    for (const z of [-25, 25]) props.dip.push(cyl(1.8, W([72, 116], z), W([150, 116], z), steel), cyl(1.9, W([148, 116], z), W([148, FLOOR_Y], z), post), cyl(1.9, W([76, 116], z), W([76, FLOOR_Y], z), post), boxM(90, 2.6, 5, 12, FL + 1.3, z, post), add(new T.SphereGeometry(1.9, 14, 10), rubber, -28, y2(116), z));
    const table = (cx, top, w, legs) => [boxM(w, 3.2, 92, cx, y2(top), 0, wood, 1.1), boxM(w - 8, 5, 84, cx, y2(top + 4), 0, post, .6), ...legs.flatMap(x => [40, -40].map(z => boxM(4, FLOOR_Y - top - 2, 4, x, y2((top + 2 + FLOOR_Y) / 2), z, post, .6)))];
    props.table = table(67, 133.5, 64, [92, 42]);
    // a table at a real table's height for the inverted row lying face up: body under it, hands on its edge, head out past the edge so it can rise
    props.tableL = table(5, 117.5, 72, [36]);
    props.wall = [boxM(4, 160, 120, 43, y2(FLOOR_Y - 80), 0, wallM, .4), boxM(1.4, 8, 120, 40.6, FL + 4, 0, post, .3)];
    props.wallB = [boxM(4, 160, 100, -43, y2(FLOOR_Y - 80), -30, wallM, .4), boxM(1.4, 8, 100, -40.6, FL + 4, -30, post, .3)];
    // low bench for seated exercises: seat top at y 164. A plywood box, like the ones in a gym
    const ply = (top, w, d) => [boxM(w, FLOOR_Y - top, d, -9, y2((top + FLOOR_Y) / 2), 0, wood, 1.4), boxM(w - 1, 1, d - 1, -9, y2(top) + .3, 0, rubber, .4)];
    props.bench = ply(164, 42, 48);
    props.step = ply(176, 42, 48);
    // knee-high bench for the Copenhagen plank: padded top on two legs at the far end, open underneath for the lower leg
    props.lowbench = [boxM(50, 4, 44, 73, y2(161), 0, rubber, 1.6), boxM(4, FLOOR_Y - 162, 4, 92, y2((162 + FLOOR_Y) / 2), 17, post, .6), boxM(4, FLOOR_Y - 162, 4, 92, y2((162 + FLOOR_Y) / 2), -17, post, .6)];
    // exercise mat, for everything done lying, kneeling or on the hands
    props.mat = [boxM(196, 1.1, 66, 0, FL + .1, 0, M({ color: 0x27303d, roughness: .95, envMapIntensity: .35 }), .5)];
    props.mat[0].castShadow = false;

    // gear carried by the body. pack: a loaded backpack, built in the chest's own frame (y up the back, +z the chest side).
    // bags: one in each hand, hanging straight down.
    const canvas = M({ color: 0x5d6a45, roughness: .9, envMapIntensity: .5 }), strap = M({ color: 0x20242b, roughness: .8 });
    const pack = new T.Group(), pt = (w, h, d, x, y, z, m, r) => add(rbox(w, h, d, r), m, x, y, z, pack);
    pt(27, 34, 13, 0, 19, -19, canvas, 5); pt(25, 9, 15, 0, 36, -19, canvas, 4); pt(19, 15, 6, 0, 13, -27, canvas, 2.6); pt(2, 30, .8, -7, 20, -26.4, strap, .3); pt(2, 30, .8, 7, 20, -26.4, strap, .3);
    for (const x of [-9.5, 9.5]) { const q = new T.CatmullRomCurve3([v3(x * .8, 36, -13), v3(x, 40.5, -4), v3(x * 1.05, 37, 6.5), v3(x * 1.2, 25, 11.5), v3(x * 1.6, 13, 4), v3(x * 1.3, 9, -12)]);
      const g = new T.TubeGeometry(q, 40, 1.5, 8); add(g, strap, 0, 0, 0, pack); }
    scene.add(pack); gear.pack = [pack];
    const bag = () => { const g = new T.Group(); add(rbox(20, 21, 11, 4), canvas, 0, -17, 0, g); add(rbox(16, 2, 9, .9), strap, 0, -6.6, 0, g);
      add(new T.TubeGeometry(new T.CatmullRomCurve3([v3(-5, -7, 0), v3(-3.4, -1, 0), v3(0, .4, 0), v3(3.4, -1, 0), v3(5, -7, 0)]), 20, .8, 8), strap, 0, 0, 0, g); scene.add(g); return g; };
    gear.bags = [bag(), bag()];
  }

  // the camera looks a little from the front and above, so the body has depth but the side view still reads
  function frame(w, h, c, half, back) {
    cam.aspect = w / h;
    c = c || [0, -4]; half = half || 100;
    const D = half / Math.tan(cam.fov / 2 * rad) * 1.04, yaw = (back ? -30 : 27) * rad, pitch = 9 * rad;
    cam.position.set(c[0] + Math.sin(yaw) * Math.cos(pitch) * D, c[1] + Math.sin(pitch) * D, Math.cos(yaw) * Math.cos(pitch) * D);
    cam.lookAt(c[0], c[1], 0);
    cam.updateProjectionMatrix();
  }

  function create(container, anim, flat, key) {
    if (R !== false) build();
    if (!R) return null;
    const cv = document.createElement('canvas'); cv.className = 'demo-svg demo-3d';
    container.insertBefore(cv, container.firstChild);
    const cw = container.clientWidth || 300, thumb = container.classList.contains('lib-thumb');
    const w = cw, h = Math.round(Math.min(cw, thumb ? cw : window.innerHeight * .38));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.aspectRatio = `${w} / ${h}`;
    const ctx = cv.getContext('2d');
    const want = new Set(anim.props || []), carryS = new Set(anim.gear || []), oy = anim.oy || 0;
    // on the hands, lying or kneeling: a mat under the body
    const low = anim.frames.some(f => f.h && f.h[1] + oy > 150 && Math.max(f.fn[1], (f.ff || f.fn)[1]) + oy < 188 || f.hn && f.hn[1] + oy > 180) || key === 'hipflex';
    const show = new Set(want); if (want.has('floor') && low && !['bench', 'step', 'tableL', 'lowbench', 'wallB'].some(k => want.has(k))) show.add('mat');
    const o = { set: SET[key] || {}, flat, want, carry: carryS, lin: !!anim.lin, near: null, back: want.has('wall') } /* back: hands on a wall are seen from the room side, not through the wall */;
    // the picture is framed around everything this movement reaches, once, so the camera itself stays still
    const xs = [], ys = [];
    anim.frames.forEach(f => { const s = solve(Object.assign({ eb: 1, kb: -1 }, f), oy); [s.hip, s.sh, s.head, ...s.armN, ...s.armF, ...s.legN, ...s.legF, s.toeN, s.toeF].forEach(q => { xs.push(q[0]); ys.push(q[1]); }); });
    let x0 = Math.min(...xs) - 9, x1 = Math.max(...xs) + 9, y0 = Math.min(...ys) - 15, y1 = Math.max(...ys) + 7;
    if (want.has('bar')) { y0 = Math.min(y0, 8); x0 = Math.min(x0, 58); x1 = Math.max(x1, 142); }
    if (want.has('wall')) x1 = Math.max(x1, 150); if (want.has('bench') || want.has('step')) { x0 = Math.min(x0, 62); x1 = Math.max(x1, 122); } if (want.has('wallB')) x0 = Math.min(x0, 52);
    if (want.has('floor')) y1 = Math.max(y1, FLOOR_Y + 9);
    const box = [(x0 + x1) / 2 - 100, 100 - (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    const me = { canvas: cv,
      draw(s, p, now) {
        if (!ready) { // only the last pose of each demo waits
          waiting.delete(me.again); waiting.add(me.again = () => { if (document.body.contains(cv)) me.draw(s, p, now); }); return;
        }
        for (const k in props) props[k].forEach(q => { q.visible = show.has(k); });
        for (const k in gear) gear[k].forEach(q => { q.visible = carryS.has(k); });
        pose(s, p, o, now);
        R.setPixelRatio(dpr); R.setSize(w, h, false);
        if (thumb) {  // a small tile: frame the body itself, not the whole stage
          const q = [s.hip, s.sh, s.head, s.armN[1], s.armF[1], s.legN[0], s.legN[1], s.legF[1], s.toeN, s.toeF];
          const xs = q.map(v => v[0]), ys = q.map(v => v[1]);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - 12, y1 = Math.max(...ys) + 5;
          frame(w, h, [(x0 + x1) / 2 - 100, 100 - (y0 + y1) / 2], Math.max(x1 - x0, y1 - y0) / 2 + 14, o.back);
        } else frame(w, h, box, Math.max(box[3] + 4, (box[2] + 14) * h / w, 46), o.back);
        R.render(scene, cam);
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(R.domElement, 0, 0, cv.width, cv.height);
      }
    };
    return me;
  }
  // once the app is up and idle, so the first exercise the user opens is already there
  addEventListener('load', () => setTimeout(warm, 1200));
  return { create, warm, isReady: () => ready, probe: () => ({ sk, SCALE, R }) };
})();
