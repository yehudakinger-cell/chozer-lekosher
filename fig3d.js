// 3D figure. The side-view pose that anim.js solves (hip, shoulder, elbows, knees, hands, ankles, toes)
// drives a shaded mannequin rendered with three.js (lib/three.min.js, r159 UMD build: the Android WebView
// will not load ES modules from file://). Units are the pose's own (about 1 cm), so the 2D maths is unchanged.
// One renderer, scene and body are shared by every demo on screen; each demo poses the body, renders,
// and copies the frame into its own 2D canvas. Without WebGL the app keeps the 2D figure.
const Fig3D = (() => {
  if (typeof THREE === 'undefined') return null;
  const T = THREE;
  let R = null, scene, cam, body, props = {}, gear = {}, sun;

  // world: x right, y up, z toward the viewer's side of the body (near limbs +z, far limbs -z)
  const W = (p, z) => new T.Vector3(p[0] - 100, 100 - p[1], z || 0);
  const UP = new T.Vector3(0, 1, 0);

  // a limb as a lathe: radius profile [r, fraction of length], round ends, local +Y along the bone
  function lathe(L, prof, sx, sz) {
    const first = prof[0], last = prof[prof.length - 1];
    const pts = [new T.Vector2(0.01, first[1] * L - first[0] * .55)];
    prof.forEach(([r, f]) => pts.push(new T.Vector2(r, f * L)));
    pts.push(new T.Vector2(0.01, last[1] * L + last[0] * .55));
    const g = new T.LatheGeometry(pts, 28);
    g.scale(sx || 1, 1, sz || 1);
    g.computeVertexNormals();
    return g;
  }
  function envMap(r) {
    // soft studio: bright sky, darker floor, two broad soft boxes; gives the clay its gentle sheen
    const s = new T.Scene();
    const sky = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'varying vec3 v; void main(){ float h = v.y*.5+.5; gl_FragColor = vec4(mix(vec3(.10,.11,.13), vec3(.85,.88,.92), smoothstep(.25,.95,h)), 1.); }'
    }));
    s.add(sky);
    const box = (x, y, z, w, h, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    box(-25, 20, 25, 30, 20, new T.Color(2.2, 2.2, 2.2));
    box(30, 10, -10, 18, 30, new T.Color(1.2, 1.3, 1.1));
    const pm = new T.PMREMGenerator(r);
    const tex = pm.fromScene(s, 0.04).texture;
    pm.dispose();
    return tex;
  }

  function build() {
    const c = document.createElement('canvas');
    try {
      R = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch (e) { R = false; return; }
    R.outputColorSpace = T.SRGBColorSpace;
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.setClearColor(0x000000, 0);
    scene = new T.Scene();
    scene.environment = envMap(R);
    // Android may drop the GL context when the app goes to the background; three.js restores buffers itself,
    // the environment map is a render target and has to be made again
    c.addEventListener('webglcontextlost', e => e.preventDefault());
    c.addEventListener('webglcontextrestored', () => { scene.environment = envMap(R); });
    cam = new T.PerspectiveCamera(28, 1, 50, 2000);

    const hemi = new T.HemisphereLight(0xdfe8ff, 0x1a1d22, 0.6); scene.add(hemi);
    sun = new T.DirectionalLight(0xfff4e6, 2.6);
    sun.position.set(-70, 170, 130); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 500 });
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6; sun.shadow.radius = 5;
    scene.add(sun); scene.add(sun.target);
    const rim = new T.DirectionalLight(0xc8ff6a, 0.9); rim.position.set(120, 60, -120); scene.add(rim);

    const skin = new T.MeshStandardMaterial({ color: 0xc9cdd4, roughness: .5, metalness: 0, envMapIntensity: .9 });
    const cloth = new T.MeshStandardMaterial({ color: 0x262c37, roughness: .85, envMapIntensity: .6 });
    const shoe = new T.MeshStandardMaterial({ color: 0xb6f23c, roughness: .45, envMapIntensity: .8 });
    const sole = new T.MeshStandardMaterial({ color: 0xeef1f5, roughness: .6 });
    const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; scene.add(o); return o; };

    const L = LEN;
    body = {
      torso: mesh(lathe(L.torso, [[10.5, -.12], [11.6, .02], [10.6, .2], [9.6, .38], [10.6, .58], [11.6, .76], [11, .9], [8.5, 1], [5.5, 1.05]], 1, 1.55), cloth),
      neck: mesh(lathe(11, [[5, 0], [4.6, 1]]), skin),
      head: mesh(new T.SphereGeometry(10, 32, 24).scale(.94, 1.12, .86), skin),
      nose: mesh(new T.SphereGeometry(1.7, 12, 8).scale(1, 1.3, .9), skin),
      hair: mesh(new T.SphereGeometry(10.4, 32, 16, 0, Math.PI * 2, 0, Math.PI * .4).scale(.96, 1.12, .9), cloth),
      limbs: []
    };
    const arm = z => ({
      z, kind: 'arm',
      delt: mesh(new T.SphereGeometry(6, 20, 14), cloth),
      up: mesh(lathe(L.ua, [[4.8, 0], [5.1, .3], [4.2, .72], [3.7, 1]]), skin),
      elbow: mesh(new T.SphereGeometry(3.7, 16, 12), skin),
      lo: mesh(lathe(L.fa, [[3.8, 0], [4.1, .22], [3.2, .72], [2.6, 1]]), skin),
      end: mesh(lathe(8.5, [[2.7, 0], [3.2, .45], [2.4, .9]], .62, 1.35), skin)
    });
    const leg = z => ({
      z, kind: 'leg',
      up: mesh(lathe(L.th, [[7.6, 0], [7.9, .18], [6.7, .62], [5.1, 1]]), cloth),
      knee: mesh(new T.SphereGeometry(5.1, 18, 12), skin),
      lo: mesh(lathe(L.sh, [[5.0, 0], [5.6, .25], [4.4, .62], [3.1, 1]]), skin),
      end: mesh(lathe(17, [[3.4, 0], [4, .25], [3.9, .7], [2.8, 1]], .78, 1.08), shoe),
      sole: mesh(lathe(17, [[3.5, 0], [4.1, .25], [4, .7], [2.9, 1]], .3, 1.12), sole)
    });
    body.limbs = [arm(16), arm(-16), leg(8.5), leg(-8.5)];
    body.torso.geometry.userData.base = Float32Array.from(body.torso.geometry.attributes.position.array);
    // thighs from the hip: the top of the shorts covers the joint
    body.limbs.forEach(l => { if (l.kind === 'leg') l.up.material = cloth; });

    // floor: shadow catcher plus a soft dark pool so the body sits on something
    const floorY = 100 - FLOOR_Y;
    const sh = new T.Mesh(new T.PlaneGeometry(600, 600), new T.ShadowMaterial({ opacity: .42 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = floorY; sh.receiveShadow = true; scene.add(sh);
    const pc = document.createElement('canvas'); pc.width = pc.height = 128;
    const g = pc.getContext('2d'), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(52,61,78,.75)'); rg.addColorStop(.6, 'rgba(40,47,60,.3)'); rg.addColorStop(1, 'rgba(40,47,60,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    const pool = new T.Mesh(new T.PlaneGeometry(260, 130), new T.MeshBasicMaterial({ map: Object.assign(new T.CanvasTexture(pc), { colorSpace: T.SRGBColorSpace }), transparent: true, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = floorY - 0.2; pool.renderOrder = -1; scene.add(pool);
    props.floor = [sh, pool];

    const metal = new T.MeshStandardMaterial({ color: 0xc9d1dc, roughness: .3, metalness: .8 });
    const post = new T.MeshStandardMaterial({ color: 0x3a4352, roughness: .6, metalness: .4 });
    const wood = new T.MeshStandardMaterial({ color: 0x8a6a4a, roughness: .7 });
    const wallM = new T.MeshStandardMaterial({ color: 0x232a36, roughness: .9 });
    const cyl = (r, a, b, m) => { const v = new T.Vector3().subVectors(b, a), o = new T.Mesh(new T.CylinderGeometry(r, r, v.length(), 16), m);
      o.position.copy(a).addScaledVector(v, .5); o.quaternion.setFromUnitVectors(UP, v.clone().normalize()); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    const boxM = (w, h, d, x, y, z, m) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    // pull-up bar runs across the body (hands grip at shoulder width), on two posts
    props.bar = [cyl(2.2, W([106, 20], -60), W([106, 20], 60), metal), cyl(2.6, W([106, 20], -60), W([106, FLOOR_Y], -60), post), cyl(2.6, W([106, 20], 60), W([106, FLOOR_Y], 60), post)];
    // dip: two parallel bars along the body at hand height
    props.dip = [cyl(2.2, W([78, 116], 17), W([150, 116], 17), metal), cyl(2.2, W([78, 116], -17), W([150, 116], -17), metal),
      cyl(2.4, W([134, 116], 17), W([134, FLOOR_Y], 17), post), cyl(2.4, W([134, 116], -17), W([134, FLOOR_Y], -17), post)];
    props.table = [boxM(64, 3, 90, 167 - 100, 100 - 133.5, 0, wood), boxM(3, FLOOR_Y - 135, 3, 192 - 100, 100 - (135 + FLOOR_Y) / 2, 40, post), boxM(3, FLOOR_Y - 135, 3, 192 - 100, 100 - (135 + FLOOR_Y) / 2, -40, post)];
    props.wall = [boxM(4, 160, 100, 141 - 100 + 2, 100 - (FLOOR_Y - 80), -30, wallM)];
    // a table at a real table's height for the inverted row lying face up: body under it, hands on its edge, head out past the edge so it can rise
    props.tableL = [boxM(72, 3, 90, 105 - 100, 100 - 117.5, 0, wood), boxM(3, FLOOR_Y - 119, 3, 137 - 100, 100 - (119 + FLOOR_Y) / 2, 40, post), boxM(3, FLOOR_Y - 119, 3, 137 - 100, 100 - (119 + FLOOR_Y) / 2, -40, post)];
    // low bench for seated exercises: seat top at y 164
    props.bench = [boxM(42, FLOOR_Y - 164, 44, 91 - 100, 100 - (164 + FLOOR_Y) / 2, 0, wood)];
    // a low step (about 20 cm) for step-downs and heel drops
    props.step = [boxM(42, FLOOR_Y - 176, 44, 91 - 100, 100 - (176 + FLOOR_Y) / 2, 0, wood)];
    // wall behind the body (wall sits, tibialis raises)
    props.wallB = [boxM(4, 160, 100, 59 - 100 - 2, 100 - (FLOOR_Y - 80), -30, wallM)];
    // knee-high bench for the Copenhagen plank: a board on two legs at the far end, open underneath for the lower leg
    props.lowbench = [boxM(50, 3, 44, 173 - 100, 100 - 160.5, 0, wood), boxM(3, FLOOR_Y - 162, 3, 192 - 100, 100 - (162 + FLOOR_Y) / 2, 18, post), boxM(3, FLOOR_Y - 162, 3, 192 - 100, 100 - (162 + FLOOR_Y) / 2, -18, post)];

    // gear carried by the body. pack: a loaded backpack on the back with straps over the shoulders, built in the
    // torso's own frame (y along hip to shoulder, +x the chest side). bags: one in each hand, hanging straight down.
    const canvas = new T.MeshStandardMaterial({ color: 0x56633f, roughness: .85, envMapIntensity: .5 });
    const strap = new T.MeshStandardMaterial({ color: 0x1b1f26, roughness: .7 });
    const part = (g, w, h, d, x, y, z, m) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const pack = new T.Group(), Lt = L.torso;
    part(pack, 13, 27, 25, -17.5, Lt * .56, 0, canvas);
    part(pack, 14, 5, 23, -17.5, Lt * .56 + 15, 0, canvas);
    part(pack, 4, 12, 17, -25.5, Lt * .5, 0, canvas);
    for (const z of [-7, 7]) { part(pack, 22, 1.6, 3.4, -.5, Lt * .99, z, strap); part(pack, 1.6, 17, 3.4, 11, Lt * .8, z, strap); }
    scene.add(pack); gear.pack = [pack];
    const bag = () => { const g = new T.Group(); part(g, 17, 19, 7, 0, -13.5, 0, canvas); part(g, 7, 1.5, 1.5, 0, -2.6, 0, strap); part(g, 1.5, 3, 1.5, -3, -3.6, 0, strap); part(g, 1.5, 3, 1.5, 3, -3.6, 0, strap); scene.add(g); return g; };
    gear.bags = [bag(), bag()];
  }

  const tmpA = new T.Vector3(), tmpB = new T.Vector3(), tmpH = new T.Vector3();
  // a pose drawn from the front: the chest faces the camera, so width lies in the picture and the face looks out
  const FACE_OUT = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2);
  function seg(m, a, b, back) {  // place a +Y lathe from a toward b, optionally starting `back` units behind a
    const d = tmpB.subVectors(b, a).normalize();
    m.position.copy(a).addScaledVector(d, -(back || 0));
    m.quaternion.setFromUnitVectors(UP, d);
  }

  // spine flex for cat-camel: the middle of the torso moves toward the back (+sp, rounded) or the belly (-sp)
  const ZAX = new T.Vector3(0, 0, 1);
  let bent = 0;
  function bend(sp) {
    if (Math.abs(sp - bent) < .05) return;
    bent = sp;
    const g = body.torso.geometry, pos = g.attributes.position, base = g.userData.base, L = LEN.torso;
    for (let i = 0; i < pos.count; i++) {
      const y = base[i * 3 + 1], f = Math.sin(Math.PI * Math.min(1, Math.max(0, y / L)));
      pos.setX(i, base[i * 3] - sp * f);
    }
    pos.needsUpdate = true; g.computeVertexNormals();
  }
  let floorOn = false;
  function pose(s, p, flat) {
    const zs = flat ? .35 : 1;  // exercises drawn from the front: keep left/right close in depth
    const hip = W(s.hip), sh = W(s.sh), head = W(s.head);
    // torso along hip -> shoulder
    seg(body.torso, hip, sh);
    if (flat) body.torso.quaternion.multiply(FACE_OUT);
    seg(body.neck, sh.clone().lerp(head, .12), head);
    const hd = tmpA.subVectors(head, sh).normalize();
    body.head.position.copy(head).addScaledVector(hd, 2); body.head.quaternion.setFromUnitVectors(UP, hd);
    if (flat) body.head.quaternion.multiply(FACE_OUT);
    // the face looks along the body's front: +x of the head's local frame
    const fwd = new T.Vector3(1, 0, 0).applyQuaternion(body.head.quaternion);
    body.nose.position.copy(body.head.position).addScaledVector(fwd, 9.2).addScaledVector(hd, 0.5);
    body.hair.position.copy(body.head.position).addScaledVector(fwd, -1.8).addScaledVector(hd, .6);
    // the cap leans back so the face stays clear
    body.hair.quaternion.copy(body.head.quaternion).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), .45));
    bend(p.sp || 0);
    if (gear.pack[0].visible) { gear.pack[0].position.copy(hip); gear.pack[0].quaternion.copy(body.torso.quaternion); }
    const parts = [[body.limbs[0], s.shN || s.sh, s.armN], [body.limbs[1], s.shF || s.sh, s.armF], [body.limbs[2], s.hipN || s.hip, s.legN, s.toeN], [body.limbs[3], s.hipF || s.hip, s.legF, s.toeF]];
    for (const [l, root, ik, toe] of parts) {
      const z = l.z * zs, r = W(root, z), j = W(ik[0], z + (ik.ez || 0)), e = W(ik[1], z + (ik.hz || 0));
      if (l.kind === 'arm') {
        l.delt.position.copy(r);
        // the hand continues the forearm, turned at the wrist by hw degrees (+ = back of the hand up)
        const hd = tmpH.subVectors(e, j).normalize();
        if (ik.hw) hd.applyAxisAngle(ZAX, ik.hw * Math.PI / 180 * (hd.x < 0 ? -1 : 1));
        // a hand on the floor lies flat, fingers toward the head, instead of continuing the forearm into the floor
        if (floorOn && e.y < 100 - FLOOR_Y + 5 && hd.y < 0) hd.set(sh.x - hip.x < -4 ? -1 : 1, 0, 0);
        seg(l.up, r, j); l.elbow.position.copy(j); seg(l.lo, j, e); seg(l.end, e, tmpA.copy(e).add(hd));
        // a bag hangs from the hand, a little out from the leg
        const bg = gear.bags[l === body.limbs[0] ? 0 : 1];
        if (bg.visible) bg.position.set(e.x + hd.x * 3, e.y + hd.y * 3, e.z + Math.sign(l.z) * 4);
      } else {
        seg(l.up, r, j); l.knee.position.copy(j); seg(l.lo, j, e);
        const t = W(toe, z);
        let fd = new T.Vector3().subVectors(t, e).normalize();
        let down = new T.Vector3(fd.y, -fd.x, 0);  // perpendicular toward the sole
        if (down.y > 0) down.negate();
        // seen from the front the toes point out of the picture, the sole faces along the shin
        if (flat) { fd = new T.Vector3(0, 0, 1); down = new T.Vector3().subVectors(e, j).normalize(); }
        const st = e.clone().addScaledVector(fd, -5).addScaledVector(down, 1.2);
        seg(l.end, st, st.clone().add(fd)); seg(l.sole, st.clone().addScaledVector(down, 2.4), st.clone().addScaledVector(down, 2.4).add(fd));
      }
    }
  }

  // the camera looks a little from the front and above, so the body has depth but the side view still reads
  function frame(w, h, c, half) {
    cam.aspect = w / h;
    c = c || [0, -4]; half = half || 100;
    const D = half / Math.tan(T.MathUtils.degToRad(cam.fov / 2)) * 1.04;
    const yaw = T.MathUtils.degToRad(24), pitch = T.MathUtils.degToRad(9);
    cam.position.set(c[0] + Math.sin(yaw) * Math.cos(pitch) * D, c[1] + Math.sin(pitch) * D, Math.cos(yaw) * Math.cos(pitch) * D);
    cam.lookAt(c[0], c[1], 0);
    cam.updateProjectionMatrix();
  }

  function create(container, anim, flat) {
    if (R === null) build();
    if (!R) return null;
    const cv = document.createElement('canvas'); cv.className = 'demo-svg demo-3d';
    container.insertBefore(cv, container.firstChild);
    const cw = container.clientWidth || 300, thumb = container.classList.contains('lib-thumb');
    const w = cw, h = Math.round(Math.min(cw, thumb ? cw : window.innerHeight * .38));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.aspectRatio = `${w} / ${h}`;
    const ctx = cv.getContext('2d');
    const want = new Set(anim.props || []), carry = new Set(anim.gear || []);
    return {
      canvas: cv,
      draw(s, p) {
        for (const k in props) props[k].forEach(o => { o.visible = want.has(k); });
        floorOn = want.has('floor');
        for (const k in gear) gear[k].forEach(o => { o.visible = carry.has(k); });
        pose(s, p, flat);
        R.setPixelRatio(dpr); R.setSize(w, h, false);
        if (thumb) {  // a small tile: frame the body itself, not the whole stage
          const q = [s.hip, s.sh, s.head, s.armN[1], s.armF[1], s.legN[0], s.legN[1], s.legF[1], s.toeN, s.toeF];
          const xs = q.map(v => v[0]), ys = q.map(v => v[1]);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - 10, y1 = Math.max(...ys) + 4;
          frame(w, h, [(x0 + x1) / 2 - 100, 100 - (y0 + y1) / 2], Math.max(x1 - x0, y1 - y0) / 2 + 12);
        } else frame(w, h);
        R.render(scene, cam);
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(R.domElement, 0, 0, cv.width, cv.height);
      }
    };
  }
  return { create };
})();
