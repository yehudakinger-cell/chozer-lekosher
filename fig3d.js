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
  const SET = { copenhagen: { hip: 1 }, bridge: { lie: 1 }, slbridge: { lie: 1 }, addsqueeze: { lie: 1 }, curlup: { lie: 2, under: 1 }, sideleg: { side: 4.5 },
    squat: { foot: 14, toe: 20, knee: .55 }, wallsit: { foot: 12, toe: 8, knee: .2 }, broadjump: { foot: 11, toe: 6, knee: .25 },
    pushup: { hand: 24, elbow: .75, foot: 6 }, pushplus: { hand: 22, elbow: .4, foot: 6 }, bearcrawl: { hand: 19, elbow: .3 }, pike: { fold: 1, hand: 22, elbow: .3, foot: 7 },
    pullup: { hand: 24, elbow: .8, foot: 5 }, wpullup: { hand: 24, elbow: .8, foot: 5 }, negative: { hand: 24, elbow: .8, foot: 5 }, hang: { hand: 22, elbow: .6, foot: 6 }, scappull: { hand: 22, elbow: .6, foot: 6 },
    dips: { hand: 25, elbow: .35, foot: 6 }, wdips: { hand: 25, elbow: .35, foot: 6 }, tablerow: { hand: 22, elbow: .5, back: 7 }, plank: { hand: 17, elbow: .1, foot: 7 },
    run: { foot: 4, curl: .7 }, fifarun: { foot: 4, curl: .7 }, fifacut: { foot: 5, curl: .7 }, walk: { foot: 6 }, carry: { foot: 6, hand: 27 }, ruck: { foot: 7 }, march: { foot: 8, curl: .5 }, extender: { thigh: 1, lie: 1 },
    catcamel: { up: 3 }, birddog: { up: 3 }, wristprep: { up: 3 }, hipflex: { up: 2.4 }, nordic: { kneel: 1 }, revnordic: { kneel: 1 }, sideplank: { stack: 1, hip: 1 }, extrot: { stack: 1, side: 4.5 }, yraise: { lie: 1, air: 6.5, elbow: 3 }, deadbug: { lie: 1, air: 3 }, neckiso: { head: 1 }, anklealpha: { seat: 5.5, hand: 16 }, slrdl: { air: 4 }
  };

  // ---------- body ----------
  function decode() {
    const M = FIG_BODY, bin = atob(M.data), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const arr = (C, [o, n]) => new C(buf.buffer, o, n);
    // The forearm turns along its length (radius over ulna): none at the elbow, all of it at the wrist. Two extra bones per arm share
    // the skin of the single forearm bone, so neither joint wrings like a cloth.
    const bones = M.bones.slice(), tw = {};
    for (const sd of ['l', 'r']) { const i = M.bones.findIndex(b => b[0] === 'lowerarm_' + sd), b = M.bones[i]; tw[i] = [b, bones.length]; bones.push(['twa_' + sd, i, b[2], b[3]], ['twb_' + sd, i, b[2], b[3]]); }
    const share = (pos, si, sw, n) => {
      for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) {
        const t = tw[si[v * 4 + k]], w = sw[v * 4 + k]; if (!t || !w) continue;
        const [, , h, e] = t[0]; let a = 0, l = 0; for (let c = 0; c < 3; c++) { a += (pos[v * 3 + c] - h[c]) * (e[c] - h[c]); l += (e[c] - h[c]) ** 2; }
        const u = clamp((a / l - .12) / .76, 0, 1) * 2, i = Math.min(1, Math.floor(u)), f = u - i, id = [si[v * 4 + k], t[1], t[1] + 1];
        si[v * 4 + k] = id[i]; if (f < .02) break;
        let m = -1; for (let q = 0; q < 4; q++) if (q !== k && (m < 0 || sw[v * 4 + q] < sw[v * 4 + m])) m = q; // the slot that matters least
        const all = w + sw[v * 4 + m]; si[v * 4 + m] = id[i + 1]; sw[v * 4 + m] = Math.round(all * f); sw[v * 4 + k] = all - sw[v * 4 + m]; break;
      }
    };
    twist = share;
    // A shoe goes with the foot and bends only at the ball; the sock in it bends above the collar. As exported, both hung partly on the shin.
    const shoe = (pos, si, sw, ix, n) => {
      const g = Array.from({ length: n }, (_, i) => i), root = i => { while (g[i] !== i) i = g[i] = g[g[i]]; return i; }, seen = {}, low = {};
      for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(c => pos[i * 3 + c].toFixed(4)).join(); if (seen[k] == null) seen[k] = i; else g[root(i)] = root(seen[k]); }
      for (let i = 0; i < ix.length; i += 3) { g[root(ix[i])] = root(ix[i + 1]); g[root(ix[i + 1])] = root(ix[i + 2]); }
      for (let i = 0; i < n; i++) { const r = root(i); low[r] = Math.min(low[r] == null ? 9 : low[r], pos[i * 3 + 1]); }
      const b = {}; for (const sd of ['l', 'r']) b[sd] = ['calf_', 'foot_', 'ball_'].map(k => M.bones.findIndex(x => x[0] === k + sd));
      for (let i = 0; i < n; i++) {
        const y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = b[pos[i * 3] > 0 ? 'l' : 'r'], sock = low[root(i)] > .02;
        const c = sock ? T.MathUtils.smoothstep(y, .085, .165) : 0, t = sock ? 0 : T.MathUtils.smoothstep(z, .085, .19), w = [c, (1 - c) * (1 - t), (1 - c) * t].map(x => Math.round(x * 255));
        w[1] = 255 - w[0] - w[2]; for (let k = 0; k < 4; k++) { si[i * 4 + k] = q[k] == null ? q[1] : q[k]; sw[i * 4 + k] = w[k] || 0; }
      }
    };
    // Shorts: the seat bends smoothly between the thighs however far the hip folds; the waistband moves with the shirt, just inside it.
    let shirt = null;
    const shorts = (pos, nor, si, sw, ix, n) => {
      const ids = ['pelvis', 'thigh_l', 'thigh_r', 'spine_01'].map(k => M.bones.findIndex(x => x[0] === k)), seen = {}, rep = [], nb = [];
      const get = (S, W, i) => ids.map(id => { let t = 0; for (let j = 0; j < 4; j++) if (S[i * 4 + j] === id) t += W[i * 4 + j]; return t; });
      for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(c => pos[i * 3 + c].toFixed(3)).join(); rep[i] = seen[k] == null ? seen[k] = i : seen[k]; nb[i] = new Set(); }
      for (let i = 0; i < ix.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = rep[ix[i + a]], q = rep[ix[i + b]]; if (p !== q) { nb[p].add(q); nb[q].add(p); } }
      const band = i => T.MathUtils.smoothstep(pos[i * 3 + 1], .94, .99), soft = i => T.MathUtils.smoothstep(pos[i * 3 + 1], .78, .84);
      let w = Array.from({ length: n }, (_, i) => {
        const o = get(si, sw, i), k = band(i); if (!k) return o;
        let m = 9, at = 0; for (let v = 0; v < shirt.n; v++) { let d = 0; for (let c = 0; c < 3; c++) d += (shirt.pos[v * 3 + c] - pos[i * 3 + c]) ** 2; if (d < m) { m = d; at = v; } }
        const t = get(shirt.si, shirt.sw, at); return o.map((x, c) => x * (1 - k) + t[c] * k);
      });
      for (let it = 0; it < 10; it++) w = w.map((o, i) => {
        const r = rep[i]; if (r !== i || !nb[i].size) return o; const k = .6 * soft(i) * (1 - band(i)), av = [0, 0, 0, 0]; nb[i].forEach(q => av.forEach((_, c) => { av[c] += w[q][c] / nb[i].size; }));
        return o.map((x, c) => x + (av[c] - x) * k);
      });
      for (let i = 0; i < n; i++) {
        const o = w[rep[i]], t = o[0] + o[1] + o[2] + o[3] || 1; let left = 255;
        for (let j = 3; j >= 0; j--) { const q = j ? Math.round(o[j] / t * 255) : left; left -= q; si[i * 4 + j] = ids[j]; sw[i * 4 + j] = q; }
        for (let c = 0; c < 3; c++) pos[i * 3 + c] -= nor[i * 3 + c] / 127 * .007 * band(i);
      }
    };
    return { bones, parts: M.parts.map(p => {
      const g = new T.BufferGeometry(), q = arr(Int16Array, p.pos), pos = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) pos[i] = q[i] / 30000 + (i % 3 === 1 ? .9 : 0);
      share(pos, arr(Uint8Array, p.si), arr(Uint8Array, p.sw), p.n);
      if (p.name === 'shoes') shoe(pos, arr(Uint8Array, p.si), arr(Uint8Array, p.sw), arr(Uint16Array, p.ix), p.n);
      if (p.name === 'shirt') { // the front hem rides up with the belly when the hip folds, instead of coming out between the legs
        const S = arr(Uint8Array, p.si), W = arr(Uint8Array, p.sw), sp = M.bones.findIndex(x => x[0] === 'spine_01');
        for (let i = 0; i < p.n; i++) if (pos[i * 3 + 2] > .04 && Math.abs(pos[i * 3]) < .1) {
          const k = (1 - T.MathUtils.smoothstep(pos[i * 3 + 1], .95, 1.04)) * (1 - T.MathUtils.smoothstep(Math.abs(pos[i * 3]), .05, .1)) * .95; if (!k) continue;
          let a = -1, b = -1; for (let j = 0; j < 4; j++) { if (!S[i * 4 + j] && W[i * 4 + j]) a = i * 4 + j; if (S[i * 4 + j] === sp) b = i * 4 + j; }
          if (a >= 0 && b >= 0) { const d = Math.round(W[a] * k); W[a] -= d; W[b] += d; }
        }
      }
      if (p.name === 'shirt') shirt = { pos, n: p.n, si: arr(Uint8Array, p.si), sw: arr(Uint8Array, p.sw) };
      if (p.name === 'shorts') shorts(pos, arr(Int8Array, p.nor), arr(Uint8Array, p.si), arr(Uint8Array, p.sw), arr(Uint16Array, p.ix), p.n);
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
  // ---------- the muscle figure ----------
  // A grey body with every surface muscle drawn on it (fig-muscle.js, more than a megabyte, loaded the first time it is asked for).
  // The muscles an exercise works are painted orange, the ones that help are painted weaker.
  let twist = null, mesh = {}, mus = null, musWait = null;
  // A texture out of a data URL. The picture is decoded beside the app and goes to the graphics card one per frame, so that no tap waits for it.
  let upNext = Promise.resolve();
  function texture(url, srgb, done) {
    const t = new T.Texture(); t.flipY = false; t.anisotropy = 4; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    const put = i => { t.image = i; t.needsUpdate = true; upNext = upNext.then(() => new Promise(r => { let k = 0; const f = () => { if (k++) return; try { R.initTexture(t); } catch (e) { /* drawn later */ } done(); r(); }; requestAnimationFrame(f); setTimeout(f, 200); })); };
    const plain = () => { const i = new Image(); i.onload = () => put(i); i.onerror = done; i.src = url; };
    try {
      const [h, b] = url.split(','), s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
      createImageBitmap(new Blob([a], { type: h.slice(5, h.indexOf(';')) }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(put, plain);
    } catch (e) { plain(); }
    return t;
  }
  function loadMuscles(cb) {
    if (mus) { cb(true); return; }
    if (musWait) { musWait.push(cb); return; }
    musWait = [cb];
    const end = ok => { const w = musWait; musWait = null; w.forEach(f => f(ok)); };
    const s = document.createElement('script'); s.src = 'fig-muscle.js';
    s.onerror = () => { s.remove(); end(false); };
    s.onload = () => { try { buildMuscles(end); } catch (e) { console.error(e); mus = null; end(false); } };
    document.head.appendChild(s);
  }
  function buildMuscles(end) {
    const M = window.FIG_MUSCLE, p = M.parts[0], bin = atob(M.data), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const arr = (C, [o, n]) => new C(buf.buffer, o, n), q = arr(Int16Array, p.pos), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = q[i] / 30000 + (i % 3 === 1 ? .9 : 0);
    const si = arr(Uint8Array, p.si), sw = arr(Uint8Array, p.sw); twist(pos, si, sw, p.n);
    const g = new T.BufferGeometry(), ao = arr(Uint8Array, p.ao), col = new Float32Array(p.n * 3);
    for (let i = 0; i < p.n; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = .25 + .75 * Math.min(1, ao[i] / 215);
    const at = (n, a, k, norm) => g.setAttribute(n, new T.BufferAttribute(a, k, norm));
    at('position', pos, 3); at('normal', arr(Int8Array, p.nor), 3, true); at('uv', arr(Uint16Array, p.uv), 2, true); at('color', col, 3); at('skinIndex', si, 4); at('skinWeight', sw, 4, true);
    // bare feet, as deep as the shoes the movements were built with, so that they stand on the floor too
    const low = a => { let m = 9; for (let i = 1; i < a.length; i += 3) m = Math.min(m, a[i]); return m; }, top = .085, k = (top - low(mesh.shoes.geometry.attributes.position.array)) / (top - low(pos));
    for (let i = 1; i < pos.length; i += 3) if (pos[i] < top) pos[i] = top - (top - pos[i]) * k;
    const ix = arr(Uint16Array, p.ix);
    g.setIndex(new T.BufferAttribute(ix, 1));
    let left = 3; const done = () => { if (--left) return; 
      const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(idImg, 0, 0, 1024, 1024);
      const d = x.getImageData(0, 0, 1024, 1024).data, id = new Uint8Array(1024 * 1024); for (let i = 0; i < id.length; i++) id[i] = d[i * 4];
      U.id.value = Object.assign(new T.DataTexture(id, 1024, 1024, T.RedFormat, T.UnsignedByteType), { minFilter: T.NearestFilter, magFilter: T.NearestFilter, unpackAlignment: 1, needsUpdate: true });
      mus = { eye0: mesh.eyes.material, eye: new T.MeshStandardMaterial({ color: 0x9a9ea6, roughness: .35, vertexColors: true }), mesh: m, names: M.names, at: spread(g, id, M), lv: U.lv.value, key: null }; window.FIG_MUSCLE = null; end(true); };
    const tx = n => texture(M.tex[n], n === 'al', done), idImg = new Image();
    idImg.onload = idImg.onerror = done; idImg.src = M.tex.id;
    const U = { id: { value: null }, lv: { value: new Float32Array(32) } }, mat = new T.MeshStandardMaterial({ vertexColors: true, map: tx('al'), normalMap: tx('n'), normalScale: new T.Vector2(.85, .85), roughness: .56, metalness: 0, envMapIntensity: .7 });
    // a clean grey body; only the muscles that work have a colour, the helping ones a weaker one
    mat.onBeforeCompile = s => { s.uniforms.mid = U.id; s.uniforms.lv = U.lv; s.fragmentShader = 'uniform sampler2D mid; uniform float lv[32];\nfloat lvAt(ivec2 p){ return lv[int(texelFetch(mid, clamp(p, ivec2(0), ivec2(1023)), 0).r * 255. + .5)]; }\n' + s.fragmentShader.replace('#include <map_fragment>', `vec3 mc = texture2D( map, vMapUv ).rgb; vec2 mq = vMapUv * 1024. - .5, mf = fract(mq); ivec2 mp = ivec2(floor(mq));
      float hm = mix( mix( lvAt(mp), lvAt(mp + ivec2(1, 0)), mf.x ), mix( lvAt(mp + ivec2(0, 1)), lvAt(mp + ivec2(1, 1)), mf.x ), mf.y ), mg = dot( mc, vec3( .3, .5, .2 ) );
      float md = pow( max( mg, .01 ) / .22, .62 ); vec3 rest = vec3( .215, .225, .245 ) * md, on = vec3( .95, .115, .022 ) * pow( max( mg, .01 ) / .16, .55 );
      diffuseColor.rgb = mix( rest, on, hm );`); };
    const m = new T.SkinnedMesh(g, mat); m.bindMode = 'detached'; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; m.bind(mesh.skin.skeleton, new T.Matrix4()); scene.add(m);
  }
  // points all over each muscle where a name can be attached: the two centres, then the vertices farthest from the ones already taken
  function spread(g, id, M) {
    const P = g.attributes.position, uv = g.attributes.uv, by = {}, out = {}, used = new Set(g.index.array);
    const idAt = (x, y) => id[clamp(y | 0, 0, 1023) * 1024 + clamp(x | 0, 0, 1023)];
    used.forEach(i => { const x = uv.getX(i) * 1024, y = uv.getY(i) * 1024, k = idAt(x, y); if (k && [[-6, 0], [6, 0], [0, -6], [0, 6]].every(([a, b]) => idAt(x + a, y + b) === k)) (by[k] = by[k] || []).push(i); });
    M.names.forEach((n, j) => {
      const c = out[n] = (M.at[n] || []).filter(i => i >= 0), all = by[j + 1] || [], far = new Float32Array(all.length).fill(9);
      const near = i => all.forEach((q, a) => { far[a] = Math.min(far[a], Math.hypot(P.getX(q) - P.getX(i), P.getY(q) - P.getY(i), P.getZ(q) - P.getZ(i))); });
      c.forEach(near); while (c.length < 20) { let b = -1; far.forEach((v, a) => { if (v > .02 && (b < 0 || v > far[b])) b = a; }); if (b < 0) break; c.push(all[b]); near(all[b]); }
    });
    return out;
  }
  function paintMuscles(sel) {
    const key = sel.map(a => a.join()).join('|'); if (mus.key === key) return; mus.key = key;
    mus.lv.fill(0); sel[1].forEach(n => { mus.lv[mus.names.indexOf(n) + 1] = .55; }); sel[0].forEach(n => { mus.lv[mus.names.indexOf(n) + 1] = 1; }); mus.lv[0] = 0;
  }
  // which figure is drawn: the muscles, or the dressed one
  function dress(sel) {
    const on = !!(sel && mus); for (const n in mesh) mesh[n].visible = on ? n === 'eyes' : true; if (mus) mesh.eyes.material = on ? mus.eye : mus.eye0;
    if (mus) mus.mesh.visible = on; if (on) paintMuscles(sel);
  }
  // where a muscle is now, and which way it faces
  const musAt = (i, p, n) => {
    const g = mus.mesh.geometry, a = g.attributes, S = mus.mesh.skeleton; p.fromBufferAttribute(a.position, i); const q = p.clone(), v = v3(), m = mA; n.fromBufferAttribute(a.normal, i); const n0 = n.clone(); p.set(0, 0, 0); n.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = a.skinWeight.getComponent(i, k); if (!w) continue; m.fromArray(S.boneMatrices, a.skinIndex.getComponent(i, k) * 16); p.addScaledVector(v.copy(q).applyMatrix4(m), w); n.addScaledVector(v.copy(n0).transformDirection(m), w); }
    n.normalize();
  };
  // is another part of the body between the camera and this point? The body as a few capsules.
  const CAPS = [['head', 'neck_01', 8, 9], ['spine_03', 'pelvis', 10.5, 12], ...['l', 'r'].flatMap(d => [['upperarm_' + d, 'lowerarm_' + d, 4.2, 6], ['lowerarm_' + d, 'hand_' + d, 3.2, 5], ['thigh_' + d, 'calf_' + d, 6.5, 10], ['calf_' + d, 'foot_' + d, 4.5, 7]])];
  const hidden = (p, ray) => {
    return CAPS.some(([a, b, rad, own]) => {
      const A = sk.p[id(a)].clone(), B = sk.p[id(b)]; if (a === 'head') A.addScaledVector(A.clone().sub(B).normalize(), 9);
      let d = 1e9, e = 1e9; for (let i = 0; i <= 6; i++) { const c = A.clone().lerp(B, i / 6).sub(p), t = c.dot(ray); d = Math.min(d, c.length()); if (t > 0) e = Math.min(e, c.addScaledVector(ray, -t).length()); }
      return d > own + 2 && e < rad;
    });
  };
  // turn the demo to the side that shows the most of the main muscles, the first one above all; the usual side wins a near tie
  function aim(me) {
    const pt = me.muscles[0].map(k => (mus.at[k] || []).map(i => { const p = v3(), n = v3(); musAt(i, p, n); return [p, n]; })), d = v3(); let b = -1, best = [0, 0];
    for (const pit of [0, -8, 30]) for (let y = -180; y < 180; y += 15) {
      const a = (me.base + y) * rad, e = (9 + pit) * rad; d.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const v = pt.reduce((t, l, j) => t + Math.sqrt(l.reduce((q, [p, n]) => q + (n.dot(d) > .12 && !hidden(p, d) ? n.dot(d) : 0), 0) / (l.length || 1)) * (j ? 1 : 1.6), 0) - (pit > 0 ? .6 : pit ? .15 : 0) - Math.abs(y) / 1200;
      if (v > b) { b = v; best = [y, pit]; }
    }
    setView(me.view, { yaw: best[0], pitch: best[1], zoom: 1, x: 0, y: 0 });
  }
  // names beside the figure, each with an arrow to its muscle, on the side of the body that faces the camera
  function musLabels(ctx, w, h, dpr, me) {
    const p = v3(), n = v3(), ray = v3(), L = [], look = !(me.tick = ((me.tick || 0) + 1) % 8), lab = me.lab = me.lab || {};
    for (const k of me.muscles[0]) {
      const at = mus.at[k], o = lab[k] = lab[k] || { i: -1, a: 0, x: 0, y: 0, dx: 0, dy: 0 }; if (!at || !at.length) continue;
      const xy = () => { const q = p.clone().project(cam); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
      if (look || o.i < 0) { // where to point is looked at a few times a second; the point in use is kept unless another is clearly better
        let best = -1, f = .12; at.forEach((i, j) => { musAt(i, p, n); ray.copy(cam.position).sub(p).normalize(); const d = n.dot(ray); if (d < .12) return; const v = Math.min(d, .7) + (j < 2 ? .15 : 0) + (i === o.i ? .3 : 0); if (v > f && !hidden(p, ray)) { const [x, y] = xy(); if (L.some(l => Math.hypot(l.x - x, l.y - y) < 30)) return; /* two arrows never meet in one point */ if (x > 6 && x < w - 6 && y > 6 && y < h - 6) { f = v; best = i; } } });
        if (best >= 0 && best !== o.i) { musAt(best, p, n); const [x, y] = xy(); if (o.i >= 0 && o.a > .1) { o.dx = o.x - x; o.dy = o.y - y; } else o.dx = o.dy = 0; o.i = best; }
        o.on = best >= 0;
      }
      o.a = clamp(o.a + (o.on ? .12 : -.08), 0, 1); if (o.i < 0 || !o.a) continue;
      musAt(o.i, p, n); const [x, y] = xy(); o.dx *= .85; o.dy *= .85; o.x = x + o.dx; o.y = y + o.dy; L.push({ k, o, x: o.x, y: o.y });
    }
    if (!L.length) return;
    ctx.save(); ctx.scale(dpr, dpr); ctx.font = '700 14px Fredoka, sans-serif'; ctx.textBaseline = 'middle'; ctx.lineWidth = 1.6; ctx.direction = 'rtl';
    const mid = L.reduce((a, l) => a + l.x, 0) / L.length, used = { l: [], r: [] };
    L.sort((a, b) => a.y - b.y).forEach(l => {
      const t = MUS_NAME[l.k], tw = ctx.measureText(t).width; let sd = l.o.sd; const c = L.length > 1 ? mid : w / 2;
      if (!sd || (sd === 'l' ? l.x - c : c - l.x) > 8) sd = l.o.sd = l.x < c ? 'l' : 'r';
      ctx.globalAlpha = l.o.a;
      let y = clamp(l.y - (me.long ? 60 : 26), 16, h - 16); used[sd].forEach(u => { if (Math.abs(u - y) < 26) y = u + 26; }); used[sd].push(y);
      const x0 = sd === 'l' ? 8 : w - 8 - tw, xe = sd === 'l' ? x0 + tw + 6 : x0 - 6, a = Math.atan2(l.y - y, l.x - xe);
      ctx.strokeStyle = ctx.fillStyle = '#ffd35a'; ctx.beginPath(); ctx.moveTo(xe, y); ctx.lineTo(l.x, l.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x - 9 * Math.cos(a - .4), l.y - 9 * Math.sin(a - .4)); ctx.lineTo(l.x - 9 * Math.cos(a + .4), l.y - 9 * Math.sin(a + .4)); ctx.fill();
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,12,8,.85)'; ctx.textAlign = 'left'; ctx.strokeText(t, x0, y); ctx.lineWidth = 1.6; ctx.fillStyle = '#fff'; ctx.fillText(t, x0, y);
    });
    ctx.restore();
  }
  function buildBody() {
    const D = decode();
    let left = Object.keys(FIG_BODY.tex).length;
    const go = () => { if (ready || went) return; went = true; ready = true; const w = [...waiting]; waiting.clear(); w.forEach(f => f()); }; let went = false;
    // shaders compile beside the app (KHR_parallel_shader_compile), not in the middle of a tap; nothing is drawn before that
    const done = () => { if (--left) return; loadMuscles(() => {
      if (mus) mesh.eyes.material = mus.eye;
      // the first use of each shader costs a moment too: one per frame, not all of them in the first picture
      const warm = () => { const P = [...R.info.programs], step = () => { const p = P.pop(); if (!p || went) { go(); return; } try { p.getUniforms(); } catch (e) { /* drawn later */ } requestAnimationFrame(step); }; step(); };
      try { R.compileAsync(scene, cam).then(warm, go); } catch (e) { go(); } setTimeout(go, 6000);
    }); };
    const tx = (name, srgb) => texture(FIG_BODY.tex[name], srgb, done);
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
      m.castShadow = !/brow|lash|eyes/.test(n); m.receiveShadow = !/brow|lash/.test(n); if (n === 'brow' || n === 'lash') m.renderOrder = 2; scene.add(m); mesh[n] = m; });
    // rest pose, metres: +y up, +z the way the body faces, +x its left
    const ix = {}, rest = [], tail = [], par = [];
    D.bones.forEach(([n, p, h, t], i) => { ix[n] = i; par.push(p); rest.push(v3(...h)); tail.push(v3(...t)); });
    sk = { bones, ix, rest, tail, par, q: bones.map(() => new Q4()), p: bones.map(() => v3()), st: bones.map(() => v3(1, 1, 1)) };
    const at = n => rest[ix[n]];
    // the outermost points of each shoe, to set it down exactly on what it stands on
    sk.sole = { l: [], r: [] }; const sg = D.parts.find(q => q[0] === 'shoes')[1], sp = sg.attributes.position, si = sg.attributes.skinIndex, sw = sg.attributes.skinWeight;
    for (const s of ['l', 'r']) for (const b of ['foot_', 'ball_']) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!y && !z) continue; let best = -9, at = null;
      for (let i = 0; i < sp.count; i++) { let k = 0; for (let j = 1; j < 3; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j; if (si.getComponent(i, k) !== ix[b + s]) continue; const v = sp.getY(i) * y + sp.getZ(i) * z; if (v > best) { best = v; at = i; } }
      if (at != null) sk.sole[s].push([ix[b + s], v3().fromBufferAttribute(sp, at)]);
    }
    // the outermost points of the trunk and the head, front and back, to lay a body on the mat instead of in it
    sk.lie = { chest: [], hip: [], head: [] };
    const zone = { spine_03: 'chest', spine_02: 'chest', spine_01: 'hip', pelvis: 'hip', head: 'head' };
    for (const [name, g] of D.parts) {
      if (!/shirt|shorts|hair|skin/.test(name)) continue;
      const P = g.attributes.position, I = g.attributes.skinIndex, H = g.attributes.skinWeight, best = {};
      for (let i = 0; i < P.count; i++) {
        let k = 0; for (let j = 1; j < 4; j++) if (H.getComponent(i, j) > H.getComponent(i, k)) k = j;
        const b = I.getComponent(i, k), n = Object.keys(zone).find(q => ix[q] === b); if (!n) continue;
        for (let a = -2; a <= 2; a++) for (const f of [-1, 1]) { const v = P.getZ(i) * f * Math.cos(a * .35) + P.getY(i) * Math.sin(a * .35), q = n + a + f; if (!best[q] || v > best[q][0]) best[q] = [v, i, b, zone[n]]; }
      }
      for (const q in best) sk.lie[best[q][3]].push([best[q][2], v3().fromBufferAttribute(P, best[q][1])]);
    }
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
      // the hand's own frame: x along the palm to the knuckles, y toward the thumb, z out of the palm (pose units, from the wrist)
      S.u = S.fin.clone().cross(S.pn).normalize(); if (S.u.dot(wd) < 0) S.u.negate();
      const loc = v => [v.dot(S.fin), v.dot(S.u), v.dot(S.pn)];
      S.dg = {};
      for (const n of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
        const b = [1, 2, 3].map(i => ix[`${n}_0${i}_${s}`]), d = b.map(i => tail[i].clone().sub(rest[i]));
        S.dg[n] = { b, at: loc(rest[b[0]].clone().sub(at('hand_' + s)).multiplyScalar(SCALE)), len: d.map(v => v.length() * SCALE), d: d.map(v => v.normalize()) };
      }
      const q = S.dg.thumb.d; S.pad = q.map(d => q[2].clone().sub(q[1]).addScaledVector(d, -q[2].clone().sub(q[1]).dot(d)).normalize()); // the thumb bends toward its pad
      S.grips = {};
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
  // ---------- hands ----------
  // Every finger joint is one hinge with a human range; a grip is found by laying each bone against the thing it holds.
  const LIM = [90, 105, 70], PADS = { index: [1.2, 1, .75], middle: [1.25, 1.05, .75], ring: [1.2, .95, .7], pinky: [1, .78, .62], thumb: [.95, .8, .75] };
  const SPLAY = { index: 5, middle: 0, ring: -5, pinky: -12 }, PALM = 2.1, TILT = 8 * rad;
  const FING = ['index', 'middle', 'ring', 'pinky'];
  // a hand in the air: c 0 = open and relaxed, 1 = a closed fist
  const mix3 = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  function airHand(c) {
    const h = { sp: 1 - c };
    FING.forEach((n, i) => { h[n] = mix3([14 + i * 3, 20 + i * 3, 10 + i], [80, 98, 55], c); });
    const t = clamp(c * 1.5, 0, 1);
    h.thumb = [mix3([.66, .5, .56], [.7, .2, .68], t), mix3([.87, .24, .43], [.72, -.05, .69], t), mix3([.95, .02, .32], [.55, -.8, .2], t)];
    return h;
  }
  // flat on the floor or a wall: straight fingers, tips and heel of the hand on the surface
  function flatHand(S) {
    const h = { sp: 1.3, thumb: [[.62, .75, .2], [.78, .62, .08], [.86, .5, 0]] };
    FING.forEach(n => { const g = S.dg[n]; h[n] = [Math.asin(clamp((PALM - .62 - g.at[2]) / (g.len[0] + g.len[1] + g.len[2]), 0, .5)) / rad, 0, 0]; });
    return h;
  }
  const mixHand = (a, b, t) => { const h = { sp: a.sp + (b.sp - a.sp) * t, thumb: a.thumb.map((v, i) => mix3(v, b.thumb[i], t)) }; FING.forEach(n => { h[n] = mix3(a[n], b[n], t); }); return h; };
  // round a bar of radius r whose centre crosses the palm xc from the wrist: each bone lies along the bar's skin, inside the joint's range
  function barHand(S, r, xc) {
    const key = r + '/' + xc; if (S.grips[key]) return S.grips[key];
    const zc = PALM + r - .4, over = r < 1.2 ? 1.5 : 0, h = { sp: 0, c: [xc, -.5, zc] }, line = y => xc + (y + .5) * Math.tan(TILT);
    // direction (angle from the palm's x toward z) that touches the circle from p; side 1 = passing over its far side, -1 = its near side
    const tan = (p, cx, R, side) => { const dx = cx - p[0], dz = zc - p[1], D = Math.hypot(dx, dz); return Math.atan2(dz, dx) - side * Math.asin(clamp(R / D, -1, 1)); };
    FING.forEach(n => {
      const g = S.dg[n], p = [g.at[0], g.at[2]], cx = line(g.at[1]); let cum = 0;
      h[n] = [0, 1, 2].map(i => { let a = tan(p, cx, r + PADS[n][i], 1) - cum; while (a < -1) a += 2 * Math.PI; a = clamp(a, i ? 4 * rad : 0, LIM[i] * rad); if (over) a = Math.max(a, [40, 92, 52][i] * rad); cum += a; p[0] += Math.cos(cum) * g.len[i]; p[1] += Math.sin(cum) * g.len[i]; return a / rad; });
    });
    if (over) { h.thumb = [[.8, .3, .52], [.75, -.05, .66], [.82, -.45, .3]]; return S.grips[key] = h; } // round a thin handle it lies across the fingers
    // the thumb closes the ring from the other side
    const g = S.dg.thumb, cx = line(3.6), R = r + over;
    const P2 = v3(cx - R - 1.3, over ? 3 : 3.9, zc - R * .55), a = v3(...g.at), d1 = P2.sub(a).normalize(), p = a.addScaledVector(d1, g.len[0]), q = [p.x, p.z];
    h.thumb = [d1.toArray()]; h.pads = [null]; let last = null;
    [1, 2].forEach(i => { let w = tan(q, cx, R + PADS.thumb[i], -1); if (last != null) w = clamp(w, last - 75 * rad, last); last = w;
      const y = over ? -.3 : -.02, k = Math.sqrt(1 - y * y); h.thumb.push([Math.cos(w) * k, y, Math.sin(w) * k]); h.pads.push([Math.sin(w), 0, -Math.cos(w)]); q[0] += Math.cos(w) * k * g.len[i]; q[1] += Math.sin(w) * k * g.len[i]; });
    return S.grips[key] = h;
  }
  // over the edge of a table: palm against the edge, fingers flat on the top, thumb under it
  const edgeHand = { sp: .3, index: [88, 4, 2], middle: [90, 4, 2], ring: [88, 4, 2], pinky: [84, 4, 2], thumb: [[.45, .5, .74], [.3, .1, .95], [.22, -.05, .97]], pads: [null, [1, 0, -.3], [1, 0, -.2]] };
  function setHand(sd, S, qh, h) {
    const dir = (x, y, z) => S.fin.clone().multiplyScalar(x).addScaledVector(S.u, y).addScaledVector(S.pn, z).normalize();
    for (const n of FING) {
      const g = S.dg[n]; let cum = 0; const b0 = SPLAY[n] * h.sp * rad;
      h[n].forEach((a, i) => { cum += a * rad; const f = dir(Math.cos(b0), Math.sin(b0), 0), hinge = f.clone().cross(S.pn);
        setB(`${n}_0${i + 1}_${sd}`, qh.clone().multiply(frameQ(g.d[i], S.curl, f.multiplyScalar(Math.cos(cum)).addScaledVector(S.pn, Math.sin(cum)).normalize(), hinge))); });
    }
    const g = S.dg.thumb, q = h.thumb.map((d, i) => { const to = dir(...d), m = new Q4().setFromUnitVectors(g.d[i], to); return h.pads && h.pads[i] ? m.slerp(frameQ(g.d[i], S.pad[i], to, dir(...h.pads[i])), .8) : m; });
    if (h.pads && h.pads[1]) { const m = q[0], half = m.clone().slerp(q[1], .45), d = g.d[0].clone().applyQuaternion(half); q[0] = new Q4().setFromUnitVectors(d, dir(...h.thumb[0])).multiply(half); } // the base turns with the thumb
    q.forEach((m, i) => setB(`thumb_0${i + 1}_${sd}`, qh.clone().multiply(m)));
  }
  // the hand on a bar: g = where the fingers point across the bar, pn = the palm, the bar's centre at C
  function onBar(S, h, g, pn, C) {
    const f0 = S.fin.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(S.u, -Math.sin(TILT)), q = frameQ(f0, S.pn, g, pn);
    return { q, w: C.clone().sub(S.fin.clone().multiplyScalar(h.c[0]).addScaledVector(S.u, h.c[1]).addScaledVector(S.pn, h.c[2]).applyQuaternion(q)) };
  }
  // the side the pose bends a joint to, stable when the limb is straight
  function bendDir(r, j, e, s) {
    const lx = e.x - r.x, ly = e.y - r.y, L = Math.hypot(lx, ly) || 1, ux = lx / L, uy = ly / L;
    const t = (j.x - r.x) * ux + (j.y - r.y) * uy, off = v3(j.x - r.x - ux * t, j.y - r.y - uy * t, (j.z || 0) - (r.z + ((e.z || 0) - r.z) * .5));
    // anim.js ik(): y points down there, so its positive turn is clockwise here
    const q = v3(s * uy, -s * ux, 0), w = clamp(off.length() / 3, 0, 1);
    return off.multiplyScalar(w / (off.length() || 1)).addScaledVector(q, 1 - w).normalize();
  }

  // 0 = the hand is in the air, 1 = it bears on the floor; in between it is on its way there
  const floorW = A => A.ez === 0 && A[0][1] < 178 ? 0 : T.MathUtils.smoothstep(A[1][1], 152, 182);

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
    cv = clamp(cv + (c.tuck || 0) * clamp((hf - 60) / 40, 0, 1), -.62, .62);
    // walking and running: the pelvis turns with the leading leg, the chest turns against it with the arms
    let yp = 0, ys = 0, roll = 0;
    if (o.lin && !flat) {
      const dx = (s.legN[1][0] - s.legF[1][0]) / 60; yp = clamp(dx, -1, 1) * .16; ys = -clamp((s.armN[1][0] - s.armF[1][0]) / -40, -1, 1) * -.17;
      roll = clamp((s.legN[1][1] - s.legF[1][1]) / 24, -1, 1) * .05;
    }
    const ang = [['pelvis', -1, yp], ['spine_01', -.45, yp * .4], ['spine_02', .15, ys * .4], ['spine_03', 1, ys]];
    let hipW = hipA.clone().addScaledVector(U, HIP_UP), shW = shA.clone();
    if (c.up) { hipW.y += c.up; shW.y += c.up; } // kneeling: a real knee has thickness
    if (c.kneel) { // the knees stay where they are on the mat and the whole body turns about them, straight from knee to shoulder
      const k = W(s.legN[0]), d = hipA.clone().sub(k).normalize(); k.y = FL + 6.2;
      hipW = k.clone().addScaledVector(d, sk.side.r.th * SCALE * .995); shW = hipW.clone().addScaledVector(U, (sk.shC.y - sk.hipC.y) * SCALE * 1.03);
    }
    // folded at the hip: a real leg is longer than the pose's along the leg, not along the trunk, and a real trunk is shorter
    if (c.fold) { hipW = hipA.clone().addScaledVector(hipA.clone().sub(W(s.legN[1])).normalize(), HIP_UP); shW.sub(hipW).setLength((sk.shC.y - sk.hipC.y) * SCALE * 1.06).add(hipW); }
    if (c.seat) { hipW.y -= c.seat; shW.y -= c.seat; } // sitting: a real seat is thicker than the pose's
    if (c.back) { shW.addScaledVector(F, -c.back); hipW.addScaledVector(F, -c.back * .4); } // under a table: a real chest is deeper than the pose's
    const sw = p.sw || 0;
    if (flat && sw) { // on the side: a real body is wider than the pose's, so it rests on the floor instead of in it
      const up = v3(0, 1, 0), wide = Math.abs(Lf.y);
      shW.addScaledVector(up, wide * Math.max(0, 15 - sw)); hipW.addScaledVector(up, wide * Math.max(0, 12 - sw * .6));
    }
    // hands that bear on the floor: a real arm is shorter than the pose's, which counts the hand in; the trunk comes down to meet it
    if (has.has('floor') && !flat && !c.air && !c.seat && !c.kneel && !c.lie && !c.fold) {
      const S = sk.side.r, L = (S.ua + S.fa) * SCALE * 1.02; let drop = 0;
      for (const A of [s.armN, s.armF]) { const w = floorW(A), dx = e => W(A[1]).x - e.x, dz = (c.hand || 19) - 15; if (w) drop = Math.max(drop, w * (shW.y - FL - 2.7 - Math.sqrt(Math.max(0, L * L - dx(shW) ** 2 - dz * dz)))); }
      if (drop > 0) { shW.y -= drop; if (W(s.legN[0]).y > FL + 9 && W(s.legF[0]).y > FL + 9) hipW.y -= drop * .55 * clamp(1.3 - Math.abs(U.y) * 1.6, 0, 1); }
    }
    if (c.side) { shW.y += c.side; hipW.y -= c.side * .8; } // on the side with the head on the arm: the shoulder has the arm under it, the hip has nothing
    // weight moves over the leg that carries it; a body that holds still is never perfectly still
    if (o.lin && !flat) { const dz = clamp((s.legF[1][1] - s.legN[1][1]) / 16, -1, 1) * -1.5; hipW.z += dz; shW.z += dz * .6; }
    if (live) {
      const w = (a, b, c) => Math.sin(now / a) * .6 + Math.sin(now / b + c) * .4;
      hipW.add(v3(w(1310, 870, 1) * .28, 0, w(1730, 1090, 2) * .4)); shW.add(v3(w(1510, 990, 3) * .4, w(2100, 1270, 0) * .15, w(1870, 1210, 4) * .5));
    }
    const low = zone => { let y = 1e3; for (const [b, pt] of sk.lie[zone]) y = Math.min(y, carry(b, pt).y); return y - FL - .7; };
    for (let lay = 0; lay < (c.lie ? 4 : 1); lay++) {
    if (lay) { shW.y += Math.max(0, -low('chest')); hipW.y += Math.max(0, -low('hip')); }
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
    }
    const b3 = id('spine_03');
    if (live) { const br = Math.sin(now / 4000 * Math.PI * 2); sk.st[b3].x = 1 + .008 * br; sk.st[b3].z = 1 + .022 * br; } // breathing

    // --- head and neck
    const hu = headA.clone().sub(shA).normalize(), hF = flat ? v3(0, 0, 1) : v3(hu.y, -hu.x, 0);
    const hq = new Q4().setFromRotationMatrix(mA.makeBasis(hu.clone().cross(hF).normalize(), hu, hF));
    const nod = () => { setB('neck_01', sk.q[b3].clone().slerp(hq, .5)); setB('head', hq); }; nod();
    // lying down, the head rests on the mat; it only leaves it when the pose lifts it
    if (c.lie || c.side) for (let i = 0; i < 4; i++) {
      const y = low('head') - (c.side ? 9 : 0); if (y > 0 && c.lie === 2) break; // the curl-up holds the head in the air; on the side it lies on the arm
      const a = clamp(-y / 20, -.35, .5); if (Math.abs(a) < .004) break; hq.premultiply(axQ(Z, hu.x < 0 ? -a : a)); nod();
    }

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
      let fl = c.seat ? 1 : has.has('floor') && !c.air ? floorW(A) : 0, top = c.seat ? 100 - 164 + .8 : FL + (o.mat ? 1.2 : 0), onFloor = fl > .5;
      const grip = has.has('bar') || has.has('dip') || (has.has('tableL') && Math.abs(A[1][1] - 116) < 3);
      const onWall = has.has('wall') && Math.abs(A[1][0] - 141) < 9;
      const bag = o.carry.has('bags');
      const front = flat && Math.abs(Lf.y) < .5; // standing, seen from the front: both arms mirror each other
      const fore = front ? dir.clone() : e2.clone().sub(j2).normalize();
      // where the palm goes, which way the fingers point, which way the palm faces, how closed the fist is
      const w0 = (c.hand || 21) - (o.lin && !bag ? clamp((e2.x - r2.x) / 30, 0, 1) * 9 : 0);
      const tgt = flat ? root.clone().add(e2.clone().sub(r2)).setZ(root.z + hz) : e2.clone().setZ(0).addScaledVector(O, w0).add(v3(0, 0, zs * Math.abs(hz)));
      let fd, pn, curl = c.curl || .12, hand = null, C = null, wrist;
      const hold = has.has('bar') ? 'bar' : has.has('dip') ? 'dip' : grip ? 'edge' : bag ? 'bag' : null, side = tgt.x < 5 ? 1 : -1;
      if (hold === 'bar') { C = v3(6, 80, tgt.z); hand = barHand(S, 1.4, 7.9); }
      else if (hold === 'dip') { C = v3(tgt.x, -16, O.z * 25); hand = barHand(S, 1.6, 6.6); }
      else if (hold === 'bag') { C = tgt.clone(); hand = barHand(S, .8, 9.2); }
      else if (hold === 'edge') hand = edgeHand;
      if (hold) { fd = v3(0, 1, 0); pn = v3(1, 0, 0); }
      else if (onWall) { fd = v3(0, 1, 0); pn = v3(1, 0, 0); tgt.x = 41; tgt.y = Math.max(tgt.y, root.y + 3); hand = flatHand(S); }
      if (c.air) tgt.y = Math.max(tgt.y, FL + c.air + (o.mat ? 1.2 : 0));
      const curls = p.hw != null; if (curls && o.carry.has('bottle') && sd === nr) hand = barHand(S, 2.5, 8);
      const loose = d2 => { // the hand goes on from the forearm; on the thigh with the palm down, the wrist bends up and down, never sideways
        fd = d2.clone(); if (curls) { const a = (A.hw || 0) * rad * (fd.x < 0 ? -1 : 1); pn = v3(fd.y, -fd.x, 0).applyAxisAngle(Z, a); fd.applyAxisAngle(Z, a); }
        else pn = O.clone().negate().addScaledVector(U, -.3 - 2 * Math.abs(dir.dot(O)));
        fd.normalize(); pn.addScaledVector(fd, -pn.dot(fd)).normalize();
      };
      const place = d2 => { // where the wrist has to be for this grip, with the hand following the forearm round the bar
        let g;
        if (hold === 'bar') { g = v3(d2.x * .8, d2.y * .8 + .2, 0).normalize(); pn = v3(g.y, -g.x, 0); }
        else if (hold === 'dip') { g = v3(0, d2.y, d2.z).normalize().multiplyScalar(Math.cos(.75)).addScaledVector(O, Math.sin(.75)).normalize(); pn = v3(0, -g.z * Math.sign(O.z), g.y * Math.sign(O.z)); }
        else if (hold === 'bag') { g = v3(0, -1, 0); pn = O.clone().negate().setX(0).normalize(); }
        else { g = v3(0, 1, 0); pn = v3(side, 0, 0); fd = g; const q = frameQ(S.fin, S.pn, g, pn); // knuckles just above the table top
          wrist = v3((side > 0 ? -31 : 41) - side * PALM, -15.9 + 1.15 - S.dg.middle.at[0], tgt.z); return q; }
        const b = onBar(S, hand, g, pn, C); wrist = b.w; fd = S.fin.clone().applyQuaternion(b.q); pn = S.pn.clone().applyQuaternion(b.q); return b.q;
      };
      if (fl > 0 && !onWall) { const t1 = flat ? e2.clone() : e2.clone().setZ(0).addScaledVector(O, c.hand || 19); t1.y = top; tgt.lerp(t1, fl); }
      let on = 0, spot = null, bodyQ = null, bodyHand = null, lay = null;
      if (c.head) { // a hand on the forehead or behind the head
        on = 1 - T.MathUtils.smoothstep(e2.clone().setZ(0).distanceTo(headA), 14, 62); const fr1 = sd === nr ? 1 : -1;
        const pt = carry(id('head'), v3(0, fr1 > 0 ? 1.735 : 1.68, fr1 > 0 ? .152 : -.05)), g = O.clone().multiplyScalar(-.8).addScaledVector(UP, .6).normalize(), n = v3(-fr1, 0, 0);
        bodyHand = airHand(0); lay = [pt, g, n];
      } else if (c.hip && O.y > .3) { // on the side: the free hand rests on the hip
        fl = 0; const g = U.clone().negate().addScaledVector(F, .9).normalize(); on = 1; bodyHand = airHand(.05);
        lay = [carry(id('pelvis'), v3((sd === 'l' ? 1 : -1) * .172, 1.02, .02)), g, O.clone().negate()];
      } else if (c.under) { // palms down on the mat under the small of the back, one beside the other, elbows out on the mat
        fl = 0; on = 1; bodyHand = flatHand(S);
        const pt = carry(id('pelvis'), sk.rest[id('spine_01')]).addScaledVector(U, sd === nr ? 9 : 1.5); pt.y = top + .2; pt.z = O.z * 9;
        lay = [pt, O.clone().negate().addScaledVector(U, -.35).normalize(), v3(0, -1, 0)];
      } else if (c.thigh) { // both hands round the back of the near thigh
        const h = carry(id('pelvis'), sk.rest[id('thigh_' + nr)]), k = W(s.legN[0]).sub(W(s.hipN || s.hip)).normalize(), back = v3(k.y, -k.x, 0);
        const g = back.clone().addScaledVector(k, .15).normalize(), n = O.clone().negate();
        on = 1; bodyQ = frameQ(S.fin, S.pn, g, n); spot = h.addScaledVector(k, S === sk.side[nr] ? 25 : 21).addScaledVector(O, 6.3 + 1.9).addScaledVector(back, -6);
        bodyHand = { sp: .2, thumb: [[.6, .6, .5], [.75, .5, .4], [.85, .35, .4]] }; FING.forEach(n => { bodyHand[n] = [58, 42, 22]; });
      }
      const settle = d2 => {
        if (hold) return place(d2);
        if (!onWall) loose(d2);
        if (fl > 0 && !onWall) {
          // flat on the floor: fingers go on along a lying forearm, or toward the head under an upright one (decided once per exercise)
          const lie = v3(fore.x, 0, flat ? fore.z : 0), k = 'lie' + sd; if (o[k] == null && fl > .9) o[k] = lie.length() > .7;
          const f1 = o[k] || (o[k] == null && lie.length() > .7) ? lie.normalize() : v3(c.side ? 1.1 : flat ? .3 : shA.x - hipA.x < -4 ? -1 : 1, 0, flat ? 1 : 0).normalize();
          const q = frameQ(S.fin, S.pn, fd, pn).slerp(frameQ(S.fin, S.pn, f1, v3(0, -1, 0)), fl);
          fd.copy(S.fin).applyQuaternion(q); pn.copy(S.pn).applyQuaternion(q); hand = mixHand(airHand(curl), flatHand(S), fl);
        }
        const touch = onWall ? 1 : fl;
        wrist = tgt.clone().addScaledVector(fd, -S.palm * SCALE * (.55 - .4 * touch)).addScaledVector(pn, -PALM * touch);
        if (on > 0) {
          if (lay) { // a palm laid on the body: the fingers go where it is comfortable, never more than 20 degrees sideways off the forearm
            const [pt, g0, n] = lay, dp = d2.clone().addScaledVector(n, -d2.dot(n)), len = dp.length(), g = g0.clone().addScaledVector(n, -g0.dot(n)).normalize();
            if (len > .05) { dp.divideScalar(len); const a = dp.angleTo(g), m = .35 + (1 - len) * .6; if (a > m) g.copy(dp).applyAxisAngle(dp.clone().cross(g).normalize(), m); }
            bodyQ = frameQ(S.fin, S.pn, g, n); spot = pt.clone().addScaledVector(g, -7).addScaledVector(n, -1.9);
          }
          const q = frameQ(S.fin, S.pn, fd, pn), rq = q.clone().invert().multiply(bodyQ), kq = T.MathUtils.smoothstep(on, c.head ? .25 : .6, 1);
          // near half a turn the short way round changes sides from frame to frame; a forearm always rolls the same way
          if (rq.w < 0) rq.set(-rq.x, -rq.y, -rq.z, -rq.w); if (c.head && sd !== nr && rq.w < .7 && (rq.x * S.fin.x + rq.y * S.fin.y + rq.z * S.fin.z) * sg < 0) rq.set(-rq.x, -rq.y, -rq.z, -rq.w);
          const vl = Math.hypot(rq.x, rq.y, rq.z); if (vl > 1e-4) q.multiply(axQ(v3(rq.x / vl, rq.y / vl, rq.z / vl), 2 * Math.atan2(vl, rq.w) * kq)); fd = S.fin.clone().applyQuaternion(q); pn = S.pn.clone().applyQuaternion(q);
          wrist.lerp(spot, on); if (c.head && sd !== nr) wrist.addScaledVector(O, 60 * on * on * (1 - on)); // round the head, not through it
          hand = mixHand(airHand(curl), bodyHand, on);
        }
        const ex = fl > .5 ? Math.acos(clamp(fd.dot(d2), -1, 1)) - 90 * rad : 0;
        if (ex > 0) { // a wrist bends back a right angle; past that the heel of the hand comes up and the fingers stay down
          const ax = fd.clone().cross(pn).normalize(); fd.applyAxisAngle(ax, ex); pn.applyAxisAngle(ax, ex); wrist.y += S.dg.middle.at[0] * Math.sin(ex); FING.forEach(n => { hand[n] = [hand[n][0] - ex / rad, hand[n][1], hand[n][2]]; });
        }
      };
      settle(hold === 'bar' ? v3(0, 1, 0) : hold ? v3(0, -1, 0) : fore);
      const pole = bendDir(r2, j2, e2, p.eb == null ? 1 : p.eb).addScaledVector(O, c.elbow != null ? c.elbow : .22);
      if (front) pole.set(0, -.6, -1); else if (flat) pole.addScaledVector(O, -.22);
      if (on > 0) pole.normalize().lerp(c.head ? O.clone().addScaledVector(UP, sd === nr ? -.5 : .5).addScaledVector(F, .5) : O.clone().addScaledVector(UP, c.under ? -.12 : -.4), on);
      const ext = r2.distanceTo(e2) / (LEN.ua + LEN.fa);
      const reach = root.distanceTo(wrist) / ((S.ua + S.fa) * SCALE), stiff = grip ? 0 : T.MathUtils.smoothstep(ext, .9, .99) * (1 - fl); // an arm the pose draws straight is straight here
      let K;
      if (flat && A.ez === 0 && A.hz != null) { // upper arm to a known elbow, forearm turned out of the picture
        const d1 = onFloor ? j2.clone().setY(FL + 4).setX(root.x + (j2.x - r2.x)).sub(root) : j2.clone().sub(r2);
        const L1 = onFloor ? d1.length() : S.ua * SCALE, d2 = fore.clone(); if (onFloor) d2.y = 0; d1.normalize(); d2.normalize();
        const j = root.clone().addScaledVector(d1, L1); fd.copy(d2); if (!onFloor) { curl = .75; hand = null; pn = Lf.clone().cross(d2).negate(); } pn.addScaledVector(fd, -pn.dot(fd)).normalize();
        K = { j, e: j.clone().addScaledVector(d2, S.fa * SCALE), n: d1.clone().cross(d2).normalize(), d1, d2, k: L1 / S.ua / SCALE };
      } else {
        const arm = () => ik3(root, wrist, S.ua * SCALE, S.fa * SCALE, pole, reach / (1 + (clamp(reach, .9, 1.1) - 1) * stiff));
        K = arm(); if (hold !== 'edge' && !onWall) for (let i = 0; i < 2; i++) { settle(K.d2); K = arm(); }
        if (!hold && !onWall) settle(K.d2);
      }
      sk.p[id('upperarm_' + sd)].copy(root); const ui = id('upperarm_' + sd), li = id('lowerarm_' + sd), hi = id('hand_' + sd);
      sk.q[ui].copy(frameQ(S.uaD, S.armN, K.d1, K.n)); sk.p[li].copy(K.j);
      const q2 = frameQ(S.faD, S.armN, K.d2, K.n), qh = frameQ(S.fin, S.pn, fd, pn);
      const rel = q2.clone().invert().multiply(qh), tw = 2 * Math.atan2(rel.x * S.faD.x + rel.y * S.faD.y + rel.z * S.faD.z, rel.w);
      const twn = ((tw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      const free = !hold && !onWall && fl < .01 && !on, lim = 1.35, turn = free && Math.abs(twn) > lim ? Math.sign(twn) * lim * (Math.PI - Math.abs(twn)) / (Math.PI - lim) : twn; // palm up to palm down is all a forearm can do
      if (turn !== twn) qh.premultiply(axQ(K.d2, turn - twn));
      sk.q[li].copy(q2);
      ['twa_', 'twb_'].forEach((n, i) => { const b = id(n + sd); sk.p[b].copy(K.j); sk.q[b].copy(q2).multiply(axQ(S.faD, turn * (i + 1) / 2)); });
      S.info = { turn, q2: q2.clone(), hand: null };
      sk.q[hi].copy(qh); sk.p[hi].copy(K.e);
      setHand(sd, S, qh, S.info.hand = hand || airHand(curl));
      if (bag) gear.bags[sd === nr ? 0 : 1].position.copy(C);
      if (o.carry.has('bottle') && sd === nr) { const b = gear.bottle[0]; b.quaternion.copy(qh).multiply(new Q4().setFromUnitVectors(UP, S.u.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(S.fin, Math.sin(TILT))));
        b.position.copy(K.e).add(S.fin.clone().multiplyScalar(hand.c[0]).addScaledVector(S.u, hand.c[1]).addScaledVector(S.pn, hand.c[2]).applyQuaternion(qh)); }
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
      let K = ik3(root, ank, S.th * SCALE, S.sh * SCALE, pole, flat ? Math.min(ext, 1) : ext);
      // an ankle bends about 30 degrees up and 50 down. Past that the foot turns with the shin;
      // on the floor it does so about the ball: the heel comes up
      if (!flat) for (let i = 0; i < 2; i++) {
        const lw = has.has('floor') ? T.MathUtils.smoothstep(A[1][1], 168, 182) : 0, st = has.has('step') && Math.abs(ank.y - ANKLE_UP - e2.y) < 6 ? 1 : lw, FT = .145 * SCALE;
        let a = Math.atan2(K.d2.x * ff.y - K.d2.y * ff.x, K.d2.x * ff.x + K.d2.y * ff.y); if (a < -Math.PI / 2) a += 2 * Math.PI; // from the shin to the foot: a right angle when standing
        const down = Math.PI / 2 - a, to = clamp(down, -30 * rad, (50 + 4 * lw * T.MathUtils.smoothstep(K.d2.y, -.6, -.3)) * rad);
        if (Math.abs(to - down) < .005) break;
        const nf = v3(K.d2.x, K.d2.y, 0).normalize().applyAxisAngle(Z, Math.PI / 2 - to);
        ank.addScaledVector(ff, FT * st).addScaledVector(nf, -FT * st);
        ff.copy(nf); fu = v3(-ff.y, ff.x, 0); K = ik3(root, ank, S.th * SCALE, S.sh * SCALE, pole, ext);
      }
      // kneeling exercises: the shin lies back from a knee that does not move
      const pin = () => { if (!c.kneel) return; const dy = ank.y - FL - 6.2, dz = ank.z - root.z; ank.x = j2.x - Math.sqrt((S.sh * SCALE) ** 2 - dy * dy - dz * dz) * .998; };
      const e3 = () => flat ? Math.min(ext, 1) : c.kneel ? root.distanceTo(ank) / ((S.th + S.sh) * SCALE) : ext;
      if (c.kneel) { pin(); K = ik3(root, ank, S.th * SCALE, S.sh * SCALE, pole, e3()); }
      const ti = id('thigh_' + sd), ci = id('calf_' + sd), fi = id('foot_' + sd), bi = id('ball_' + sd), base = FL + (o.mat ? .6 : 0);
      for (let i = 0; ; i++) {
      sk.p[ti].copy(root); sk.st[ti].set(1, K.k, 1); sk.q[ti].copy(frameQ(S.thD, X, K.d1, K.n));
      sk.p[ci].copy(K.j); sk.st[ci].set(1, K.k, 1); sk.q[ci].copy(frameQ(S.shD, X, K.d2, K.n));
      const fwd = ff.clone().applyAxisAngle(fu, sd === 'l' ? yaw : -yaw);
      sk.q[fi].copy(frameQ(S.ftD, Y, fwd, fu)); sk.p[fi].copy(K.e);
      // heel up, toes on the floor: the foot bends at the ball
      sk.p[bi].copy(carry(fi, sk.rest[bi])); const down = Math.asin(clamp(-ff.y, 0, 1));
      const near = has.has('floor') || has.has('step') ? clamp(1 - (sk.p[bi].y - FL - 2) / 6, 0, 1) : 0;
      sk.q[bi].copy(sk.q[fi]).multiply(axQ(X, -Math.min(down, 1.25) * near * .95));
      if (i === 2 || !(has.has('floor') || has.has('step')) || (c.stack && sd === nr)) break;
      // the shoe never sinks into what it stands on; the back of a kneeling foot comes down to the floor
      let gap = 1e3; for (const [b, pt] of sk.sole[sd]) { const q = carry(b, pt); gap = Math.min(gap, q.y - (has.has('step') && q.x > -30 && q.x < 12 ? 100 - 176 + .8 : base)); }
      const kneel = flat ? 0 : T.MathUtils.smoothstep(K.d2.y, -.5, -.25) * T.MathUtils.smoothstep(A[1][1], 172, 182) * T.MathUtils.smoothstep(ff.dot(K.d2), .6, .85);
      const up = gap < 0 ? -gap * (1 - T.MathUtils.smoothstep(-gap, 3.5, 6)) : -Math.min(gap, 6) * kneel; if (Math.abs(up) < .03) break;
      ank.y += up; pin(); K = ik3(root, ank, S.th * SCALE, S.sh * SCALE, pole, e3());
      }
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
    props.bar = [cyl(1.4, W([106, 20], -92), W([106, 20], 92), steel)];
    for (const z of [-90, 90]) props.bar.push(boxM(5, FLOOR_Y - 14, 5, 6, y2((14 + FLOOR_Y) / 2), z, post), boxM(46, 3, 7, 6, FL + 1.5, z, post), cyl(2.6, W([106, 20], z - 3.4), W([106, 20], z + 3.4), post));
    // dip: two parallel bars along the body at hand height
    props.dip = [];
    for (const z of [-25, 25]) props.dip.push(cyl(1.6, W([72, 116], z), W([150, 116], z), steel), cyl(1.9, W([148, 116], z), W([148, FLOOR_Y], z), post), cyl(1.9, W([76, 116], z), W([76, FLOOR_Y], z), post), boxM(90, 2.6, 5, 12, FL + 1.3, z, post), add(new T.SphereGeometry(1.9, 14, 10), rubber, -28, y2(116), z));
    const table = (cx, top, w, legs) => [boxM(w, 3.2, 92, cx, y2(top), 0, wood, 1.1), boxM(w - 22, 5, 78, cx, y2(top + 4), 0, post, .6), ...legs.flatMap(x => [40, -40].map(z => boxM(4, FLOOR_Y - top - 2, 4, x, y2((top + 2 + FLOOR_Y) / 2), z, post, .6)))];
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
    const bag = () => { const g = new T.Group(); add(rbox(20, 21, 11, 4), canvas, 0, -18.4, 0, g); add(rbox(16, 2, 9, .9), strap, 0, -8, 0, g);
      add(new T.TubeGeometry(new T.CatmullRomCurve3([v3(-6.4, -8, 0), v3(-6, -2.4, 0), v3(-4.4, -.1, 0), v3(0, 0, 0), v3(4.4, -.1, 0), v3(6, -2.4, 0), v3(6.4, -8, 0)]), 40, .8, 10), strap, 0, 0, 0, g); scene.add(g); return g; };
    gear.bags = [bag(), bag()];
    // a half-litre water bottle, standing on the origin of its own middle
    const bt = new T.Group(), pet = new T.MeshStandardMaterial({ color: 0x9fd4ee, roughness: .12, metalness: 0, transparent: true, opacity: .55, envMapIntensity: 1.4 });
    add(new T.LatheGeometry([[0, -8.4], [2.1, -8.4], [2.5, -7.8], [2.5, 4.4], [2.2, 5.8], [1.05, 7.8], [1.05, 8.6]].map(p => new T.Vector2(...p)), 28), pet, 0, 0, 0, bt);
    add(new T.CylinderGeometry(2.53, 2.53, 4, 28, 1, true), M({ color: 0x2f7fc4, roughness: .6 }), 0, -5, 0, bt); add(new T.CylinderGeometry(1.25, 1.25, 1.3, 20), M({ color: 0xf2f4f6, roughness: .5 }), 0, 8.9, 0, bt);
    scene.add(bt); gear.bottle = [bt];
  }

  // the camera looks a little from the front and above, so the body has depth but the side view still reads
  // v: how the user turned it (yaw and pitch in degrees, zoom, a shift in pose units), on top of the angle the demo opens with
  function frame(w, h, c, half, back, v) {
    cam.aspect = w / h;
    c = c || [0, -4]; half = half || 100;
    const D = half / Math.tan(cam.fov / 2 * rad) * 1.04, yaw = ((back ? -30 : 27) + (v ? v.yaw : 0)) * rad, pitch = (9 + (v ? v.pitch : 0)) * rad;
    cam.position.set(c[0] + Math.sin(yaw) * Math.cos(pitch) * D, c[1] + Math.sin(pitch) * D, Math.cos(yaw) * Math.cos(pitch) * D);
    cam.lookAt(c[0], c[1], 0); cam.zoom = v ? v.zoom : 1;
    if (v) { cam.translateX(v.x); cam.translateY(v.y); }
    cam.updateProjectionMatrix();
    // a wall between the camera and the body is not drawn
    if (cam.position.x > 40) props.wall.forEach(q => { q.visible = false; });
    const wide = T.MathUtils.smoothstep(Math.abs(Math.sin(yaw)), .5, .85); // seen from the front, the wall behind the body is centred on it
    props.wallB.forEach(q => { q.position.z = -30 * (1 - wide); });
    if (cam.position.x < -40) props.wallB.forEach(q => { q.visible = false; });
  }

  function create(container, anim, flat, key) {
    if (R !== false) build();
    if (!R) return null;
    const cv = document.createElement('canvas'); cv.className = 'demo-svg demo-3d';
    container.insertBefore(cv, container.firstChild);
    const cw = container.clientWidth || 300, thumb = container.classList.contains('lib-thumb'), full = container.classList.contains('v3-stage');
    const w = cw, h = full ? Math.max(200, container.clientHeight - 36) : Math.round(Math.min(cw, thumb ? cw : window.innerHeight * .38));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.aspectRatio = `${w} / ${h}`;
    const ctx = cv.getContext('2d');
    const want = new Set(anim.props || []), carryS = new Set(anim.gear || []), oy = anim.oy || 0;
    // on the hands, lying or kneeling: a mat under the body
    const low = anim.frames.some(f => f.h && f.h[1] + oy > 150 && Math.max(f.fn[1], (f.ff || f.fn)[1]) + oy < 188 || f.hn && f.hn[1] + oy > 180) || key === 'hipflex';
    const show = new Set(want); if (want.has('floor') && low && !['bench', 'step', 'tableL', 'lowbench', 'wallB'].some(k => want.has(k))) show.add('mat');
    const o = { set: SET[key] || {}, flat, want, carry: carryS, lin: !!anim.lin, near: null, mat: show.has('mat'), back: want.has('wall') } /* back: hands on a wall are seen from the room side, not through the wall */;
    // the picture is framed around everything this movement reaches, once, so the camera itself stays still
    const xs = [], ys = [], first = solve(Object.assign({ eb: 1, kb: -1 }, anim.frames[0]), oy);
    anim.frames.forEach(f => { const s = solve(Object.assign({ eb: 1, kb: -1 }, f), oy); [s.hip, s.sh, s.head, ...s.armN, ...s.armF, ...s.legN, ...s.legF, s.toeN, s.toeF].forEach(q => { xs.push(q[0]); ys.push(q[1]); }); });
    let x0 = Math.min(...xs) - 9, x1 = Math.max(...xs) + 9, y0 = Math.min(...ys) - 15, y1 = Math.max(...ys) + 7;
    if (want.has('bar')) { y0 = Math.min(y0, 8); x0 = Math.min(x0, 58); x1 = Math.max(x1, 142); }
    if (want.has('wall')) x1 = Math.max(x1, 150); if (want.has('bench') || want.has('step')) { x0 = Math.min(x0, 62); x1 = Math.max(x1, 122); } if (want.has('wallB')) x0 = Math.min(x0, 52);
    if (want.has('floor')) y1 = Math.max(y1, FLOOR_Y + 9);
    const box = [(x0 + x1) / 2 - 100, 100 - (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    const half = Math.max(box[3] + 4, (box[2] + 14) * h / w, 46);
    const me = { canvas: cv, muscles: typeof EX_MUS !== 'undefined' && EX_MUS[key] || [[], []], names: false, view: { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 }, base: o.back ? -30 : 27, flat, tall: h / w,
      long: box[2] > box[3] * 1.3 ? (first.head[0] < first.hip[0] ? 1 : -1) : 0, // a lying body, and the side its head is on
      draw(s, p, now) {
        if (!ready) { // only the last pose of each demo waits
          waiting.delete(me.again); waiting.add(me.again = () => { if (document.body.contains(cv)) me.draw(s, p, now); }); return;
        }
        for (const k in props) props[k].forEach(q => { q.visible = show.has(k); });
        for (const k in gear) gear[k].forEach(q => { q.visible = carryS.has(k); });
        pose(s, p, o, now); dress(me.muscles); if (me.aim && me.muscles && mus) { me.aim = false; mus.mesh.skeleton.update(); aim(me); }
        R.setPixelRatio(dpr); R.setSize(w, h, false);
        if (thumb) {  // a small tile: frame the body itself, not the whole stage
          const q = [s.hip, s.sh, s.head, s.armN[1], s.armF[1], s.legN[0], s.legN[1], s.legF[1], s.toeN, s.toeF];
          const xs = q.map(v => v[0]), ys = q.map(v => v[1]);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - 12, y1 = Math.max(...ys) + 5;
          frame(w, h, [(x0 + x1) / 2 - 100, 100 - (y0 + y1) / 2], Math.max(x1 - x0, y1 - y0) / 2 + 14, o.back);
        } else frame(w, h, box, Math.max(box[3] + 4, (box[2] + 14) * h / w, 46), o.back, me.view);
        R.render(scene, cam);
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(R.domElement, 0, 0, cv.width, cv.height);
        if (me.names && me.muscles && mus) musLabels(ctx, w, h, dpr, me);
      }
    };
    // the muscle figure on or off; it turns so that the main muscles are seen
    me.show = (sel, cb) => {
      if (!sel) { me.muscles = null; if (cb) cb(true); return; }
      loadMuscles(ok => {
        if (!ok) { cb(false); return; }
        me.muscles = sel; me.names = true; me.lab = null; me.aim = true; cb(true);
      });
    };
    if (!thumb) turnable(cv, me.view, full, () => 2 * half * 1.04 / cv.clientHeight);
    return me;
  }
  // One finger turns the demo, two fingers bring it closer. In a page, a finger that moves up or down still scrolls
  // the page and only a sideways drag turns; on the full screen every direction works and two fingers also shift it.
  const ZMAX = 5;
  function setView(v, n) {
    Object.assign(v, n); v.zoom = clamp(v.zoom, 1, ZMAX); v.pitch = clamp(v.pitch, -8, 77); // never from under the floor
    const lim = 90 * (1 - 1 / v.zoom) + 12; v.x = clamp(v.x, -lim, lim); v.y = clamp(v.y, -lim, lim);
  }
  function turnable(cv, v, full, unit) {
    const pts = new Map(); let last = null;
    cv.style.touchAction = full ? 'none' : 'pan-y';
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    cv.addEventListener('pointerdown', e => { if (!pts.size) cv.dragged = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (pts.size > 1) cv.dragged = true; last = pts.size === 2 ? two() : null; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
    cv.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 7) cv.dragged = true;
      if (pts.size === 1 && cv.dragged) setView(v, { yaw: v.yaw - dx * .5, pitch: v.pitch + (full ? dy * .4 : 0) });
      else if (pts.size === 2 && last) { const n = two(), k = unit() / v.zoom; setView(v, { zoom: v.zoom * n.d / last.d, x: v.x - (n.x - last.x) * k, y: v.y + (n.y - last.y) * k }); last = n; }
    });
    const up = e => { pts.delete(e.pointerId); last = pts.size === 2 ? two() : null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
    if (full) cv.addEventListener('wheel', e => { e.preventDefault(); setView(v, { zoom: v.zoom * Math.exp(-e.deltaY * .0015) }); }, { passive: false });
  }
  // once the app is up and idle, so the first exercise the user opens is already there
  addEventListener('load', () => setTimeout(warm, 1200));
  return { create, warm, setView, solo: null, isReady: () => ready, probe: () => ({ sk, SCALE, R, scene, cam }) };
})();
