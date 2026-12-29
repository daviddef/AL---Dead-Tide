// Dead Tide: a third-person survival game. Sections: helpers, models, world, sky and water,
// sound, player, monsters, building, HUD and menus, input, saving, main loop.
const $ = id => document.getElementById(id);
const THREE = window.THREE;                       // three.js 0.180, stored inside index.html by engine.py so nothing else has to download
await new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 400); });   // let the loading screen appear first

/* ---------- helpers ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let noiseSeed = 1;
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(noiseSeed, 974711); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}

/* ---------- renderer ---------- */
const canvas = $('view');
const isTouch = matchMedia('(pointer:coarse)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' }); }
catch (e) { $('loadT').textContent = 'This browser has 3D graphics (WebGL) turned off, so the game cannot start.'; throw e; }
let ratio = Math.min(devicePixelRatio || 1, isTouch ? 1.6 : 2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 30, 170);
const camera = new THREE.PerspectiveCamera(60, 1, .1, 900);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- models ---------- */
/* Every texture is painted here at start-up, so the game needs no image files. */
const TX = 512;
function wrapNoise(x, y, px, py) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => { let n = Math.imul(((p % px) + px) % px, 374761393) + Math.imul(((q % py) + py) % py, 668265263) + px * 977; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }; return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); }
function fbm(u, v, px, py, oct) { let s = 0, a = .5, t = 0; for (let i = 0; i < oct; i++) { s += wrapNoise(u * px, v * py, px, py) * a; t += a; a *= .55; px *= 2; py *= 2; } return s / t; }
function paint(draw) {                         // strokes that wrap round the edges, read back as one brightness channel
  const c = document.createElement('canvas'); c.width = c.height = TX; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#555'; g.fillRect(0, 0, TX, TX);
  draw(f => { for (const x of [-TX, 0, TX]) for (const y of [-TX, 0, TX]) { g.save(); g.translate(x, y); f(g); g.restore(); } }); return g.getImageData(0, 0, TX, TX).data;
}
function dataTex(d, n = TX, srgb) { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
const [detailTex, groundTex] = (() => {
  const R = rng(9), D = new Uint8Array(TX * TX * 4), N = new Uint8Array(TX * TX * 4), in1 = (x, y) => x >= -40 && y >= -40 && x < TX + 40 && y < TX + 40;
  const grass = paint(put => { for (let i = 0; i < 2600; i++) { const x = R() * TX, y = R() * TX, a = R() * 6.28, l = 12 + R() * 26, v = 40 + i / 2600 * 130 + R() * 60 | 0; put(g => { const m = g.getTransform(); if (!in1(x + m.e, y + m.f)) return; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + R() * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .5, x + Math.cos(a + .5) * l, y + Math.sin(a + .5) * l); g.stroke(); }); } });
  const litter = paint(put => { for (let i = 0; i < 1500; i++) { const x = R() * TX, y = R() * TX, a = R() * 6.28, l = 5 + R() * 12, v = 35 + R() * 170 | 0; put(g => { const m = g.getTransform(); if (!in1(x + m.e, y + m.f)) return; g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(1.5, 2, l, l * .38, 0, 0, 7); g.fill(); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(0, 0, l, l * .36, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-l, -.5, l * 2, 1); }); } });
  for (let j = 0, n = 0; j < TX; j++) for (let i = 0; i < TX; i++, n += 4) {
    const u = i / TX, v = j / TX, fine = R(), b = v => clamp(v, 0, 1) * 255;
    const w1 = fbm(u, v, 5, 2, 3), wood = .35 + .3 * Math.sin((u * 7 + w1 * 2.2) * 6.283) * .6 + (fbm(u, v, 90, 4, 2) - .5) * .9 + .18, bk = Math.abs(fbm(u, v, 9, 3, 4) * 2 - 1), bark = Math.pow(clamp(bk * 3.4, 0, 1), .7) * .75 + fbm(u, v, 40, 14, 2) * .3;
    const r1 = fbm(u, v, 5, 5, 6), r2 = Math.abs(fbm(u + .3, v, 4, 4, 5) * 2 - 1), rock = r1 * 1.15 - .1 - Math.pow(1 - clamp(r2 * 5, 0, 1), 2) * .17 + (fine - .5) * .07;
    const cloth = .5 + Math.sin(u * 402) * .13 + Math.sin(v * 402) * .13 + (fbm(u, v, 12, 12, 4) - .5) * .9, sand = .5 + (fbm(u, v, 8, 8, 5) - .5) * .8 + Math.sin((v * 9 + fbm(u, v, 3, 3, 2) * 2) * 6.283) * .09 + (fine - .5) * .16;
    D[n] = b(wood); D[n + 1] = b(bark); D[n + 2] = b(cloth); D[n + 3] = b(rock); N[n] = b(sand); N[n + 1] = grass[n]; N[n + 2] = litter[n]; N[n + 3] = b(rock);
  }
  return [dataTex(D), dataTex(N)];
})();
const BUMP = `vec3 bx=dFdx(-vViewPosition),by=dFdy(-vViewPosition),r1=cross(by,normal),r2=cross(normal,bx);float dt=dot(bx,r1);vec2 dh=vec2(dFdx(hgt),dFdy(hgt))*bmp;normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));`;
// Solid things: "tx" carries a surface position in texture units and the kind of surface.
const WOOD = 1, STONE = 2, BARK = 3, METAL = 4, CLOTH = 5, FLESH = 6, SHELL = 7;
function surface(o = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = s => {
    s.uniforms.uD = { value: detailTex };
    s.vertexShader = 'attribute vec3 tx;varying vec3 vTx,vOp,vOn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTx=tx;vOp=position;vOn=normal;');
    s.fragmentShader = 'uniform sampler2D uD;varying vec3 vTx,vOp,vOn;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float kind=floor(vTx.z+.5),far=clamp(1.3-length(vViewPosition)*.022,0.,1.),hgt=.5,kk=0.,bmp=0.;vec4 pl=texture2D(uD,vTx.xy);vec3 bw=pow(abs(normalize(vOn)),vec3(4.));bw/=bw.x+bw.y+bw.z;
      float rk=texture2D(uD,vOp.zy*.37).a*bw.x+texture2D(uD,vOp.xz*.37).a*bw.y+texture2D(uD,vOp.xy*.37).a*bw.z;
      if(kind==1.){hgt=pl.r;kk=1.1;bmp=.012;}else if(kind==2.){hgt=rk;kk=1.5;bmp=.07;}else if(kind==3.){hgt=pl.g;kk=1.25;bmp=.05;}else if(kind==4.){hgt=rk;kk=.8;bmp=.008;}else if(kind==5.){hgt=pl.b;kk=.55;bmp=.006;}
      else if(kind>=9.){vec2 k=kind==9.?vec2(1.,4.2):vec2(4.,4.);float f1=texture2D(uD,vOp.zy*k).a*bw.x+texture2D(uD,vOp.zx*k).a*bw.y+texture2D(uD,vOp.xy*k.yx).a*bw.z,f2=texture2D(uD,vOp.zy*k*2.3+.4).a*bw.x+texture2D(uD,vOp.zx*k*2.3+.4).a*bw.y+texture2D(uD,vOp.xy*k.yx*2.3+.4).a*bw.z;hgt=f1*.6+f2*.4;kk=kind==9.?.75:1.05;bmp=kind==9.?.008:.03;}
      else if(kind>=6.){vec3 q=vOp*(kind==6.?1.7:1.1);float f1=texture2D(uD,q.zy).a*bw.x+texture2D(uD,q.xz).a*bw.y+texture2D(uD,q.xy).a*bw.z,f2=texture2D(uD,q.zy*.6+.31).g*bw.x+texture2D(uD,q.xz*.6+.31).g*bw.y+texture2D(uD,q.xy*.6+.31).g*bw.z;
        if(kind==6.){hgt=f1*.55+f2*.45;kk=.85;bmp=.028;diffuseColor.rgb*=mix(vec3(1.),vec3(.95,.5,.44),smoothstep(.52,.74,f1)*.75);diffuseColor.rgb*=mix(vec3(.5,.42,.5),vec3(1.),smoothstep(.05,.3,f2));}
        else if(kind==8.){hgt=f1*.5+f2*.5;kk=.32;bmp=.007;}
        else{hgt=f1*.4+f2*.6;kk=1.25;bmp=.05;diffuseColor.rgb*=mix(vec3(1.25,.92,.75),vec3(.8,.9,1.),f1);}
        float wet=pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),3.);diffuseColor.rgb+=wet*vec3(.13,.15,.15);}
      diffuseColor.rgb*=1.+(hgt-.52)*kk;bmp*=far;`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(bmp>0.){' + BUMP + '}');
  }; return m;
}
const vc = surface(), vc2 = surface({ side: THREE.DoubleSide });
/* Leaves, fronds and grass are flat cards with a painted, cut-out picture. */
const AT = 1024, leafTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = AT; const g = c.getContext('2d', { willReadFrequently: true }), R = rng(21), H2 = AT / 2;
  const cell = (x, y, f) => { g.save(); g.beginPath(); g.rect(x * H2 + 3, y * H2 + 3, H2 - 6, H2 - 6); g.clip(); g.translate(x * H2, y * H2); f(); g.restore(); };
  const leaf = (x, y, a, l, w, v) => { g.save(); g.translate(x, y); g.rotate(a); const p = new Path2D(`M0 0C${l * .25} ${-w} ${l * .7} ${-w * .8} ${l} 0C${l * .7} ${w * .8} ${l * .25} ${w} 0 0`); const q = g.createLinearGradient(0, -w, 0, w); q.addColorStop(0, `rgb(${v * 1.08},${v * 1.1},${v * .9})`); q.addColorStop(.5, `rgb(${v * .8},${v * .84},${v * .66})`); q.addColorStop(.52, `rgb(${v},${v},${v * .82})`); q.addColorStop(1, `rgb(${v * .86},${v * .92},${v * .7})`); g.fillStyle = q; g.fill(p); g.strokeStyle = `rgba(255,255,210,.35)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * .95, 0); g.stroke(); g.restore(); };
  const spray = (n, l0, l1, wd) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * H2 * .36 * (1.1 - i / n * .5), l = l0 + R() * l1; leaf(H2 / 2 + Math.cos(a) * d, H2 / 2 + Math.sin(a) * d, a + (R() - .5) * 1.6, l, l * wd, 105 + i / n * 105 + R() * 35); } };
  cell(0, 0, () => spray(120, 46, 40, .25)); cell(1, 1, () => spray(75, 60, 50, .2));
  cell(1, 0, () => { for (let i = 0; i < 74; i++) { const t = i / 74, x = 8 + t * (H2 - 60), l = (H2 * .47) * Math.pow(Math.sin(Math.PI * (.16 + t * .8)), .6); for (const s of [-1, 1]) leaf(x, H2 / 2, s * (1.02 - t * .55) + (R() - .5) * .1, l, 6.5, 135 + R() * 85); } g.strokeStyle = '#d8d0a0'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, H2 / 2); g.lineTo(H2 - 30, H2 / 2); g.stroke(); });
  cell(0, 1, () => { for (let i = 0; i < 46; i++) { const x = 40 + R() * (H2 - 80), h = H2 * (.45 + R() * .5), b = (R() - .5) * 150, w = 5 + R() * 6, v = 110 + i * 2.4 + R() * 25, q = g.createLinearGradient(0, H2, 0, H2 - h); q.addColorStop(0, `rgb(${v * .55},${v * .55},${v * .45})`); q.addColorStop(1, `rgb(${v * 1.1},${v * 1.08},${v * .85})`); g.fillStyle = q; g.beginPath(); g.moveTo(x - w, H2); g.quadraticCurveTo(x - w * .4, H2 - h * .6, x + b, H2 - h); g.quadraticCurveTo(x + w, H2 - h * .5, x + w, H2); g.fill(); } });
  const d = g.getImageData(0, 0, AT, AT).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 90) { d[i] = 120; d[i + 1] = 124; d[i + 2] = 96; }
  return dataTex(new Uint8Array(d.buffer), AT, true);
})();
const wind = { value: 0 };
function foliage(sway) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: leafTex, alphaTest: .42 });
  m.onBeforeCompile = s => {
    s.uniforms.uT = wind; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec4 ip=instanceMatrix*vec4(0.,0.,0.,1.);float sw=${sway ? "sin(uT*1.7+ip.x*.4+ip.z*.3)*.13*position.y" : "(sin(uT*1.1+ip.x*.3+position.x*.9)+sin(uT*2.3+position.z*1.7+position.y)*.4)*.007*position.y"};transformed.x+=sw;transformed.z+=sw*.6;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 lq=fwidth(vMapUv)*${AT}.;float lod=max(0.,log2(max(lq.x,lq.y)));vec4 tl=texture2D(map,vMapUv);tl.a*=1.+lod*.28;if(length(vViewPosition)<1.3)discard;diffuseColor*=tl;diffuseColor.rgb*=1.45;`).replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/float faceDirection[^;]*;/, 'float faceDirection=1.;'));
  }; m.customProgramCacheKey = () => 'leaf' + (sway ? 1 : 0); return m;
}
const leafMat = foliage(false), swayMat = foliage(true);
const CELLS = { leaf: [0, 0], frond: [.5, 0], grass: [0, .5], bush: [.5, .5] };
const G = {
  box: (x = 1, y = 1, z = 1) => new THREE.BoxGeometry(x, y, z),
  ball: (r = 1, w = 10, h = 8, top = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, top),
  ico: (r = 1, d = 0) => new THREE.IcosahedronGeometry(r, d),
  cyl: (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n),
  cone: (r, h, n = 6) => new THREE.ConeGeometry(r, h, n),
  cap: (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8)
};
// Joins coloured parts [geometry, colour, [x,y,z], [rx,ry,rz], [sx,sy,sz], soft] into one geometry.
function smoothNormals(b) {                    // one shared normal wherever corners meet
  const p = b.attributes.position, n = b.attributes.normal, m = new Map(), k = i => Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500);
  for (let i = 0; i < p.count; i++) { const q = k(i), v = m.get(q) || m.set(q, [0, 0, 0]).get(q); v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); }
  for (let i = 0; i < p.count; i++) { const v = m.get(k(i)), l = Math.hypot(...v) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
}
const hslOf = new Map();
function guess(col) { let g = hslOf.get(col); if (g === undefined) { const h = new THREE.Color(col).getHSL({}, THREE.SRGBColorSpace); g = h.s < .13 ? STONE : h.h > .04 && h.h < .13 && h.s < .62 && h.l < .72 ? WOOD : CLOTH; hslOf.set(col, g); } return g; }
const append = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); };   // never to.push(...from): an iPhone runs out of stack on a big model
function mk(parts) {
  const P = [], N = [], C = [], T = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), size = V();
  parts.forEach((part1, idx) => {                // read by index: one iPhone-style run failed in the list unpacking here
    const g = part1[0], col = part1[1], p = part1[2] || [0, 0, 0], r = part1[3] || [0, 0, 0], s = part1[4] || [1, 1, 1], soft = part1[5]; let kind = part1[6];
    const b = g.index ? g.toNonIndexed() : g.clone(), src = b.attributes.position; kind ??= soft === true ? 0 : guess(col);
    b.computeBoundingBox(); b.boundingBox.getSize(size); const d = [size.x * s[0], size.y * s[1], size.z * s[2]], L = d[0] >= d[1] && d[0] >= d[2] ? 0 : d[1] >= d[2] ? 1 : 2, [a1, a2] = [[1, 2], [0, 2], [0, 1]][L], su = kind === BARK ? .55 : kind === CLOTH ? 1.6 : 1.1, sv = kind === BARK ? .3 : kind === CLOTH ? 1.6 : .42;
    for (let i = 0; i < src.count; i++) { const w = [src.getX(i) * s[0], src.getY(i) * s[1], src.getZ(i) * s[2]]; T.push((w[a1] + w[a2]) * su + idx * .37, w[L] * sv + idx * .23, kind); }
    m.compose(V(...p), q.setFromEuler(e.set(...r)), V(...s)); b.applyMatrix4(m);
    if (soft !== true) { b.computeVertexNormals(); if (soft === 2 || g.userData.lumpy) smoothNormals(b); }
    c.set(col); append(P, b.attributes.position.array); append(N, b.attributes.normal.array);
    if (g.userData.cols) append(C, g.userData.cols); else for (let i = 0; i < b.attributes.position.count; i++) C.push(c.r, c.g, c.b);
  });
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setAttribute('tx', new THREE.Float32BufferAttribute(T, 3));
  return o;
}
function lumpy(g, amt, k = 1) {
  const p = g.attributes.position; g.userData.lumpy = true;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const s = 1 + (Math.abs(Math.sin(x * 12.9 * k + y * 78.2 + z * 37.7) * 43758.5) % 1 - .5) * amt;
    p.setXYZ(i, x * s, y * s, z * s);
  }
  return g;
}
function boulder(seed, cuts = 13, detail = 4) { // a round stone with flat faces broken off it
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, R = rng(seed * 91 + 7), pl = Array.from({ length: cuts }, () => { const n = V(R() - .5, R() - .5, R() - .5).normalize(); return [n, .62 + R() * .26]; }), v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of pl) { const q = v.dot(n) - d; if (q > 0) v.addScaledVector(n, -q * .93); } p.setXYZ(i, v.x, v.y, v.z); }
  g.userData.lumpy = true; return g;
}
// Cards: [centre, half width vector, half height vector, normal, colour, cell, whole cell?]
function cards(list) {
  const P = [], N = [], C = [], T = [], c = new THREE.Color();
  for (const [o, a, b, n, col, k, shade = 1] of list) { const [u, v] = CELLS[k], q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; c.set(col).multiplyScalar(shade); for (const [i, j] of q) { P.push(o[0] + a[0] * i + b[0] * j, o[1] + a[1] * i + b[1] * j, o[2] + a[2] * i + b[2] * j); N.push(...n); C.push(c.r, c.g, c.b); T.push(u + .006 + (i + 1) / 2 * .488, v + .006 + (1 - j) / 2 * .488); } }
  return leafGeo(P, N, C, T);
}
function leafGeo(P, N, C, T) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return g; }
function canopy(blobs, n, size, kind, seed) {  // blobs: [x, y, z, rx, ry, rz, colour]; darker inside and underneath
  const R = rng(seed), list = [], lo = Math.min(...blobs.map(b => b[1] - b[4])), hi = Math.max(...blobs.map(b => b[1] + b[4]));
  for (const [x, y, z, rx, ry, rz, col] of blobs) for (let i = 0; i < n; i++) {
    const t = 1 - (i + .5) / n * 1.8, a = i * 2.4 + R(), q = Math.sqrt(Math.max(0, 1 - t * t)), d = [Math.cos(a) * q, t, Math.sin(a) * q], k = .62 + R() * .4, o = [x + d[0] * rx * k, y + d[1] * ry * k, z + d[2] * rz * k], s = size * (.75 + R() * .5);
    const A = V(R() - .5, (R() - .5) * .7, R() - .5).normalize(), B = V(R() - .5, R() - .5, R() - .5).cross(A).normalize(), m = V(d[0], d[1] * .8 + .45, d[2]).normalize();
    list.push([o, [A.x * s, A.y * s, A.z * s], [B.x * s, B.y * s, B.z * s], [m.x, m.y, m.z], col, kind, (.72 + .5 * (o[1] - lo) / (hi - lo)) * (.82 + k * .24)]);
  }
  return cards(list);
}
const mesh = (g, m = vc, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = shadow; return o; };

function fronds(list, segs) {                  // arching leaves: [x, y, z, turn, length, lift, droop, half width, colour]
  const P = [], N = [], C = [], T = [], c = new THREE.Color(), [u0, v0] = CELLS.frond;
  for (const [x0, y0, z0, turn2, len, lift, droop, wd, col] of list) {
    const ca = Math.cos(turn2), sa = Math.sin(turn2); let x = 0, y = 0, a = lift; const pts = [];
    for (let i = 0; i <= segs; i++) { pts.push([x, y, a]); x += Math.cos(a) * len / segs; y += Math.sin(a) * len / segs; a -= droop * 5 / segs; }
    const at = (i, s) => { const [px, py, pa] = pts[i], w = wd * s, dip = Math.abs(s) * wd * .42; return [[x0 + (px - Math.sin(pa) * -dip * .2) * ca - w * sa, y0 + py - dip, z0 + px * sa + w * ca], [ca * -Math.sin(pa) * .5 - sa * s * .45, .9, sa * -Math.sin(pa) * .5 + ca * s * .45], [u0 + .008 + i / segs * .484, v0 + .25 + s * .242], .62 + .5 * i / segs]; };
    for (let i = 0; i < segs; i++) for (const s of [-1, 1]) for (const [j, k] of [[i, 0], [i + 1, 0], [i + 1, s], [i, 0], [i + 1, s], [i, s]]) { const [p, n, t, sh] = at(j, k); P.push(...p); N.push(...n); T.push(...t); c.set(col).multiplyScalar(sh); C.push(c.r, c.g, c.b); }
  }
  return leafGeo(P, N, C, T);
}
const GREEN = ['#6f8f45', '#7d9a4a', '#5f8040', '#8a9a4c'];
function palmParts(h, bend, lo) {
  const parts = [], n = lo ? 3 : 9; let x = 0, y = 0;
  for (let i = 0; i < n; i++) { const a = bend * (i / n) * 1.5, l = h / n, w = lerp(.21, .125, i / n); parts.push([G.cyl(w * .94, w * 1.06, l * 1.05, lo ? 4 : 9), i % 2 ? '#8d7a62' : '#7e6c56', [x + Math.sin(a) * l / 2, y + Math.cos(a) * l / 2, 0], [0, 0, -a], undefined, true, BARK]); x += Math.sin(a) * l; y += Math.cos(a) * l; }
  if (!lo) { parts.push([G.cyl(.34, .2, .5, 9), '#6d5c46', [0, .12, 0], [3.14, 0, 0], undefined, true, BARK]); for (let i = 0; i < 5; i++) parts.push([G.ball(.15, 8, 6), i % 2 ? '#6b4a2a' : '#7d7a3a', [x + Math.cos(i * 1.3) * .24, y - .2, Math.sin(i * 1.3) * .24], undefined, [1, 1.15, 1], true, BARK]); }
  const k = lo ? 7 : 15, list = Array.from({ length: k }, (_, i) => { const old = i / k; return [x, y - .05, 0, i * 2.4, 2.9 + (i % 4) * .22, lerp(1.05, -.15, old), .28 + (i % 3) * .05, .62, i > k - 3 && !lo ? '#a08a4a' : GREEN[i % 4]]; });
  return [mk(parts), fronds(list, lo ? 2 : 6)];
}
const trunk = (h, r0, r1, n, roots) => [[G.cyl(r1, r0, h, n), '#6f6050', [0, h / 2 - .1, 0], [.03, 0, -.02], undefined, true, BARK], ...(roots ? [0, 1.3, 2.6, 3.9, 5.1].map(a => [G.cone(r0 * .55, h * .24, 5), '#6a5b4b', [Math.cos(a) * r0 * .85, h * .08, Math.sin(a) * r0 * .85], [Math.sin(a) * -.32, 0, Math.cos(a) * .32], undefined, true, BARK]) : [])];
const branch = (x, y, z, l, a, b, r = .08) => [G.cyl(r * .5, r, l, 5), '#6a5b4b', [x, y, z], [b, 0, a], undefined, true, BARK];
const L1 = ['#5d7a38', '#6d8a40', '#4f6c34'], L2 = ['#47653a', '#577543', '#3c5833'];
const treeBlobs = c => [[0, 4.4, 0, 1.75, 1.3, 1.7, c[0]], [1.35, 3.8, .4, 1.2, .85, 1.2, c[1]], [-1.2, 4, -.7, 1.2, .9, 1.2, c[2]], [-.2, 5.35, .4, 1.05, .8, 1.05, c[1]], [.3, 3.8, -1.3, 1, .75, 1, c[0]]];
const tallBlobs = c => [[0, 7, 0, 2.2, 1.1, 2.1, c[0]], [1.5, 6.3, .6, 1.3, .75, 1.3, c[1]], [-1.5, 6.5, -.5, 1.3, .8, 1.3, c[2]], [-.2, 7.9, .4, 1.3, .8, 1.3, c[1]], [.2, 6.4, -1.5, 1.2, .7, 1.2, c[2]]];
const big = (b, k) => b.slice(0, 4).map(([x, y, z, a, c, d, col]) => [x, y, z, a * k, c * k, d * k, col]);
const grassCards = (n, w, h, col, spread) => cards(Array.from({ length: n }, (_, i) => { const a = i * 3.14 / n + .3, ca = Math.cos(a), sa = Math.sin(a); return [[Math.cos(i * 2.4) * spread, h * .96, Math.sin(i * 2.4) * spread], [ca * w, 0, sa * w], [sa * h * .12, h, -ca * h * .12], [0, 1, 0], col[i % col.length], 'grass']; }));
const [palmT1, palmC1] = palmParts(6, .28), [palmT2, palmC2] = palmParts(7.2, .5), [palmLT1, palmLC1] = palmParts(6, .28, 1), [palmLT2, palmLC2] = palmParts(7.2, .5, 1);
const stoneGeo = (s, c, lo) => mk(lo ? [[boulder(s, 11, 1), c, [0, .35, 0], [0, s, 0], [1.05, .85, .95]]] : [[boulder(s), c, [0, .35, 0], [0, s, 0], [1.1, .9, 1]], [boulder(s + 4, 10, 2), c, [.85, .1, .45], [0, s, 0], [.5, .42, .5]], [boulder(s + 7, 9, 1), c, [-.7, .04, .7], [0, s, 0], [.28, .22, .3]]]);
const geo = {
  palmT1, palmC1, palmT2, palmC2, palmLT1, palmLC1, palmLT2, palmLC2,
  treeT: mk([...trunk(4.2, .3, .15, 9, 1), branch(.55, 3.2, .1, 1.7, -.85, .1), branch(-.5, 3.3, -.3, 1.6, .8, -.3), branch(.1, 3.2, -.55, 1.5, 0, -.8)]), treeC: canopy(treeBlobs(L1), 27, .62, 'leaf', 3), treeLT: mk(trunk(4.2, .28, .16, 4)), treeLC: canopy(big(treeBlobs(L1), .95), 8, 1.15, 'leaf', 5),
  tallT: mk([...trunk(6.8, .42, .19, 9, 1), branch(.7, 5.5, .2, 2.2, -.9, .1, .1), branch(-.7, 5.7, -.2, 2.1, .9, -.1, .1), branch(.1, 5.6, -.7, 2, 0, -.9, .1)]), tallC: canopy(tallBlobs(L2), 28, .72, 'leaf', 9), tallLT: mk(trunk(6.8, .38, .2, 4)), tallLC: canopy(big(tallBlobs(L2), .95), 8, 1.35, 'leaf', 11),
  rock: stoneGeo(1, '#8d8880'), basalt: stoneGeo(2, '#66636a'), rockLo: stoneGeo(1, '#8d8880', 1), basaltLo: stoneGeo(2, '#66636a', 1),
  bush: canopy([[0, .5, 0, .62, .5, .62, '#5d7f3c'], [.45, .35, .15, .42, .34, .42, '#6b8c42'], [-.4, .33, -.2, .42, .33, .42, '#4f7036']], 14, .34, 'bush', 13),
  fruit: mk([[.3, .75, .42], [-.3, .72, .36], [.62, .5, .42], [-.6, .45, .2], [0, .95, .1], [.1, .6, .6], [.2, .7, -.5], [-.35, .7, -.4]].map((p, i) => [G.ball(.085, 9, 7), i % 3 ? '#d9772a' : '#c95b22', p, undefined, undefined, true])),
  fibre: grassCards(4, .62, .72, ['#b5a660', '#a39a55', '#c4b472'], .12),
  drift: mk([[G.cyl(.11, .16, 1.9, 9), '#a3978a', [0, .14, 0], [0, 0, 1.52], undefined, true, BARK], [G.cyl(.06, .1, 1.2, 7), '#93877a', [.2, .2, .28], [0, .7, 1.45], undefined, true, BARK], [G.cyl(.03, .07, .5, 6), '#a3978a', [-.4, .3, 0], [.4, 0, .5], undefined, true, BARK]]),
  weed: cards(Array.from({ length: 5 }, (_, i) => { const a = i * 1.3, h = .8 + (i % 3) * .4; return [[Math.cos(i * 2.4) * .3, h, Math.sin(i * 2.4) * .3], [Math.cos(a) * .32, 0, Math.sin(a) * .32], [0, h, 0], [0, 1, 0], ['#4d6b3a', '#5c6e34', '#6b6a30'][i % 3], 'grass']; })),
  coral: mk([[boulder(5, 8, 1), '#7d7a70', [0, .05, 0], undefined, [.6, .3, .55]], ...Array.from({ length: 11 }, (_, i) => [G.cyl(.035, .06, .55, 5), i % 2 ? '#c4685a' : '#d08a6a', [Math.cos(i * 2.4) * .22, .42, Math.sin(i * 2.4) * .22], [Math.sin(i * 2.4) * .6, 0, Math.cos(i * 2.4) * -.6], undefined, true, STONE]), ...[0, 1, 2].map(i => [G.ball(.17, 9, 6), '#b89a5a', [Math.cos(i * 2 + 1) * .5, .14, Math.sin(i * 2 + 1) * .45], undefined, [1, .8, 1], true, STONE])]),
  tuft: grassCards(3, .4, .27, ['#76894a', '#68803f', '#8a9654'], .05),
  fern: fronds(Array.from({ length: 9 }, (_, i) => [0, .05, 0, i * 2.4, .95 + (i % 3) * .15, .95 - (i % 3) * .2, .36, .2, ['#5c8040', '#6b8f48', '#4d7037'][i % 3]]), 4)
};
const LEAFY = { palmC1: 1, palmC2: 1, palmLC1: 1, palmLC2: 1, treeC: 1, treeLC: 1, tallC: 1, tallLC: 1, bush: 1, fibre: 2, tuft: 2, fern: 2, weed: 2 }, matFor = n => LEAFY[n] === 1 ? leafMat : LEAFY[n] ? swayMat : vc;

// People. The same rig is used for the castaway and for zombies.
const LOOKS = {
  build: { label: 'Build', opts: ['Slim', 'Medium', 'Broad'] },
  skin: { label: 'Skin', sw: ['#fbd9bd', '#f0bf95', '#d79a6a', '#b0764a', '#80502f', '#543221'] },
  hair: { label: 'Hair', opts: ['Short', 'Long', 'Bun', 'Curls', 'Mohawk', 'Bald'] },
  hairC: { label: 'Hair colour', sw: ['#1d1817', '#4c2f1f', '#8a5228', '#d8a648', '#b8421f', '#c9c5bf', '#e2558f', '#2fa3a8'] },
  beard: { label: 'Beard', opts: ['None', 'Moustache', 'Full'] },
  hat: { label: 'Headwear', opts: ['None', 'Straw hat', 'Bandana', 'Cap'] },
  shirt: { label: 'Top', sw: ['#a8402f', '#c08a34', '#d9d2c2', '#3f6f8a', '#4a6b4e', '#5e4a70', '#33373c', '#b87a8c'] },
  legs: { label: 'Trousers', sw: ['#3d4f68', '#75624a', '#2e3136', '#a89a7c', '#565f3e', '#6a3a3a'] }
};
const randomLook = () => { const l = {}; for (const k in LOOKS) l[k] = Math.floor(rand((LOOKS[k].opts || LOOKS[k].sw).length)); return l; };
const basicMats = {}; const glow = c => basicMats[c] ||= new THREE.MeshBasicMaterial({ color: c, fog: false });
function rigFrom(o) {                          // o: geometry per limb plus pivots
  const g = new THREE.Group(), r = { g };
  for (const [name, [ge, p, m, up]] of Object.entries(o)) { const l = r[name] = new THREE.Group(); l.position.set(...p); const x = mesh(ge, m); if (m) x.castShadow = false; l.add(x); (up ? r[up] : g).add(l); }
  return r;
}
function packGeo(big, w, thick) {               // worn on the back, with the straps over the shoulders and a toolbelt round the waist
  const c = '#6e6242', c2 = '#5a5036', lea = '#4a3222', buckle = '#b9a466', k = big > 1 ? 1.16 : 1, z = thick ? .02 : 0, W = .15 * k, B = (x, y, d, col, p, r, kind = CLOTH) => [G.box(x, y, d), col, p, r, undefined, undefined, kind], soft = (p, q, col, kind = CLOTH) => blob(p, q, col, kind, 16, 12);
  const o = [soft([0, .33 * k, .2 + z], [W * 1.05, .2 * k, .098 * k], c), soft([0, .2 * k, .205 + z], [W * 1.02, .12, .1 * k], c), B(W * 1.72, .3 * k, .13 * k, c, [0, .3 * k, .2 + z]), soft([0, .49 * k, .2 + z], [W * 1.02, .055, .105 * k], c2), B(W * 1.7, .13, .012, c2, [0, .43 * k, .283 * k + z], [.12, 0, 0]), soft([0, .23, .295 * k + z], [W * .66, .085, .045], c2),
    ...[-1, 1].flatMap(s => [soft([s * W * 1.02, .24, .2 + z], [.045, .09, .065], c2), B(.02, .3 * k, .01, lea, [s * W * .5, .33 * k, .296 * k + z], [.05, 0, 0]), B(.028, .022, .014, buckle, [s * W * .5, .3, .304 * k + z], undefined, METAL)]),
    [G.cyl(.062, .062, W * 2.5, 16), '#7d4a35', [0, .565 * k, .2 + z], [0, 0, 1.57], undefined, true, CLOTH], ...[-1, 1].flatMap(s => [[G.cyl(.036, .036, W * 2.53, 12), '#94614a', [0, .565 * k, .2 + z], [0, 0, 1.57], undefined, true, CLOTH], [G.cyl(.066, .066, .022, 16), lea, [s * W * .75, .565 * k, .2 + z], [0, 0, 1.57], undefined, true, CLOTH]]),
    ...(big > 1 ? [[G.cyl(.05, .05, W * 2.2, 14), '#5f6b70', [0, .06, .2 + z], [0, 0, 1.57], undefined, true, CLOTH]] : []), ...[-1, 1].flatMap(s => chain([[s * .1 * w, .47, .12 + z], [s * .115 * w, .535, .02], [s * .118 * w, .5, -.075 - z], [s * .125 * w, .38, -.122 - z], [s * .145 * w, .24, -.085 - z], [s * .16 * w, .18, .03], [s * .13 * w, .17, .12 + z]], .0165, .0155, lea, CLOTH, 7)), B(.23 * w, .02, .012, lea, [0, .37, -.135 - z]), B(.035, .03, .016, buckle, [0, .37, -.14 - z], undefined, METAL)];
  const R = .15 + z * .6, at = (a, d = 0) => [Math.sin(a) * (R + d) * 1.09 * w, .085, -Math.cos(a) * (R + d) * .84];
  o.push([G.cyl(R, R, .052, 24), lea, [0, .085, 0], undefined, [1.09 * w, 1, .84], true, CLOTH], ...[-1, 1].map(s => [G.cyl(R + .002, R + .002, .006, 24), '#8a6a48', [0, .085 + s * .02, 0], undefined, [1.09 * w, 1, .84], true, CLOTH]), B(.062, .05, .02, buckle, at(0, .004), undefined, METAL), B(.036, .026, .024, lea, at(0, .004)));
  for (const [a, x, y] of [[.62, .07, .085], [-.62, .07, .085], [1.25, .06, .1], [-1.3, .06, .075]]) { const p = at(a, .024); o.push(B(x, y, .045, '#5b3e2a', [p[0], .062, p[2]], [0, -a, 0]), B(x * 1.06, y * .42, .052, '#6b4a32', [p[0], .062 + y * .32, p[2]], [0, -a, 0]), blob([Math.sin(a) * (R + .052) * 1.09 * w, .07, -Math.cos(a) * (R + .052) * .84], [.007, .007, .007], buckle, METAL, 6, 5)); }
  { const p = at(1.75, .025); o.push([G.cyl(.011, .012, .2, 7), '#8a5f37', [p[0], .02, p[2]], undefined, undefined, true, WOOD], [G.box(.035, .035, .1), '#6f767a', [p[0], .125, p[2]], [0, 0, 0], undefined, undefined, METAL]); }   // hammer in its loop
  { const p = at(-1.85, .03); o.push(...[0, 1, 2].map(i => [new THREE.TorusGeometry(.05 - i * .003, .0085, 6, 16), i % 2 ? '#b09a6a' : '#a08a5c', [p[0] - i * .012 + .012, .035, p[2]], [0, 1.57, 0], [1, 1.25, 1], true, CLOTH])); }   // coil of rope
  return mk(o);
}
function human(o) {
  const w = [.88, 1, 1.18][o.build], { skin, shirt, legs, hairC } = o, ink = '#1b1514', dark = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
  const S = (g, c, p, r, s, k = o.dead && c === skin ? FLESH : 0) => [g, c, p, r, s, true, k], HAIR = WOOD, lip = o.dead ? '#4a2f2c' : dark(skin, .62), shade = dark(skin, .82);
  const covered = o.hat === 1 || o.hat === 3, style = covered && (o.hair === 3 || o.hair === 4) ? 0 : o.hair;
  const head = o.dead ? [hide1([[[0, .215, .012], [.104, .118, .114], skin], [[-.045, .232, -.088], [.045, .232, -.088], .02, .02, skin], [[0, .16, -.06], [.062, .06, .05], skin], [[0, .19, -.105], [0, .165, -.122], .012, .016, skin], [[0, .045, -.07], [.042, .017, .032], skin], [[0, .0, .02], [0, .15, .03], .05, .05, skin], ...[-1, 1].flatMap(s => [[[s * .068, .172, -.062], [.026, .017, .03], skin], [[s * .083, .15, -.005], [s * .038, .05, -.07], .02, .02, skin], [[s * .041, .2, -.112], [.024, .019, .026], null], [[s * .078, .115, -.062], [.018, .03, .02], null], [[s * .007, .158, -.138], [.004, .006, .01], null], [[s * .02, -.02, -.03], [s * .034, .1, .02], .012, .014, skin]]), [[0, .1, -.105], [.03, .034, .035], null]], .0105, .022, .0012), blob([0, .1, -.065], [.036, .04, .02], '#120706', FLESH), ...[-1, 1].map(s => blob([s * .102, .185, .012], [.012, .032, .023], skin, FLESH, 8, 6))] : [S(G.ball(.115, 18, 14), skin, [0, .2, .005], undefined, [.93, 1.16, 1.07]), S(G.ball(.086, 14, 10), skin, [0, .125, -.028], undefined, [.95, .95, 1]), S(G.cyl(.052, .064, .16, 12), skin, [0, .02, .015]),
    S(G.cone(.021, .062, 8), skin, [0, .178, -.119], [.3, 0, 0], [1, 1, .9]), S(G.ball(.0195, 8, 6), skin, [0, .155, -.124], undefined, [1.15, .8, 1]), ...[-1, 1].map(s => S(G.ball(.026, 8, 6), skin, [s * .107, .185, .01], undefined, [.45, 1.25, .9]))];
  for (const s of [-1, 1]) {
    if (!o.dead) head.push(S(G.ball(.024, 10, 8), shade, [s * .041, .209, -.093], undefined, [1.15, .75, .7]));
    if (!o.dead) head.push(S(G.ball(.0165, 10, 8), '#f1ece6', [s * .041, .207, -.1025], undefined, [1.1, .72, .7]), S(G.ball(.0085, 8, 6), ['#4a2f1c', '#3f5a6b', '#4c5a34'][(o.hair + o.build) % 3], [s * .0405, .207, -.1105]), S(G.ball(.0048, 6, 5), ink, [s * .0402, .207, -.1165]), S(G.cap(.0055, .03), o.hair === 5 ? '#4a3527' : dark(hairC, .8), [s * .042, .235, -.1095], [0, s * .3, 1.57 - s * .12]));
  }
  if (!o.dead) head.push(S(G.cap(.0075, .034), lip, [0, .118, -.108], [0, 0, 1.57], [1, 1, .8]), S(G.cap(.0078, .024), dark(skin, o.dead ? .5 : .74), [0, .108, -.106], [0, 0, 1.57], [1, 1, .8]));
  if (o.dead) head.push(...[-3, -2, -1, 0, 1, 2, 3].flatMap(i => [bone([i * .0085, .131, -.112 + Math.abs(i) * .002], [i * .0085, .113 - (i % 2) * .003, -.114 + Math.abs(i) * .002], .0045, .002, '#b3a680', STONE, 5), bone([i * .008, .056, -.104 + Math.abs(i) * .002], [i * .008, .071, -.107 + Math.abs(i) * .002], .0042, .002, '#a39670', STONE, 5)]), blob([.05 - (o.rot % 2) * .1, .285, -.045], [.045, .032, .045], '#b9ad8e', STONE), ...kelp([[.09, .29, .03, .3, 1], [-.08, .3, .05, .34, 2], [-.1, .25, .0, .22, 3]]), ...barnacles([[.075 - (o.rot % 2) * .15, .27, .02, .02, 0, .4], [.09 - (o.rot % 2) * .18, .25, .04, .015, 0, .7]]), S(G.ball(.034, 8, 6), '#5b2620', [.055, .15, -.07], undefined, [.8, 1.1, .7], CLOTH), S(G.ball(.03, 8, 6), '#4c211c', [-.03, .27, -.085], undefined, [1.2, .7, .5], CLOTH));
  if (style < 5) {
    if (style !== 4) head.push(S(G.ball(.124, 16, 9, Math.PI * .5), hairC, [0, .216, .014], [.34, 0, 0], [.98, 1.14, 1.08], HAIR), ...[-1, 1].map(s => S(G.ball(.05, 8, 6), hairC, [s * .075, .19, .055], undefined, [.8, 1.1, 1.1], HAIR)));
    if (style === 0) for (let i = 0; i < 5; i++) head.push(S(G.cap(.021, .05), hairC, [-.055 + i * .027, .302 - Math.abs(i - 2) * .006, -.066], [1.15, 0, .5 - i * .2], undefined, HAIR));
    if (style === 1) head.push(S(G.cap(.088, .2), hairC, [0, .07, .068], undefined, [1.15, 1, .55], HAIR), ...[-1, 1].map(s => S(G.cap(.028, .17), hairC, [s * .1, .11, .0], [0, 0, s * .06], undefined, HAIR)));
    if (style === 2) head.push(S(G.ball(.052, 10, 8), hairC, covered ? [0, .19, .14] : [0, .335, .06], undefined, undefined, HAIR));
    if (style === 3) for (let i = 0; i < 34; i++) { const a = i * 2.4, y = 1 - i / 34 * 1.15, q = Math.sqrt(Math.max(0, 1 - y * y)); head.push(S(G.ico(.038, 1), hairC, [Math.cos(a) * q * .112, .222 + y * .125, Math.sin(a) * q * .115 + .026], undefined, undefined, HAIR)); }
    if (style === 4) for (let i = 0; i < 9; i++) head.push(S(G.cone(.028, .13, 6), hairC, [0, .345 - Math.abs(i - 3) ** 2 * .0042, -.085 + i * .026], [-.6 + i * .2, 0, 0], [.7, 1, 1.1], HAIR));
  }
  if (o.beard) { head.push(S(G.cap(.0125, .045), hairC, [0, .136, -.115], [0, 0, 1.57], undefined, HAIR)); if (o.beard === 2) head.push(S(G.ball(.088, 14, 10), hairC, [0, .1, -.03], undefined, [1, .8, .96], HAIR)); }
  if (o.hat === 1) head.push(S(G.cyl(.26, .275, .014, 24), '#cdb074', [0, .272, 0], [.06, 0, 0], undefined, WOOD), S(G.cyl(.09, .128, .105, 20), '#d6bb80', [0, .33, .005], undefined, undefined, WOOD), S(G.cyl(.13, .131, .026, 20), '#7d3a2c', [0, .29, .005], undefined, undefined, CLOTH));
  if (o.hat === 2) head.push(S(G.ball(.132, 16, 8, Math.PI * .5), '#a63a2c', [0, .228, .01], [.14, 0, 0], [.97, 1.02, 1.05], CLOTH), S(G.cap(.013, .09), '#a63a2c', [.035, .17, .145], [.3, 0, .35], undefined, CLOTH), S(G.cap(.013, .07), '#8d3024', [-.015, .175, .145], [.3, 0, -.2], undefined, CLOTH));
  if (o.hat === 3) head.push(S(G.ball(.132, 16, 8, Math.PI * .5), '#3a5d78', [0, .228, .006], [.05, 0, 0], [.97, 1.06, 1.05], CLOTH), S(G.cyl(.09, .09, .012, 16), '#2f4d64', [0, .24, -.115], [.14, 0, 0], [1, 1, 1.05], CLOTH));
  const torso = [S(G.cap(.145, .17), shirt, [0, .38, 0], undefined, [1.16 * w, 1, .74], CLOTH), S(G.cap(.128, .16), shirt, [0, .2, 0], undefined, [1.08 * w, 1, .76], CLOTH), S(G.cap(.132, .05), legs, [0, .03, 0], undefined, [1.1 * w, 1, .8], CLOTH), S(G.cyl(.142, .142, .036, 18), '#3a2b20', [0, .1, 0], undefined, [1.07 * w, 1, .79], CLOTH), [G.box(.045, .034, .014), '#a8a294', [0, .1, -.113]], S(G.cyl(.066, .082, .045, 14), dark(shirt, .8), [0, .535, .01], undefined, undefined, CLOTH), ...[-1, 1].map(s => S(G.ball(.075, 10, 8), shirt, [s * .175 * w, .46, 0], undefined, [1, .85, .9], CLOTH)), ...[.44, .36, .28].map(y => S(G.ball(.0075, 6, 4), dark(shirt, .55), [0, y, -.112 + (y - .36) * .03]))];
  if (o.dead) torso.push(blob([-.075 * w, .33, -.085], [.075, .12, .05], '#1d0b0a', FLESH), ...[0, 1, 2, 3].flatMap(i => chain([[-.005, .42 - i * .05, -.118], [-.08 * w, .4 - i * .05, -.138], [-.15 * w, .425 - i * .05, -.085]], .0095, .007, '#bdb092', STONE, 6)), ...[0, 1, 2, 3, 4, 5].map(i => blob([0, .5 - i * .07, .112], [.02, .024, .02], skin, FLESH, 8, 6)), ...Array.from({ length: 10 }, (_, i) => { const q = i / 10 * 6.283; return [G.box(.075, .13 + (i * .37 % 1) * .12, .008), i % 2 ? shirt : dark(shirt, .75), [Math.cos(q) * .15 * w, .04 - (i % 3) * .015, Math.sin(q) * .112], [Math.sin(q) * -.16, -q + 1.57, (i % 3 - 1) * .1], undefined, undefined, CLOTH]; }), ...kelp([[.14 * w, .5, -.07, .42, 1], [.1 * w, .51, -.09, .3, 2], [-.15 * w, .5, .06, .4, 3]]), ...barnacles([[.17 * w, .5, .03, .028, 0, -.6], [.2 * w, .47, .01, .02, 0, -1], [.15 * w, .52, .0, .018, 0, -.4]]), S(G.ball(.05, 10, 7), '#2f1512', [.075, .42, -.07], [0, 0, .5], [.5, 1.5, .85], CLOTH), S(G.ball(.05, 8, 6), '#3a1a15', [.03 * w, .22, -.062], [0, 0, -.6], [.45, 1.4, .85], CLOTH));
  if (o.vest === 2) torso.push(S(G.cap(.152, .15), '#a8653a', [0, .37, 0], undefined, [1.2 * w, 1, .86], METAL), S(G.cap(.137, .1), '#985a33', [0, .22, 0], undefined, [1.12 * w, 1, .86], METAL), ...[-1, 1].map(s => S(G.ball(.088, 12, 8), '#b8753f', [s * .19 * w, .475, 0], undefined, [1, .8, 1], METAL)));
  else if (o.vest) torso.push(S(G.cap(.151, .16), '#6b4a30', [0, .37, 0], undefined, [1.19 * w, 1, .82], CLOTH), S(G.cap(.136, .12), '#6b4a30', [0, .22, 0], undefined, [1.11 * w, 1, .82], CLOTH), ...[-1, 1].map(s => S(G.cap(.012, .28), '#a58a62', [s * .06 * w, .32, -.124], undefined, undefined, CLOTH)));
  const deadArm = () => mk([hide1([[[0, 0, 0], [0, -.25, 0], .044 * w, .03 * w, skin], [[0, -.11, -.02], [.026 * w, .07, .022], skin], [[0, -.12, .02], [.024 * w, .07, .022], skin]], .014, .03, .0015), ...Array.from({ length: 5 }, (_, i) => [G.box(.05, .1 + (i % 3) * .04, .008), i % 2 ? shirt : dark(shirt, .75), [Math.cos(i * 1.257) * .052 * w, -.06, Math.sin(i * 1.257) * .052], [0, -i * 1.257 + 1.57, .1], undefined, undefined, CLOTH]), blob([0, 0, 0], [.06 * w, .055, .058], shirt, CLOTH)]);
  const arm = () => mk([S(G.cap(.05, .13), shirt, [0, -.08, 0], undefined, [w, 1, w], CLOTH), S(G.cyl(.056, .054, .02, 12), dark(shirt, .8), [0, -.165, 0], undefined, [w, 1, w], CLOTH), S(G.cap(.039, .14), skin, [0, -.18, 0], undefined, [w, 1, w])]);
  const deadFore = s => mk([blob([0, 0, 0], [.036 * w, .04, .036 * w], skin), blob([0, -.09, 0], [.034 * w, .1, .034 * w], skin), ...(s > 0 ? [blob([.008, -.17, -.012], [.026, .05, .024], '#4a1c18'), bone([.012, -.12, -.02], [.008, -.24, -.016], .011, .012, '#bdb092', STONE, 7)] : []), bone([0, -.1, .004], [0, -.25, 0], .027, .02, skin), blob([0, -.275, -.004], [.02, .04, .036], skin), ...[0, 1, 2, 3].flatMap(i => [...chain([[0, -.3, -.028 + i * .018], [s * -.006, -.34, -.042 + i * .026], [s * -.026, -.372, -.044 + i * .028]], .0085, .006, skin, FLESH, 6), bone([s * -.026, -.37, -.044 + i * .028], [s * -.046, -.392, -.045 + i * .028], .0062, .001, '#3a3226', STONE, 5)]), ...chain([[s * -.01, -.26, -.036], [s * -.024, -.3, -.064]], .01, .006, skin, FLESH, 6)]);
  const fore = s => mk([S(G.ball(.04, 10, 8), skin, [0, 0, 0], undefined, [w, 1, w]), S(G.cyl(.04, .029, .24, 12), skin, [0, -.12, 0], undefined, [w, 1, w]), S(G.ball(.036, 10, 8), skin, [0, -.265, -.004], undefined, [.62, 1.15, 1.05]), ...[0, 1, 2, 3].map(i => S(G.cap(.0085, .038), skin, [0, -.312 + Math.abs(i - 1.4) * .006, -.026 + i * .017], [.2, 0, s * .12])), S(G.cap(.0095, .03), skin, [-s * .012, -.27, -.044], [.7, 0, 0])]);
  const thigh = () => mk([S(G.cyl(.088, .07, .37, 14), legs, [0, -.2, 0], undefined, [w, 1, w], CLOTH), S(G.ball(.09, 12, 9), legs, [0, -.02, 0], undefined, [w, 1, w], CLOTH)]), shin = () => mk([S(G.ball(.071, 12, 9), legs, [0, 0, 0], undefined, [w, 1, w], CLOTH), S(G.cyl(.069, .057, .3, 14), legs, [0, -.16, 0], undefined, [w, 1, w], CLOTH), S(G.cyl(.058, .061, .04, 14), dark(legs, .88), [0, -.318, 0], undefined, [w, 1, w], CLOTH), S(G.cap(.046, .11), '#46362a', [0, -.385, -.05], [1.57, 0, 0], [1, 1, .85], CLOTH), S(G.cyl(.05, .05, .08, 10), '#46362a', [0, -.345, .005], undefined, undefined, CLOTH), [G.box(.092, .022, .215), '#1f1a17', [0, -.425, -.05]]]);
  const deadShin = () => mk([blob([0, 0, -.005], [.052 * w, .056, .056], skin), blob([0, -.13, .014], [.046 * w, .12, .05], skin), bone([0, -.1, -.01], [0, -.35, 0], .036, .03, skin), blob([0, -.395, -.05], [.04, .032, .1], skin), ...[-.026, -.009, .009, .026].map(x => blob([x, -.41, -.145], [.0095, .012, .02], skin, FLESH, 6, 5)), ...Array.from({ length: 6 }, (_, i) => [G.box(.062, .1 + (i % 3) * .05, .008), i % 2 ? legs : dark(legs, .7), [Math.cos(i * 1.047) * .06 * w, -.06, Math.sin(i * 1.047) * .062], [0, -i * 1.047 + 1.57, .06], undefined, undefined, CLOTH])]);
  const x = .215 * (w * .6 + .42), geos = { torso: [mk(torso), [0, .82, 0]], head: [mk(head), [0, 1.36, 0]], armL: [arm(), [-x, 1.29, 0]], armR: [o.dead ? deadArm() : arm(), [x, 1.29, 0]], foreL: [(o.dead ? deadFore : fore)(-1), [0, -.25, 0], undefined, 'armL'], foreR: [(o.dead ? deadFore : fore)(1), [0, -.25, 0], undefined, 'armR'], legL: [thigh(), [-.083 * w, .82, 0]], legR: [thigh(), [.083 * w, .82, 0]], shinL: [shin(), [0, -.385, 0], undefined, 'legL'], shinR: [o.dead ? deadShin() : shin(), [0, -.385, 0], undefined, 'legR'] };
  if (o.pack) geos.pack = [packGeo(o.pack, w, !!o.vest), [0, 0, 0], undefined, 'torso'];
  if (o.dead) geos.eyes = [mk([-1, 1].map(s => [G.ball(.0115, 8, 6), '#fff', [s * .041, .2, -.092]])), [0, 1.36, 0], glow(o.eyes)];
  return geos;
}
const lookHuman = (l, vest, pack) => human({ pack, build: l.build, hair: l.hair, beard: l.beard, hat: l.hat, vest, skin: LOOKS.skin.sw[l.skin], hairC: LOOKS.hairC.sw[l.hairC], shirt: LOOKS.shirt.sw[l.shirt], legs: LOOKS.legs.sw[l.legs] });
// Monsters are built from overlapping rounded shapes that share one flesh texture, so muscle, bone and shell read as one body.
const bone = (a, b, r0, r1, col, kind = FLESH, n = 8) => {  // a tapered limb from a to b
  const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return [G.cyl(r1, r0, l, n), col, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], undefined, true, kind];
};
const blob = (p, s, col, kind = FLESH, w = 14, h = 10) => [G.ball(1, w, h), col, p, undefined, s, true, kind];
const chain = (pts, r0, r1, col, kind = FLESH, n = 8) => pts.slice(1).flatMap((p, i) => { const k = pts.length - 1, a = lerp(r0, r1, i / k), b = lerp(r0, r1, (i + 1) / k); return [bone(pts[i], p, a, b, col, kind, n), ...(i < k - 1 ? [blob(p, [b, b, b], col, kind, n, 6)] : [])]; });
// One continuous skin over a set of ellipsoids [centre, radii, colour] and limbs [from, to, radius, radius, colour],
// melted together where they meet. An entry whose colour is null is carved out instead.
function skinOver(prims, cell, melt, rough = 0) {
  const c = new THREE.Color(), list = prims.map(p => { const cap = Array.isArray(p[1]) && typeof p[2] === 'number', col = cap ? p[4] : p[2]; return { cap, a: p[0], b: p[1], r0: p[2], r1: p[3], cut: col === null, col: col ? c.set(col).toArray() : null }; }), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of list) if (!p.cut) for (let i = 0; i < 3; i++) { const e = p.cap ? Math.max(p.r0, p.r1) : p.b[i]; lo[i] = Math.min(lo[i], p.a[i] - e, p.cap ? p.b[i] - e : 1e9); hi[i] = Math.max(hi[i], p.a[i] + e, p.cap ? p.b[i] + e : -1e9); }
  const one = (p, x, y, z) => { const u = x - p.a[0], v = y - p.a[1], w = z - p.a[2]; if (p.cap) { const X = p.b[0] - p.a[0], Y = p.b[1] - p.a[1], Z = p.b[2] - p.a[2], t = clamp((u * X + v * Y + w * Z) / (X * X + Y * Y + Z * Z), 0, 1); const e = u - X * t, f = v - Y * t, g = w - Z * t; return Math.sqrt(e * e + f * f + g * g) - lerp(p.r0, p.r1, t); } const A = p.b[0], B = p.b[1], C = p.b[2], a = u / A, b = v / B, c = w / C, k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.sqrt(a * a / (A * A) + b * b / (B * B) + c * c / (C * C)); return k1 ? k0 * (k0 - 1) / k1 : -Math.min(A, B, C); };
  const F = (x, y, z) => { let d = 1e9; for (const p of list) if (!p.cut) { const e = one(p, x, y, z), h = Math.max(melt - Math.abs(d - e), 0) / melt; d = Math.min(d, e) - h * h * melt * .25; } if (rough) d += (Math.sin(x * 23 + y * 9) * Math.sin(y * 19 + z * 14) + Math.sin(z * 31 + x * 17 + y * 5) * .5) * rough; for (const p of list) if (p.cut) { const e = -one(p, x, y, z), m = melt * .4, h = Math.max(m - Math.abs(d - e), 0) / m; d = Math.max(d, e) + h * h * m * .25; } return d; };
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 5), O = lo.map(l => l - cell * 2), [nx, ny, nz] = n, at = (i, j, k) => (k * ny + j) * nx + i, D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), P = [], out = [], nor = [], cols = [];
  const BL = 4, clear = cell * 5.2 + rough * 3;                  // blocks well away from the surface only need to know which side they are on
  for (let k0 = 0; k0 < nz; k0 += BL) for (let j0 = 0; j0 < ny; j0 += BL) for (let i0 = 0; i0 < nx; i0 += BL) {
    const mid = F(O[0] + (i0 + 1.5) * cell, O[1] + (j0 + 1.5) * cell, O[2] + (k0 + 1.5) * cell), skip = Math.abs(mid) > clear, k1 = Math.min(nz, k0 + BL), j1 = Math.min(ny, j0 + BL), i1 = Math.min(nx, i0 + BL);
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) D[at(i, j, k)] = skip ? mid : F(O[0] + i * cell, O[1] + j * cell, O[2] + k * cell);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {   // one vertex in every cell that the surface crosses
    const o = at(i, j, k), s0 = D[o] < 0; if (s0 === D[o + 1] < 0 && s0 === D[o + nx] < 0 && s0 === D[o + nx + 1] < 0) { const u = o + nx * ny; if (s0 === D[u] < 0 && s0 === D[u + 1] < 0 && s0 === D[u + nx] < 0 && s0 === D[u + nx + 1] < 0) continue; }
    let x = 0, y = 0, z = 0, m = 0; for (let q = 0; q < 12; q++) { const ax = q >> 2, u = q & 1, v = q >> 1 & 1, a = [0, 0, 0]; a[(ax + 1) % 3] = u; a[(ax + 2) % 3] = v; const b = [...a]; b[ax] = 1; const da = D[at(i + a[0], j + a[1], k + a[2])], db = D[at(i + b[0], j + b[1], k + b[2])]; if (da < 0 === db < 0) continue; const t = da / (da - db); a[ax] = t; x += a[0]; y += a[1]; z += a[2]; m++; }
    if (m) { id[at(i, j, k)] = P.length; P.push([O[0] + (i + x / m) * cell, O[1] + (j + y / m) * cell, O[2] + (k + z / m) * cell]); }
  }
  const N = P.map(([x, y, z]) => { const e = cell * .4, v = V(F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)).normalize(); return [v.x, v.y, v.z]; });
  const K = P.map(([x, y, z]) => { let w = 0, o = [0, 0, 0], dk = 1; for (const p of list) { const e = one(p, x, y, z); if (p.cut) dk = Math.min(dk, clamp(e / (melt * .5) + .25, .12, 1)); else { const g = Math.exp(-Math.max(0, e) / (melt * .3)); w += g; for (let i = 0; i < 3; i++) o[i] += p.col[i] * g; } } return o.map(v => v / (w || 1) * dk); });
  const put = q => { out.push(...P[q]); nor.push(...N[q]); cols.push(...K[q]); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let ax = 0; ax < 3; ax++) { const a = [i, j, k], b = [i, j, k]; b[ax]++; const s0 = D[at(...a)] < 0; if (s0 === D[at(...b)] < 0) continue; const e1 = (ax + 1) % 3, e2 = (ax + 2) % 3, c4 = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const q = [i, j, k]; q[e1] -= u; q[e2] -= v; return id[at(...q)]; }); if (c4.some(q => q < 0)) continue; for (const q of s0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) put(c4[q]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.userData.cols = cols; return g;
}
const hide1 = (prims, cell, melt, rough, kind = FLESH) => [skinOver(prims, cell, melt, rough), '#fff', [0, 0, 0], undefined, undefined, true, kind];
const barnacles = (list, col = '#a39c8c') => list.map(([x, y, z, s, rx = 0, rz = 0]) => [G.cyl(s * .45, s, s * 1.1, 7), col, [x, y, z], [rx, 0, rz], undefined, true, STONE]);
const kelp = (list) => list.flatMap(([x, y, z, l, a = 0, c = '#3c4a2a']) => chain([[x, y, z], [x + Math.sin(a) * .03, y - l * .35, z + .015], [x - Math.sin(a) * .02, y - l * .7, z - .01], [x + Math.sin(a) * .04, y - l, z]], .012, .005, c, CLOTH, 4));
const zombieGeos = [['#7f8676', '#4c5458', '#33383d', 0, 0], ['#8f8f80', '#6b4238', '#3e3830', 1, 0], ['#6f7d70', '#8f8872', '#2f363d', 5, 2], ['#888a6e', '#37485a', '#4a4032', 3, 0], ['#7a8580', '#7a6038', '#2b2e33', 0, 2]]
  .map(([skin, shirt, legs, hair, beard], i) => human({ dead: true, rot: i, build: i % 3, skin, shirt, legs, hair, beard, hat: i === 2 ? 2 : 0, hairC: '#1f211d', eyes: '#cfd3b4' }));
function crawlerGeos() {
  const c = '#4a3a3c', d = '#2e2427', e = '#6d4f4a', horn = '#a08d78', o = {
    torso: [mk([hide1([[[0, .04, .12], [.58, .25, .54], c], [[0, .14, .2], [.36, .27, .4], '#5d4643'], [[0, .02, -.36], [.3, .18, .22], c], ...[-1, 1].flatMap(s => [[[s * .22, .2, -.1], [s * .34, .16, .5], .1, .07, '#5d4643'], [[s * .1, .16, -.5], [.09, .07, .1], c]]), [[0, -.16, .1], [.44, .12, .44], '#7a6558'], ...[-.02, .2, .42].map(z => [[-.6, .33, z], [.6, .33, z], .035, .035, null]), [[0, -.06, -.58], [.13, .08, .12], null]], .045, .08, .008, SHELL),
      ...[-.32, -.16, 0, .16, .32].map((x, i) => bone([x, .3 - Math.abs(x) * .35, .12 + Math.abs(x) * .2], [x * 1.35, .5 - Math.abs(x) * .4 + (i % 2) * .05, .26], .055, .006, horn, STONE, 6)), ...[.45, .6].flatMap(z => [-.2, .2].map(x => bone([x, .18, z - .06], [x * 1.3, .3, z + .12], .045, .005, horn, STONE, 6))),
      ...Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.283; return bone([Math.cos(a) * .55, -.02, .1 + Math.sin(a) * .53], [Math.cos(a) * .7, -.05, .1 + Math.sin(a) * .67], .04, .006, d, SHELL, 5); }),
      blob([0, -.07, -.52], [.17, .11, .1], '#1a0a09', FLESH), ...[-1, 1].flatMap(s => [...chain([[s * .16, -.05, -.48], [s * .2, -.12, -.64], [s * .05, -.16, -.72]], .05, .012, e, SHELL, 6), ...[0, 1, 2].map(i => bone([s * (.03 + i * .045), .0, -.58], [s * (.03 + i * .04), -.09, -.62], .014, .002, '#d5c8a6', STONE, 5)), ...chain([[s * .13, .1, -.5], [s * .17, .25, -.56]], .035, .026, c, SHELL, 6), blob([s * .17, .28, -.57], [.058, .058, .058], '#1b1013', FLESH, 10, 8)]),
      ...barnacles([[.3, .27, .3, .06, .3, -.5], [.22, .33, .36, .04, .3, -.3], [-.38, .22, .1, .055, 0, .7], [-.3, .28, .34, .045, .4, .4], [.42, .18, -.02, .04, 0, -.9]])]), [0, .55, 0]],
    eyes: [mk([-1, 1].flatMap(s => [[G.ball(.026, 8, 6), '#fff', [s * .175, .29, -.612]], [G.ball(.016, 6, 5), '#fff', [s * .07, .1, -.6]], [G.ball(.013, 6, 5), '#fff', [s * .115, .075, -.585]]])), [0, .55, 0], glow('#d8542f')]
  };
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = (Math.floor(i / 2) - 1) * .36, k = (Math.floor(i / 2) - 1) * .22; o['l' + i] = [mk([blob([0, 0, 0], [.09, .08, .09], d, SHELL, 8, 6), ...chain([[0, 0, 0], [s * .36, .32, k * .6], [s * .62, .02, k], [s * .74, -.5, k * 1.3]], .078, .012, c, SHELL, 7), bone([s * .36, .32, k * .6], [s * .42, .46, k * .6], .03, .003, horn, STONE, 5), bone([s * .58, .08, k], [s * .7, .14, k], .02, .003, horn, STONE, 5)]), [s * .42, .5, z]]; }
  for (const s of [-1, 1]) o['c' + (s > 0 ? 1 : 0)] = [mk([...chain([[0, 0, 0], [s * .18, .06, -.2], [s * .08, .02, -.42]], .085, .07, c, SHELL), blob([s * .06, .02, -.55], [.13, .1, .2], e, SHELL), ...chain([[s * .12, .03, -.66], [s * .16, .04, -.84], [s * .03, .03, -1.0]], .07, .008, e, SHELL, 7), ...chain([[s * -.02, 0, -.66], [s * -.09, 0, -.8], [s * -.02, .01, -.96]], .05, .006, d, SHELL, 7), ...[0, 1, 2].map(i => bone([s * (.13 - i * .01), .03, -.72 - i * .07], [s * .07, .03, -.73 - i * .07], .018, .002, horn, STONE, 5))]), [s * .45, .5, -.4]];
  return o;
}
const crawlerG = crawlerGeos();
const bruteG = (() => {
  const a = '#565a4c', b = '#454a3e', p = '#6d6a58', dk = '#1b100d', h = '#b3a587', c = '#33372e', rag = '#3f3528', bn = STONE;
  const arm = s => mk([hide1([[[0, .02, 0], [.29, .3, .28], a], [[0, -.05, 0], [s * .02, -.62, .03], .2, .13, a], [[s * -.05, -.34, -.1], [.12, .22, .11], p], [[s * .06, -.4, .1], [.11, .22, .1], a], [[s * .02, -.66, .03], [0, -1.36, -.05], .16, .115, b], [[s * .07, -.9, .03], [.13, .24, .13], a], [[s * -.06, -.88, -.07], [.11, .22, .1], p], [[0, -1.46, -.07], [.19, .15, .1], b], ...[-.14, -.045, .05, .14].flatMap(x => [[[x, -1.54, -.08], [x * 1.15, -1.7, -.15], .058, .046, b], [[x * 1.15, -1.7, -.15], [x * 1.1, -1.81, -.1], .046, .034, b]]), [[s * -.15, -1.42, -.1], [s * -.23, -1.57, -.25], .065, .042, b]], .042, .11, .006),
    ...[-.14, -.045, .05, .14].map(x => bone([x * 1.1, -1.79, -.1], [x, -1.95, -.2], .03, .003, h, bn, 6)), bone([s * -.22, -1.55, -.23], [s * -.19, -1.7, -.33], .032, .003, h, bn, 6),
    ...[0, 1, 2].map(i => bone([s * .2, .1 - i * .17, .1], [s * (.42 - i * .05), .24 - i * .17, .2], .05, .004, h, bn, 6)), ...barnacles([[s * .2, -.95, .1, .06, 0, s * -1.2], [s * .22, -.8, .06, .045, 0, s * -1.3], [s * .19, -1.1, .13, .04, .5, s * -1]]), ...(s > 0 ? [[G.cyl(.21, .19, .1, 14), '#4a4035', [0, -1.18, -.03], [.1, 0, .06], undefined, true, METAL], ...[0, 1, 2, 3].map(i => [new THREE.TorusGeometry(.05, .014, 5, 9), '#4a4035', [.02, -1.3 - i * .085, .13 + i * .01], [0, i % 2 * 1.57, 0], undefined, true, METAL])] : [])]);
  const leg = s => mk([hide1([[[0, .02, 0], [0, -.4, -.05], .25, .14, b], [[s * .06, -.14, -.1], [.17, .24, .15], a], [[0, -.4, -.06], [.13, .12, .14], a], [[0, -.42, 0], [0, -.72, .02], .13, .11, b], [[0, -.55, .08], [.12, .16, .1], a], [[0, -.76, -.1], [.19, .075, .28], b], ...[-.13, 0, .13].map(x => [[x * .8, -.76, -.28], [x * 1.1, -.785, -.44], .065, .048, b])], .045, .1, .005), ...[-.13, 0, .13].map(x => bone([x * 1.1, -.78, -.46], [x * 1.15, -.83, -.6], .034, .004, h, bn, 6)), ...[0, 1, 2, 3, 4].map(i => { const q = i * 1.25; return [G.box(.13, .34 + (i % 3) * .09, .018), rag, [Math.cos(q) * .27, -.3, Math.sin(q) * .29], [Math.sin(q) * -.1, -q + 1.57, .08], undefined, undefined, CLOTH]; })]);
  const horn = s => chain([[s * .24, .16, .02], [s * .44, .26, .06], [s * .56, .44, -.04], [s * .54, .62, -.2]], .085, .008, h, bn, 9);
  return {
    torso: [mk([hide1([[[0, .05, .02], [.42, .27, .33], b], [[0, .36, -.05], [.44, .36, .37], a], [[0, .26, -.24], [.3, .24, .2], p], [[0, .9, .04], [.64, .42, .4], a], ...[-1, 1].flatMap(s => [[[s * .27, .9, -.29], [.3, .21, .14], p], [[s * .2, 1.24, .14], [s * .82, 1.12, -.02], .26, .2, a], [[s * .5, .66, .06], [.17, .4, .24], a], [[s * .14, 1.2, .1], [s * .1, 1.18, -.42], .2, .17, a], ...[0, 1, 2].map(i => [[s * .12, .5 - i * .16, -.38 + i * .02], [.1, .065, .06], p])]), [[0, 1.2, .3], [.44, .3, .28], b], [[.36, .6, -.36], [.19, .2, .17], null]], .052, .17, .009),
      ...[0, 1, 2, 3, 4, 5].map(i => bone([0, 1.42 - i * .24, .5 + Math.sin(i * .7) * .07], [(i % 2 - .5) * .1, 1.68 - i * .27, .82 - i * .03], .085 - i * .006, .006, h, bn, 7)),
      blob([.36, .6, -.2], [.2, .22, .12], dk), ...[0, 1, 2, 3].map(i => chain([[.17, .76 - i * .1, -.37], [.36, .73 - i * .1, -.42], [.54, .77 - i * .1, -.27]], .026, .02, '#c8bb9c', bn, 6)).flat(),
      ...barnacles([[-.5, 1.32, .22, .08, 0, .5], [-.38, 1.4, .3, .06, .3, .3], [-.6, 1.2, .3, .055, .3, .9], [.55, 1.3, .3, .075, .4, -.5], [.44, 1.41, .22, .05, 0, -.3], [-.62, .7, .22, .06, 0, 1.2]]),
      ...Array.from({ length: 11 }, (_, i) => { const q = i / 11 * 6.283; return [G.box(.24, .4 + (i % 3) * .12, .02), i % 2 ? rag : '#4c4132', [Math.cos(q) * .49, -.12 - (i % 3) * .05, Math.sin(q) * .4], [Math.sin(q) * -.12, -q + 1.57, 0], undefined, undefined, CLOTH]; }), [new THREE.TorusGeometry(.5, .045, 6, 24), '#75664a', [0, .1, 0], [1.57, 0, 0], [1, .82, 1], true, CLOTH],
      ...kelp([[-.55, 1.28, -.2, .8, 1], [-.44, 1.3, -.28, .6, 2], [.62, 1.2, -.2, .7, 3], [.2, 1.36, .56, .7, 1], [-.25, 1.3, .58, .8, 2]])]), [0, .85, 0]],
    head: [mk([hide1([[[0, .07, .02], [.26, .25, .28], a], [[-.17, .14, -.24], [.17, .14, -.24], .065, .065, b], [[0, .02, -.24], [.13, .13, .13], a], [[0, .0, -.31], [.06, .07, .05], b], [[0, -.27, -.2], [.2, .075, .18], b], [[0, .1, .1], [0, -.05, .5], .24, .26, a], ...[-1, 1].flatMap(s => [[[s * .18, -.03, -.17], [.085, .08, .1], a], [[s * .2, -.05, -.08], [s * .15, -.27, -.2], .075, .075, b], [[s * .12, .045, -.32], [.062, .05, .07], null], [[s * .028, -.045, -.37], [.015, .024, .03], null]]), [[0, -.155, -.3], [.15, .05, .15], null]], .026, .06, .003), blob([0, -.15, -.2], [.16, .06, .1], dk), ...[-1, 1].flatMap(s => [...horn(s), bone([s * .15, -.24, -.33], [s * .21, .04, -.44], .034, .004, h, bn, 7)]),
      ...[-3, -2, -1, 0, 1, 2, 3].flatMap(i => [bone([i * .044, -.1, -.35 + Math.abs(i) * .02], [i * .044, -.165 - (i % 2) * .015, -.36 + Math.abs(i) * .02], .015, .003, '#cfc19c', bn, 5), bone([i * .046, -.21, -.36 + Math.abs(i) * .022], [i * .046, -.15, -.365 + Math.abs(i) * .022], .014, .003, '#bfb08a', bn, 5)]), bone([0, .3, -.12], [.03, .33, .2], .06, .05, p), ...barnacles([[-.16, .3, .06, .05, 0, .4], [-.08, .33, .12, .038]]), ...kelp([[-.22, .18, .15, .5, 1], [.2, .2, .18, .55, 2]])]), [0, 1.95, -.62]],
    eyes: [mk([-1, 1].map(s => [G.ball(.027, 8, 6), '#fff', [s * .12, .045, -.292]])), [0, 1.95, -.62], glow('#e8892e')],
    armL: [arm(-1), [-.9, 1.95, -.1]], armR: [arm(1), [.9, 1.95, -.1]], legL: [leg(-1), [-.33, .84, 0]], legR: [leg(1), [.33, .84, 0]]
  };
})();
const toolGeo = {
  axe: mk([[G.cyl(.022, .026, .72, 6), '#9a6a3c', [0, .16, 0]], [lumpy(G.box(.05, .16, .26), .15), '#a9adb0', [0, .42, -.1]], [G.box(.07, .1, .07), '#d8c566', [0, .42, 0]]]),
  sharp: mk([[G.cyl(.024, .028, .78, 6), '#6f4526', [0, .16, 0]], [G.cone(.2, .3, 3), '#cfd6da', [0, .45, -.14], [-1.57, 0, 0], [.35, 1, 1]], [G.box(.07, .13, .08), '#ee5038', [0, .45, 0]]]),
  spear: mk([[G.cyl(.02, .024, 1.75, 6), '#a8763f', [0, .3, 0]], [G.cone(.055, .3, 4), '#c2c7ca', [0, 1.3, 0]], [G.cyl(.032, .032, .12, 6), '#ee5038', [0, 1.1, 0]]]),
  torch: mk([[G.cyl(.025, .02, .6, 6), '#7b5433', [0, .12, 0]], [G.cyl(.06, .045, .16, 7), '#3a2a20', [0, .44, 0]]])
};
const flameGeo = (() => { const g = new THREE.BufferGeometry(), P = [], T = []; for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * .55, n = Math.sin(a) * .55; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { P.push(c * x, y * 1.35 - .12, n * x); T.push((x + 1) / 2, y); } } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.computeVertexNormals(); return g; })();
const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: wind }, vertexShader: 'varying vec2 q;varying float sd;void main(){q=uv;sd=modelMatrix[3].x+modelMatrix[3].z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uT;varying vec2 q;varying float sd;float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
  void main(){vec2 p=vec2(q.x*2.-1.,q.y);float n=ns(vec2(p.x*2.5+sd,p.y*2.6-uT*2.6))*.65+ns(vec2(p.x*6.,p.y*6.-uT*4.6)+sd)*.35;p.x+=(n-.5)*.55*p.y;float w=.62*pow(max(1.-p.y,0.),.75)*smoothstep(-.12,.16,p.y);float f=smoothstep(0.,.55,(w-abs(p.x))/.62+(n-.55)*.55*p.y*1.4)*smoothstep(1.,.65,p.y+(1.-n)*.3);
  vec3 c=mix(vec3(.75,.12,.015),vec3(1.,.48,.08),smoothstep(.1,.5,f));c=mix(c,vec3(1.,.88,.5),smoothstep(.5,.95,f));gl_FragColor=vec4(c*f,1.);}` });
const flame = s => { const m = new THREE.Mesh(flameGeo, flameMat); m.scale.setScalar(s); m.userData.s = s; return m; };
const log = (l, r = .11) => [G.cyl(r, r, l, 7), '#8a6440'];
const buildGeo = {
  fire: mk([...Array.from({ length: 8 }, (_, i) => [lumpy(G.ico(.19, 0), .3, i), i % 2 ? '#8f8a86' : '#726d70', [Math.cos(i * .785) * .62, .08, Math.sin(i * .785) * .62]]), [...log(1, .08), [0, .16, 0], [1.4, 0, .2]], [...log(1, .08), [0, .18, 0], [1.45, 1.1, 0]], [...log(1, .08), [0, .2, 0], [1.4, 2.2, 0]]]),
  wall: mk([...Array.from({ length: 8 }, (_, i) => [G.cyl(.14, .16, 2 + (i % 3) * .13, 6), i % 2 ? '#a17a4e' : '#8d6841', [-1.05 + i * .3, .9, 0]]), ...Array.from({ length: 8 }, (_, i) => [G.cone(.14, .3, 6), '#d0ab78', [-1.05 + i * .3, 2.04 + (i % 3) * .065, 0]]), [G.box(2.4, .1, .1), '#d8c566', [0, .6, .16]], [G.box(2.4, .1, .1), '#d8c566', [0, 1.5, .16]]]),
  gate: mk([...[-1, 1].flatMap(s => [[G.cyl(.15, .18, 2.5, 8), '#8d6841', [s * 1.03, 1.15, 0]], [G.cone(.16, .3, 7), '#d0ab78', [s * 1.03, 2.54, 0]]]), [G.box(2.3, .14, .16), '#7a5836', [0, 2.3, 0]]]),
  hut: mk([...[-1, 1].flatMap(s => Array.from({ length: 13 }, (_, i) => [G.cyl(.09, .1, 1.95 + (i % 3) * .05, 7), ['#7d5f42', '#8b6b4a', '#6b5038'][i % 3], [s * 1.5, .95, -1.5 + i * .25], undefined, undefined, undefined, BARK])), ...Array.from({ length: 13 }, (_, i) => [G.cyl(.09, .1, 2 + (6 - Math.abs(i - 6)) * .15, 7), ['#8b6b4a', '#7d5f42', '#6b5038'][i % 3], [-1.5 + i * .25, 1 + (6 - Math.abs(i - 6)) * .075, -1.5], undefined, undefined, undefined, BARK]), ...Array.from({ length: 13 }, (_, i) => Math.abs(i - 6) < 3 ? [G.cyl(.08, .08, .1 + (6 - Math.abs(i - 6)) * .13, 7), '#7d5f42', [-1.5 + i * .25, 2.28 + (6 - Math.abs(i - 6)) * .05, 1.5], undefined, undefined, undefined, BARK] : [G.cyl(.09, .1, 2 + (6 - Math.abs(i - 6)) * .15, 7), ['#8b6b4a', '#7d5f42', '#6b5038'][i % 3], [-1.5 + i * .25, 1 + (6 - Math.abs(i - 6)) * .075, 1.5], undefined, undefined, undefined, BARK]), [G.cyl(.07, .07, 1.5, 7), '#5d4631', [0, 2.14, 1.52], [0, 0, 1.571], undefined, undefined, BARK],
    ...[-1, 1].flatMap(s => Array.from({ length: 10 }, (_, i) => [G.box(2.25, .13, .44), ['#a58b56', '#8f7747', '#b59a62', '#7d6a40'][(i * 3 + (s > 0 ? 1 : 0)) % 4], [s * .98, 2.42 + (i % 2) * .03, -1.85 + i * .41], [0, 0, -s * .5 + (i % 3 - 1) * .02], undefined, undefined, CLOTH])), [G.cyl(.1, .1, 4.1, 7), '#6b5236', [0, 2.98, 0], [1.571, 0, 0], undefined, undefined, BARK], ...Array.from({ length: 9 }, (_, i) => [G.box(.33, .06, 2.95), i % 2 ? '#7d5f42' : '#977654', [-1.33 + i * .333, .04, 0], undefined, undefined, undefined, BARK]),
    [G.box(.42, 1.75, .04), '#a8402f', [-.5, 1.25, 1.44], [0, 0, .05], undefined, undefined, CLOTH], [G.box(.95, .2, 2), '#8a7a58', [-.92, .2, -.4], undefined, undefined, undefined, CLOTH], [G.box(.85, .09, 1.1), '#4a5d68', [-.92, .34, 0], [0, .05, 0], undefined, undefined, CLOTH], [G.box(.6, .12, .36), '#d8cfba', [-.92, .36, -1.18], undefined, undefined, undefined, CLOTH], [G.box(.62, .5, .5), '#8a6440', [1.05, .3, -1.1], [0, .15, 0], undefined, undefined, BARK], [G.cyl(.07, .05, .12, 8), '#c9bfa6', [1, .61, -1.05]], [G.box(1, .05, .24), '#7a5836', [.75, 1.45, -1.32], undefined, undefined, undefined, BARK], ...[0, 1, 2].map(i => [G.cyl(.07, .07, .2, 8), ['#8a5a3c', '#4f7f68', '#b5a06a'][i], [.45 + i * .26, 1.57, -1.32]]), [G.box(.02, .5, .36), '#c9b07c', [1.38, 1.3, .2], [.05, 0, 0], undefined, undefined, CLOTH]]),
  spikes: mk([[...log(2.2, .1), [0, .25, .25], [0, 0, 1.57]], ...Array.from({ length: 7 }, (_, i) => [G.cone(.08, 1.25, 5), i % 2 ? '#c99f68' : '#b4884f', [-.95 + i * .32, .48, -.1 + (i % 2) * .12], [-.95 + (i % 2) * .25, 0, 0]])]),
  b1: mk(Array.from({ length: 22 }, (_, i) => [lumpy(G.box(.62, .42, .55), .2, i), i % 3 ? '#8f8a86' : '#6b666c', [Math.cos(i * .571 + (i > 10 ? .28 : 0)) * 1.35, .2 + (i > 10 ? .4 : 0), Math.sin(i * .571 + (i > 10 ? .28 : 0)) * 1.35], [0, -i * .571, 0]])),
  bed: mk([[G.box(1.15, .16, 2.1), '#8d6841', [0, .22, 0]], ...[-1, 1].flatMap(x => [-1, 1].map(z => [G.cyl(.07, .07, z < 0 ? .85 : .5, 6), '#a17a4e', [x * .55, z < 0 ? .42 : .25, z * 1]])), [G.box(1.1, .3, .08), '#a17a4e', [0, .6, -1]], [G.box(1.02, .16, 1.95), '#f6f0e2', [0, .37, 0]], [G.box(1.08, .1, 1.25), '#ee5038', [0, .44, .36]], [G.box(1.1, .11, .16), '#ffb52e', [0, .445, -.2]], [G.box(.72, .13, .34), '#fff', [0, .49, -.72]]]),
  chest: mk([...Array.from({ length: 4 }, (_, i) => [G.box(1.04, .118, .64), ['#7b5532', '#6d4a2b', '#845d38', '#71502f'][i], [0, .07 + i * .122, 0]]), ...Array.from({ length: 7 }, (_, i) => { const a = (i + .5) / 7 * Math.PI; return [G.box(1.06, .05, .16), ['#7b5532', '#6d4a2b', '#845d38'][i % 3], [0, .5 + Math.sin(a) * .27, Math.cos(a) * .3], [-a + Math.PI / 2, 0, 0]]; }),
    ...[-1, 1].map(s => [G.cyl(.29, .29, .05, 14), '#6d4a2b', [s * .5, .5, 0], [0, 0, 1.57], [.9, 1, 1]]), ...[-.4, 0, .4].flatMap(x => [[G.box(.075, .52, .68), '#2e3134', [x, .26, 0]], ...Array.from({ length: 7 }, (_, i) => { const a = (i + .5) / 7 * Math.PI; return [G.box(.075, .03, .17), '#2e3134', [x, .5 + Math.sin(a) * .3, Math.cos(a) * .33], [-a + Math.PI / 2, 0, 0]]; }), ...[.1, .4].map(y => [G.ball(.02, 5, 4), '#8c9296', [x, y, .345]])]),
    [G.box(1.08, .05, .69), '#2e3134', [0, .5, 0]], [G.box(1.08, .05, .69), '#2e3134', [0, .025, 0]], [G.box(.17, .2, .05), '#b08a3c', [0, .47, .36]], [G.box(.035, .07, .02), '#17130d', [0, .45, .39]], ...[-1, 1].flatMap(s => [[G.box(.03, .05, .3), '#2e3134', [s * .56, .3, 0]], [G.box(.05, .04, .04), '#2e3134', [s * .54, .34, .13]], [G.box(.05, .04, .04), '#2e3134', [s * .54, .34, -.13]]])]),
  sack: mk([[lumpy(G.ico(.26, 1), .2, 3), '#d9b981', [0, .2, 0], undefined, [1, .85, 1]], [G.cone(.13, .2, 7), '#c9a86c', [0, .47, 0], [3.14, 0, 0]], [G.cyl(.08, .08, .05, 7), '#ee5038', [0, .4, 0]]])
};
// The car: an open steam buggy that burns coal. Parts appear as they are built; the nose points along -z.
const CARG = {
  frame: mk([...[-1, 1].map(s => [G.box(.13, .15, 3.1), '#5d4631', [s * .5, .46, 0]]), ...[-1.35, -.45, .45, 1.35].map(z => [G.box(1.1, .11, .14), '#6f543b', [0, .46, z]]), ...[-1.02, 1.02].map(z => [G.cyl(.045, .045, 1.56, 8), '#5b5f60', [0, .4, z], [0, 0, 1.57], undefined, undefined, METAL])]),
  engine: mk([[G.cyl(.3, .3, 1.05, 18), '#b8753f', [0, .84, -1], [1.57, 0, 0], undefined, true, METAL], ...[-.44, 0, .44].map(z => [G.cyl(.315, .315, .06, 18), '#5b4a34', [0, .84, -1 + z], [1.57, 0, 0], undefined, true, METAL]), [G.cyl(.09, .11, .75, 12), '#3c4042', [0, 1.4, -1.25], undefined, undefined, true, METAL], [G.cyl(.15, .09, .16, 12), '#3c4042', [0, 1.82, -1.25], undefined, undefined, true, METAL], [G.ball(.1, 10, 8), '#d8a648', [0, 1.18, -.8], undefined, undefined, true, METAL], [G.box(.5, .4, .3), '#3c4042', [0, .72, -.36], undefined, undefined, undefined, METAL], ...[-1, 1].map(s => [G.cyl(.05, .05, .8, 8), '#d8a648', [s * .37, .7, -1], [1.57, 0, 0], undefined, true, METAL])]),
  wheel: mk([[new THREE.TorusGeometry(.35, .075, 8, 22), '#2b2622', [0, 0, 0], [0, 1.57, 0], undefined, true, CLOTH], [G.cyl(.08, .08, .17, 10), '#b8753f', [0, 0, 0], [0, 0, 1.57], undefined, true, METAL], ...Array.from({ length: 8 }, (_, i) => [G.box(.045, .64, .045), '#8d6841', [0, 0, 0], [i * .3927, 0, 0]])]),
  body: mk([...[-1, 1].flatMap(s => [[G.box(.07, .42, 1.75), '#8f3a2c', [s * .67, .76, .62]], [G.box(.09, .06, 1.8), '#d8a648', [s * .67, .99, .62], undefined, undefined, undefined, METAL], [G.box(.3, .05, .95), '#7a3024', [s * .78, .87, -1.02], [0, 0, s * -.12]], [G.box(.3, .05, .95), '#7a3024', [s * .78, .87, 1.05], [0, 0, s * -.12]], [G.ball(.13, 12, 8), '#d8a648', [s * .42, .86, -1.58], undefined, [1, 1, .7], true, METAL], [G.ball(.1, 10, 8), '#fff4d0', [s * .42, .86, -1.64], undefined, [1, 1, .5], true]]), [G.box(1.4, .42, .07), '#8f3a2c', [0, .76, 1.5]], [G.box(1.3, .05, 1.8), '#7d5f42', [0, .54, .6]], ...[-.33, .33].flatMap(x => [[G.box(.56, .14, .5), '#5a3a26', [x, .66, .55], undefined, undefined, undefined, CLOTH], [G.box(.56, .6, .12), '#5a3a26', [x, .96, .84], [.16, 0, 0], undefined, undefined, CLOTH]]), [G.box(1.34, .32, .06), '#6f543b', [0, .98, -.12]], [G.cyl(.022, .022, .6, 8), '#3c4042', [-.33, 1, .08], [.9, 0, 0], undefined, true, METAL], [new THREE.TorusGeometry(.16, .022, 8, 20), '#3a2a20', [-.33, 1.17, .26], [-.65, 0, 0], undefined, true], [G.box(1.1, .3, .4), '#8d6841', [0, .74, 1.2]]])
}; buildGeo.car = CARG.frame;
const gateDoor = mk([...Array.from({ length: 7 }, (_, i) => [G.box(.235, 1.95 + (i % 2) * .08, .07), i % 2 ? '#a17a4e' : '#8d6841', [.14 + i * .25, 1.05, 0]]), ...[.5, 1.6].map(y => [G.box(1.74, .13, .05), '#5d4631', [.9, y, .06]]), [G.box(2, .12, .05), '#5d4631', [.9, 1.05, .06], [0, 0, .56]]]);
const wreckGeo = mk([[G.box(1.7, .1, 4.2), '#7a5638', [0, .3, 0]], ...[-1, 1].flatMap(s => [0, 1, 2].map(i => [G.box(.09, .34, 4.4 - i * .1 - (s > 0 && i ? 1.7 : 0)), i % 2 ? '#e7dcc4' : '#ee5038', [s * (.85 + i * .13), .45 + i * .32, s > 0 && i ? .8 : 0], [0, 0, s * -.38]])), [G.box(1.9, 1, .1), '#e7dcc4', [0, .75, 2.12]], [G.cyl(.07, .09, 2.6, 6), '#a8763f', [0, 1.4, -.3], [.2, 0, .35]], [G.box(1.8, .08, .4), '#a8763f', [0, .7, .8]], [G.box(.7, .55, .55), '#a8763f', [2.2, .25, 1], [0, .5, .1]]]);
// The escape boat, in the order it is built. Its bow points along -z.
const plank = (y, w, l, c) => [-1, 1].flatMap(s => [[G.box(.09, .34, l), c, [s * w, y, .35], [0, 0, s * -.32]], [G.box(.09, .34, 1.75), c, [s * w * .54, y, -l / 2 - .38], [0, s * -.62, s * -.2]]]);
// The shack is made of separate walls so that the near ones can be hidden while you are inside.
// Style 0 is the first shack; 1 to 5 are the upgrades.
const makeHouse = lv => {
  const W = 2.3, D = 2.1, H0 = 2.35, tone = ['#8b6b4a', '#7d5f42', '#977654', '#6f543b', '#a08262'], q = rng(5), c = () => tone[Math.floor(q() * 5)];
  const gaps = (len, holes, y) => { let l = [[-len, len]]; for (const h of holes) if (y > h[2] - .06 && y < h[3] + .06) l = l.flatMap(([a, b]) => [[a, Math.min(b, h[0] - h[1] - .03)], [Math.max(a, h[0] + h[1] + .03), b]].filter(k => k[1] - k[0] > .05)); return l; };
  const LOGC = ['#8a6440', '#7d5a38', '#936d48', '#75522f'], ROCK = lv > 4 ? ['#a7a397', '#98958b', '#b3aea1', '#8b887f'] : ['#8f8a82', '#7f7b75', '#9b958b', '#74716c'], rc = l => l[Math.floor(q() * l.length)];
  const solid = (len, holes, y0, y1, z = 0) => { const o = [];   // courses of logs or stone, left open at doors and windows
    for (let y = y0; y < y1 - .05;) { const rock = lv > 2 || lv === 2 && y < .95, hh = rock ? .3 : .235, cy = y + hh / 2; for (const [a, b] of gaps(len, holes, cy)) { if (!rock) o.push([G.cyl(.125, .125, b - a, 9), rc(LOGC), [(a + b) / 2, cy, z], [0, 0, 1.57], undefined, true, BARK]); else { let x = a, i = 0; while (x < b - .02) { let w = Math.min(b - x, .34 + q() * .4); if (b - x - w < .16) w = b - x; o.push([lumpy(G.box(w - .02, hh - .02, .2 + q() * .05), .025, i++), rc(ROCK), [x + w / 2, cy, z], undefined, undefined, undefined, STONE]); x += w; } o.push([G.box(b - a, hh, .13), '#5c5852', [(a + b) / 2, cy, z], undefined, undefined, undefined, STONE]); } } y += hh; } return o; };
  const wall = (len, holes) => { const o = []; if (lv) o.push(...solid(len, holes, .03, H0 + .05)); else for (let x = -len + .12; x < len; x += .245) {
    const hole = holes.find(h => Math.abs(x - h[0]) < h[1] + .06), put = (y0, y1) => o.push([G.box(.228, y1 - y0, .06), c(), [x, (y0 + y1) / 2, (q() - .5) * .025], [0, 0, (q() - .5) * .02]]);
    if (!hole) put(.05, H0 + q() * .06); else { if (hole[2] > .1) put(.05, hole[2]); put(hole[3], H0 + q() * .06); } }
    if (!lv) for (const y of [.5, 2.1]) for (const [a, b] of holes.some(h => h[2] < y && h[3] > y) ? [[-len, holes[0][0] - holes[0][1]], [holes[0][0] + holes[0][1], len]] : [[-len, len]]) if (b - a > .2) o.push([G.box(b - a, .1, .06), '#5d4631', [(a + b) / 2, y, -.06]]);
    for (const h of holes) if (h[2] > .1) o.push([G.box(h[1] * 2 + .16, .08, .14), '#d9c7a4', [h[0], h[2], .02]], [G.box(h[1] * 2 + .16, .08, .14), '#d9c7a4', [h[0], h[3], .02]], [G.box(.05, h[3] - h[2], .05), '#d9c7a4', [h[0], (h[2] + h[3]) / 2, 0]], [G.box(h[1] * 2, .05, .05), '#d9c7a4', [h[0], (h[2] + h[3]) / 2, 0]], ...[-1, 1].map(s => [G.box(.36, h[3] - h[2] + .05, .04), '#3f7376', [h[0] + s * (h[1] + .24), (h[2] + h[3]) / 2, .07], [0, 0, s * .03]]));
    else o.push([G.box(.1, h[3], .13), '#5d4631', [h[0] - h[1], h[3] / 2, .02]], [G.box(.1, h[3], .13), '#5d4631', [h[0] + h[1], h[3] / 2, .02]], [G.box(h[1] * 2 + .3, .12, .15), '#5d4631', [h[0], h[3], .02]]);
    return o; };
  const turnP = (parts, a, x, z) => mk(parts).applyMatrix4(new THREE.Matrix4().makeRotationY(a)).translate(x, 0, z);
  const tri = y => { const o = []; for (let i = 0; i < 5; i++) o.push(lv > 2 ? [G.box(4.3 - i * .86, .235, .16), rc(ROCK), [0, y + .11 + i * .225, 0], undefined, undefined, undefined, STONE] : [G.cyl(.12, .12, 4.3 - i * .86, 9), rc(LOGC), [0, y + .11 + i * .225, 0], [0, 0, 1.57], undefined, true, BARK]); return o; };
  const up = lv > 3 ? 2.4 : 0, gable = up ? [] : lv ? tri(2.35) : [...Array.from({ length: 5 }, (_, i) => [G.box(4.3 - i * .86, .235, .05), c(), [0, 2.46 + i * .225, 0]])];
  const front = turnP([...wall(W, [[0, .58, 0, 2.02], [1.42, .32, 1, 1.7]]), ...gable, [G.box(.62, .3, .04), '#d9c7a4', [-1.4, 1.75, .06], [0, 0, -.06]]], 0, 0, D), back = turnP([...wall(W, [[-.8, .36, 1, 1.7]]), ...gable], Math.PI, 0, -D);
  const left = turnP(wall(D, [[.2, .36, 1, 1.7]]), -Math.PI / 2, -W, 0), right = turnP(wall(D, []), Math.PI / 2, W, 0);
  const base = mk([...Array.from({ length: 14 }, (_, i) => [G.box(.318, .1, D * 2), c(), [-W + .17 + i * .328, .03, 0]]), ...[-1, 1].flatMap(x => [-1, 1].map(z => [G.box(.17, 2.5, .17), '#5d4631', [x * W, 1.25, z * D]])), ...Array.from({ length: 6 }, (_, i) => [G.box(.32, .08, 1.1), c(), [-.82 + i * .33, .03, D + .6]]), ...(lv > 1 ? [...Array.from({ length: 11 + (lv > 3 ? 8 : 0) }, (_, i) => [lumpy(G.box(.7 - (i % 2) * .06, .38, .72), .05, i), i % 2 ? '#7f7b75' : '#8f8a82', [W + .42, .19 + i * .37, -.9], undefined, undefined, undefined, STONE]), [G.box(.14, .24, .14), '#ffd98a', [.78, 1.8, D + .2]], [G.box(.2, .04, .2), '#3c4042', [.78, 1.94, D + .2]]] : [])]);
  const TILE_C = [['#8d9694', '#a3633f', '#7b8583', '#97705a', '#8d9694', '#b06a3f'], ['#6f543b', '#7d5f42', '#644a33', '#75583c', '#6b5038', '#7f6246'], ['#565b5e', '#4d5255', '#5e6366', '#50565a', '#595f61', '#4a4f52'], ['#9a4f38', '#a65a40', '#8f4833', '#a1553c', '#96502f', '#ab6045'], ['#4f7f72', '#578a7b', '#4a776b', '#5b8d80', '#527f74', '#48736a'], ['#b8753f', '#a8683a', '#c08048', '#b06f3c', '#a56536', '#bd7b44']][lv], RIB = ['#6d7674', '#4d3a28', '#3d4244', '#7a3c2a', '#3c665b', '#d8a648'][lv];
  let roof = mk([...[-1, 1].flatMap(s => [...Array.from({ length: 6 }, (_, i) => [G.box(2.95, .05, .86), TILE_C[(i + (s > 0 ? 2 : 0)) % 6], [s * 1.28, 2.98 + (i % 2) * .035, -2.15 + i * .86], [0, 0, s * -.49], undefined, undefined, lv && lv < 4 ? WOOD : METAL]), ...Array.from({ length: 13 }, (_, i) => [G.box(2.95, .035, .05), RIB, [s * 1.29, 3.03 + (Math.floor(i / 2) % 2) * .02, -2.4 + i * .4], [0, 0, s * -.49]])]), [G.box(.32, .09, 5.2), RIB, [0, 3.66, 0]], ...(lv ? Array.from({ length: 7 }, (_, i) => [-1, 1].map(s => [G.box(.06, .05, 5.16), RIB, [s * (.38 + i * .33), 3.51 - i * .176, 0], [0, 0, s * -.49]])).flat() : [[G.cyl(.11, .11, 1.3, 8), '#4a4f50', [1.2, 3.6, -1.1]], [G.cone(.2, .16, 8), '#4a4f50', [1.2, 4.32, -1.1]], [G.box(1.5, .09, .8), '#c9b07c', [-1.25, 3.09, .7], [0, .12, .49]]])]);
  if (up) {                                      // a whole second floor, hidden together with the roof when you are inside
    roof.translate(0, up, 0); const W2 = [[-1.1, .34, 3.2, 4.1], [1.1, .34, 3.2, 4.1]], S2 = [[0, .36, 3.2, 4.1]], pane = h => [[G.box(h[1] * 2, h[3] - h[2], .05), '#ffd98a', [h[0], (h[2] + h[3]) / 2, -.04]], [G.box(h[1] * 2 + .16, .09, .3), '#d9c7a4', [h[0], h[2], .02]], [G.box(h[1] * 2 + .16, .09, .3), '#d9c7a4', [h[0], h[3], .02]], [G.box(.05, h[3] - h[2], .1), '#5d4631', [h[0], (h[2] + h[3]) / 2, .02]]];
    const side = (len, h, a, x, z, t) => turnP([...solid(len, h, 2.45, 2.4 + up), ...h.flatMap(pane), ...(t ? tri(2.35 + up) : [])], a, x, z), parts = [roof, side(W, W2, 0, 0, D, 1), side(W, W2, Math.PI, 0, -D, 1), side(D, S2, -Math.PI / 2, -W, 0), side(D, S2, Math.PI / 2, W, 0), mk([[G.box(4.8, .14, 4.4), '#5d4631', [0, 2.44, 0]],
      ...(lv > 4 ? [...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 6.283; return [G.box(.3, .3, .2), rc(ROCK), [-1.45 + Math.cos(a) * .72, 7.55, -1.2 + Math.sin(a) * .72], [0, -a + 1.57, 0], undefined, undefined, STONE]; }).filter((_, i) => i % 2), [G.cyl(.78, .84, 3.2, 16), '#98958b', [-1.45, 5.85, -1.2], undefined, undefined, true, STONE], [G.cyl(.92, .8, .22, 16), '#b3aea1', [-1.45, 7.35, -1.2], undefined, undefined, true, STONE], [G.box(.22, .5, .1), '#ffd98a', [-1.45, 6.5, -.36]], [G.cyl(.03, .035, 2, 7), '#5d4631', [-1.45, 8.4, -1.2]], [G.box(.95, .5, .03), '#c0392b', [-.96, 9.05, -1.2], [0, .2, -.05], undefined, undefined, CLOTH]] : []),
      ...[-1, 1].map(s => [G.box(.32, 1.7, .03), lv > 4 ? '#c0392b' : '#3f7376', [s * 2, 3.55, D + .17], undefined, undefined, undefined, CLOTH])])];
    roof.dispose(); roof = joinG(parts);
  }
  if (lv) roof = joinG([roof, mk([...(lv ? [...[-1, 1].flatMap(s => [[G.cyl(.075, .085, 2.2, 9), '#5d4631', [s * 1.05, 1.1, D + 1.1]], [G.box(.07, .5, .09), '#5d4631', [s * .9, 2, D + 1.1], [0, 0, s * -.7]]]), [G.box(2.6, .07, 1.35), ['', '#6f543b', '#565b5e', '#9a4f38', '#4f7f72', '#b8753f'][lv], [0, 2.32, D + .72], [.16, 0, 0]]] : [])])]);
  const door = mk([...Array.from({ length: 5 }, (_, i) => [G.box(.205, 1.92, .05), (lv < 3 ? ['#6b8a6f', '#5f7d64', '#74937a'] : ['#5d4631', '#6b5038', '#54402c'])[i % 3], [.13 + i * .213, 1.02, 0]]), ...[.4, 1.65].map(y => [G.box(1.04, .12, .04), lv > 3 ? '#b8753f' : lv > 2 ? '#3c4042' : '#4b6650', [.555, y, .04], undefined, undefined, undefined, lv > 2 ? METAL : undefined]), [G.box(.1, 1.45, .04), '#4b6650', [.555, 1.02, .04], [0, 0, -.62]], [G.ball(.045, 6, 5), '#d8a648', [1, 1, .07]]]);
  return { W, D, base, roof, walls: [front, back, left, right], door };
};
const HOUSES = [], houseGeo = lv => HOUSES[lv] ||= makeHouse(lv); const SHACK = houseGeo(0);
const oreGeo = (c, c2) => mk([[boulder(3), '#6a6670', [0, .3, 0], undefined, [.86, .8, .84]], ...Array.from({ length: 11 }, (_, i) => [lumpy(G.ico(.17 + (i % 3) * .05, 0), .3, i), i % 3 ? c : c2, [Math.cos(i * 2.4) * .68 * (1 - i * .045), .22 + i * .085, Math.sin(i * 2.4) * .66 * (1 - i * .045)]])]);
Object.assign(geo, { coal: oreGeo('#17171c', '#2b2b33'), copper: oreGeo('#c46a35', '#4c9a86'), gold: oreGeo('#e8b62c', '#f6dc7a') });
function joinG(l) { const g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color', 'tx']) g.setAttribute(n, new THREE.Float32BufferAttribute(l.flatMap(x => Array.from(x.attributes[n].array)), 3)); return g; }
const joinShack = () => joinG([SHACK.base, SHACK.roof, ...SHACK.walls]);
Object.assign(buildGeo, {
  shelter: joinShack(),
  mat: mk([...Array.from({ length: 9 }, (_, i) => [G.box(.13, .05, 1.95), i % 2 ? '#8f8a4e' : '#7d7a42', [-.48 + i * .12, .05, 0], [0, 0, (i % 2) * .1], undefined, undefined, WOOD]), ...[-.7, 0, .7].map(z => [G.box(1.1, .03, .06), '#6b5a35', [0, .085, z]]), [G.cap(.1, .55), '#a59a60', [0, .13, -.8], [0, 0, 1.57], undefined, true, CLOTH]]),
  furnace: mk([...Array.from({ length: 26 }, (_, i) => [lumpy(G.box(.46, .3, .36), .2, i), i % 3 ? '#8f8a86' : '#6b666c', [Math.cos(i * .9) * (.62 - (i >> 3) * .1), .16 + (i >> 3) * .36, Math.sin(i * .9) * (.62 - (i >> 3) * .1)], [0, -i * .9 + 1.57, 0]]), [G.cyl(.42, .6, 1.4, 9), '#4c474d', [0, .7, 0]], [G.cyl(.2, .26, .7, 8), '#6b666c', [0, 1.7, 0]], [G.box(.5, .42, .12), '#1d1210', [0, .42, .62]]]),
  post: mk([[G.cyl(.07, .1, 1.7, 6), '#7b5433', [0, .8, 0]], [G.cyl(.15, .09, .25, 7), '#3a2a20', [0, 1.72, 0]], [lumpy(G.ico(.2, 0), .3, 2), '#8f8a86', [.12, .06, .05]], [lumpy(G.ico(.2, 0), .3, 3), '#8f8a86', [-.1, .06, .1]]]),
  barrel: mk([[G.cyl(.4, .34, .5, 11), '#96683c', [0, .75, 0]], [G.cyl(.34, .4, .1, 11), '#96683c', [0, 1.04, 0]], [G.cyl(.4, .33, .5, 11), '#8a5f37', [0, .27, 0], [3.14, 0, 0]], [G.cyl(.415, .415, .07, 11), '#d9824a', [0, .5, 0]], [G.cyl(.385, .385, .06, 11), '#d9824a', [0, .92, 0]], [G.cyl(.3, .3, .02, 11), '#58c7ea', [0, 1.095, 0]]])
});
Object.assign(toolGeo, {
  shovel: mk([[G.cyl(.02, .023, .92, 8), '#8a6440', [0, .22, 0], undefined, undefined, true, WOOD], [G.cyl(.018, .018, .17, 8), '#75522f', [0, -.25, 0], [0, 0, 1.57], undefined, true, WOOD], [G.cyl(.03, .024, .16, 8), '#70777a', [0, .66, 0], undefined, undefined, true, METAL], [G.box(.2, .2, .018), '#878e91', [0, .8, 0], undefined, undefined, undefined, METAL], [G.cyl(.1, .1, .018, 14), '#878e91', [0, .9, 0], [1.57, 0, 0], [1, 1, 1.25], undefined, METAL], [G.box(.014, .24, .026), '#6b7174', [0, .8, -.006], undefined, undefined, undefined, METAL]]),
  pick: mk([[G.cyl(.024, .028, .8, 6), '#8a5f37', [0, .16, 0]], [G.cone(.055, .4, 5), '#a9adb0', [0, .5, -.2], [-1.75, 0, 0]], [G.cone(.055, .4, 5), '#a9adb0', [0, .5, .2], [1.75, 0, 0]], [G.box(.08, .1, .12), '#d8c566', [0, .5, 0]]]),
  cspear: mk([[G.cyl(.022, .026, 1.75, 6), '#6f4526', [0, .3, 0]], [G.cone(.07, .42, 4), '#e8894a', [0, 1.36, 0]], [G.box(.24, .05, .04), '#e8894a', [0, 1.12, 0]], [G.cyl(.032, .032, .14, 6), '#3fa58c', [0, 1.05, 0]]]),
  gsword: mk([[G.box(.025, .95, .09), '#ffd23f', [0, .68, 0]], [G.cone(.064, .16, 4), '#ffe88a', [0, 1.23, 0], [0, .785, 0], [.3, 1, 1]], [G.box(.06, .06, .3), '#b8801f', [0, .2, 0]], [G.cyl(.026, .026, .24, 6), '#5b2f22', [0, .06, 0]], [G.ico(.05, 0), '#ee5038', [0, -.08, 0]]]),
  bow: mk([...Array.from({ length: 7 }, (_, i) => { const a = (i - 3) * .3; return [G.cyl(.018, .018, .24, 5), '#8a5f37', [0, Math.sin(a) * .75 + .05, -Math.cos(a) * .55 + .35], [a, 0, 0]]; }), [G.cyl(.005, .005, 1.18, 3), '#f6efdf', [0, .05, .01]]]),
  lantern: mk([[G.cyl(.09, .1, .04, 8), '#d9824a', [0, -.3, 0]], [G.cyl(.07, .07, .18, 8), '#ffe9a0', [0, -.19, 0]], [G.cone(.11, .1, 8), '#d9824a', [0, -.05, 0]], [G.cyl(.012, .012, .1, 4), '#4a4f50', [0, .03, 0]]])
});
const arrowGeo = mk([[G.cyl(.012, .012, .7, 4), '#c9a06a', [0, 0, 0], [1.57, 0, 0]], [G.cone(.03, .1, 4), '#a9adb0', [0, 0, -.38], [-1.57, 0, 0]], [G.box(.07, .005, .12), '#ee5038', [0, 0, .3]]]);
const boatGeo = [
  mk([[G.box(.18, .16, 5), '#8d6841', [0, .16, 0]], ...[-1.4, 0, 1.4].flatMap(z => [-1, 1].map(s => [G.box(.08, .95, .1), '#a17a4e', [s * .72, .55, z], [0, 0, s * -.55]])), ...[-1.6, 1.6].map(z => [G.cyl(.14, .14, 2.4, 6), '#6f4526', [0, .02, z], [0, 0, 1.57]])]),
  mk([[G.box(1.5, .1, 4), '#a17a4e', [0, .3, .3]], ...plank(.45, .78, 3.9, '#b4884f'), ...plank(.75, .88, 4, '#c99f68'), ...plank(1.03, .97, 4.1, '#ee5038'), [G.box(1.9, .95, .1), '#b4884f', [0, .72, 2.36]], [G.box(1.8, .07, .4), '#8d6841', [0, .85, 1.5]], [G.box(1.7, .07, .4), '#8d6841', [0, .85, -.9]]]),
  mk([[G.cyl(.07, .1, 4.6, 7), '#8a6440', [0, 2.6, -.4]], [G.cyl(.05, .05, 2.9, 6), '#8a6440', [0, 1.55, .95], [1.57, 0, 0]], [G.box(.06, .07, 2.2), '#8a6440', [1.25, 1.12, .8], [.1, 0, 0]], [G.box(.05, .5, .22), '#8a6440', [1.25, .98, 1.95], [.1, 0, 0]]]),
  (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 4.7, -.32, 0, 1.65, -.3, .4, 2.6, .9, 0, 1.65, -.3, 0, 1.62, 2.3, .4, 2.6, .9, 0, 1.62, 2.3, 0, 4.7, -.32, .4, 2.6, .9], 3)); g.computeVertexNormals(); return mk([[g, '#fff6e0'], [G.box(.5, .3, .02), '#ee5038', [0, 4.75, -.1], [0, 1.57, 0]]]); })(),
  mk([[G.box(.6, .5, .5), '#a8763f', [-.35, .6, 1.9]], [G.cyl(.24, .24, .55, 9), '#6f4526', [.4, .62, 1.9]], [lumpy(G.ico(.25, 1), .2, 3), '#d9b981', [0, .55, -1.5]]])
];

/* ---------- world ---------- */
const SIZE = 440, SEG = 200, TILE = 44, CELL = SIZE / SEG, half = SIZE / 2;
const world = new THREE.Group(); scene.add(world);
const H = new Float32Array((SEG + 1) ** 2);
let summit, ponds, peaks, chunks, ground, spawn, res, fires = [], built = [], drops = [], wreck, ruin, boatG, boat;
const heightTex = new THREE.DataTexture(new Uint16Array((SEG + 1) ** 2 * 4), SEG + 1, SEG + 1, THREE.RGBAFormat, THREE.HalfFloatType);
heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter;
const ridge = (x, z) => 1 - Math.abs(noise(x, z) * 2 - 1);
function rawHeight(x, z) {
  const r = Math.hypot(x, z) / 200 + (noise(x * .012 + 9, z * .012) - .5) * .42, s = smooth(1.2, .5, r);
  let h = lerp(-9, 5.2, s) + (noise(x * .03, z * .03) + noise(x * .08, z * .08) * .35) * 6 * s * s;
  for (const m of peaks) {                     // mountains: broad cones cut by ridges
    const d = Math.hypot(x - m.x, z - m.z) / m.r; if (d > 1.6) continue;
    h += m.h * Math.exp(-d * d * 2.2) * (d < .12 ? 1 : lerp(1, .55 + ridge(x * .035 + m.x, z * .035) * .62, smooth(.12, .5, d)));
  }
  return isle === 'green' ? h : reshape(x, z, h, r);
}
/* Caves sit far to the east of the island (x above 500), one every 1000 m, and are reached through mine entrances. */
const CN = 74, CC = 1.4, CH = CN * CC / 2; let caves = [];
const caveOf = x => x > 500 ? caves[Math.round(x / 1000) - 1] : null;
function caveGrid(c, A, x, z) { const u = clamp((x - c.x + CH) / CC, 0, CN - .001), v = clamp((z + CH) / CC, 0, CN - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, w = CN + 1; return lerp(lerp(A[j * w + i], A[j * w + i + 1], a), lerp(A[(j + 1) * w + i], A[(j + 1) * w + i + 1], a), b); }
const wallDist = (x, z) => { const c = caveOf(x); return c ? caveGrid(c, c.F, x, z) : -99; };   // below zero means open space
function buildCave(i, seed) {
  const R = rng(seed * 7 + i * 131 + 3), c = { i, x: (i + 1) * 1000, F: new Float32Array((CN + 1) ** 2), lo: new Float32Array((CN + 1) ** 2), hi: new Float32Array((CN + 1) ** 2) };
  const nodes = [{ x: 0, z: 40, r: 4.2, d: 0 }], segs = [];
  for (let t = 0; t < 300 && nodes.length < 9; t++) { const p = R() < .6 ? nodes.at(-1) : nodes[Math.floor(R() * nodes.length)], a = R() * 6.28, l = 14 + R() * 8, x = p.x + Math.cos(a) * l, z = p.z + Math.sin(a) * l; if (Math.abs(x) > 41 || Math.abs(z) > 41 || nodes.some(n => Math.hypot(n.x - x, n.z - z) < 12.5)) continue; const n = { x, z, r: 4.2 + R() * 3.4, d: p.d + l }; segs.push([p, n]); nodes.push(n); }
  for (let j = 0, n = 0; j <= CN; j++) for (let k = 0; k <= CN; k++, n++) {
    const x = k * CC - CH, z = j * CC - CH; let d = 99; for (const q of nodes) d = Math.min(d, Math.hypot(x - q.x, z - q.z) - q.r);
    for (const [a, b] of segs) { const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1); d = Math.min(d, Math.hypot(x - a.x - ex * t, z - a.z - ez * t) - 2.6); }
    d += (noise(x * .3 + i * 50, z * .3) - .5) * 1.7; const w = smooth(-1.5, 1.3, d), g = noise(x * .16 + i * 9, z * .16) * 1.3; c.F[n] = d; c.lo[n] = g + w * 3.2; c.hi[n] = lerp(3.5 + g + clamp(-d, 0, 6) * .7 + noise(x * .5, z * .5) * 1.3, g + 3, w);
  }
  c.exit = { x: c.x, z: 43 }; c.start = { x: c.x, z: 37 }; c.nodes = nodes; c.group = new THREE.Group(); c.group.visible = false; world.add(c.group);
  const P0 = [], C0 = [], col = new THREE.Color(), base = ['#77717a', '#7a7268', '#6c7276'][i % 3], W = CN + 1, pt = (A, k, j) => [c.x + k * CC - CH, A[j * W + k], j * CC - CH];
  for (let j = 0; j < CN; j++) for (let k = 0; k < CN; k++) {
    const n = j * W + k; if (Math.min(c.F[n], c.F[n + 1], c.F[n + W], c.F[n + W + 1]) > 1.5) continue;
    for (const [A, up] of [[c.lo, 1], [c.hi, 0]]) { const a = pt(A, k, j), b = pt(A, k, j + 1), e = pt(A, k + 1, j + 1), d = pt(A, k + 1, j); for (const t of up ? [[a, b, d], [b, e, d]] : [[a, d, b], [b, d, e]]) { P0.push(...t.flat()); col.set(base).offsetHSL(0, 0, R() * .07 - .05 - (up ? 0 : .06)); if (up && c.F[n] < -1.8) col.lerp(new THREE.Color('#8a7d68'), .35); for (let v = 0; v < 3; v++) C0.push(col.r, col.g, col.b); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C0, 3)); g.setAttribute('tx', new THREE.Float32BufferAttribute(Array.from({ length: P0.length }, (_, i) => i % 3 === 2 ? STONE : 0), 3)); g.computeVertexNormals(); smoothNormals(g);
  const deco = [], glowP = [], spot = (lo, hi) => { for (let t = 0; t < 400; t++) { const x = c.x + (R() - .5) * 92, z = (R() - .5) * 92, d = wallDist(x, z); if (d > lo && d < hi && Math.hypot(x - c.exit.x, z - c.exit.z) > 6) return { x, z, y: caveGrid(c, c.lo, x, z), top: caveGrid(c, c.hi, x, z), deep: Math.hypot(x - c.start.x, z - c.start.z) }; } return null; };
  c.spot = spot; caves[i] = c;
  for (let t = 0; t < 46; t++) { const p = spot(-3.5, -.4); if (!p) continue; const h = .5 + R() * 1.3; if (R() < .55) deco.push([G.cone(.16 + h * .14, h, 5), base, [p.x, p.top - h / 2 + .15, p.z], [3.14, R(), 0]]); else if (wallDist(p.x, p.z) > -1.3) deco.push([G.cone(.18 + h * .13, h, 5), base, [p.x, p.y + h / 2 - .1, p.z]]); }
  const tint = ['#5cf0d0', '#8ab8ff', '#c79bff'][i % 3]; for (let t = 0; t < 34; t++) { const p = spot(-1.6, -.2); if (!p) continue; for (let q = 0; q < 3; q++) { const x = p.x + R() * .5, z = p.z + R() * .5, h = .15 + R() * .25, y = caveGrid(c, c.lo, x, z); deco.push([G.cyl(.02, .03, h, 4), '#d8d0c0', [x, y + h / 2, z]]); glowP.push([G.ball(.07 + R() * .05, 6, 3, 1.6), tint, [x, y + h, z]]); } }
  for (const s of [-1, 1]) deco.push([G.cyl(.13, .15, 3.1, 6), '#7b5433', [c.x + s * 1.5, c.lo[Math.round((43 + CH) / CC) * W + Math.round(CH / CC)] + 1.2, 42.4]]);
  const y0 = caveGrid(c, c.lo, c.x, 41); deco.push([G.box(3.6, .26, .28), '#7b5433', [c.x, y0 + 2.75, 42.4]]); glowP.push([G.box(2.9, 2.9, .1), '#e9f7ff', [c.x, y0 + 1.35, 42.9]]);
  for (const [geoM, m] of [[g, vc], [mk(deco), vc], [mk(glowP), glowVC]]) { const o = mesh(geoM, m); o.castShadow = false; o.userData.own = 1; c.group.add(o); }
  return c;
}
const glowVC = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const entranceGeo = mk([...Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return [boulder(i + 20, 10, 3), ['#827c76', '#6d6a6c', '#8d8780'][i % 3], [Math.cos(a) * 2.5, Math.sin(a) * 2.7 + .1, -.3 - (i % 2) * .3], [0, i, 0], [1 + (i % 3) * .2, 1 + (i % 2) * .2, 1.1]]; }), [boulder(33, 14, 5), '#78736f', [0, .9, -2.7], undefined, [3.6, 3.3, 2.8]], [G.box(3.3, 3, .1), '#07090c', [0, 1.4, .05]],
  ...[-1, 1].map(s => [G.cyl(.14, .17, 2.9, 6), '#8a6440', [s * 1.45, 1.4, .5], [0, 0, s * .06]]), [G.box(3.6, .26, .28), '#7b5433', [0, 2.8, .5], [0, 0, .03]], [G.box(.22, .32, .22), '#ffd98a', [1.1, 2.4, .6]], ...[0, 1, 2, 3].map(i => [G.box(1.5, .06, .18), '#7b5433', [0, .04, .8 + i * .6]]), ...[-1, 1].map(s => [G.box(.07, .08, 2.6), '#8a8f92', [s * .5, .1, 1.6]])]);
const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true }), groundU = { uGc: { value: [[.40, .31, .19], [.68, .56, .375], [.055, .075, .02], [.30, .35, .105], [.045, .032, .018], [.27, .19, .095], [.10, .095, .09], [.47, .44, .40]].map(c => new THREE.Vector3(...c)) }, uEmb: { value: 0 }, uStreet: { value: 0 }, uT: wind };
groundMat.onBeforeCompile = s => {
  s.uniforms.uG = { value: groundTex }; Object.assign(s.uniforms, groundU); s.vertexShader = 'attribute vec3 sp;varying vec3 vSp,vW,vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSp=sp;vW=position;vWn=normal;');
  s.fragmentShader = 'uniform sampler2D uG;uniform vec3 uGc[8];uniform float uEmb,uStreet,uT;varying vec3 vSp,vW,vWn;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec4 a=texture2D(uG,vW.xz*.31),b=texture2D(uG,vW.zx*.071+.37);float cl=texture2D(uG,vec2(vW.x+vW.z,vW.y*1.3)*.16).a,st=smoothstep(.93,.75,normalize(vWn).y);vec4 q=a*.66+b*.34;q.a=mix(q.a,cl,st*.7);
    float g=smoothstep(.25,.75,vSp.x+(b.r-.5)*.7+(a.g-.4)*.3),f=smoothstep(.25,.8,vSp.y+(b.a-.5)*.8),k=smoothstep(.3,.65,vSp.z+(b.a-.5)*.6);
    vec3 sand=mix(uGc[0],uGc[1],q.r)*mix(.55,1.,smoothstep(.05,.55,vW.y+(b.r-.5)*.3)),gr=mix(uGc[2],uGc[3],q.g),li=mix(uGc[4],uGc[5],q.b),ro=mix(uGc[6],uGc[7],q.a);
    vec3 cc=mix(sand,gr,g);cc=mix(cc,mix(li,gr,.3),f);cc=mix(cc,ro,k);
    if(uStreet>.5){vec2 sd=abs(fract(vW.xz/27.+.5)-.5)*27.;float s1=min(sd.x,sd.y),al=sd.x<sd.y?vW.z:vW.x,on=smoothstep(4.1,3.7,s1)*smoothstep(8.5,7.,vW.y)*smoothstep(.86,.93,normalize(vWn).y);vec3 rd=mix(vec3(.05),vec3(.15,.148,.14),q.a)*(1.-.45*smoothstep(.62,.7,b.a));rd=mix(rd,vec3(.55,.52,.42),smoothstep(.16,.1,s1)*step(.5,fract(al*.22))*smoothstep(.7,.4,b.g)*.7);rd=mix(rd,vec3(.36,.35,.32)*(.5+q.a*.7),smoothstep(3.1,3.2,s1));cc=mix(cc,rd,on*smoothstep(.78,.55,b.r*.6+a.g*.4));}
    float hgt=mix(mix(mix(q.r,q.g,g),q.b,f),q.a,k),bmp=mix(mix(.016,.05,max(g,f)),.14,k)*clamp(1.2-length(vViewPosition)*.02,0.,1.);diffuseColor.rgb*=cc;`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    if(uEmb>.5){float n1=texture2D(uG,vW.xz*.021+.13).b,g1=texture2D(uG,vW.xz*.043).a+texture2D(uG,vW.zx*.029).b*.8,cr=smoothstep(.022,.004,abs(g1-.9))*smoothstep(.42,.62,n1)*smoothstep(1.2,3.,vW.y);totalEmissiveRadiance+=vec3(1.,.22,.03)*cr*(.55+.35*sin(uT*1.1+vW.x*.3+vW.z*.2));}`);
};
function groundNormals(t) { const p = t.geometry.attributes.position, n = t.geometry.attributes.normal, w = SEG + 1; for (let i = 0; i < p.count; i++) { const a = Math.round((p.getX(i) + half) / CELL), b = Math.round((p.getZ(i) + half) / CELL), h = (x, z) => H[clamp(z, 0, SEG) * w + clamp(x, 0, SEG)], dx = h(a - 1, b) - h(a + 1, b), dz = h(a, b - 1) - h(a, b + 1), l = Math.hypot(dx, 2 * CELL, dz); n.setXYZ(i, dx / l, 2 * CELL / l, dz / l); } n.needsUpdate = true; }
function flatten(x, z, r1, r2) {               // levels the ground for a building and redraws what stands on it
  const y = heightAt(x, z), hitTile = b => b.min.x < x + r2 + 2 && b.max.x > x - r2 - 2 && b.min.z < z + r2 + 2 && b.max.z > z - r2 - 2;
  for (let j = Math.floor((z - r2 + half) / CELL); j <= (z + r2 + half) / CELL + 1; j++) for (let i = Math.floor((x - r2 + half) / CELL); i <= (x + r2 + half) / CELL + 1; i++) if (i >= 0 && j >= 0 && i <= SEG && j <= SEG) { const n = j * (SEG + 1) + i; H[n] = lerp(y, H[n], smooth(r1, r2, Math.hypot(i * CELL - half - x, j * CELL - half - z))); }
  for (const t of ground) { t.geometry.boundingBox || t.geometry.computeBoundingBox(); if (!hitTile(t.geometry.boundingBox)) continue; const p = t.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, H[Math.round((p.getZ(i) + half) / CELL) * (SEG + 1) + Math.round((p.getX(i) + half) / CELL)]); p.needsUpdate = true; groundNormals(t); t.geometry.computeBoundingSphere(); }
  for (const o of res) if (Math.hypot(o.x - x, o.z - z) < r2 + 1) { o.y = heightAt(o.x, o.z) - .06; place(o); }
  for (const c of chunks.values()) if (Math.hypot(c.x - x, c.z - z) < TILE + r2) for (const m of c.deco) { for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M4); const e = M4.elements, d = Math.hypot(e[12] - x, e[14] - z); if (d < r2 + 1 && e[13] > -40) { e[13] = d < r1 ? -50 : heightAt(e[12], e[14]) - .03; m.setMatrixAt(i, M4); } } m.instanceMatrix.needsUpdate = true; }
  for (const b of built) if (Math.hypot(b.x - x, b.z - z) < r2) { b.y = heightAt(b.x, b.z); b.m.position.y = b.y; }
}
function clearRes(x, z, r) { for (const o of res) if (Math.hypot(o.x - x, o.z - z) < r) { o.gone = 1e9; place(o); gridDel(o); } }
function heightAt(x, z) {                      // matches the triangles of the drawn ground exactly
  const cv = caveOf(x); if (cv) return caveGrid(cv, cv.lo, x, z);
  const u = clamp((x + half) / CELL, 0, SEG - .001), v = clamp((z + half) / CELL, 0, SEG - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, w = SEG + 1;
  const h00 = H[j * w + i], h10 = H[j * w + i + 1], h01 = H[(j + 1) * w + i], h11 = H[(j + 1) * w + i + 1];
  return a + b < 1 ? h00 + a * (h10 - h00) + b * (h01 - h00) : h11 + (1 - a) * (h01 - h11) + (1 - b) * (h10 - h11);
}
const slopeAt = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
const grid = new Map(), key = (x, z) => (Math.floor(x / 4) + 500) * 1000 + Math.floor(z / 4) + 500;
const gridAdd = o => { const k = key(o.x, o.z); (grid.get(k) || grid.set(k, []).get(k)).push(o); };
const gridDel = o => { const l = grid.get(key(o.x, o.z)), i = l ? l.indexOf(o) : -1; if (i >= 0) l.splice(i, 1); };
function near(x, z, r, f) { for (let i = -r; i <= r; i += 4) for (let j = -r; j <= r; j += 4) { const l = grid.get(key(x + i, z + j)); if (l) for (const o of l) f(o); } }
const rocky = k => !!(TYPES[k].give.stone || TYPES[k].pick);
const TYPES = {
  palm: { label: 'Chop palm', hp: 5, tool: 'axe', give: { wood: 3, coconut: 1 }, rad: .3, back: 3, meshes: ['palmT1', 'palmC1'], lo: ['palmLT1', 'palmLC1'] },
  palmB: { label: 'Chop palm', hp: 5, tool: 'axe', give: { wood: 3, coconut: 1 }, rad: .3, back: 3, meshes: ['palmT2', 'palmC2'], lo: ['palmLT2', 'palmLC2'] },
  tree: { label: 'Chop tree', hp: 7, tool: 'axe', give: { wood: 3 }, rad: .42, back: 4, meshes: ['treeT', 'treeC'], lo: ['treeLT', 'treeLC'] },
  tall: { label: 'Chop tree', hp: 7, tool: 'axe', give: { wood: 3 }, rad: .42, back: 4, meshes: ['tallT', 'tallC'], lo: ['tallLT', 'tallLC'] },
  rock: { label: 'Break rock', hp: 5, tool: 'axe', give: { stone: 4 }, rad: .95, back: 3, meshes: ['rock'], lo: ['rockLo'] },
  basalt: { label: 'Break rock', hp: 6, tool: 'axe', give: { stone: 6 }, rad: .95, back: 3, meshes: ['basalt'], lo: ['basaltLo'] },
  bush: { label: 'Pick fruit', hp: 1, give: { fruit: 3 }, rad: 0, back: 2, meshes: ['bush', 'fruit'] },
  fibre: { label: 'Gather fibre', hp: 1, give: { fibre: 2 }, rad: 0, back: 2, meshes: ['fibre'] },
  coal: { label: 'Mine coal', hp: 4, tool: 'pick', pick: 1, give: { coal: 3 }, rad: .75, back: 4, meshes: ['coal'] },
  copper: { label: 'Mine copper', hp: 6, tool: 'pick', pick: 1, give: { copper: 2 }, rad: .75, back: 4, meshes: ['copper'] },
  gold: { label: 'Mine gold', hp: 8, tool: 'pick', pick: 1, give: { gold: 2 }, rad: .75, back: 5, meshes: ['gold'] },
  drift: { label: 'Take driftwood', hp: 1, give: { wood: 2 }, rad: 0, back: 1, meshes: ['drift'] }
};
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
function place(o, sc = o.s, tilt = 0) {
  const k = o.l; if (!!o.gone !== !!o.was) { o.was = !!o.gone; stumpAt = null; if (o.gone && o.cut) mend(o); if (!o.gone) { const f = logs.find(q => q.o === o); if (f) dropLog(f); } }
  M4.compose(V(o.x, o.y, o.z), Q.setFromEuler(E.set(tilt, o.r, tilt * .6)), V(sc, sc, sc));
  k.meshes.forEach((m, i) => {
    const on = !o.cut && !(o.gone && (o.type !== 'bush' || i === 1));
    m.setMatrixAt(o.i, on ? M4 : ZERO); m.instanceMatrix.needsUpdate = true;
  }); if (o.cut) { o.cut.g.position.set(o.x, o.y, o.z); o.cut.g.quaternion.copy(Q); }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const a0 = b => b.a;
let cullIn = 0;
function cull(dt) {
  if ((cullIn -= dt) > 0) return; cullIn = .25; const less = [1, .75, .6, .45][detail], near = (isTouch ? 52 : 85) * less, small = (isTouch ? 66 : 90) * less, end = scene.fog.far + TILE * .7;
  for (const c of chunks.values()) { const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z); for (const m of c.near) m.visible = d < near; for (const m of c.far) m.visible = d >= near && d < end; for (const m of c.small) m.visible = d < small; }
}
function buildWorld(seed) {
  world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) o.geometry.dispose(); });
  clearBreaks(); world.clear(); grid.clear(); caves = []; fires = []; built = []; drops = []; noiseSeed = seed;
  const R = rng(seed), ang = R() * 6.28;
  const at = (a, d) => ({ x: Math.cos(ang + a) * d, z: Math.sin(ang + a) * d });
  summit = { ...at(0, 52), y: 0 }; peaks = [{ ...summit, h: 44, r: 62 }, { ...at(.95, 78), h: 27, r: 42 }, { ...at(-1, 84), h: 31, r: 45 }, { ...at(2.6, 62), h: 17, r: 34 }];
  ponds = [[1.75, 88], [3.55, 92], [4.5, 78], [2.75, 118]].map(([a, d]) => { const p = { ...at(a, d), r: 6 }; p.y = Math.max(1.6, rawHeight(p.x, p.z) - .3); return p; });
  summit.y = rawHeight(summit.x, summit.z) - .5;
  const tex = heightTex.image.data, hf = THREE.DataUtils.toHalfFloat;
  for (let j = 0, n = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++, n++) {
    const x = i * CELL - half, z = j * CELL - half; let h = rawHeight(x, z);
    h = lerp(summit.y, h, smooth(4, 12, Math.hypot(x - summit.x, z - summit.z)));
    for (const p of ponds) { const d = Math.hypot(x - p.x, z - p.z); h = lerp(lerp(p.y - 1.4, p.y + .5, smooth(3, 8, d)), h, smooth(8.5, 17, d)); }
    H[n] = h; tex[n * 4] = hf(clamp(h, -20, 60));
  }
  heightTex.needsUpdate = true;
  // ground
  const kinds3 = (x, z, h) => {                 // how much grass, forest floor and bare rock grows here
    const n = noise(x * .06 + 40, z * .06), st = slopeAt(x, z); let g = smooth(1.5, 2.9, h + n * 1.5), f = smooth(4.2, 7, h + n * 3) * smooth(.24, .46, noise(x * .035 + 70, z * .035) + n * .12), k = Math.max(smooth(.62, .95, st), smooth(17, 24, h + n * 7));
    for (const q of ponds) { const d = smooth(7.8, 5.6, Math.hypot(x - q.x, z - q.z)); g *= 1 - d; f = Math.max(f * (1 - d), d * .7); k *= 1 - d; } return [g, f, k];
  };
  const g0 = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2), p0 = g0.attributes.position;
  for (let i = 0; i < p0.count; i++) p0.setY(i, H[i]);
  const g = g0.toNonIndexed(); g.computeVertexNormals();
  const p = g.attributes.position, sp = new Float32Array(p.count * 3), tint3 = new Float32Array(p.count * 3), memo = new Map();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), id = Math.round((z + half) / CELL) * (SEG + 1) + Math.round((x + half) / CELL); let v = memo.get(id); if (!v) { const t = .82 + noise(x * .045 + 11, z * .045) * .36; memo.set(id, v = [...kinds3(x, z, p.getY(i)), t, t * (.97 + noise(x * .02, z * .02 + 50) * .08), t]); } sp.set(v.slice(0, 3), i * 3); tint3.set(v.slice(3), i * 3); }
  ground = []; g0.dispose(); const tiles = new Map();         // cut into tiles so that ground out of view costs nothing
  for (let i = 0; i < p.count; i += 3) { const k = Math.floor((p.getX(i) + p.getX(i + 1) + half * 2) / 176) * 9 + Math.floor((p.getZ(i) + p.getZ(i + 1) + half * 2) / 176); (tiles.get(k) || tiles.set(k, []).get(k)).push(i); }
  for (const list of tiles.values()) {
    const tg = new THREE.BufferGeometry(); for (const [name, src] of [['position', p.array], ['normal', g.attributes.normal.array], ['color', tint3], ['sp', sp]]) { const a = new Float32Array(list.length * 9); list.forEach((i, n) => a.set(src.subarray(i * 3, i * 3 + 9), n * 9)); tg.setAttribute(name, new THREE.BufferAttribute(a, 3)); }
    const t = mesh(tg, groundMat); t.castShadow = false; groundNormals(t); t.userData.own = 1; world.add(t); ground.push(t);
  }
  g.dispose();
  // starting beach: walk outward until the ground meets the sea
  const sa = ang + Math.PI + (R() - .5); let d = 90;
  while (d < 214 && heightAt(Math.cos(sa) * d, Math.sin(sa) * d) > 1) d += .5;
  spawn = { x: Math.cos(sa) * (d - 1.5), z: Math.sin(sa) * (d - 1.5), a: sa };
  // things to gather
  res = [];
  const add = (type, x, z, s) => { const o = { type, x, z, y: heightAt(x, z) - (type === 'drift' ? 0 : .06), s, r: R() * 6.28, hp: TYPES[type].hp, id: res.length, rad: TYPES[type].rad * s }; res.push(o); gridAdd(o); };
  const free = (x, z, gap) => { let ok = Math.hypot(x - summit.x, z - summit.z) > 9 && Math.hypot(x - spawn.x, z - spawn.z) > 4; for (const q of ponds) if (Math.hypot(x - q.x, z - q.z) < 7.5) ok = false; if (ok) near(x, z, 4, o => { if (Math.hypot(o.x - x, o.z - z) < gap) ok = false; }); return ok; };
  const scatter = (n, gap, test, make) => { for (let t = 0, k = 0; t < n * 30 && k < n; t++) { const x = (R() - .5) * 400, z = (R() - .5) * 400, h = heightAt(x, z); if (h > .5 && test(h, x, z, slopeAt(x, z)) && free(x, z, gap)) { make(x, z, h); k++; } } };
  scatter(900, 2.6, (h, x, z, s) => h > 1.2 && h < 7.5 && s < .6 && noise(x * .035, z * .035) > .27, (x, z) => add(R() < .5 ? 'palm' : 'palmB', x, z, .85 + R() * .4));
  scatter(1900, 2.9, (h, x, z, s) => h > 3.9 && h < 25 && s < .85 && noise(x * .035 + 70, z * .035) > .27, (x, z) => add(R() < .62 ? 'tree' : 'tall', x, z, .85 + R() * .5));
  scatter(290, 2.6, h => h > .8, (x, z, h) => add(h > 15 ? 'basalt' : 'rock', x, z, .7 + R() * (h > 15 ? 1 : .6)));
  scatter(230, 1.9, (h, x, z, s) => h > 2 && h < 20 && s < .7, (x, z) => add('bush', x, z, .9 + R() * .4));
  scatter(420, 1.4, h => h > 1.6 && h < 20, (x, z) => add('fibre', x, z, .85 + R() * .4));
  scatter(130, 2.5, h => h < 1.5, (x, z) => add('drift', x, z, .9 + R() * .4));
  // enough to start with right by the wreck
  const by = (type, a, r) => { const x = spawn.x + Math.cos(sa + a) * r, z = spawn.z + Math.sin(sa + a) * r; if (heightAt(x, z) > .3) add(type, x, z, 1); };
  by('drift', 1.7, 5); by('drift', -1.8, 6); by('rock', 2.5, 8); by('fibre', -2.6, 8); by('fibre', 2.9, 10);
  // plants and rocks are drawn in square chunks: detailed close by, simpler far away, not at all out of view
  chunks = new Map(); const tint = new THREE.Color();
  const chunk = (x, z) => { const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = i * 100 + j; return chunks.get(k) || chunks.set(k, { x: (i + .5) * TILE, z: (j + .5) * TILE, y: heightAt((i + .5) * TILE, (j + .5) * TILE), by: {}, near: [], far: [], small: [], deco: [] }).get(k); };
  const deco = new Map();
  for (let i = 0; i < 3; i++) {                // caves draw on their own random numbers, so the rest of the island is unchanged
    const c = buildCave(i, seed), ore = (type, n, deep) => { for (let k = 0, t = 0; k < n && t < n * 12; t++) { const p = c.spot(-2.1, -1); if (!p || p.deep < deep) continue; let ok = true; near(p.x, p.z, 4, o => { if (Math.hypot(o.x - p.x, o.z - p.z) < 2.6) ok = false; }); if (ok) { const o = { type, x: p.x, z: p.z, y: p.y - .1, s: .8 + (t % 4) * .1, r: t * 1.3, hp: TYPES[type].hp, id: res.length, rad: TYPES[type].rad }; res.push(o); gridAdd(o); k++; } } };
    ore('gold', 5, 34); ore('copper', 9, 16); ore('coal', 11, 8); ore('rock', 5, 5);
  }
  for (const o of res) { const c = chunk(o.x, o.z), l = c.by[o.type] ||= { list: [] }; o.i = l.list.push(o) - 1; o.l = l; }
  for (const [name, n, lo, hi] of [['tuft', isTouch ? 9000 : 17000, 1.9, 19], ['fern', isTouch ? 1700 : 3200, 3.6, 21]])
    for (let t = 0, k = 0; t < n * 5 && k < n; t++) { const x = (R() - .5) * 390, z = (R() - .5) * 390, h = heightAt(x, z); if (h < lo || h > hi || noise(x * .12, z * .12 + 30) < .4 || ponds.some(q => Math.hypot(x - q.x, z - q.z) < 6)) continue; const s = .7 + R() * .8; const c = chunk(x, z); if (!deco.has(c)) deco.set(c, { tuft: [], fern: [] }); deco.get(c)[name].push([x, h - .03, z, R() * 6.28, s]); k++; }
  { const R2 = rng(seed + 5); for (const [name, n] of [['weed', 900], ['coral', 420]]) for (let k = 0, t = 0; k < n && t < n * 14; t++) { const a = R2() * 6.28, d = 120 + R2() * 98, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z); if (h > -2.1 || noise(x * .07 + 90, z * .07) < .42) continue; const c = chunk(x, z), s = .8 + R2() * .9; if (!deco.has(c)) deco.set(c, {}); (deco.get(c)[name] ||= []).push([x, h - .05, z, R2() * 6.28, s]); k++; } }
  for (const c of chunks.values()) {
    const im = (gName, mat, n, list, shadow) => { const m = new THREE.InstancedMesh(geo[gName], mat, n); m.castShadow = shadow; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(V(c.x, c.y + 3, c.z), TILE * .71 + 16); m.visible = false; list.push(m); world.add(m); return m; };
    for (const type in c.by) {
      const l = c.by[type], n = l.list.length, big = !!TYPES[type].lo;
      l.meshes = TYPES[type].meshes.map(m => im(m, matFor(m), n, big ? c.near : c.small, type !== 'fibre')); for (const o of l.list) { place(o); const v = .84 + R() * .26; tint.setRGB(v, v * (.95 + R() * .08), v * .97); l.meshes.forEach((m, k) => { if (type !== 'bush' || !k) m.setColorAt(o.i, tint); }); }
      if (big) TYPES[type].lo.forEach((name, k) => { const f = im(name, matFor(name), n, c.far, false); f.instanceMatrix = l.meshes[k].instanceMatrix; f.instanceColor = l.meshes[k].instanceColor; });
    }
    const dl = deco.get(c); for (const name in dl) { const l = dl[name]; if (l.length) { const m = im(name, matFor(name), l.length, c.small, false); l.forEach(([x, y, z, a, s], i) => m.setMatrixAt(i, M4.compose(V(x, y, z), Q.setFromEuler(E.set(0, a, 0)), V(s, s, s)))); c.deco.push(m); } }
  }
  cullIn = 0;
  caves.forEach((c, i) => {                    // mine entrances at the foot of the mountains, facing downhill
    const m = peaks[i]; let best = null; for (let k = 0; k < 40; k++) { const a = k * .157, ca = Math.cos(a), sa2 = Math.sin(a); for (let d = 8; d < m.r * 1.5; d += 1.5) { const x = m.x + ca * d, z = m.z + sa2 * d, h = heightAt(x, z), lo = heightAt(x + ca * 4, z + sa2 * 4); if (h > 8 && h < 12.5 && lo > 5 && !ponds.some(q => Math.hypot(q.x - x, q.z - z) < 15)) { const sl = h - lo, far = Math.hypot(x - spawn.x, z - spawn.z), v = -Math.abs(sl - 2.2) - far * .03; if (sl > .6 && (!best || v > best.v)) best = { v, x, z, a }; } } }
    if (!best) best = { x: m.x + 22, z: m.z, a: 0 }; Object.assign(c, { ex: best.x, ez: best.z, ea: best.a }); clearRes(best.x + Math.cos(best.a) * 2, best.z + Math.sin(best.a) * 2, 5.5); flatten(best.x + Math.cos(best.a) * 1.5, best.z + Math.sin(best.a) * 1.5, 3.4, 7);
    const e = mesh(entranceGeo); e.position.set(best.x, heightAt(best.x, best.z) - .05, best.z); e.rotation.y = Math.atan2(Math.cos(best.a), Math.sin(best.a)); world.add(e);
    const sx = -Math.sin(best.a), sz = Math.cos(best.a); for (const q of [-2.4, 2.4]) gridAdd({ x: best.x + sx * q, z: best.z + sz * q, rad: 1, solid: 1 }); gridAdd({ x: best.x - Math.cos(best.a) * 2.7, z: best.z - Math.sin(best.a) * 2.7, rad: 2.7, solid: 1 });
  });
  wreck = mesh(wreckGeo); const wx = spawn.x + Math.cos(sa + 1) * 5, wz = spawn.z + Math.sin(sa + 1) * 5; wreck.position.set(wx, heightAt(wx, wz) - .1, wz); wreck.rotation.set(.06, -sa + .5, .16); world.add(wreck);
  for (const q of [-1, 0, 1]) gridAdd({ x: wx + Math.sin(-sa + .5) * q * 1.3, z: wz + Math.cos(-sa + .5) * q * 1.3, rad: 1.05, solid: 1 });
  ruin = { x: summit.x, z: summit.z }; const rm = mesh(buildGeo.b1); rm.position.set(summit.x, summit.y, summit.z); world.add(rm);
  const cr = mesh(buildGeo.chest); cr.position.copy(rm.position); cr.rotation.y = 1; world.add(cr); gridAdd({ x: summit.x, z: summit.z, rad: 1.7, solid: 1 });
  // the boat is built on open sand close to the starting beach
  boat = null; for (let k = 0; k < 60 && !boat; k++) {
    const a = sa + (k % 2 ? 1 : -1) * (.045 + k * .004); let q = 90; while (q < 214 && heightAt(Math.cos(a) * q, Math.sin(a) * q) > .55) q += .5;
    const x = Math.cos(a) * q, z = Math.sin(a) * q; let ok = Math.hypot(x - wx, z - wz) > 5.5; near(x, z, 4, o => { if (o.type && Math.hypot(o.x - x, o.z - z) < 3) ok = false; });
    if (ok || k === 59) boat = { x, z, a, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) };
  }
  clearRes(boat.x, boat.z, 3.6);   // keep the building site clear
  boatG = new THREE.Group(); boatG.position.set(boat.x, Math.max(.1, heightAt(boat.x, boat.z)) - .05, boat.z); boatG.rotation.y = boat.ry; world.add(boatG); boatG.parts = boatGeo.map(g => { const m = mesh(g, vc2); boatG.add(m); return m; });
  for (const q of [-1.6, 0, 1.6]) gridAdd({ x: boat.x + Math.cos(a0(boat)) * q, z: boat.z + Math.sin(a0(boat)) * q, rad: 1.05, solid: 1 });
  for (const q of ponds) { const w = new THREE.Mesh(new THREE.CircleGeometry(9, 28).rotateX(-Math.PI / 2), waterMat(q.y)); w.position.set(q.x, q.y, q.z); w.userData.own = 1; world.add(w); }
}

/* ---------- sky, light and water ---------- */
const sRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const KEY = {
  night: { top: '#0b1a30', hor: '#263f52', sun: '#a9c0ee', hs: '#6d88b0', hg: '#39434a', si: 1.7, hi: 1.7, near: 10, far: 125, day: 0 },
  dusk: { top: '#4a5a85', hor: '#e8a075', sun: '#ff9550', hs: '#b9a0ae', hg: '#7d6a55', si: 2.9, hi: 1.7, near: 30, far: 260, day: .55 },
  day: { top: '#3f7fbe', hor: '#c9dde6', sun: '#fff0d8', hs: '#b9d3ea', hg: '#9a8f6c', si: 4, hi: 2.3, near: 45, far: 350, day: 1 }
};
for (const k in KEY) for (const c of ['top', 'hor', 'sun', 'hs', 'hg']) KEY[k][c] = sRGB(KEY[k][c]);
const U = { uTop: { value: V() }, uHor: { value: V() }, uSun: { value: V(0, 1, 0) }, uSunC: { value: V() }, uDay: { value: 1 }, uCloud: { value: 0 }, uT: wind, uNear: { value: 40 }, uFar: { value: 200 }, uH: { value: heightTex }, uRed: { value: 0 }, uWat: { value: V(1, 1, 1) }, uAur: { value: 0 } };
const GN = 'uniform vec3 uWat;uniform float uAur;float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}';
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 uTop,uHor,uSun,uSunC;uniform float uDay,uT,uCloud;varying vec3 d;${GN}
  void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(uHor,uTop,pow(y,.55));
  float s=dot(n,uSun);c+=uSunC*(pow(max(s,0.),60.)*.28+pow(max(s,0.),6.)*.12*(1.-y));
  vec3 disc=uDay>.05?mix(uSunC,vec3(1.),.6):vec3(.93,.96,1.);c=mix(c,disc,smoothstep(.9986,.9990,uDay>.05?s:s+.0004)*(1.-smoothstep(.2,.7,uCloud)));
  vec2 g=n.xz/(n.y+.25);vec2 cq=g*1.9+uT*.008;float cl=ns(cq)*.5+ns(cq*2.1+4.)*.25+ns(cq*4.3)*.13+ns(cq*8.7)*.07+ns(cq*17.)*.05,lit=clamp((cl-(ns(cq+uSun.xz*.16)*.5+ns((cq+uSun.xz*.16)*2.1+4.)*.25+.12))*2.4+.62,0.,1.);c=mix(c,mix(uHor*.72,mix(uHor,vec3(1.),.75*uDay*(1.-uCloud*.8))+uSunC*.06,lit),smoothstep(.44-uCloud*.22,.74-uCloud*.12,cl)*smoothstep(.0,.22,n.y)*(.35+.55*uDay));
  vec2 q=floor(g*90.);float st=step(.9965,h21(q))*smoothstep(.45,.1,length(fract(g*90.)-.5))*(.5+.5*sin(uT*2.+h21(q+3.)*30.));c+=st*(1.-uCloud)*(1.-smoothstep(0.,.35,uDay))*smoothstep(.05,.3,n.y);
  if(uAur>.01&&uDay<.5&&n.y>.03){vec2 a=n.xz/(n.y+.35);float w=0.;for(int i=0;i<3;i++){float k=float(i),b=a.y+k*.55-.5+sin(a.x*1.3+uT*.05+k*2.)*.35+ns(vec2(a.x*2.2+uT*.04,k*7.))*.5;w+=exp(-pow(b*(b>0.?2.1:7.),2.))*(.45+.55*ns(vec2(a.x*16.+uT*.12,k*3.+uT*.05)));}c+=mix(vec3(.10,.95,.55),vec3(.55,.25,.95),smoothstep(.25,.95,n.y))*w*.5*uAur*(1.-uCloud*.85)*smoothstep(.45,.0,uDay)*smoothstep(.03,.25,n.y);}
  gl_FragColor=vec4(c,1.);}` }));
sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
const waterMat = level => new THREE.ShaderMaterial({
  transparent: true, uniforms: { ...U, uL: { value: level } },
  vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `uniform vec3 uTop,uHor,uSun,uSunC;uniform float uDay,uT,uNear,uFar,uL,uRed;uniform sampler2D uH;varying vec3 w;${GN}
  void main(){if(!gl_FrontFacing){float k=ns(w.xz*.7+uT*.5)*.5+ns(w.xz*1.9-uT*.6)*.5;float e=smoothstep(4.,26.,distance(cameraPosition,w));gl_FragColor=vec4(mix(mix(vec3(.25,.52,.55),vec3(.75,.95,.95),smoothstep(.45,.75,k)),vec3(.10,.30,.36),e)*(.12+.88*uDay),.93);return;}vec2 p=w.xz;vec2 uv=(p/${SIZE}.+.5)*${SEG}./${SEG + 1}.+.5/${SEG + 1}.;float edge=max(abs(p.x),abs(p.y));
  float h=edge>${half}.?-9.:texture2D(uH,uv).r;float dep=uL-h;float t=uT*.7;
  float a=ns(p*.35+vec2(t*.5,t*.3))*.6+ns(p*.8-vec2(t*.4,t*.2))*.4,b=ns(p*.42-vec2(t*.3,t*.5)+9.)*.6+ns(p*1.05+vec2(t*.3,-t*.5))*.4,c2=ns(p*2.6+vec2(-t,t*.7)),c3=ns(p*6.1+vec2(t*1.3,t));
  float nf=clamp(1.-distance(cameraPosition,w)*.006,.25,1.);vec3 n=normalize(vec3(((a-.5)*.75+(c2-.5)*.24+(c3-.5)*.13)*nf,1.,((b-.5)*.75+(c2-.5)*.2-(c3-.5)*.12)*nf));
  vec3 v=normalize(cameraPosition-w);float f=pow(1.-max(dot(n,v),0.),4.);
  vec3 sh=mix(vec3(.05,.17,.21),vec3(.36,.70,.66),uDay),dp=mix(vec3(.015,.06,.10),vec3(.03,.25,.36),uDay);sh*=uWat;dp*=uWat;
  vec3 c=mix(sh,dp,smoothstep(.2,5.5,dep));c=mix(c,mix(vec3(.42,.07,.05),vec3(.16,.015,.02),smoothstep(.2,5.5,dep)),uRed*.9);c+=(a+b-1.)*.05*(.3+uDay);vec3 rf=reflect(-v,n);c=mix(c,mix(uHor,uTop,pow(max(rf.y,0.),.6)),clamp(f*.75+.1,0.,.85));
  c+=uSunC*pow(max(dot(reflect(-uSun,n),v),0.),160.)*1.3;
  float wv=sin(dep*7.-uT*1.6+ns(p*.4)*6.);float fo=smoothstep(.42,.05,dep+(c2-.5)*.25)+smoothstep(.75,.95,wv)*smoothstep(1.3,.3,dep)*step(.45,c2)*.6;
  if(uL>.5)fo*=.25;c=mix(c,mix(vec3(.5,.65,.72),vec3(1.),uDay),clamp(fo,0.,1.)*.85);
  float al=clamp(smoothstep(0.,.12,dep)*mix(.55,.95,smoothstep(.2,3.,dep))+fo*.4,0.,1.);
  float fg=smoothstep(uNear,uFar,distance(cameraPosition,w));
  gl_FragColor=vec4(mix(c,uHor,fg),max(al,fg));}` });
const sea = new THREE.Mesh(new THREE.CircleGeometry(690, 48).rotateX(-Math.PI / 2), waterMat(0)); sea.material.side = THREE.DoubleSide; scene.background = new THREE.Color('#000'); scene.add(sea);
const seabed = new THREE.Mesh(new THREE.RingGeometry(215, 690, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1d5a66' })); seabed.position.y = -9.05; scene.add(seabed);
const SH = isTouch ? 27 : 36, sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
sun.castShadow = true; sun.shadow.mapSize.setScalar(isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 160 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
scene.add(sun, sun.target, hemi);
const lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ff9b45', 0, 17, 1.6); scene.add(l); return l; });
const elev = t => Math.sin((t - .25) * Math.PI * 2);
const isNight = () => S.t < .235 || S.t > .785;
function light(t, focus) {
  const e = elev(t), k1 = smooth(-.16, .02, e), k2 = smooth(.03, .4, e), a = k2 > 0 ? KEY.dusk : KEY.night, b = k2 > 0 ? KEY.day : KEY.dusk, k = k2 > 0 ? k2 : k1;
  const mix = n => typeof a[n] === 'number' ? lerp(a[n], b[n], k) : a[n].map((v, i) => lerp(v, b[n][i], k)), rgb = (c, v) => c.setRGB(...v, THREE.SRGBColorSpace);
  const hor = mix('hor'), up = e > -.08, sd = U.uSun.value;
  U.uTop.value.set(...mix('top')); U.uHor.value.set(...hor); U.uSunC.value.set(...mix('sun')); U.uDay.value = mix('day');
  U.uNear.value = scene.fog.near = mix('near'); U.uFar.value = scene.fog.far = mix('far'); rgb(scene.fog.color, hor);
  const an = (t - .25) * Math.PI * 2 + (up ? 0 : Math.PI); sd.set(Math.cos(an), Math.max(.12, Math.sin(an)) * 1.1, .45).normalize();
  rgb(sun.color, mix('sun')); sun.intensity = mix('si') * smooth(0, .09, Math.abs(e + .08)); rgb(hemi.color, mix('hs')); rgb(hemi.groundColor, mix('hg')); hemi.intensity = mix('hi');
  if (wx.c > .01 || wx.f > .01) {                // overcast: grey the sky, soften the sun, bring the mist in
    const kd = U.uDay.value, g = Math.max(.05, kd), c = wx.c, grey = [.50 * g + .012, .56 * g + .02, .61 * g + .032], mx = (v, m, q) => v.set(lerp(v.x, m[0], q), lerp(v.y, m[1], q), lerp(v.z, m[2], q)); mx(U.uTop.value, grey.map(v => v * (.78 - wx.r * .25)), c * .9); mx(U.uHor.value, grey.map(v => v * (1.12 - wx.r * .22)), Math.max(c, wx.f) * .85); U.uSunC.value.multiplyScalar(1 - c * .93);
    const h = U.uHor.value; scene.fog.color.setRGB(h.x, h.y, h.z, THREE.SRGBColorSpace); sun.intensity *= 1 - c * .86; hemi.intensity *= 1 - (c * .2 + wx.r * .24) * kd; U.uNear.value = scene.fog.near *= 1 - wx.f * .85; U.uFar.value = scene.fog.far = Math.max(26, scene.fog.far * (1 - wx.f * .91));
  } U.uCloud.value = wx.c; redSky();
  if (wx.flash > 0) { const f = wx.flash > .8 || wx.flash < .7 && wx.flash > .5 ? 1 : wx.flash * .3; hemi.intensity += f * 3.4; U.uTop.value.addScalar(f * .22); U.uHor.value.addScalar(f * .22); }
  const cv = caveOf(focus.x); sky.visible = sea.visible = seabed.visible = !cv; for (const c of caves) c.group.visible = c === cv;
  if (cv) { U.uDay.value = 0; scene.fog.near = 5; scene.fog.far = 44; scene.fog.color.set('#0a0d14'); hemi.color.set('#8fa3c8'); hemi.groundColor.set('#4a4038'); hemi.intensity = 1.3; sun.intensity = 0; }
  if (!cv && camera.position.y < sea.position.y - .02) { const k = .12 + .88 * U.uDay.value; sky.visible = false; scene.fog.near = 1; scene.fog.far = 30; scene.fog.color.setRGB(.10 * k, .30 * k, .36 * k, THREE.SRGBColorSpace); scene.background.copy(scene.fog.color); hemi.color.set('#8fd0d6'); }
  const st = SH * 2 / sun.shadow.mapSize.x * 4; sun.target.position.set(Math.round(focus.x / st) * st, focus.y, Math.round(focus.z / st) * st); sun.position.copy(sun.target.position).addScaledVector(sd, 80);
  sky.position.set(camera.position.x, 0, camera.position.z);
}

/* ---------- particles ---------- */
const PN = 260, pMesh = new THREE.InstancedMesh(G.ico(.62, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), PN), bits = Array.from({ length: PN }, () => ({ l: 0 })); let pi = 0;
pMesh.frustumCulled = false; for (let i = 0; i < PN; i++) { pMesh.setMatrixAt(i, ZERO); pMesh.setColorAt(i, new THREE.Color(1, 1, 1)); } scene.add(pMesh);
const PC = new THREE.Color();
function puff(x, y, z, col, n = 8, o = {}) {
  if (isle !== 'green' && !o.lit) col = dusty(col);
  for (let i = 0; i < n; i++) {
    const b = bits[pi]; const sp = o.sp ?? 2.4, a = rand(6.28), w = o.w ?? .15;
    Object.assign(b, { x: x + rand(-w, w), y: y + rand(-w, w), z: z + rand(-w, w), vx: Math.cos(a) * rand(sp), vz: Math.sin(a) * rand(sp), vy: rand(.4, 1) * (o.up ?? 3), g: o.g ?? 9, l: rand(.5, 1) * (o.life ?? .8), s: rand(.6, 1.3) * (o.s ?? .09) }); b.L = b.l;
    PC.set(Array.isArray(col) ? pick(col) : col); if (!o.lit) PC.multiplyScalar(.35 + .65 * U.uDay.value); pMesh.setColorAt(pi, PC); pi = (pi + 1) % PN;
  }
  pMesh.instanceColor.needsUpdate = true;
}
function stepBits(dt) {
  bits.forEach((b, i) => {
    if (b.l <= 0) { if (b.on) { b.on = 0; pMesh.setMatrixAt(i, ZERO); } return; }
    b.on = 1; b.l -= dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const s = b.s * Math.min(1, b.l / b.L * 2); pMesh.setMatrixAt(i, b.l > 0 ? M4.compose(V(b.x, b.y, b.z), Q.setFromEuler(E.set(b.l * 9, b.l * 7, 0)), V(s, s, s)) : ZERO);
  });
  pMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- sound (all generated, no files) ---------- */
// Every sound is modelled in code: struck wood and metal ring in their own modes, voices are a vocal cord pushed through a throat,
// water and wind are shaped noise. Each has several takes, made one at a time in the background so nothing stutters.
const SR = 32000, TAU = Math.PI * 2, wn = () => Math.random() * 2 - 1, rr = (a, b) => a + Math.random() * (b - a);
const samples = len => new Float32Array(Math.ceil(len * SR));
function svf() { let a = 0, b = 0, F = -1, g = 0; const o = { l: 0, b: 0, h: 0, run(x, f, q) { if (f !== F) { F = f; g = Math.tan(Math.PI * Math.min(Math.max(f, 12), SR * .44) / SR); } const k = 1 / q, v3 = x - b, v1 = (a + g * v3) / (1 + g * (g + k)), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; o.l = v2; o.b = v1 * k; o.h = x - k * v1 - v2; return o; } }; return o; }
const fill = (len, f) => { const d = samples(len); for (let i = 0; i < d.length; i++) d[i] = f(i / SR, i / d.length); return d; };
const lay = (d, s, at = 0, g = 1) => { const o = Math.round(at * SR); for (let i = 0; i < s.length && i + o < d.length; i++) if (i + o >= 0) d[i + o] += s[i] * g; return d; };
function finish(d, drive = 0, tail = .02) { let m = 1e-6, dc = 0; if (drive) for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * drive); for (let i = 0; i < d.length; i++) dc += d[i]; dc /= d.length; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i] -= dc)); const n = Math.min(d.length, tail * SR); for (let i = 0; i < d.length; i++) d[i] = d[i] / m * Math.min(1, i / 24, (d.length - 1 - i) / n); return d; }
function modes(d, at, list, g = 1, spread = .02) { for (const [f, a, dec] of list) { const w = TAU * f * (1 + rr(-spread, spread)) / SR, k = Math.exp(-1 / (dec * SR)), c = 2 * k * Math.cos(w), o = Math.round(at * SR), n = Math.min(d.length - o, Math.round(dec * 7 * SR)); let y1 = 0, y2 = -Math.sin(w) * a * g; for (let i = 0; i < n; i++) { const y = c * y1 - k * k * y2; if (i + o >= 0) d[i + o] += y; y2 = y1; y1 = y; } } return d; }
function burst(d, at, f, q, dec, g = 1, type = 'b', att = .001, f2 = f) { const s = svf(), o = Math.round(at * SR), n = Math.min(d.length - o, Math.round((att + dec * 6) * SR)); for (let i = 0; i < n; i++) { const t = i / SR, e = t < att ? t / att : Math.exp(-(t - att) / dec), v = s.run(wn(), f2 === f ? f : f2 + (f - f2) * Math.exp(-t / dec), q)[type]; if (i + o >= 0) d[i + o] += v * e * g; } return d; }
const grit = (d, a, b, n, lo, hi, g, dec = .006) => { for (let i = 0; i < n; i++) burst(d, rr(a, b), rr(lo, hi), 1.6, dec * rr(.5, 1.6), g * rr(.25, 1)); return d; };
// A voice: f0 and amp are functions of 0..1, throat gives [frequency, sharpness, level] per resonance.
function voice(len, { f0, amp, throat, breath = .2, rough = 0, growl = 0, gf = 30, vib = 0, vf = 6 }) {
  let ph = 0, j = 0, sub = 0; const F = throat(0).map(svf), n1 = svf(); return fill(len, (t, u) => { j += (wn() * .5 - j) * .004; const w = f0(u) * (1 + j * rough * 3 + vib * Math.sin(TAU * vf * t)); ph += w / SR; if (ph >= 1) { ph -= 1; sub ^= 1; }
    const pulse = ph < .55 ? Math.sin(Math.PI * ph / .55) ** 2 : -.35 * (1 - ph), src = pulse * (1 - rough * .55 * sub) + n1.run(wn(), 2600, .6).l * breath * (.35 + pulse), th = throat(u); let y = src * .06; for (let i = 0; i < F.length; i++) y += F[i].run(src, th[i][0], th[i][1]).b * th[i][2];
    return y * amp(u) * (1 - growl * (.5 + .5 * Math.sin(TAU * gf * t + 2 * j))); }); }
const hump = (a, r, p = 1) => u => Math.min(1, u / a) ** p * Math.min(1, (1 - u) / r) ** 1.4, glide = (...p) => u => { const x = u * (p.length - 1), i = Math.min(p.length - 2, x | 0); return p[i] + (p[i + 1] - p[i]) * (x - i); };
const throat2 = (A, B) => u => A.map((a, i) => [a[0] + (B[i][0] - a[0]) * u, a[1], a[2] + (B[i][2] - a[2]) * u]);
const woodM = (f, d = .06) => [[f, 1, d], [f * 2.57, .55, d * .6], [f * 4.3, .3, d * .4], [f * 6.9, .16, d * .25]], stoneM = f => [[f, 1, .018], [f * 1.51, .7, .014], [f * 2.32, .5, .01], [f * 3.7, .3, .006]], ironM = (f, d = .35) => [[f, 1, d], [f * 2.76, .7, d * .7], [f * 5.4, .45, d * .4], [f * 8.93, .25, d * .22], [f * 1.48, .3, d * .8]], pluckM = (f, d = .5) => [[f, 1, d], [f * 2, .22, d * .5], [f * 5.4, .1, d * .12], [f * 1.003, .5, d * .9]];
const chirps = (len, notes) => { const d = samples(len); for (const [at, l, a, b, g = 1, wob = 0, wf = 30] of notes) { let ph = 0; lay(d, fill(l, (t, u) => { ph += (a + (b - a) * u + wob * Math.sin(TAU * wf * t)) / SR; return (Math.sin(TAU * ph) + .12 * Math.sin(TAU * 2 * ph)) * Math.sin(Math.PI * u) ** .7 * g; }), at); } return finish(d); };
const looped = (len, make) => { const x = .8, d = make(len + x), n = Math.round(len * SR), k = Math.round(x * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = i < k ? d[i] * Math.sqrt(i / k) + d[n + i] * Math.sqrt(1 - i / k) : d[i]; let m = 1e-6; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] /= m; return o; };
const creak = (len, f, slow, fast) => { const d = samples(len); let t = .01; while (t < len - .05) { const u = t / len; modes(d, t, [[f * (1 + u * .3), 1, .012], [f * 2.7, .6, .007], [f * 4.9, .35, .004]], .4 + .6 * Math.sin(Math.PI * u), .015); t += 1 / (slow + (fast - slow) * Math.sin(Math.PI * u)) * rr(.8, 1.25); } return d; };
const SAY_V = [[700, 1200], [420, 1900], [300, 2200], [500, 900], [340, 800], [600, 1700]];
const stepOn = (kind, h = 1) => { const d = samples(.34), t2 = rr(.05, .08);
  if (kind === 'sand') { for (const [t, g] of [[0, 1], [t2, .8]]) burst(d, t, rr(900, 1300), .7, .03, g, 'b', .012); grit(d, 0, .16, 26, 1800, 5200, .35); burst(d, 0, 120, .8, .03, .9 * h, 'l', .004); }
  if (kind === 'grass') { burst(d, 0, 105, .8, .035, 1.5 * h, 'l', .004); for (let i = 0; i < 6; i++) burst(d, rr(0, .15), rr(2600, 6200), .9, rr(.012, .03), .3, 'b', .006); grit(d, 0, .14, 7, 900, 2400, .4, .004); }
  if (kind === 'stone') { modes(d, 0, stoneM(rr(620, 820)), .5); modes(d, t2, stoneM(rr(800, 1100)), .3); burst(d, 0, 170, .8, .025, 1.4 * h, 'l', .002); grit(d, .01, .14, 12, 2600, 6500, .28, .003); }
  if (kind === 'wood') { modes(d, 0, woodM(rr(105, 135), .05), 1.2 * h); modes(d, t2, woodM(rr(170, 210), .03), .5); burst(d, 0, 1500, .8, .01, .35); if (Math.random() < .4) lay(d, creak(.22, 420, 30, 70), .06, .12); }
  if (kind === 'wade') { burst(d, 0, 700, .8, .06, .9, 'b', .02, 1500); for (let i = 0; i < 7; i++) modes(d, rr(.03, .22), [[rr(500, 1700), .35, .014]]); burst(d, .08, 2600, .7, .05, .35, 'b', .02); } return finish(d); };
const splash = (len, big) => { const d = samples(len); burst(d, 0, 260, .7, .1 * big, 1.6, 'l', .004); burst(d, .01, 1300, .5, .13 * big, 1, 'b', .015, 2600); burst(d, .09 * big, 3400, .5, .2 * big, .45, 'b', .06); for (let i = 0; i < 22 * big; i++) { const at = rr(.08, len * .75), f = rr(420, 1900); modes(d, at, [[f, .22 * (1 - at / len), rr(.012, .03)]]); } return finish(d); };
const bubbles = (len, n, lo, hi) => { const d = samples(len); for (let i = 0; i < n; i++) { const f = rr(lo, hi), l = rr(.03, .09); let ph = 0; lay(d, fill(l, (t, u) => { ph += f * (1 + u * .7) / SR; return Math.sin(TAU * ph) * Math.sin(Math.PI * u) ** .5 * (1 - u); }), rr(0, len - .1), rr(.3, 1)); } return finish(d); };
const smashWood = (len, n) => { const d = samples(len); burst(d, 0, 140, .7, .12, 2.4, 'l', .003); for (let i = 0; i < n; i++) { const t = Math.random() ** 2 * len * .7; burst(d, t, rr(900, 3200), .9, rr(.008, .03), rr(.4, 1.1)); modes(d, t, woodM(rr(130, 420), .05), rr(.2, .8)); } return d; };
const thunder = (len, near) => { const d = samples(len), a = svf(), b = svf(); let e = 0, r = 0; for (let i = 0; i < d.length; i++) { const t = i / SR; if (Math.random() < (near ? 14 : 7) / SR * Math.exp(-t / (len * .35)) * 1.6) r = rr(.5, 1.2) * Math.exp(-t / (len * .4)); r *= Math.exp(-1 / (SR * .28)); e += (r - e) * .0012; const x = wn(); d[i] = a.run(x, 60 + 170 * e, .7).l * (e + .16 * Math.exp(-t / (len * .3))) * 4 + b.run(x, 420, .6).l * e * (near ? 1.1 : .25); } if (near) { burst(d, 0, 2200, .4, .05, 2.6, 'h', .001); for (let i = 0; i < 16; i++) burst(d, rr(0, .32), rr(700, 5200), .6, rr(.01, .05), rr(.5, 1.9)); } return finish(d, 1.2, .5); };
const engineHit = () => { const d = samples(.3); burst(d, 0, 420, .7, .035, 1.3, 'b', .008, 1500); burst(d, .02, 2400, .5, .05, .5, 'b', .02); modes(d, 0, [[74, 1.3, .06], [148, .5, .04]]); modes(d, .11, ironM(620, .03), .12); return finish(d); };
const bow = () => { const d = samples(.5); modes(d, 0, [[172, 1, .06], [344, .5, .05], [519, .4, .035], [870, .25, .02]]); burst(d, .004, 2600, 1, .05, .55, 'b', .01, 900); return finish(d); };
const pad = (len, fs, bright, shape) => { const s = svf(), ph = fs.flatMap(f => [f, f * 1.004, f * .996]).map(f => ({ f, p: Math.random() })); return fill(len, (t, u) => { let y = 0; for (const o of ph) { o.p = (o.p + o.f / SR) % 1; y += o.p * 2 - 1; } return s.run(y / ph.length, bright(u), .8).l * shape(u); }); };
const SND = {                                    // name: [takes, loudness, how to make one]
  sand: [5, .2, () => stepOn('sand')], grass: [5, .22, () => stepOn('grass')], rock: [5, .22, () => stepOn('stone')], plank: [5, .26, () => stepOn('wood')], wade: [4, .26, () => stepOn('wade')],
  land: [2, .5, () => { const d = samples(.4); burst(d, 0, 110, .8, .06, 2, 'l', .003); burst(d, .01, 900, .6, .05, .6, 'b', .01); grit(d, .02, .25, 18, 1500, 4500, .3); return finish(d); }],
  swing: [4, .24, () => { const s = svf(), L = rr(.24, .32), hi = rr(1100, 1700); return finish(fill(L, (t, u) => s.run(wn(), 280 + hi * Math.sin(Math.PI * u ** .8) ** 2, 1.5).b * Math.sin(Math.PI * u) ** 2.2)); }],
  chop: [5, .62, () => { const d = samples(.5); burst(d, 0, 3200, .6, .006, 1.3, 'h'); burst(d, 0, 900, .8, .022, 1.5); modes(d, 0, woodM(rr(165, 215), .055), 1.5); modes(d, .001, [[rr(80, 95), 1.6, .05]]); grit(d, .05, .38, 11, 2200, 6000, .16, .004); return finish(d, 1.1); }],
  crack: [2, .7, () => { const d = samples(1.7); lay(d, creak(1.5, 330, 10, 46), 0, .5); for (let i = 0; i < 12; i++) { const t = 1.5 * (1 - Math.random() ** 2.2); burst(d, t, rr(900, 3600), .9, .011, rr(.4, 1.2)); modes(d, t, woodM(rr(190, 420), .03), .5); } return finish(d); }],
  timber: [3, .85, () => { const d = samples(2); burst(d, .12, 75, .8, .16, 3.4, 'l', .006); burst(d, 0, 2600, .4, .17, 1.1, 'b', .1); burst(d, .14, 4200, .5, .26, .55, 'b', .04); lay(d, smashWood(.9, 16), .1, .55); grit(d, .3, 1.7, 60, 2000, 6500, .16, .012); return finish(d, 1, .4); }],
  leaves: [3, .3, () => { const d = samples(.55); for (let i = 0; i < 20; i++) burst(d, rr(0, .4), rr(2400, 6800), .8, rr(.01, .04), rr(.2, .8), 'b', .008); burst(d, .02, 1300, .6, .06, .4, 'b', .03); return finish(d); }],
  pick: [5, .5, () => { const d = samples(.7); modes(d, 0, ironM(rr(1850, 2300), .12), .55); modes(d, 0, stoneM(rr(700, 950)), 1.4); burst(d, 0, 2600, .6, .012, 1.3); burst(d, 0, 180, .8, .03, 1.5, 'l'); grit(d, .04, .5, 16, 1700, 5600, .22, .004); return finish(d); }],
  crumble: [3, .65, () => { const d = samples(1.2); burst(d, 0, 110, .8, .12, 2, 'l'); for (let i = 0; i < 34; i++) { const t = Math.random() ** 1.6; modes(d, t, stoneM(rr(380, 1500)), rr(.2, 1) * (1.1 - t)); burst(d, t, rr(700, 3500), .9, .012, rr(.2, .8) * (1.1 - t)); } return finish(d); }],
  metal: [3, .42, () => { const d = samples(1.3); modes(d, 0, ironM(rr(480, 640), .3), .9); burst(d, 0, 3200, .6, .006, 1, 'h'); modes(d, 0, [[140, 1, .05]]); return finish(d); }],
  clunk: [3, .6, () => { const d = samples(.8); modes(d, 0, ironM(rr(170, 230), .1), 1); burst(d, 0, 600, .7, .04, 1.4); for (let i = 0; i < 5; i++) modes(d, rr(.05, .4), ironM(rr(900, 2200), .04), rr(.08, .3)); return finish(d, 1.3); }],
  hit: [5, .62, () => { const d = samples(.4); burst(d, 0, 150, .9, .04, 2.6, 'l', .002); burst(d, 0, 760, .8, .02, 1.1); burst(d, .012, 1500, 1.4, .035, .5, 'b', .01, 600); for (let i = 0; i < 5; i++) modes(d, rr(.02, .14), [[rr(260, 800), .35, .013]]); return finish(d, 1.2); }],
  dig: [5, .5, () => { const d = samples(.6); const s = svf(); lay(d, fill(.24, (t, u) => s.run(wn(), 1500 + 1500 * u, .8).b * Math.sin(Math.PI * u) * (.5 + .5 * Math.random())), 0, 1.2); burst(d, .01, 130, .8, .04, 1.9, 'l'); modes(d, .02, ironM(1500, .05), .12); grit(d, .24, .55, 34, 900, 4200, .4, .007); burst(d, .3, 300, .7, .05, .6, 'l', .02); return finish(d); }],
  take: [4, .34, () => { const d = samples(.4); burst(d, 0, 1900, .6, .03, .5, 'b', .02); burst(d, .06, 3000, .7, .025, .3, 'b', .015); modes(d, .05, pluckM(rr(560, 600), .06), .5); modes(d, .11, pluckM(rr(840, 890), .07), .45); return finish(d); }],
  tick: [3, .16, () => { const d = samples(.09); modes(d, 0, woodM(rr(720, 800), .012)); return finish(d); }],
  bag: [3, .34, () => { const d = samples(.55); for (let i = 0; i < 9; i++) burst(d, rr(0, .32), rr(900, 3600), .7, rr(.015, .04), rr(.3, .8), 'b', .012); modes(d, .3, ironM(2300, .03), .12); modes(d, .36, woodM(420, .02), .3); return finish(d); }],
  lid: [2, .5, () => { const d = samples(.8); lay(d, creak(.45, 520, 24, 80), 0, .5); modes(d, .5, woodM(145, .07), 1.2); modes(d, .5, ironM(900, .05), .15); return finish(d); }],
  craft: [3, .48, () => { const d = samples(1.6); let t = 0; for (let i = 0; i < 3; i++) { modes(d, t, woodM(rr(300, 380), .035), .9); burst(d, t, 2400, .7, .008, .8); t += rr(.12, .15); } [523.3, 659.3, 784].forEach((f, i) => modes(d, t + .02 + i * .085, pluckM(f, .3), .42, .001)); return finish(d, 0, .2); }],
  build: [3, .62, () => { const d = samples(1.3); let t = 0; for (let i = 0; i < 4; i++) { modes(d, t, woodM(rr(180, 240) * (1 + i * .06), .05), 1.1); modes(d, t, ironM(2600 + i * 180, .03), .2); burst(d, t, 1800, .7, .01, 1); t += rr(.17, .21); } modes(d, t + .05, woodM(120, .09), 1.4); return finish(d); }],
  good: [2, .34, () => { const d = samples(1.8); [392, 493.9, 587.3, 784].forEach((f, i) => modes(d, i * .11, pluckM(f, .42), .6, .001)); return finish(d, 0, .3); }],
  treasure: [1, .5, () => { const d = samples(2.8); grit(d, 0, .35, 16, 3000, 7000, .3, .02); [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => modes(d, .12 + i * .1, [...pluckM(f, .7), [f * 3.01, .12, .4]], .6, .001)); for (let i = 0; i < 14; i++) modes(d, rr(.5, 1.7), ironM(rr(2300, 4200), .1), .07); return finish(d, 0, .5); }],
  eat: [4, .42, () => { const d = samples(.75); for (const t of [0, .2, .41]) { for (let i = 0; i < 9; i++) burst(d, t + rr(0, .07), rr(900, 3800), 1.2, rr(.004, .014), rr(.3, 1)); burst(d, t, 420, 1, .03, .8, 'b', .01); } return finish(d); }],
  drink: [3, .42, () => { const d = samples(1.05); for (const t of [0, .3, .6]) { let ph = 0; const f = rr(250, 300); lay(d, fill(.11, (s, u) => { ph += f * (1 + u * 1.5) / SR; return Math.sin(TAU * ph) * Math.sin(Math.PI * u); }), t, .9); burst(d, t + .02, 900, 1, .03, .4, 'b', .02); burst(d, t + .13, 2600, .7, .03, .18, 'b', .03); } return finish(d); }],
  pour: [2, .36, () => { const d = bubbles(1, 34, 320, 1300); burst(d, 0, 2300, .5, .3, .35, 'b', .1); return finish(d); }],
  sizzle: [2, .34, () => { const d = samples(1.7), s = svf(); lay(d, fill(1.6, (t, u) => s.run(wn(), 5200, .5).b * Math.exp(-u * 2.2) * (.6 + .4 * Math.random())), 0, .7); grit(d, 0, 1.5, 70, 2400, 7000, .8, .003); return finish(d, 0, .3); }],
  snip: [2, .32, () => { const d = samples(.7); for (const t of [0, .2, .4]) { burst(d, t, 4200, .8, .02, .7, 'b', .015); modes(d, t + .05, ironM(3100, .03), .5); burst(d, t + .05, 5200, .7, .01, .8); } return finish(d); }],
  ignite: [2, .55, () => { const d = samples(1.1); burst(d, 0, 420, .6, .18, 1.6, 'b', .07, 900); burst(d, .05, 110, .8, .15, 1.4, 'l', .05); grit(d, .1, .9, 22, 1500, 5500, .6, .004); return finish(d); }],
  doorO: [2, .5, () => { const d = samples(1); modes(d, 0, ironM(1100, .03), .25); modes(d, .01, woodM(260, .03), .7); lay(d, creak(.75, 380, 20, 62), .1, .55); return finish(d); }], doorC: [2, .62, () => { const d = samples(.95); lay(d, creak(.32, 430, 30, 60), 0, .4); modes(d, .36, woodM(105, .09), 1.8); burst(d, .36, 900, .7, .025, 1); modes(d, .43, ironM(1200, .04), .3); return finish(d); }],
  knock: [4, .7, () => { const d = samples(.7); modes(d, 0, woodM(rr(85, 115), .1), 2); burst(d, 0, 700, .7, .03, 1.4); grit(d, .02, .35, 9, 1500, 4200, .3, .005); return finish(d, 1.2); }], scratch: [3, .4, () => { const d = samples(.5); for (let k = 0; k < 3; k++) { const s = svf(), t0 = k * .05; lay(d, fill(.3, (t, u) => s.run(wn(), 2200 + 1100 * Math.sin(u * 40 + k), 3).b * Math.sin(Math.PI * u) * (Math.sin(t * TAU * 70 + k) > 0 ? 1 : .3)), t0, .6); } return finish(d); }],
  smash: [3, .95, () => finish(smashWood(1.5, 34), 1.2, .4)], collapse: [1, 1, () => { const d = samples(3.2); lay(d, creak(1, 240, 12, 40), 0, .5); for (const t of [.5, .8, 1.15, 1.6]) lay(d, smashWood(1.5, 22), t, rr(.6, 1)); burst(d, .8, 60, .8, .4, 3, 'l', .02); grit(d, 1.4, 3, 60, 1000, 5000, .2, .02); return finish(d, 1.2, .7); }],
  bow: [3, .5, bow], thunk: [3, .5, () => { const d = samples(.4); modes(d, 0, woodM(rr(260, 330), .03), 1.2); burst(d, 0, 2100, .8, .008, 1); modes(d, .004, [[62, .5, .09], [rr(38, 46) * 4, .4, .07]]); return finish(d); }],
  splash: [3, .6, () => splash(1.1, 1)], bigsplash: [2, .9, () => splash(2, 2)], stroke: [5, .26, () => { const d = samples(.7), s = svf(); lay(d, fill(.55, (t, u) => s.run(wn(), 500 + 1500 * Math.sin(Math.PI * u), .8).b * Math.sin(Math.PI * u) ** 1.6), 0, 1.4); for (let i = 0; i < 9; i++) modes(d, rr(.2, .6), [[rr(500, 1500), .3, .016]]); return finish(d); }], bubble: [4, .3, () => bubbles(.9, 13, 260, 900)], gasp: [2, .4, () => { const a = svf(), b = svf(); return finish(fill(.6, (t, u) => { const x = wn(); return (a.run(x, 1100 + 700 * u, 3).b + b.run(x, 2600, 3).b * .6) * Math.min(1, u * 6) * (1 - u) ** .8; })); }],
  hurt: [4, .5, () => { const f = rr(165, 205); return finish(voice(rr(.26, .38), { f0: glide(f, f * 1.12, f * .68), amp: hump(.06, .75), throat: throat2([[640, 5, 1], [1150, 7, .6], [2600, 8, .25]], [[480, 5, 1], [980, 7, .5], [2400, 8, .15]]), breath: .5, rough: .35 }), 1.4); }],
  dead: [1, .6, () => finish(voice(1.5, { f0: glide(190, 170, 120, 82), amp: hump(.04, .9), throat: throat2([[680, 5, 1], [1180, 7, .6], [2600, 8, .2]], [[380, 5, .7], [820, 7, .3], [2300, 8, .1]]), breath: .6, rough: .5 }), 1.4, .3)],
  heart: [1, .55, () => { const d = samples(.6); modes(d, 0, [[52, 1, .05], [88, .4, .03]]); modes(d, .2, [[62, .7, .04], [98, .3, .03]]); return finish(d); }], dread: [1, .6, () => finish(fill(.5, (() => { let p = 0; const s = svf(); return (t, u) => { p = (p + 49 / SR) % 1; return s.run(p * 2 - 1, 130 + 260 * (1 - u), 1).l * Math.min(1, u * 14) * (1 - u) ** 1.4; }; })()))],
  groan: [5, .5, () => { const f = rr(66, 98), a = [rr(420, 560), 5, 1], L = rr(1.1, 2); return finish(voice(L, { f0: glide(f, f * rr(1, 1.25), f * rr(.85, 1.1), f * .72), amp: hump(.22, .45), throat: throat2([a, [rr(850, 1050), 7, .55], [2350, 9, .2]], [[a[0] * rr(.7, 1.3), 5, .9], [rr(700, 1200), 7, .5], [2500, 9, .12]]), breath: .7, rough: .85, growl: .35, gf: rr(18, 27) }), 1.7, .1); }],
  snarl: [4, .62, () => { const f = rr(105, 140); return finish(voice(rr(.5, .75), { f0: glide(f * .8, f * 1.35, f * .75), amp: hump(.08, .6), throat: throat2([[600, 4, 1], [1300, 6, .9], [2900, 7, .45]], [[480, 4, 1], [1050, 6, .6], [2600, 7, .3]]), breath: 1.3, rough: 1, growl: .55, gf: rr(34, 46) }), 2.4); }],
  zdie: [3, .6, () => { const f = rr(90, 120), d = samples(1.8); lay(d, finish(voice(1.3, { f0: glide(f, f * 1.2, f * .7, f * .45), amp: hump(.04, .85), throat: throat2([[560, 5, 1], [1050, 7, .6], [2500, 8, .2]], [[320, 5, .8], [700, 7, .3], [2200, 8, .1]]), breath: 1, rough: 1, growl: .5, gf: 21 }), 1.8)); burst(d, 1.1, 110, .8, .07, 1.2, 'l', .004); return finish(d); }],
  screech: [4, .46, () => { let p = 0, q = 0; const a = rr(1500, 1900), s = svf(), n = svf(); return finish(fill(rr(.4, .6), (t, u) => { p += a * (1.05 - .55 * u + .06 * Math.sin(TAU * 63 * t)) / SR; q += a * 1.414 * (1 - .4 * u) / SR; return (s.run(Math.sin(TAU * p + 2.6 * Math.sin(TAU * q)), 2700, 1.2).b + n.run(wn(), 3600, 1).b * .5) * Math.min(1, u * 14) * (1 - u) ** 1.2 * (.55 + .45 * Math.sin(TAU * 74 * t)); }), 1.6); }], chitter: [4, .34, () => { const d = samples(1); let t = 0, g = rr(.035, .06); const f = rr(1500, 2300); while (t < .8) { modes(d, t, [[f * rr(.95, 1.05), 1, .005], [f * 2.3, .5, .003]], .5 + .5 * Math.sin(t * 9)); burst(d, t, f * 1.6, 2, .004, .6); t += g * rr(.7, 1.3); if (Math.random() < .12) t += .11; } return finish(d); }], cdie: [2, .55, () => { const d = samples(1.2); for (let i = 0; i < 16; i++) { const t = Math.random() ** 1.5 * .7; burst(d, t, rr(1100, 3600), 1.4, .009, rr(.4, 1.2)); } let p = 0; lay(d, fill(.9, (t, u) => { p += (1500 - 1000 * u) / SR; return Math.sin(TAU * p + 2 * Math.sin(TAU * p * 1.41)) * (1 - u) ** 1.5 * (.5 + .5 * Math.sin(TAU * (50 - 32 * u) * t)); }), 0, .8); return finish(d, 1.3); }], skitter: [4, .22, () => { const d = samples(.4); for (let i = 0; i < 7; i++) modes(d, i * .045 + rr(0, .02), [[rr(1300, 2600), 1, .005], [rr(3000, 4200), .5, .003]], rr(.3, 1)); return finish(d); }],
  growl: [4, .6, () => { const f = rr(46, 58); return finish(voice(rr(1.3, 2), { f0: glide(f, f * 1.15, f * .9), amp: hump(.2, .5), throat: throat2([[260, 4, 1.2], [620, 5, .6], [1500, 6, .2]], [[320, 4, 1], [760, 5, .5], [1600, 6, .15]]), breath: .8, rough: 1, growl: .7, gf: rr(19, 26) }), 2.6, .1); }], roar: [3, .95, () => { const f = rr(74, 88), d = samples(2.3), o = { amp: hump(.07, .7), breath: 1.4, rough: 1, growl: .5 }; lay(d, finish(voice(2, { ...o, f0: glide(f * .8, f * 1.5, f * 1.3, f * .7), gf: 31, throat: throat2([[430, 3, 1.2], [980, 4, .9], [2300, 5, .4]], [[300, 3, 1.1], [680, 4, .5], [1800, 5, .2]]) }), 3)); lay(d, finish(voice(2.1, { ...o, f0: glide(f * .42, f * .7, f * .36), gf: 17, throat: throat2([[180, 3, 1.4], [420, 4, .7]], [[140, 3, 1.2], [360, 4, .5]]) }), 2.4), .03, .8); return finish(d, 1.4, .4); }], bdie: [1, .95, () => { const d = samples(3); lay(d, finish(voice(2.2, { f0: glide(105, 120, 70, 38), amp: hump(.05, .8), breath: 1.2, rough: 1, growl: .6, gf: 24, throat: throat2([[460, 3, 1.2], [1000, 4, .8], [2200, 5, .3]], [[200, 3, 1], [480, 4, .4], [1500, 5, .1]]) }), 2.8)); burst(d, 2, 60, .9, .2, 2.4, 'l', .008); return finish(d, 1.2, .4); }], stomp: [4, .7, () => { const d = samples(.6); burst(d, 0, 65, .9, .09, 2.8, 'l', .004); burst(d, .01, 420, .7, .05, .6, 'b', .01); grit(d, .04, .4, 12, 900, 3000, .2, .008); return finish(d, 1.2); }], shuffle: [4, .2, () => { const d = samples(.5), s = svf(); lay(d, fill(.4, (t, u) => s.run(wn(), 900 + 700 * u, .7).b * Math.sin(Math.PI * u) * (.6 + .4 * Math.random()))); burst(d, .3, 120, .8, .03, .9, 'l'); return finish(d); }],
  chomp: [3, .9, () => { const d = samples(.9); burst(d, 0, 90, .8, .08, 2.4, 'l', .003); modes(d, 0, woodM(260, .02), 1.2); modes(d, .015, stoneM(900), .8); burst(d, .02, 1100, .6, .12, .8, 'b', .02); grit(d, .03, .3, 14, 900, 3000, .6, .008); return finish(d, 1.4); }], serp: [3, .95, () => { const d = samples(2.8), f = rr(50, 60), s = svf(); lay(d, finish(voice(2.5, { f0: glide(f, f * 1.7, f * 1.4, f * .7), amp: hump(.14, .6), breath: 1, rough: .9, growl: .45, gf: 13, throat: throat2([[220, 3, 1.3], [560, 4, .8], [1300, 5, .3]], [[340, 3, 1], [820, 4, .7], [1500, 5, .2]]) }), 2.6)); let p = 0; lay(d, fill(1.9, (t, u) => { p += (900 - 480 * u + 40 * Math.sin(TAU * 11 * t)) / SR; return Math.sin(TAU * p + 1.8 * Math.sin(TAU * p * .5)) * Math.sin(Math.PI * u) ** 1.5; }), .25, .3); lay(d, fill(2, (t, u) => s.run(wn(), 3600, .6).b * Math.sin(Math.PI * u) ** 2), .3, .28); return finish(d, 1.3, .5); }], lurk: [2, .7, () => { const p = pad(3.4, [36.7, 55, 58.3], u => 90 + 210 * Math.sin(Math.PI * u), u => Math.sin(Math.PI * u) ** 1.3); return finish(p, 0, .3); }],
  sing: [3, .3, () => finish(voice(.62, { f0: glide(163, 165, 164), amp: hump(.12, .55), throat: throat2([[600, 6, 1], [1050, 8, .5], [2600, 9, .16]], [[430, 6, 1], [850, 8, .45], [2500, 9, .12]]), breath: .16, rough: .05 }))],
  bark: [4, .5, () => { const d = samples(.75), n = 1 + (Math.random() * 2 | 0), f = rr(250, 300); for (let i = 0; i < n; i++) lay(d, finish(voice(.17, { f0: glide(f * .8, f * 1.7, f * .7), amp: hump(.05, .55), throat: () => [[720, 3, 1], [1500, 4, .8], [2700, 5, .35]], breath: .7, rough: .7, growl: .35, gf: 62 }), 1.6), i * .29, 1 - i * .2); return finish(d); }], whine: [3, .3, () => { const f = rr(620, 760); return finish(voice(rr(.4, .6), { f0: glide(f, f * 1.35, f * .85), amp: hump(.2, .5), throat: () => [[1100, 4, 1], [2300, 5, .5]], breath: .15, rough: .15, vib: .02, vf: 9 })); }],
  baa: [4, .42, () => { const f = rr(270, 390); return finish(voice(rr(.6, 1), { f0: glide(f, f * 1.08, f * .9), amp: hump(.1, .4), throat: () => [[rr(690, 700), 6, 1], [1350, 8, .8], [2700, 9, .4]], breath: .3, rough: .25, growl: .5, gf: rr(9, 12), vib: .03, vf: 10 }), 1.4); }], oink: [4, .42, () => { const d = samples(.8); for (let k = 0, t = 0; k < 2 + (Math.random() * 2 | 0); k++) { lay(d, finish(voice(.16, { f0: glide(95, 130, 85), amp: hump(.15, .5), throat: () => [[420, 3, 1], [1050, 4, .9], [2100, 5, .4]], breath: 1.6, rough: 1, growl: .8, gf: 42 }), 2), t, rr(.6, 1)); t += rr(.17, .26); } return finish(d); }], squeal: [2, .5, () => { const f = rr(560, 720); return finish(voice(.7, { f0: glide(f * .8, f * 1.4, f * 1.25, f * .8), amp: hump(.06, .4), throat: () => [[1100, 4, 1], [2300, 5, .9], [3500, 6, .5]], breath: .6, rough: .7, vib: .03, vf: 17 }), 1.8); }],
  gull: [4, .3, () => { const d = samples(1.9), n = 1 + (Math.random() * 4 | 0), f = rr(980, 1250); for (let i = 0; i < n; i++) lay(d, finish(voice(.34, { f0: glide(f * .82, f * 1.28, f * 1.1, f * .78), amp: hump(.12, .5), throat: () => [[1500, 4, 1], [2900, 5, .8], [4300, 6, .3]], breath: .15, rough: .3 })), i * .4, 1 - i * .16); return finish(d); }],
  bird1: [3, .2, () => { const f = rr(2600, 3300); return chirps(1.2, Array.from({ length: 4 }, (_, i) => [i * .24, .16, f * (1 + (i % 2) * .16), f * (1.25 - (i % 2) * .1)])); }], bird2: [3, .17, () => { const f = rr(3800, 4800); return chirps(1.1, Array.from({ length: 9 }, (_, i) => [i * .085, .055, f * 1.2, f * .85, 1 - i * .06])); }], bird3: [3, .22, () => { const f = rr(1500, 1900); return chirps(1.8, [[0, .5, f, f * 1.03], [.55, .22, f * 1.34, f * 1.3], [.8, .6, f * 1.12, f * .98, 1, 40, 7]]); }], bird4: [2, .2, () => { const f = rr(2000, 2500); return chirps(1.3, [[0, .3, f, f * 1.7, .8, 180, 26], [.42, .3, f, f * 1.7, .9, 180, 26], [.84, .4, f * 1.1, f * 1.9, 1, 220, 28]]); }], parrot: [3, .24, () => { const f = rr(720, 900); return finish(voice(.42, { f0: glide(f, f * 1.35, f * .85), amp: hump(.06, .4), throat: () => [[1900, 3, 1], [3300, 4, .9]], breath: .6, rough: 1, growl: .5, gf: 58 }), 2); }], owl: [2, .3, () => chirps(2.2, [[0, .35, 330, 345], [.62, .2, 350, 350, .7], [.9, .85, 352, 318, 1, 5, 6]])], frog: [4, .24, () => { const d = samples(.7), f = rr(420, 760); for (let i = 0; i < 9; i++) modes(d, i * .026, [[f, 1, .012], [f * 2.1, .5, .007], [f * 3.2, .25, .004]], Math.sin(Math.PI * (i + 1) / 10)); return finish(d); }], dolphin: [3, .3, () => { const n = []; let t = .3; for (let i = 0; i < 14; i++) n.push([i * .016, .01, 4200, 3400, .5]); n.push([t, .35, 2600, 5200, 1], [t + .4, .25, 4800, 3000, .8]); return chirps(1.2, n); }],
  talk: [8, .34, () => { const n = 3 + (Math.random() * 4 | 0), d = samples(n * .19 + .2), f = 128; let t = 0; for (let i = 0; i < n; i++) { const v = pick(SAY_V), w = pick(SAY_V), L = rr(.12, .2), k = 1.12 - .22 * i / n + rr(-.06, .08); if (Math.random() < .6) burst(d, t, pick([1800, 3400, 5200]), 1, .012, .16, 'b', .006); lay(d, voice(L, { f0: glide(f * k, f * k * rr(.95, 1.12), f * k * .94), amp: hump(.2, .35), throat: throat2([[v[0], 6, 1], [v[1], 9, .5], [2700, 9, .18]], [[w[0], 6, 1], [w[1], 9, .45], [2600, 9, .15]]), breath: .18, rough: .12 }), t + .015); t += L + rr(.0, .05); } return finish(d, 1.2); }],
  chuff: [4, .4, engineHit], start: [1, .7, () => { const d = samples(1.8); modes(d, 0, ironM(700, .06), .5); let t = .15; for (let i = 0; i < 9; i++) { lay(d, engineHit(), t, .4 + i * .07); t += .23 - i * .017; } return finish(d); }], horn: [1, .75, () => { const p = [116.5, 146.8, 233].map(f => ({ f, p: 0 })), s = svf(); return finish(fill(1.8, (t, u) => { let y = wn() * .12; for (const o of p) { o.p = (o.p + o.f / SR) % 1; y += o.p < .3 ? 1 : -.43; } return s.run(y, 500 + 900 * Math.min(1, u * 8), .9).l * Math.min(1, u * 22) * Math.min(1, (1 - u) * 5); }), 1); }],
  slurp: [2, .4, () => { let p = 0; const s = svf(); return finish(fill(.7, (t, u) => { p += (300 + 900 * u) / SR; return (Math.sin(TAU * p) * (Math.sin(TAU * 26 * t) > 0 ? 1 : .1) + s.run(wn(), 900 + 2200 * u, 4).b) * Math.sin(Math.PI * u) ** .6; })); }], burp: [1, .5, () => finish(voice(.5, { f0: glide(120, 95, 78), amp: hump(.08, .4), throat: () => [[430, 4, 1], [900, 6, .5]], breath: .3, rough: 1, growl: .7, gf: 38 }), 2)], splat: [2, .55, () => { const d = samples(.4); burst(d, 0, 1900, .5, .012, 1.6); burst(d, 0, 260, .8, .03, 1.6, 'l'); burst(d, .02, 900, 1.6, .05, .6, 'b', .01, 380); return finish(d); }],
  clap1: [3, 1, () => thunder(4.6, true)], clap2: [3, .8, () => thunder(6.5, false)], drip: [5, .3, () => { const d = samples(.4), f = rr(900, 2100); let p = 0; lay(d, fill(.05, (t, u) => { p += f * (1 + u * .9) / SR; return Math.sin(TAU * p) * (1 - u) ** 1.5; })); modes(d, .05, [[f * 1.9, .3, .03]]); return finish(d); }],
  dusk: [1, .62, () => { const d = samples(6); lay(d, pad(6, [55, 58.3, 82.4], u => 160 + 520 * Math.sin(Math.PI * u) ** 2, u => Math.sin(Math.PI * u) ** 1.2), 0, 1.8); [220, 207.7, 164.8].forEach((f, i) => modes(d, .3 + i * .9, [[f, 1, 1], [f * 2.76, .35, .5], [f * 5.4, .12, .2]], .35, .001)); return finish(d, 0, 1); }], dawn: [1, .5, () => { const d = samples(5); lay(d, pad(5, [130.8, 196, 246.9, 329.6], u => 300 + 1400 * u * (1 - u) * 2, u => Math.sin(Math.PI * u) ** 1.2), 0, 1); [329.6, 392, 493.9, 659.3, 784].forEach((f, i) => modes(d, .3 + i * .24, pluckM(f, .9), .5, .001)); return finish(d, 0, 1); }],
  deer: [3, .5, () => { const f = rr(330, 420); return finish(voice(.3, { f0: glide(f, f * 1.9, f * .8), amp: hump(.05, .5), throat: () => [[900, 4, 1], [2000, 5, .7], [3200, 6, .3]], breath: .5, rough: .8, growl: .3, gf: 52 }), 1.8); }], cluck: [4, .3, () => { const n = 2 + (Math.random() * 3 | 0), d = samples(n * .2 + .15), f = rr(380, 470); for (let i = 0; i < n; i++) lay(d, finish(voice(.09, { f0: glide(f, f * 1.35, f * .8), amp: hump(.1, .5), throat: () => [[950, 4, 1], [2100, 5, .6]], breath: .25, rough: .6 })), i * rr(.17, .2), rr(.6, 1)); return finish(d); }], cackle: [3, .45, () => { const d = samples(1.3), f = rr(480, 560); let t = 0; for (let i = 0; i < 5; i++) { const L = i === 3 ? .3 : .09; lay(d, finish(voice(L, { f0: glide(f, f * (L > .2 ? 1.9 : 1.3), f * .9), amp: hump(.08, .4), throat: () => [[1050, 4, 1], [2400, 5, .8]], breath: .4, rough: .8 }), 1.4), t); t += L + .06; } return finish(d); }],
  crow: [2, .5, () => { const d = samples(2.2), f = 480; for (const [t, L, a, b] of [[0, .16, 1, 1.2], [.22, .16, 1.25, 1.35], [.44, .3, 1.5, 1.7], [.8, .95, 1.6, .85]]) lay(d, finish(voice(L, { f0: glide(f * a, f * (a + b) * .53, f * b), amp: hump(.08, .35), throat: () => [[1200, 3, 1], [2500, 4, .8], [3600, 5, .3]], breath: .25, rough: .5 }), 1.5), t); return finish(d); }], hissy: [2, .4, () => { const s = svf(); return finish(fill(.8, (t, u) => s.run(wn(), 3300 + 900 * Math.sin(u * 6), .8).b * Math.sin(Math.PI * u) ** .8)); }], eagle: [3, .3, () => { const f = rr(2500, 2900); return chirps(1.7, [[0, .16, f * .8, f * 1.05, .8], [.2, .16, f * .85, f * 1.1, .9], [.42, .9, f * 1.2, f * .72, 1, 60, 23]]); }], wings: [3, .4, () => { const d = samples(.9); for (let i = 0; i < 7; i++) burst(d, i * .1, rr(500, 800), .8, .02, 1 - i * .11, 'b', .02); return finish(d); }], batty: [3, .1, () => chirps(.3, Array.from({ length: 4 }, (_, i) => [i * .06, .025, rr(7800, 9000), 6200]))],
  blow: [2, .8, () => { const a = svf(), b = svf(); return finish(fill(1.8, (t, u) => { const n = wn(); return (a.run(n, 420 + 500 * (1 - u), .7).l * 1.4 + b.run(n, 2600, .5).b * .7) * Math.min(1, u * 22) * (1 - u) ** 1.6; })); }], whale: [2, .6, () => { const d = samples(5); let p = 0; const c = glide(150, 230, 190, 330, 260, 120), v = rr(.9, 1.15); lay(d, fill(4.4, (t, u) => { p += c(u) * v * (1 + .012 * Math.sin(TAU * 5 * t)) / SR; return (Math.sin(TAU * p) + .35 * Math.sin(TAU * 2 * p + .6) + .15 * Math.sin(TAU * 3 * p)) * Math.sin(Math.PI * u) ** .6; })); return finish(d, 1.1, .5); }],
  // loops
  surfL: [1, .6, () => looped(19, L => { const d = samples(L), a = svf(), b = svf(), c = svf(), W = []; for (let t = -3; t < L; t += rr(4.2, 6.6)) W.push([t, rr(.6, 1)]); for (let i = 0; i < d.length; i++) { const t = i / SR; let e = 0, f = 0; for (const [s, g] of W) { const x = t - s; if (x > 0 && x < 9) { const r = x < 1.7 ? (x / 1.7) ** 2.4 : Math.exp(-(x - 1.7) / 1.5); e += r * g; if (x > 1.5) f += Math.min(1, (x - 1.5) / .7) * Math.exp(-(x - 1.5) / 1.9) * g; } } const n = wn(); d[i] = a.run(n, 170 + 620 * Math.min(1, e), .6).l * (.18 + e) * 1.7 + b.run(n, 1500, .4).b * e * .35 + c.run(n, 4800, .5).b * f * .34; } return d; })],
  windL: [1, .6, () => looped(13, L => { const a = svf(), b = svf(), c = svf(), k = TAU / 13; return fill(L, t => { const g = .5 + .28 * Math.sin(k * 2 * t) + .22 * Math.sin(k * 5 * t + 1), n = wn(); return a.run(n, 260 + 330 * g, .8).b * g * 1.5 + b.run(n, 640 + 380 * g, 7).b * g * g * .5 + c.run(n, 3000, .5).b * g * .1; }); })], leafL: [1, .4, () => looped(11, L => { const a = svf(), b = svf(), k = TAU / 11; return fill(L, t => { const g = (.5 + .3 * Math.sin(k * 3 * t) + .2 * Math.sin(k * 7 * t + 2)) ** 2, n = wn() * (Math.random() < .5 ? 1 : .3); return (a.run(n, 3600, .5).b + b.run(n, 6500, .7).b * .6) * (.12 + g); }); })],
  cricketL: [1, .22, () => looped(8, L => { const d = samples(L); for (const [f, per, g, o] of [[4300, .62, 1, 0], [4720, .81, .7, .2], [3900, 1.05, .5, .5], [5200, .47, .35, .1]]) for (let t = o; t < L; t += per * rr(.96, 1.05)) for (let k = 0; k < 4; k++) lay(d, fill(.03, (s, u) => Math.sin(TAU * f * s) * Math.sin(Math.PI * u) ** 2), t + k * .042, g); return d; })], cicadaL: [1, .16, () => looped(9, L => { const a = svf(), b = svf(); return fill(L, t => { const x = wn() * (.5 + .5 * Math.sin(TAU * 118 * t)) ** 2, g = .55 + .45 * Math.sin(TAU / 9 * 2 * t); return (a.run(x, 5100, 7).b + b.run(x, 6900, 9).b * .7) * g; }); })],
  rainL: [1, .5, () => looped(6, L => { const a = svf(), b = svf(), d = fill(L, () => { const n = wn(); return a.run(n, 2600, .35).b * .5 + b.run(n, 6200, .6).b * .3; }); for (let i = 0; i < 420; i++) burst(d, rr(0, L - .05), rr(1500, 6500), 2.2, rr(.002, .006), rr(.2, 1)); return d; })], roofL: [1, .55, () => looped(6, L => { const a = svf(), d = fill(L, () => a.run(wn(), 520, .6).b * .5); for (let i = 0; i < 330; i++) modes(d, rr(0, L - .1), woodM(rr(260, 620), .012), rr(.05, .4)); return d; })],
  fireL: [1, .5, () => looped(7, L => { const a = svf(), k = TAU / 7, d = fill(L, t => a.run(wn(), 210 + 70 * Math.sin(k * 5 * t), .7).l * (.8 + .3 * Math.sin(k * 11 * t))); for (let i = 0; i < 95; i++) burst(d, rr(0, L - .1), rr(1100, 5600), 1.6, rr(.002, .008), Math.random() ** 3 * 2.4 + .1); for (let i = 0; i < 9; i++) { const t = rr(0, L - .2); burst(d, t, 900, .8, .014, 1.9); modes(d, t, woodM(480, .02), .7); } return d; })], underL: [1, .6, () => looped(9, L => { const a = svf(), b = svf(), k = TAU / 9; const d = fill(L, t => { const n = wn(); return a.run(n, 130 + 50 * Math.sin(k * 2 * t), .9).l * 2 + b.run(n, 420 + 160 * Math.sin(k * 3 * t), 3).b * .35; }); for (let i = 0; i < 16; i++) lay(d, bubbles(.4, 5, 260, 700), rr(0, L - .5), .22); return d; })], caveL: [1, .5, () => looped(12, L => { const a = svf(), b = svf(), k = TAU / 12; return fill(L, t => { const n = wn(); return a.run(n, 95 + 20 * Math.sin(k * 2 * t), 4).b * 2.2 + b.run(n, 260 + 60 * Math.sin(k * 3 * t), 9).b * (.5 + .4 * Math.sin(k * 2 * t + 1)); }); })],
  skeetL: [1, .3, () => looped(3, L => { let p = 0, q = 0; const k = TAU / 3, s = svf(); return fill(L, t => { const f = 610 + 26 * Math.sin(k * 4 * t) + 14 * Math.sin(k * 11 * t); p = (p + f / SR) % 1; q = (q + f * 1.007 / SR) % 1; return s.run(p * 2 - 1 + (q * 2 - 1) * .5, 2600, .9).l * (.8 + .2 * Math.sin(k * 7 * t)); }); })]
};
Object.assign(SND, {                             // the Drowned King
  kingRoar: [2, 1, () => { const f = rr(34, 40), d = samples(4.2); lay(d, finish(voice(3.6, { f0: glide(f, f * 1.5, f * 1.25, f * .7), amp: hump(.14, .6), throat: throat2([[230, 4, 1.2], [560, 5, .9], [1300, 6, .4]], [[300, 4, 1], [760, 5, .7], [1700, 6, .3]]), breath: .8, rough: .9, growl: .8 })), 0, 1.2); burst(d, .1, 60, .8, 1.1, 2.4, 'l', .3); return finish(d, 1.2, .5); }],
  kingHurt: [3, .7, () => { const f = rr(44, 54); return finish(voice(1.1, { f0: glide(f, f * 1.5, f * .8), amp: hump(.06, .7), throat: throat2([[280, 4, 1.1], [640, 5, .8], [1500, 6, .3]], [[340, 4, 1], [820, 5, .5], [1800, 6, .2]]), breath: .7, rough: .9, growl: .8 })); }],
  kingUp: [1, 1, () => { const d = samples(7), a = svf(), b = svf(); lay(d, fill(6.8, (t, u) => { const n = wn(); return (a.run(n, 70 + 90 * u, .8).l * 2.2 + b.run(n, 500 + 1500 * u, .5).b * .5 * u) * Math.sin(Math.PI * u) ** 1.4; }), 0, 1); return finish(d, 1.2, .5); }],
  kingHit: [2, .9, () => { const d = samples(1.8); burst(d, 0, 46, .9, .4, 3.6, 'l', .004); burst(d, 0, 420, .7, .09, 1.4); grit(d, .03, 1.2, 22, 500, 3000, .5, .02); return finish(d, 1.3, .3); }],
  kingBreak: [1, .8, () => { const d = samples(2.2); for (const t of [0, .06, .17, .34, .5]) modes(d, t, ironM(rr(420, 900), .3), .9 * (1 - t)); burst(d, 0, 2600, .7, .02, 1.4, 'h'); burst(d, 0, 120, .8, .1, 2, 'l'); return finish(d, 1.1, .3); }],
  kingHorn: [1, .55, () => finish(pad(3.6, [55, 58.27, 110, 82.4], u => 180 + 900 * Math.sin(Math.PI * u) ** 2, u => Math.min(1, u * 9) * (1 - u) ** .7), 0, .4)],
  bell: [2, .6, () => { const d = samples(3.4); for (const t of [0, .62, 1.24]) { modes(d, t, [[392, 1, 1], [784 * 1.19, .6, .6], [392 * 2.76, .35, .4], [392 * 5.4, .15, .15]], .8, .001); burst(d, t, 3000, .7, .006, .5, 'h'); } return finish(d, 0, .4); }]
});
Object.assign(SND, {                             // the score, in D minor
  mTom: [3, .5, () => { let p = 0; const d = fill(.5, t => { p += (62 + 85 * Math.exp(-t * 26)) / SR; return Math.sin(p * TAU) * Math.exp(-t * 9); }); burst(d, 0, 900, .7, .012, .5, 'b', .001); return finish(d, 1.4); }],
  mLow: [2, .7, () => { let p = 0; const d = fill(1.1, t => { p += (39 + 48 * Math.exp(-t * 20)) / SR; return Math.sin(p * TAU) * Math.exp(-t * 4.2); }); burst(d, 0, 240, .7, .03, .8, 'l', .002); return finish(d, 1.6); }],
  mTick: [3, .13, () => { const d = samples(.12); burst(d, 0, rr(5200, 6400), 1.1, .02, 1, 'b', .004); return finish(d); }],
  mPlk: [1, .3, () => { const d = samples(2.2); modes(d, 0, [[293.66, 1, .55], [293.66 * 2.01, .3, .3], [293.66 * 5.4, .12, .07]], 1, .0005); return finish(d, 0, .4); }],
  mBass: [1, .5, () => finish(pad(.42, [73.42, 36.71], u => 700 * (1 - u) + 120, u => Math.min(1, u * 30) * (1 - u) ** 1.3))],
  mPad: [1, .4, () => finish(pad(6, [73.42, 110, 146.83, 174.61], u => 180 + 380 * Math.sin(Math.PI * u), u => Math.sin(Math.PI * u)), 0, .3)],
  mFear: [1, .34, () => finish(pad(4.6, [146.83, 155.56, 220, 233.08], u => 260 + 1500 * u * u, u => Math.sin(Math.PI * u) ** .8), 0, .2)]
});
const bank = {}, unmade = Object.keys(SND).flatMap(k => Array.from({ length: SND[k][0] }, (_, i) => [i, k])).sort((a, b) => a[0] - b[0]);
const takeOf = name => { const B = bank[name] ||= { b: [], last: -1 }; if (!B.b.length) B.b.push(SND[name][2]()); return B; };
function makeSounds() { let q; while ((q = unmade.shift()) && (bank[q[1]]?.b.length || 0) > q[0]); if (!q) return; (bank[q[1]] ||= { b: [], last: -1 }).b.push(SND[q[1]][2]()); setTimeout(makeSounds, mode === 'play' ? 90 : 24); }
let AC, out, dry, muff, airIn, caveIn, muted = false, voices = 0, heard = {};
const loops = {};
function audioOn() {
  if (AC) { if (AC.state !== 'running') AC.resume().catch(() => {}); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)(); out = AC.createGain(); out.gain.value = muted ? 0 : .8; const lim = AC.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 12; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .22; out.connect(lim).connect(AC.destination);
    muff = AC.createBiquadFilter(); muff.type = 'lowpass'; muff.frequency.value = 18000; muff.Q.value = .3; muff.connect(out); dry = AC.createGain(); dry.connect(muff);
    const room = (len, damp, pre, echo) => { const c = AC.createConvolver(), n = Math.round(len * AC.sampleRate), b = AC.createBuffer(2, n, AC.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { const t = i / AC.sampleRate, k = Math.exp(-t * damp); l += (wn() - l) * (.08 + .6 * k); d[i] = t < pre ? 0 : l * k; } for (let i = 0; i < echo; i++) { const o = Math.round(rr(pre, len * .4) * AC.sampleRate); for (let j = 0; j < 60; j++) d[o + j] += wn() * .7 * Math.exp(-j / 18) * Math.exp(-o / AC.sampleRate * damp); } } c.buffer = b; const g = AC.createGain(); g.connect(c).connect(muff); return g; };
    airIn = room(1.5, 3.6, .03, 5); caveIn = room(2.8, 1.9, .012, 26); AC.resume().catch(() => {});
  } catch (e) { AC = null; }
}
const toBuf = B => { const i = B.b.length < 2 ? 0 : (B.last + 1 + (Math.random() * (B.b.length - 1) | 0)) % B.b.length; B.last = i; const s = B.b[i]; if (!(s instanceof Float32Array)) return s; const b = AC.createBuffer(1, s.length, SR); b.getChannelData(0).set(s); return B.b[i] = b; };
const inCave = () => P.x > 500;
// Where a sound is: how loud, how dull and on which side, heard from the player's ears.
function hear(x, z) { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz), home = shackAt(P.x, P.z), shut = home && !home.open && shackAt(x, z) !== home, s = dx * Math.cos(view.yaw) - dz * Math.sin(view.yaw); return { d, g: (shut ? .5 : 1) / (1 + (d / 7) ** 1.5), lp: Math.max(420, 17000 * Math.exp(-d / 26) * (shut ? .16 : 1)), pan: clamp(s / Math.max(d, 2.5), -1, 1) * .85 }; }
// o: a thing with x and z, or nothing for the player; v is loudness, r is pitch.
function play(name, o, v = 1, r = 1, at = 0) {
  if (!AC || AC.state !== 'running' || muted) return; const now = AC.currentTime; if (voices > 30 || now + at - (heard[name] ?? -9) < .03) return; const h = o && o.x !== undefined && o !== P ? hear(o.x, o.z) : null; if (h && (h.d > 90 || h.g * v < .012)) return; heard[name] = now + at;
  const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = toBuf(takeOf(name)); s.playbackRate.value = r * rr(.95, 1.05); g.gain.value = SND[name][1] * v * (h ? h.g : 1) * rr(.88, 1); let n = s; if (h && h.lp < 15000) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = h.lp; f.Q.value = .3; n = n.connect(f); } n = n.connect(g); if (h && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = h.pan; n = n.connect(p); }
  n.connect(dry); const w = AC.createGain(); w.gain.value = inCave() ? .55 : h ? Math.min(.6, .1 + h.d * .014) : .07; n.connect(w).connect(inCave() ? caveIn : airIn); voices++; s.onended = () => { voices--; n.disconnect(); w.disconnect(); }; s.start(now + at);
}
function hum(name, v, r = 1, pan, lp = 18000) {   // set the level of a looping sound; it starts and stops itself
  let L = loops[name]; if (!AC || AC.state !== 'running') return; if (v < .004) { if (L) { L.g.gain.setTargetAtTime(0, AC.currentTime, .25); if ((L.idle += .1) > 1.6) { L.s.forEach(s => s.stop()); L.g.disconnect(); delete loops[name]; } } return; }
  if (!L) { if (!bank[name]?.b.length) return; const b = toBuf(bank[name]), g = AC.createGain(), f = AC.createBiquadFilter(), wide = pan === undefined; f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = 0; f.connect(g).connect(dry); if (inCave()) g.connect(caveIn); L = loops[name] = { g, f, s: [], p: [] }; for (const k of wide ? [-.8, .8] : [0]) { const s = AC.createBufferSource(); s.buffer = b; s.loop = true; let n = s; if (AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = k; n = n.connect(p); L.p.push(p); } n.connect(f); s.start(0, k > 0 ? b.duration * .43 : 0); L.s.push(s); } }
  L.idle = 0; const t = AC.currentTime; L.g.gain.setTargetAtTime(v * SND[name][1] * (name === 'skeetL' ? 1 : 1.8), t, .18); L.f.frequency.setTargetAtTime(lp, t, .15); for (const s of L.s) s.playbackRate.setTargetAtTime(r, t, .08); if (pan !== undefined) L.p[0]?.pan.setTargetAtTime(pan, t, .08);
}
const underfoot = () => inCave() ? 'rock' : inHall && P.y > -.05 ? (inHall.st?.floorK === BARK ? 'plank' : 'rock') : shackAt(P.x, P.z) ? 'plank' : P.y < -.05 || ponds.some(q => Math.hypot(q.x - P.x, q.z - P.z) < 8 && P.y < q.y) ? 'wade' : P.y < 1.9 ? 'sand' : P.y > 21 || slopeAt(P.x, P.z) > .78 ? 'rock' : 'grass';
const CRY = { zombie: { idle: 'groan', bite: 'snarl', hurt: 'snarl', die: 'zdie' }, crawler: { idle: 'chitter', bite: 'screech', hurt: 'screech', die: 'cdie' }, brute: { idle: 'growl', bite: 'roar', hurt: 'growl', die: 'bdie' }, shark: { bite: 'chomp', hurt: 'splash', die: 'bigsplash' }, serpent: { bite: 'serp', hurt: 'serp', die: 'serp' } };
const cry = (m, how, v = 1) => { const n = CRY[m.type]?.[how]; if (n) play(n, m, v, how === 'hurt' ? 1.15 : m.pitch ||= rr(.88, 1.12)); };
const sfx = {
  swing: () => play('swing'), chop: o => play('chop', o), stone: o => play('pick', o), hit: o => play('hit', o), dig: () => play('dig'), take: () => play('take'), craft: () => play('craft'), build: o => play('build', o), good: () => play('good'), metal: o => play('metal', o), hurt: () => play('hurt', null, 1),
  fall: o => play('timber', o), eat: () => play('eat'), drink: () => play('drink'), dusk: () => play('dusk'), dawn: () => play('dawn'), horn: o => play('horn', o)
};
// Music follows the danger: 0 a quiet day, 1 dusk and night, 2 a fight, 3 surrounded. Notes are placed on a shared beat a moment ahead.
let musicOn = true; const mus = { g: null, next: 0, i: 0, lv: 0, hold: 0, note: 5, rest: 0 };
const SCALE = [-12, -9, -7, -5, -2, 0, 3, 5, 7, 10, 12, 15], semi = n => 2 ** (n / 12);
function note(name, at, v, r = 1) { if (!bank[name]?.b.length || !AC) return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = toBuf(bank[name]); s.playbackRate.value = r; g.gain.value = SND[name][1] * v; s.connect(g).connect(mus.g); s.onended = () => g.disconnect(); s.start(Math.max(at, AC.currentTime)); }
function danger() {
  if (mode !== 'play') return 0; if (king) return 3; if (redNight()) return 2; let n = 0, b = 0; for (const m of monsters) if (!m.dead && m.rise >= 1) { const d = far(m, P); if (d < (m.sea ? 14 : 13)) { n++; if (m.type === 'brute' || m.type === 'serpent') b = 1; } }
  return n > 3 || n && b ? 3 : n ? 2 : S.t > .74 || S.t < .235 ? 1 : 0;
}
function stepMusic(dt) {
  if (!AC || AC.state !== 'running') return; if (!mus.g) { mus.g = AC.createGain(); mus.g.gain.value = 0; mus.g.connect(out); }
  const on = musicOn && !['load', 'dead'].includes(mode); mus.g.gain.setTargetAtTime(on ? mode === 'paused' ? .18 : .48 : 0, AC.currentTime, .4); if (!on) { mus.next = 0; return; }
  const want = mode === 'title' ? 1 : danger(); if (want >= mus.lv) { mus.lv = want; mus.hold = 4; } else if ((mus.hold -= dt) < 0) { mus.lv--; mus.hold = 3; }
  const beat = .145; if (mus.next < AC.currentTime) mus.next = AC.currentTime + .06; while (mus.next < AC.currentTime + .32) { bar(mus.i++, mus.next, mus.lv); mus.next += beat; }
}
function bar(i, t, lv) {
  const q = i % 16, b = Math.floor(i / 16);
  if (lv < 2) {                                  // sparse plucked notes by day; a low drone and a slow drum after dark
    if (q === 0 && b % 3 === 0 && (lv || b % 12 < 6)) note('mPad', t, .3, lv ? 1 : semi(3)); if (lv && q === 0 && b % 2 === 0) note('mLow', t, .26);
    if (lv && q === 6 && b % 4 === 1) note('mLow', t, .15); if (!lv && b % 12 < 7 && q % 4 === 0 && Math.random() < .42) { mus.note = clamp(mus.note + pick([-2, -1, -1, 1, 1, 2]), 2, 11); note('mPlk', t, rr(.4, .75), semi(SCALE[mus.note])); }
    return;
  }
  const hard = lv > 2, tom = hard ? [1, 0, .5, .7, 0, .6, .9, 0, 1, 0, .5, .7, .9, 0, .8, .6] : [1, 0, 0, .6, 0, 0, .8, 0, .9, 0, 0, .6, 0, .5, 0, 0];
  if (tom[q]) note('mTom', t, tom[q] * .8, q % 8 === 6 || q === 12 ? 1.35 : q % 8 === 3 ? 1.12 : 1); if (q === 0 || hard && q === 10) note('mLow', t, .8); if (q % 2 === 0) note('mTick', t, q % 4 ? .8 : .45);
  if (q % 4 === 0 || hard && q % 4 === 3) note('mBass', t, .7, semi([0, 0, -2, 3][b % 4])); if (q === 0 && b % 2 === 0) hard ? note('mFear', t, .7) : note('mPad', t, .6);
}
let ambT = 0, birdT = 2, beatT = 0, dreadT = 0, wasUnder = false, strokeT = 0;
function stepAudio(dt) {
  if (!AC || (ambT += dt) < .1) return; dt = ambT; ambT = 0; stepMusic(dt); const live = mode !== 'load', cave = inCave(), under = live && !cave && P.swim && P.y < FLOAT - .55, home = shackAt(P.x, P.z), shut = home && !home.open, lid = shut ? 900 : inHall ? 4200 : 18000, d = Math.hypot(P.x, P.z), h = cave ? 0 : heightAt(P.x, P.z), nightK = smooth(.72, .8, S.t) + 1 - smooth(.2, .26, S.t), day = 1 - Math.min(1, nightK), open = cave || under ? 0 : 1, wood = open * smooth(2, 6, h) * (1 - smooth(18, 26, h)), dl = shut ? .45 : inHall ? .7 : 1;
  muff.frequency.setTargetAtTime(under ? 480 : 18000, AC.currentTime, .12); if (under !== wasUnder) { wasUnder = under; under ? play('bubble', null, 1.6) : play('gasp', null, P.air < 45 ? 1.5 : .6); }
  let shore = 99; if (open) for (let i = 0; i < 8; i++) for (const r of [6, 14, 26, 42]) if (r < shore && heightAt(P.x + Math.cos(i * .785) * r, P.z + Math.sin(i * .785) * r) < 0) shore = r; if (h < .3) shore = 0;
  hum('surfL', open * dl * (P.swim ? .4 : 1.05 / (1 + (shore / 16) ** 1.7)), 1, undefined, Math.min(lid, 14000 / (1 + shore / 14)));
  hum('windL', open * dl * (.1 + .3 * smooth(8, 30, h) + .5 * clamp((wx.w - 1) / 1.6, 0, 1)), .9 + .15 * clamp(wx.w - 1, 0, 2), undefined, lid); hum('leafL', dl * wood * (.22 + .5 * clamp((wx.w - 1) / 1.6, 0, 1)), 1, undefined, lid);
  const wet = here().flake ? 0 : open * wx.r; hum('rainL', wet * (home ? .3 : .95), 1, undefined, home ? 1400 : 18000); hum('roofL', home ? wet * .8 : 0);
  hum('cricketL', open * dl * Math.min(1, nightK) * (.35 + .65 * smooth(1, 4, h)) * (isle === 'green' || isle === 'city' ? 1 - wx.r : 0), 1, undefined, shut ? 3000 : 18000); hum('cicadaL', (isle === 'green' ? 1 : 0) * dl * wood * day * smooth(.36, .46, S.t) * (1 - smooth(.6, .7, S.t)) * (1 - wx.r) * (1 - .6 * wx.c)); hum('underL', under ? 1 : 0); hum('caveL', cave ? .8 : 0);
  let f = null, fd = 26; for (const q of fires) if (q.fuel > 0) { const k = Math.hypot(q.x - P.x, q.z - P.z); if (k < fd) { fd = k; f = q; } } const fh = f && hear(f.x, f.z), torch = S.torch && held.torch.visible ? .16 : 0; fh && fh.g > torch ? hum('fireL', fh.g * 1.1, 1, fh.pan, fh.lp) : hum('fireL', torch, 1.25, 0);
  const q = skeeter, qh = q && Math.hypot(q.x - P.x, q.z - P.z); if (q) { const s = hear(q.x, q.z), v = q.state === 'sip' && q.sip ? 0 : clamp(1 - qh / 8, 0, 1) ** 1.6; hum('skeetL', v, 1 + Math.sin(q.t * 3.1) * .12 - q.full * .03, clamp(s.pan * 1.1, -1, 1)); } else hum('skeetL', 0, 1, 0);
  if (mode !== 'play' && mode !== 'title') return;
  if ((birdT -= dt) < 0) { birdT = rr(1.6, 5.5); const a = rr(0, TAU), r = rr(10, 38), at = { x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r }; if (cave) play('drip', at, 1.4, rr(.8, 1.2)); else if (open && wx.r < .4) { if (day > .5) { if (shore < 30 && Math.random() < .55) play('gull', at, 1.5, rr(.9, 1.1)); else if (h > 1.6) play(pick(['bird1', 'bird2', 'bird3', 'bird4', 'bird1', 'parrot']), at, 1.7, rr(.88, 1.12)); } else if (ponds.some(p => Math.hypot(p.x - P.x, p.z - P.z) < 30)) { play('frog', at, 2, rr(.8, 1.2)); birdT *= .35; } else if (h > 3 && Math.random() < .3) play('owl', at, 1.8); } if (P.swim && Math.random() < .4) play(under ? 'dolphin' : 'gull', at, .8); }
  if (mode !== 'play') return; if (S.hp < 30 && (beatT -= dt) < 0) { beatT = .62 + S.hp / 60; play('heart', null, 1.2 - S.hp / 60); } if (under && Math.random() < dt * .9) play('bubble', null, .7);
  const s = P.swim && monsters.find(m => m.sea && !m.dead), sd = s ? Math.hypot(s.x - P.x, s.z - P.z) : 99; if (s && sd < 24 && (dreadT -= dt) < 0) { dreadT = s.state === 'charge' ? .24 : .4 + sd * .055; play('dread', null, s.state === 'charge' ? 1.2 : 1 - sd / 34, (me.dread ^= 1) ? 1 : 1.06); }
}

/* ---------- state ---------- */
const fresh = seed => ({ v: 4, seed, t: .3, day: 1, x: 0, z: 0, hp: 100, food: 85, water: 80, stam: 100, pack: [{ k: 'water', n: 5 }, { k: 'cooked', n: 1 }, { k: 'axe', n: 1 }, { k: 'torch', n: 1 }, ...Array(10).fill(null)], has: {}, torch: 0, stage: 0, put: {}, looted: 0, drops: [], lit: false, won: false, kills: 0, wave: 0, builds: [], wx: 'clear', wxT: 100, made: {}, dig: 0, dug: {}, holes: [], relics: [], folk: [], track: -1, folkT: 105, site: null, ring: null, campLv: 0, lm: null, seen: '', found: [], rum: [], notes: [], goTo: null, sk: {}, pk: {}, parts: [], fit: {}, wname: {}, wk: {}, tro: {}, off: [], pals: {}, pal: null, met: {}, idea: [], stations: {}, temper: {}, lost: [], pot: 0, row: null, feast: 0, quest: null, xmark: null, port: null, isle: 'green', mode: 'survivor', heat: 100, voy: null });
let S = fresh(1), look = randomLook(), who = '', mode = 'load';   // modes: title, look, play, craft, paused, dead, ending, won
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, ground: true, swing: 0, cool: 0, hurt: 0, air: 100, top: 0, step: 0, moving: 0, sprint: false, roll: 0, rx: 0, rz: 0, back: false, safe: 0, charge: 0, held: false, counter: 0, combo: 0, comboT: -9, side: 1, perfT: 0, kick: 0, heavy: 0 };
let freeze = 0, slowT = 0, corpses = [], detail = 0, fps = 0;
const me = P, view = { yaw: 0, pitch: -.2, d: 4 };
let monsters = [], boars = [], falling = [], target = null, placing = null, hero, held, pending = null, spawnIn = 0, spawnLeft = 0, shake = 0, cause = '';

// Sharks and the sea serpent are single skinned bodies. The shader bends each one along a chain of points that trails behind its head,
// so it swims like a living animal instead of a set of joints. Rest pose: nose at z = 0, tail towards +z.
const SPN = 16;
const seaT = { value: 0 }, seaN = { value: 0 };  // time for moving light, and how dark it is
// Markings, wet shine and the light that ripples down through the water, worked out for every pixel.
const seaMarks = kind => kind === undefined ? 'gloss=kind==4.?1.6:.5;' : hideMarks(kind), hideMarks = shark => `
      float bd=step(8.15,vTx.z)*step(vTx.z,8.45);vec3 q=vOp;float g0=texture2D(uD,q.zy*.23).a*bw.x+texture2D(uD,q.zx*.23).a*bw.y+texture2D(uD,q.xy*.23).a*bw.z,g1=texture2D(uD,q.zy*.9+.2).a*bw.x+texture2D(uD,q.zx*.9+.2).a*bw.y+texture2D(uD,q.xy*.9+.2).a*bw.z,g2=texture2D(uD,q.zy*vec2(1.6,5.)).a*bw.x+texture2D(uD,q.zx*vec2(1.6,5.)).a*bw.y+texture2D(uD,q.xy*3.).a*bw.z;gloss=kind==4.?1.6:kind==2.?.12:.6;
      if(kind==8.){` + (shark ? `
        float gr=1.;if(bd>.5){float ln=-.035-smoothstep(.7,.1,q.z)*.03+smoothstep(2.2,3.2,q.z)*.09+(g1-.5)*.13+(g0-.5)*.16,up=smoothstep(-.012,.014,q.y-ln);vec3 bk=mix(vec3(.112,.132,.146),vec3(.052,.062,.072),smoothstep(.02,.34,q.y));bk*=.72+g0*.55;bk=mix(bk,bk*vec3(1.25,1.12,.95),smoothstep(.5,.75,g1));vec3 bl=vec3(.62,.62,.58)*(.82+g1*.3);bl=mix(bl,vec3(.5,.36,.32),smoothstep(.5,.2,q.z)*.35);diffuseColor.rgb=mix(bl,bk,up);
          float gz=(q.z-.915+q.y*.16)/.066,gi=floor(gz),gf=fract(gz)-.5,gw=step(0.,gi)*step(gi,4.)*smoothstep(-.21,-.15,q.y)*(1.-smoothstep(.08+gi*.008,.13+gi*.008,q.y)),sl=gw*smoothstep(.2,.03,abs(gf+.1));gr=1.-sl;diffuseColor.rgb*=mix(1.,.16,sl);diffuseColor.rgb*=1.+gw*.22*smoothstep(.05,.45,gf);
          vec2 pc=q.zy*62.;vec2 pi=floor(pc);float ph=fract(sin(dot(pi,vec2(12.9,78.2)))*43758.5);float po=smoothstep(.24,.1,length(fract(pc)-.5))*step(.62,ph)*smoothstep(.42,.2,q.z)*far;diffuseColor.rgb*=1.-po*.55;
          vec2 sa=vec2(q.z*3.1+q.y*2.,q.y*13.-q.z*4.);float sc=smoothstep(.035,.0,abs(fract(sa.y*.31+g0*.4)-.5))*smoothstep(.66,.72,texture2D(uD,vec2(sa.x*.05,sa.y*.021)).a)*up;diffuseColor.rgb+=sc*.16;}
        else diffuseColor.rgb*=.75+g1*.5;hgt=(g2*.5+g1*.3)*gr;bmp=.006+(1.-gr)*.03;` : `
        if(bd>.5){float an=atan(q.y,q.x*1.15),hd=smoothstep(.75,.2,q.z),by=smoothstep(-.5,-.75,q.y/max(length(q.xy),.01)),nn=q.z>8.6?20.:q.z>6.4?26.:34.;vec2 sc=vec2(q.z*mix(15.,7.,by),an/6.2832*nn);float rw=floor(sc.x),e0=fract(sc.y+.5*mod(rw,2.))-.5,sx=fract(sc.x),ed=sx+(1.-by)*e0*e0*1.5,sh=smoothstep(-.1,.8,ed)*(1.-smoothstep(.88,1.02,ed))*(1.-(1.-by)*smoothstep(.36,.5,abs(e0))*.8);float vis=far*(1.-hd)*(1.-smoothstep(.25,.7,fwidth(sc.x)+fwidth(sc.y)*.3));
          diffuseColor.rgb*=.7+g0*.6;diffuseColor.rgb*=mix(1.,.45+.75*sh,vis);diffuseColor.rgb*=1.+(fract(sin(rw*17.3+floor(sc.y+.5*mod(rw,2.))*5.7)*431.)-.5)*.45*vis;hgt=mix(g1*.6+g2*.4,sh*.7,vis);bmp=mix(.012,.011,vis);
          float gl=smoothstep(.05,.012,length(vec2((q.z-.7-q.y*.2)*1.,max(abs(q.y+.03)-.09,0.))))*step(.1,abs(q.x));diffuseColor.rgb*=1.-gl*.85;
          float lz=fract(q.z*2.6)-.5,li=smoothstep(.055,.0,length(vec2(lz/2.6,q.y-.02)))*step(.9,q.z)*step(q.z,10.2);totalEmissiveRadiance+=li*li*vec3(.12,.85,.75)*(.25+1.6*uN)*(.7+.3*sin(uT*1.7-q.z*1.6));}
        else{diffuseColor.rgb*=.7+g1*.6;hgt=g2;bmp=.01;}`) + `
        diffuseColor.rgb*=.94;bmp*=far;}`;
function bendMat(seg, hinge, shark) {
  const m = surface({ side: THREE.DoubleSide }), base = m.onBeforeCompile, u = { uS: { value: Array.from({ length: SPN }, () => V()) }, uSeg: { value: seg }, uJaw: { value: 0 }, uHinge: { value: V(...hinge) }, uRoll: { value: 0 } };
  m.onBeforeCompile = s => {
    base(s); Object.assign(s.uniforms, u, { uT: seaT, uN: seaN });
    s.fragmentShader = 'uniform float uT,uN;varying vec3 vW;\n' + s.fragmentShader.replace('bmp*=far;', 'float gloss=.3;bmp*=far;' + seaMarks(shark)).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {vec3 vd=normalize(vViewPosition),wn=inverseTransformDirection(normal,viewMatrix);float dp=smoothstep(.05,-.5,vW.y),fr=pow(1.-clamp(dot(vd,normal),0.,1.),4.);
      #if NUM_DIR_LIGHTS > 0
        vec3 hv=normalize(directionalLights[0].direction+vd);float nh=max(dot(normal,hv),0.);reflectedLight.directDiffuse+=directionalLights[0].color*gloss*(pow(nh,60.)*.2+pow(nh,12.)*.035)*(1.-dp*.7);
        vec2 cp=vW.xz*1.15+vW.y*.35;float c1=sin(cp.x*2.1+uT*1.1+sin(cp.y*1.7-uT*.8)*1.4),c2=sin(cp.y*2.4-uT*1.3+sin(cp.x*1.9+uT*.9)*1.5),ca=pow(1.-abs(c1+c2)*.5,5.);reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*ca*dp*max(wn.y,0.)*.55*exp(vW.y*.12);
      #endif
      reflectedLight.indirectDiffuse+=fr*gloss*ambientLightColor*.0+fr*gloss*vec3(.16,.2,.22)*(1.-uN*.85);reflectedLight.indirectDiffuse*=mix(1.,.55+.45*smoothstep(-.7,.6,wn.y),.75);}`);
    s.vertexShader = `uniform vec3 uS[${SPN}];uniform vec3 uHinge;uniform float uSeg,uJaw,uRoll;attribute float jaw;varying vec3 vW;vec3 bP;\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      bP=position;if(jaw>.5){float c=cos(uJaw),q=sin(uJaw);vec3 d=bP-uHinge;bP=uHinge+vec3(d.x,c*d.y+q*d.z,-q*d.y+c*d.z);objectNormal=vec3(objectNormal.x,c*objectNormal.y+q*objectNormal.z,-q*objectNormal.y+c*objectNormal.z);}
      {float c=cos(uRoll),q=sin(uRoll);bP.xy=mat2(c,q,-q,c)*bP.xy;objectNormal.xy=mat2(c,q,-q,c)*objectNormal.xy;}
      float w=clamp(bP.z/uSeg,0.,${(SPN - 1.001).toFixed(3)});int i=int(w);float f=w-float(i);vec3 a=uS[max(i-1,0)],b=uS[i],c1=uS[i+1],d1=uS[min(i+2,${SPN - 1})];
      vec3 ct=b+.5*f*(c1-a+f*(2.*a-5.*b+4.*c1-d1+f*(3.*(b-c1)+d1-a)));vec3 tg=normalize(.5*(c1-a+f*(2.*(2.*a-5.*b+4.*c1-d1)+f*3.*(3.*(b-c1)+d1-a))));
      vec3 sx=normalize(cross(vec3(0.,1.,0.),tg)),sy=cross(tg,sx);bP=ct+sx*bP.x+sy*bP.y+tg*min(bP.z,0.);objectNormal=normalize(sx*objectNormal.x+sy*objectNormal.y+tg*objectNormal.z);`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=bP;vW=(modelMatrix*vec4(bP,1.)).xyz;');
  };
  m.customProgramCacheKey = () => 'bend' + shark; m.userData.u = u; return m;
}
const HIDE = 8, BODY = 8.3;                      // smooth, wet skin; BODY is the same skin with the animal's own markings painted per pixel
function sheet(nu, nv, f, col, kind = HIDE) {   // a smooth surface from f(u, v) => [x, y, z]; col is a colour or a function of u, v and position
  const P = [], N = [], C = [], c = new THREE.Color(), n = V(), a = V(), b = V(), gp = [], gn = [], gc = [], e = .004;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, p = f(u, v), q = f(Math.min(1, u + e), v), q0 = f(Math.max(0, u - e), v), r = f(u, Math.min(1, v + e)), r0 = f(u, Math.max(0, v - e)); a.set(q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]); b.set(r[0] - r0[0], r[1] - r0[1], r[2] - r0[2]); n.crossVectors(a, b); if (n.lengthSq() < 1e-14) n.set(0, 1, 0); n.normalize();
    c.set(typeof col === 'function' ? col(u, v, p) : col); gp.push(p); gn.push([n.x, n.y, n.z]); gc.push([c.r, c.g, c.b]);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const k = (i + x) * (nv + 1) + j + y; P.push(...gp[k]); N.push(...gn[k]); C.push(...gc[k]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.userData.cols = C; return [g, '#fff', [0, 0, 0], undefined, undefined, true, kind];
}
// A fin: front and back of the root, the tip, how far the front edge bows out, and its thickness.
const finG = (r0, r1, tip, bow, thick, col, tipChord = .12) => { const A = V(...r0), B = V(...r1), T = V(...tip), ch = B.clone().sub(A), sp = T.clone().sub(A), n = V().crossVectors(ch, sp).normalize(), T2 = T.clone().addScaledVector(ch, tipChord), up = sp.clone().addScaledVector(ch, -sp.dot(ch) / ch.lengthSq()).normalize();
  return sheet(12, 7, (u, v) => { const s = u < .5 ? 1 : -1, k = u < .5 ? u * 2 : 2 - u * 2, a = A.clone().lerp(T, v).addScaledVector(ch, -bow * Math.sin(v * 3.14)), b = B.clone().lerp(T2, Math.pow(v, .72)), p = a.lerp(b, k).addScaledVector(n, s * thick * (1 - v * .85) * Math.sin(Math.PI * Math.pow(k, .6))); return [p.x, p.y, p.z]; }, col); };
const mixC = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (p, q, k) => '#' + a.set(p).lerp(b.set(q), clamp(k, 0, 1)).getHexString(); })();
const lumps = (x, y, z) => (Math.sin(x * 9 + z * 5.3) * Math.sin(z * 3.7 + y * 8) + Math.sin(z * 11.3 + x * 4 + 1.7) * .5) * .5;
const withJaw = (body, jaw) => { const a = mk(body), b = mk(jaw), g = joinG([a, b]), n = a.attributes.position.count, t = new Float32Array(g.attributes.position.count); t.fill(1, n); g.setAttribute('jaw', new THREE.BufferAttribute(t, 1)); return g; };
let sharkGeo = null, serpGeo = null;             // built the first time one appears
// A fin with a curved leading edge and a hollow, slightly ragged trailing edge. A and B are the front and back of the root, T the tip.
function foil(A, B, T, { bow = .1, cut = .12, thick = .03, rag = .012, chord = .06 }, col, nv = 12) {
  const a = V(...A), b = V(...B), t = V(...T), ch = b.clone().sub(a), n = V().crossVectors(ch, t.clone().sub(a)).normalize(), t2 = t.clone().addScaledVector(ch, chord), bez = (p, m, q, v) => p.clone().multiplyScalar((1 - v) ** 2).addScaledVector(m, 2 * v * (1 - v)).addScaledVector(q, v * v), m1 = a.clone().lerp(t, .5).addScaledVector(ch, -bow), m2 = b.clone().lerp(t2, .42).addScaledVector(ch, -cut);
  return sheet(14, nv, (u, v) => { const s = u < .5 ? 1 : -1, k = u < .5 ? u * 2 : 2 - u * 2, p = bez(a, m1, t, v), q = bez(b, m2, t2, v).addScaledVector(ch, Math.sin(v * 41) * rag * Math.sin(v * 3.1)), w = Math.sqrt(k) * (1 - k) * 2.4; p.lerp(q, k).addScaledVector(n, s * thick * (1 - v * .86) * w); return [p.x, p.y, p.z]; }, col);
}
// Smooth cross-sections along a body: [z, half width, half height, centre height].
const crossOf = knots => z => { let i = 1; while (i < knots.length - 1 && knots[i][0] < z) i++; const a = knots[i - 1], b = knots[i], p = knots[Math.max(0, i - 2)], q = knots[Math.min(knots.length - 1, i + 1)], d = b[0] - a[0], t = clamp((z - a[0]) / d, 0, 1), t2 = t * t, t3 = t2 * t; return [1, 2, 3].map(k => { const m0 = (b[k] - p[k]) / (b[0] - p[0]) * d, m1 = (q[k] - a[k]) / (q[0] - a[0]) * d, v = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1; return k < 3 ? Math.max(.004, v) : v; }); };
// A head cut from the body itself: skull above the gape, jaw below it, so a shut mouth closes flush.
function gape({ at, z0, zm, zh, phi, depth, skin, gum, nu, nv }) {
  const ph = z => z <= zm ? 0 : phi * Math.sqrt(clamp((z - zm) / (zh - zm), 0, 1)), edge = (z, s) => at(z, -Math.PI / 2 + s * ph(z)), zu = u => z0 + (zh - z0) * u ** 1.3, zj = u => zm + (zh - zm) * u ** 1.6;
  const lid = (dir, zf) => (u, v) => { const z = zf(u), L = edge(z, -1), R0 = edge(z, 1), k = Math.sin(Math.PI * v); return [lerp(L[0], R0[0], v), lerp(L[1], R0[1], v) + (dir > 0 ? depth * Math.min(1, ph(z) * 1.6) : (at(z, -Math.PI / 2)[1] - L[1]) * .5) * Math.pow(k, .6), z]; };
  const rim = t => { const s = Math.sign(t) || 1, z = zm + (zh - zm) * t * t * .82 + .004; return edge(z, s); };
  return { rim, skull: [sheet(nu, nv, (u, v) => { const z = zu(u), q = ph(z); return at(z, -Math.PI / 2 + q + v * (TAU - 2 * q)); }, skin, BODY), sheet(16, 12, lid(1, zj), gum)], jaw: [sheet(18, 16, (u, v) => { const z = zj(u), q = ph(z); return at(z, -Math.PI / 2 - q + v * 2 * q); }, skin, BODY), sheet(16, 12, lid(-1, zj), gum)] };
}
// Teeth that follow the gum line: [place on the rim -1..1, half width, height, lean back].
function teethOn(rim, dir, list, col = '#e6e0cc', inset = .93) {
  const P = [], C = [], c = new THREE.Color(col), tip = new THREE.Color('#f6f2e4');
  for (const [t, w, h, lean] of list) { const p = V(...rim(t)), q = V(...rim(clamp(t + .03, -1, 1))).sub(V(...rim(clamp(t - .03, -1, 1)))).normalize(), out = V(q.z, 0, -q.x); if (out.x * p.x < 0) out.negate(); p.x *= inset; p.z += (1 - inset) * .5 * (1 - Math.abs(t)); p.y -= dir * .012;
    const A = p.clone().addScaledVector(q, -w), B = p.clone().addScaledVector(q, w), O = p.clone().addScaledVector(out, w * .45), I = p.clone().addScaledVector(out, -w * .45), T = p.clone().add(V(0, dir * h, h * lean)).addScaledVector(out, -h * .12); for (const [x, y] of [[A, O], [O, B], [B, I], [I, A]]) for (const [k, r] of [[x, c], [y, c], [T, tip]]) { P.push(k.x, k.y, k.z); C.push(r.r, r.g, r.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.userData.cols = C; return [g, '#fff', [0, 0, 0], undefined, undefined, undefined, METAL];
}
const span = (n, f) => Array.from({ length: n }, (_, i) => f((i + .5) / n * 2 - 1, i));
function makeShark() {                           // a great white: heavy shoulders, pointed snout, crescent tail
  const cs = crossOf([[0, .022, .02, .062], [.06, .078, .062, .056], [.2, .15, .122, .046], [.42, .232, .206, .026], [.7, .303, .3, .01], [1, .35, .365, 0], [1.4, .378, .412, 0], [1.85, .34, .378, .01], [2.35, .232, .268, .035], [2.8, .125, .155, .05], [3.12, .072, .082, .055], [3.38, .052, .064, .055], [3.52, .012, .03, .055]]);
  const at = (z, a) => { const [w, h, c] = cs(z), s = Math.sin(a), k = Math.cos(a), g = (m, r) => Math.exp(-(((z - m) / r) ** 2)), brow = 1 + .05 * g(.42, .1) * smooth(.25, .6, s) * (1 - smooth(.7, .95, s)), keel = 1 + .5 * smooth(2.7, 3.1, z) * Math.pow(Math.abs(k), 6); return [k * w * brow * keel, c + s * h * (s > 0 ? 1 - .05 * k * k : 1 - .1 * smooth(.2, .6, z) * (1 - smooth(.7, 1.1, z)) * s * s), z]; };
  const side = (z, s, y, out = 0) => { const [w, h, c] = cs(z), t = clamp((y - c) / h, -1, 1); return [s * (w * Math.sqrt(1 - t * t) + out), y, z]; }, gum = (u, v, p) => mixC('#6d2a2b', '#1d0a0c', smooth(.45, .84, p[2])), G0 = gape({ at, z0: 0, zm: .27, zh: .86, phi: 1.2, depth: .1, skin: '#fff', gum, nu: 40, nv: 44 });
  const back = '#4a5257', dark = '#30373c', fade = (u, v) => mixC(back, dark, .25 + v * .75), pec = (u, v) => mixC(u < .5 ? back : '#c9c9c1', u < .5 ? dark : '#3a4044', u < .5 ? v : smooth(.72, .95, v));
  const body = [...G0.skull, sheet(56, 44, (u, v) => at(.86 + 2.66 * u, -Math.PI / 2 + v * TAU), '#fff', BODY), blob([0, -.02, .93], [.24, .19, .2], '#1a090b', HIDE),
    foil([0, .37, 1.2], [0, .36, 1.9], [0, 1, 2.03], { bow: .16, cut: .2, thick: .04 }, fade, 16), foil([0, .165, 2.62], [0, .145, 2.84], [0, .28, 2.9], { bow: .1, thick: .014 }, fade, 6), foil([0, -.1, 2.68], [0, -.07, 2.88], [0, -.22, 2.95], { bow: .1, thick: .013 }, fade, 6),
    foil([0, .08, 3.06], [0, .04, 3.5], [0, .9, 3.96], { bow: .2, cut: .3, thick: .036, chord: .1 }, fade, 16), foil([0, .03, 3.1], [0, .07, 3.5], [0, -.7, 3.84], { bow: .2, cut: .3, thick: .034, chord: .1 }, fade, 16),
    ...[-1, 1].flatMap(s => [foil([s * .3, -.17, 1], [s * .26, -.2, 1.5], [s * 1.2, -.5, 1.98], { bow: .2, cut: .2, thick: .045, chord: .1 }, s > 0 ? pec : (u, v) => pec(1 - u, v), 16), foil([s * .15, -.21, 2.18], [s * .11, -.19, 2.48], [s * .34, -.36, 2.62], { bow: .12, thick: .016 }, fade, 6),
      blob(side(.39, s, .078, -.012), [.024, .034, .036], '#060708', METAL, 14, 10), blob(side(.105, s, -.004, -.004), [.009, .007, .02], '#0d0a0a', HIDE, 8, 6)]),
    teethOn(G0.rim, -1, [...span(24, t => [t * .93, .021, .066 - Math.abs(t) * .036, .12]), ...span(18, t => [t * .8, .016, .034, .5])])];
  const jaw = [...G0.jaw, teethOn(G0.rim, 1, [...span(22, t => [t * .9, .014, .058 - Math.abs(t) * .03, .1]), ...span(16, t => [t * .75, .012, .03, .5])], '#e6e0cc', .87), blob([0, -.165, .7], [.1, .035, .17], '#7c4042', HIDE)];
  return withJaw(body, jaw);
}
const SL = 11.5;
function makeSerpent() {                         // built like a giant moray: one long muscle, small eyes, needle teeth
  const NZ = -.635, cs = crossOf([[NZ, .004, .004, .008], [-.605, .058, .048, .01], [-.55, .105, .085, .012], [-.38, .14, .128, .018], [-.12, .172, .172, .03], [.12, .222, .23, .04], [.42, .262, .285, .025], [.8, .24, .275, 0], [1.3, .262, .315, 0], [2.4, .345, .4, 0], [3.8, .385, .44, 0], [5.6, .36, .41, 0], [7.6, .27, .33, 0], [9.4, .15, .22, 0], [10.7, .06, .12, 0], [SL, .008, .02, 0]]);
  const at = (z, a) => { const [w, h, c] = cs(z), s = Math.sin(a), k = Math.cos(a), g = (m, r) => Math.exp(-(((z - m) / r) ** 2)), up = smooth(.3, .7, s) * (1 - smooth(.82, 1, s)), q = 1 + .27 * g(-.16, .1) * up + .1 * g(-.5, .06) * up - .1 * g(-.27, .1) * smooth(.6, 1, s) + .07 * g(.3, .16) * smooth(.4, .9, Math.abs(k)) * smooth(-.7, 0, s) - .06 * g(.72, .1) * Math.abs(k) + Math.sin(z * 2.3 + a) * .012; return [k * w * q, c + s * h * q, z]; };
  const c1 = '#4b523c', c2 = '#22281f', c3 = '#7b7448', pale = '#a49a74', skin = (u, v, p) => { const z = p[2], n = lumps(p[0] * 1.6, p[1] * 1.6, z * 1.2), n2 = lumps(p[0] * 4 + 3, p[1] * 4, z * 3.1), [, h, c] = cs(z), y = (p[1] - c) / h, band = smooth(.42, .7, Math.sin(z * 2.4 + n * 2.1) * .5 + .5); return mixC(mixC(mixC(mixC(c1, c3, Math.max(0, n2) * .9), c2, band * .85), c2, smooth(.35, .95, y) * .75), pale, smooth(-.35, -.7, y + n * .12)); };
  const gum = (u, v, p) => mixC('#7a3a34', '#170909', smooth(-.3, .2, p[2])), G0 = gape({ at, z0: NZ, zm: -.575, zh: .26, phi: 1.42, depth: .07, skin, gum, nu: 34, nv: 36 }), top = z => { const [, h, c] = cs(z); return c + h; }, low = z => { const [, h, c] = cs(z); return c - h; };
  const web = (z0, z1, dir, H0) => { const n = Math.round((z1 - z0) * 17), hh = u => Math.pow(Math.sin(Math.PI * clamp(u * .93 + .05, 0, 1)), .55) * H0 * (.82 + .18 * Math.sin(u * 61) * Math.sin(u * 23 + 1) - .3 * Math.pow(Math.max(0, Math.sin(u * 37 + 2)), 14)); return sheet(n, 4, (u, v) => { const z = z0 + (z1 - z0) * u, h = hh(u); return [Math.sin(z * 5.2 + v * 1.4) * .045 * v, (dir > 0 ? top(z) - .03 : low(z) + .03) + dir * h * v, z + v * h * .6]; }, (u, v) => mixC(Math.round(u * n) % 2 ? '#3a3527' : '#262a20', '#8a5a34', v * v * .8)); };
  const eye = (s, out = 0) => { const p = at(-.17, .42); return [s * (Math.abs(p[0]) + out), p[1] - .01, -.17]; }, needles = (n, k, h) => span(n, (t, i) => [t * .95, .0085 + (i % 3) * .001, h * (.55 + ((i * 37) % 11) / 11 * .6) * (1 - Math.abs(t) * .5) * (i % 5 === 1 ? 1.45 : 1), .22 + (i % 2) * .15]);
  const body = [...G0.skull, sheet(150, 28, (u, v) => at(.26 + (SL - .26) * u, -Math.PI / 2 + v * TAU), skin, BODY), blob([0, .03, .3], [.15, .16, .16], '#140808', HIDE), web(.95, SL - .02, 1, .34), web(6.2, SL - .02, -1, .24),
    ...[-1, 1].flatMap(s => [blob(eye(s, -.022), [.03, .033, .035], '#a8842c', METAL, 14, 10), blob(eye(s, -.0), [.011, .02, .008], '#050505', METAL, 10, 8), foil([s * .2, -.02, .82], [s * .2, -.1, 1.02], [s * .52, -.2, 1.42], { bow: .5, cut: .1, thick: .02, rag: .06, chord: .5 }, (u, v) => mixC(c2, '#8a5a34', v * v), 10), ...chain([[s * .05, .06, -.575], [s * .07, .1, -.66], [s * .1, .11, -.71]], .012, .005, c2, HIDE, 6)]),
    teethOn(G0.rim, -1, [...needles(26, 0, .135), [.0, .008, .075, 1.1], [.12, .008, .07, 1.2], [-.12, .008, .07, 1.2]], '#d8d0b4', .95), ...barnacles([[.13, .33, 1.5, .035, 0, -.4], [.07, .35, 1.6, .025], [-.2, .28, 1.3, .03, 0, .6], [.2, .34, 2.6, .04, 0, -.5]])];
  const jaw = [...G0.jaw, teethOn(G0.rim, 1, needles(24, 1, .14), '#d8d0b4', .9), blob([0, -.075, -.08], [.05, .02, .24], '#7a3a34', HIDE), ...[-1, 1].flatMap(s => chain([[s * .035, -.045, -.5], [s * .05, -.13, -.47], [s * .05, -.2, -.38]], .009, .002, c2, HIDE, 5))];
  return withJaw(body, jaw);
}
function seaRig(type) {
  const shark = type === 'shark', g = shark ? sharkGeo ||= makeShark() : serpGeo ||= makeSerpent(), seg = (shark ? 3.95 : SL) / (SPN - 1), m = bendMat(seg, shark ? [0, -.1, .86] : [0, 0, .26], shark), o = new THREE.Mesh(g, m), G1 = new THREE.Group(), w = new THREE.Mesh(wakeG, wakeM); o.frustumCulled = false; w.renderOrder = 3; w.visible = false; G1.add(o, w); return { g: G1, u: m.userData.u, seg, mat: m, wake: w };
}
// The V of foam behind a fin that cuts the surface.
const wakeG = new THREE.PlaneGeometry(1, 1, 6, 12).rotateX(-Math.PI / 2).translate(0, 0, .5), wakeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: seaT, uL: { value: 1 } }, vertexShader: 'varying vec2 q;varying float d;void main(){q=vec2(position.x*2.,position.z);vec4 v=modelViewMatrix*vec4(position,1.);d=-v.z;gl_Position=projectionMatrix*v;}',
  fragmentShader: 'uniform float uT,uL;varying vec2 q;varying float d;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){float a=abs(q.x),w=q.y*.8+.03,k=n(vec2(q.x*7.,q.y*13.-uT*5.))*.6+n(vec2(q.x*17.,q.y*31.-uT*9.))*.4,arm=smoothstep(.17,.0,abs(a-w))*(1.-q.y),mid=smoothstep(.16,.0,a)*(1.-q.y*.8),v=(arm*.8+mid)*smoothstep(.3,.75,k+.16*(1.-q.y))*smoothstep(0.,.03,q.y);gl_FragColor=vec4(vec3(.86,.94,.95)*uL,v*.8*clamp(1.6-d*.02,0.,1.));}' });
const meatGeo = mk([[G.ball(.17, 12, 8), '#8e3b32', [0, .1, 0], undefined, [1.3, .55, .95], true, CLOTH], [G.ball(.175, 12, 8), '#d6b8a4', [0, .085, 0], undefined, [1.33, .4, 1], true, CLOTH], [G.cap(.026, .22), '#e6dcc6', [.22, .1, 0], [0, 0, 1.4], undefined, true]]);
const HANDS = ['shovel', 'axe', 'sharp', 'spear', 'pick', 'cspear', 'gsword', 'bow'];
const HELD = -.285;
function dress() {
  if (hero) { scene.remove(hero.g); hero.g.traverse(o => o.geometry && o.userData.mine && o.geometry.dispose()); }
  hero = rigFrom(lookHuman(look, S.has.mail ? 2 : S.has.vest, S.has.bag ? 2 : 1)); hero.g.traverse(o => { if (o.isMesh) o.userData.mine = 1; }); scene.add(hero.g);
  held = {}; for (const k in toolGeo) { const m = held[k] = mesh(toolGeo[k]); m.position.set(0, HELD, -.02); m.rotation.x = -1.45; (k === 'torch' || k === 'lantern' ? hero.foreL : hero.foreR).add(m); m.visible = false; }
  held.flame = flame(.34); held.flame.position.y = .48; held.torch.add(held.flame); held.lantern.rotation.x = -1.25;
  worn = {}; const w = [.88, 1, 1.18][look.build]; for (const k in WORN) { const [p, q, c = 1] = WORN[k], m = worn[k] = mesh(toolGeo[k]); m.position.set(p[0] * (p[3] ? w : 1), p[1], p[2]); m.rotation.set(...q); m.scale.setScalar(c); hero.torso.add(m); } dressTrophies(); if (S.has.furs) hero.torso.add(mesh(furG())); showGear(true);
}
// Tools you own but are not holding hang from the belt or the backpack.
const WORN = { axe: [[.2, -.27, .07, 1], [0, 3.14, -.06], .82], sharp: [[.2, -.3, .07, 1], [0, 3.14, -.06], .8], gsword: [[-.2, .08, .05, 1], [2.85, 0, 0], .78], pick: [[.19, .1, .2], [0, 0, -.08], .85], shovel: [[-.2, .02, .21], [0, 3.14, .07], .82], spear: [[.2, -.05, .35], [0, 0, .42], .82], cspear: [[.2, -.05, .35], [0, 0, .42], .82], bow: [[-.05, .28, .2], [0, 1.57, .5], .95], torch: [[-.13, .3, .3], [0, 0, .12], .7], lantern: [[.17, .2, .31], [0, 0, 0], .8] };
let worn = {};
function showGear(on) { hero.pack.visible = on; for (const k in worn) worn[k].visible = on && has(k) && !held[k].visible && !(k === 'axe' && has('sharp')) && !(k === 'spear' && has('cspear')); }
function animate(r, sp, t, o = {}) {           // walk cycle shared by people
  const a = Math.sin(t) * sp, c = Math.cos(t); r.legL.rotation.x = a; r.legR.rotation.x = -a;
  if (r.shinL) { r.shinL.rotation.x = -(.06 + Math.max(0, c) * 1.25 * sp); r.shinR.rotation.x = -(.06 + Math.max(0, -c) * 1.25 * sp); r.foreL.rotation.x = o.foreL ?? .18 + sp * .75; r.foreR.rotation.x = o.foreR ?? .18 + sp * .75; }
  r.armL.rotation.x = o.armL ?? -a * .75; r.armR.rotation.x = o.armR ?? a * .75; r.armL.rotation.z = -.09; r.armR.rotation.z = .09;
}

/* ---------- moving and colliding ---------- */
function collide(o, r, mob) {
  let hit = null;
  near(o.x, o.z, 4, c => {
    if (!c.rad || c.gone && !c.stump || c.fall) return;
    const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), m = c.rad + r;
    if (d < m) { const k = d || .01; o.x = c.x + dx / k * m; o.z = c.z + dz / k * m; if (c.own) hit = c.own; if (c.home) o.homeHit = c.home; }
  }); hallPush(o, r);
  const w = wallDist(o.x, o.z) + r + .35; if (w > 0 && o.x > 500) { const gx = wallDist(o.x + .3, o.z) - wallDist(o.x - .3, o.z), gz = wallDist(o.x, o.z + .3) - wallDist(o.x, o.z - .3), l = Math.hypot(gx, gz) || 1, m = Math.min(w, .5); o.x -= gx / l * m; o.z -= gz / l * m; }
  return hit;
}
const PLAYER_R = .32;
function movePlayer(dt) {
  if (P.ride) return rideKing(dt);
  if (P.car) return drive(dt);
  if (P.fly) return fly(dt);
  const [ix, iz] = input.move(), mag = Math.min(1, Math.hypot(ix, iz)), wade = P.swim ? .8 : clamp((-.15 - P.y) / 1, 0, 1);
  P.sprint = mag > .1 && input.sprint() && S.stam > 1 && !P.tired;
  const sp = (P.sprint && !P.charge ? 6.2 : 3.7) * (S.has.boots ? 1.1 : 1) * mag * (1 - wade * .55) * (P.charge ? .5 : 1) * (P.swim ? (1 + .05 * (level('swim') - 1)) * (perk('swim', 3, 1) ? 1.35 : 1) : 1), s = Math.sin(view.yaw), c = Math.cos(view.yaw), n = Math.hypot(ix, iz) || 1;
  const tx = (ix * c + iz * s) / n * sp, tz = (-ix * s + iz * c) / n * sp, k = 1 - Math.exp(-dt * (P.ground ? 12 : 3));
  P.vx = lerp(P.vx, tx, k); P.vz = lerp(P.vz, tz, k);
  if (P.roll > 0) { P.roll -= dt; const v = (P.back ? 7 : 8.6) * (.4 + .6 * clamp(P.roll / ROLL, 0, 1)); P.vx = P.rx * v; P.vz = P.rz * v; }
  const ox = P.x, oz = P.z; P.x += P.vx * dt; P.z += P.vz * dt; collide(P, PLAYER_R);
  let h = footAt(P.x, P.z, P.y);
  if (P.x < 500 && h < -1.2) return swim(dt, h);
  P.swim = false; P.air = Math.min(100, P.air + dt * 40);
  if ( (P.ground && !P.wasSwim && h - footAt(ox, oz, P.y) > Math.hypot(P.x - ox, P.z - oz) * (P.x > 500 ? 3 : 1.5) + (halls.length && P.x < 500 && hallsAt(P.x, P.z).length ? .3 : .001))) { P.x = ox; P.z = oz; h = footAt(ox, oz, P.y); }
  P.wasSwim = false; if (P.ground && P.y - h > Math.hypot(P.x - ox, P.z - oz) * 1.25 + .02) { P.ground = false; P.vy = 0; P.top = P.y; }
  if (P.ground && input.jump() && P.y > -.7 && P.roll <= 0) { P.vy = 5.6; P.ground = false; P.top = P.y; S.stam -= 6; }
  { const j = input.jump(); if (!P.ground && j && !P.jWas && S.has.glider && P.x < 500 && (P.y - h > 1.5 && !hallOf(P.x, P.z, P.y) || !hallOf(P.x, P.z, P.y) && P.y - heightAt(P.x - Math.sin(view.yaw) * 6, P.z - Math.cos(view.yaw) * 6) > 1.9)) { P.jWas = j; return openGlider(); } P.jWas = j; }
  if (!P.ground) { P.vy -= 15 * dt; P.y += P.vy * dt; P.top = Math.max(P.top, P.y); if (P.y <= h) { P.y = h; P.ground = true; P.vy = 0; play(underfoot(), null, 1.3); if (P.top - h > .7) play('land', null, clamp((P.top - h) / 3, .3, 1)); landed(P.top - h); } }
  else P.y = h;
  P.moving = Math.hypot(P.vx, P.vz); if (P.moving > .4 && P.swing <= 0 && P.roll <= 0 && !P.charge) P.face = turn(P.face, Math.atan2(-P.vx, -P.vz), 1 - Math.exp(-dt * 12));
  P.step += P.moving * dt * 2.1; const f = Math.floor(P.step / Math.PI); if (f !== P.foot && P.moving > 1 && P.ground) { P.foot = f; play(underfoot(), null, P.sprint ? 1.15 : .85); if (wx.r > .4 && !here().flake && !inHall && !shackAt(P.x, P.z) && P.x < 500 && f % 2) play('wade', null, .25, 1.3); if (P.y < -.05) puff(P.x, 0, P.z, '#d8f4f2', 3, { up: 1.6, sp: 1 }); }
  S.stam = clamp(S.stam + (P.sprint ? -13 : S.food > 15 && S.water > 15 ? 17 : 7) * dt, 0, 100); if (S.stam <= 1) P.tired = true; if (S.stam > 25) P.tired = false;
}
/* ---------- dodging, heavy blows and the feel of a hit ---------- */
const ROLL = .42, rise = (m, dx, dz) => Math.atan2(heightAt(m.x + dx * 1.3, m.z + dz * 1.3) - heightAt(m.x, m.z), 1.3);   // the slope a body falls onto
function dodge() {                              // roll the way you are heading, or hop back when standing still
  if (mode !== 'play' || P.car || P.ride || P.fly || P.swim || !P.ground || P.roll > 0 || placing || P.swing > .75) return; if (P.tired || S.stam < 14) { play('tick', null, 1, .6); return pop('Out of breath'); }
  const [ix, iz] = input.move(), n = Math.hypot(ix, iz), s = Math.sin(view.yaw), c = Math.cos(view.yaw); P.back = n < .2;
  if (P.back) { P.rx = Math.sin(P.face); P.rz = Math.cos(P.face); } else { P.rx = (ix * c + iz * s) / n; P.rz = (-ix * s + iz * c) / n; P.face = Math.atan2(-P.rx, -P.rz); }
  P.roll = ROLL; P.safe = .34; P.charge = 0; pending = null; P.swing = 0; S.stam -= 14; play('swing', null, .7, .7); play(underfoot(), null, 1.4, .8); puff(P.x, P.y + .1, P.z, P.y < 2.4 ? '#d9c08c' : '#7d8a55', 7, { up: 1.4, sp: 1.6 });
}
function perfect(m) { if (P.perfT > perf) return; P.perfT = perf + .6; P.counter = 2; S.stam = Math.min(100, S.stam + 16); if (!calm) slowT = .5; play('good', null, 1, 1.25); pop('Perfect dodge'); }
function pop(t) { const e = document.createElement('p'); e.textContent = t; $('pop').replaceChildren(e); }
const canCharge = () => { const w = weapon(); return !placing && !P.car && !P.swim && P.roll <= 0 && w && w !== 'bow' && !P.tired && S.stam > 16 && (target ? target.kind === 'mob' : monsters.some(m => !m.sea && far(m, P) < partFar())); };
function stepAct(dt) {                          // a tap hits at once; keep holding and the next blow winds up
  const on = input.acting(); P.safe -= dt; P.counter -= dt;
  if (P.charge > 0) {
    P.charge += dt; if (target?.kind === 'mob') P.face = turn(P.face, Math.atan2(P.x - target.x, P.z - target.z), 1 - Math.exp(-dt * 14)); if (P.charge - dt < .4 && P.charge >= .4) play('tick', null, 1.6, .7);
    if (!on || P.charge > .9) { const c = P.charge; P.charge = 0; blow(target, c < .4 ? 0 : lerp(1.9, 2.9, clamp((c - .4) / .4, 0, 1))); }
  } else if (on) { if (P.held && P.cool <= 0 && !pending && canCharge()) { P.charge = .001; held.now = weapon(); } else act(); }
  P.held = !!on;
}
function blow(t, h) { if (t && t.kind !== 'mob') t = null; const c = h ? 16 : 4; S.stam = Math.max(0, S.stam - c); P.cool = h ? .7 : perk('fight', 3, 0) ? .4 : .52; held.now = weapon(); P.swing = 1; P.heavy = h; P.face = t ? Math.atan2(P.x - t.x, P.z - t.z) : P.face; nextSwing(); pending = { t, in: .17, h }; h ? play('swing', null, 1.4, .7) : sfx.swing(); }
const nextSwing = () => { P.combo = perf - P.comboT < 1.1 ? P.combo + 1 : 0; P.comboT = perf; P.side = -P.side; }, third = () => P.combo % 3 === 2;
function landHit(m, dmg, dx, dz, h, fin) {      // one blow from the player on one body
  const was = m.hp, big = h > 0, tough = m.type === 'brute'; hitMob(m, dmg, dx, dz); if (m.boar || m.sea) return;
  m.reel = big ? 1.5 : fin ? 1.2 : .8; m.hx = dx; m.hz = dz; const pow = (big ? 9 : fin ? 7.5 : 5) * (tough ? .3 : 1); m.kx = dx * pow; m.kz = dz * pow;
  if (m.aim && m.bite > BITE && (big || !tough && m.bite - BITE > m.wind * .62)) { m.aim = false; m.bite = 0; m.cool = Math.max(m.cool, .45); }   // a heavy blow breaks any attack, a light one only an early one
  if (big && !m.dead) { m.stun = tough ? .7 : .5; if (m.type === 'zombie' && !m.climb) { m.down = 1.5; m.stun = 1.5; } }
  puff(m.x - dx * m.r, m.y + (m.type === 'crawler' ? .55 : 1.2), m.z - dz * m.r, ['#ffe2a8', '#ffb52e'], big ? 12 : 5, { lit: 1, sp: big ? 5 : 3.5, up: 2, s: .05, life: .35 });
  freeze = Math.max(freeze, m.hp <= 0 && was > 0 ? .09 : big ? .1 : .045);
}
function topple(m, dx, dz) {                    // the dead fall over before they go
  m.dead = true; m.t = 0; m.hx = dx; m.hz = dz; m.vx = m.kx; m.vz = m.kz; m.climb = null; const f = Math.atan2(-dx, -dz), a = Math.atan2(Math.sin(f - m.face), Math.cos(f - m.face)); m.fwd = Math.abs(a) < 1.57 ? 1 : -1; m.rig.g.scale.setScalar(1); corpses.push(m);
}
function stepCorpses(dt) {
  for (const m of corpses) { const g = m.rig.g, L = m.type === 'brute' ? .85 : .5, k = Math.min(1, m.t / L) ** 2; m.t += dt; m.x += m.vx * dt; m.z += m.vz * dt; m.vx *= Math.exp(-dt * 5); m.vz *= Math.exp(-dt * 5); const h = footAt(m.x, m.z, m.y); m.y = Math.max(h, m.y - dt * 7);
    g.position.set(m.x, m.y + k * (m.type === 'crawler' ? .75 : .16), m.z); m.type === 'crawler' ? g.rotation.set(0, m.face, k * 2.9, 'YXZ') : g.rotation.set(-m.fwd * k * (1.5 - rise(m, -Math.sin(m.face) * m.fwd, -Math.cos(m.face) * m.fwd)), m.face, 0, 'YXZ');
    if (!m.thud && m.t > L) { m.thud = 1; play(m.type === 'brute' ? 'stomp' : 'land', m, 1.2, .8); puff(m.x, h + .1, m.z, P.x > 500 ? '#6d6a66' : '#cdb583', 8, { up: 1.2, sp: 2 }); if (m.type === 'brute' && !calm && far(m, P) < 9) shake = .3; } if (m.t > L + .45) { m.gone = 1; dropMonster(m); } }
  if (corpses.some(m => m.gone)) corpses = corpses.filter(m => !m.gone);
}
// Warnings: a glint over anything about to strike, and a filling circle where a brute's fists will land.
const starG = (() => { const h = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? .07 : .5; h[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ShapeGeometry(h); })();
const tell = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .9, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
const stars = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(starG, tell('#ff6a3c')); m.visible = false; m.renderOrder = 6; scene.add(m); return m; });
const slams = Array.from({ length: 3 }, () => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), tell('#ee3a22')), b = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 36).rotateX(-Math.PI / 2), tell('#ff8a5c')); a.material.opacity = .32; g.add(a, b); g.visible = false; a.renderOrder = b.renderOrder = 4; scene.add(g); return g; });
function drawTells() {
  let i = 0, j = 0; if (mode === 'play') for (const m of monsters) if (m.aim && m.bite > BITE && !m.dead) { const u = 1 - (m.bite - BITE) / m.wind;
    if (i < stars.length) { const s = stars[i++]; s.visible = true; s.position.set(m.x - Math.sin(m.face) * .2, m.y + { zombie: 1.95, crawler: 1.15, brute: 2.9 }[m.type], m.z - Math.cos(m.face) * .2); s.quaternion.copy(camera.quaternion); s.scale.setScalar((m.type === 'brute' ? 1.3 : .8) * Math.sin(Math.min(1, u * 1.1 + .15) * 2.6)); }
    if (m.type === 'brute' && j < slams.length) { const s = slams[j++], q = m.reach + .55; s.visible = true; s.position.set(m.x, m.y + .1, m.z); s.scale.set(q, 1, q); s.children[0].scale.setScalar(Math.max(.05, u)); } }
  while (i < stars.length) stars[i++].visible = false; while (j < slams.length) slams[j++].visible = false;
}
const trail = (() => { const g = new THREE.RingGeometry(.75, 1.7, 26, 1, Math.PI / 2 - 1.15, 2.3), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const o = i >= 27 ? 1 : 0, k = (i % 27) / 26, v = o * k ** 1.6; c.push(v, v * .93, v * .78); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.visible = false; m.rotation.order = 'YXZ'; scene.add(m); return m; })();
/* ---------- the car ---------- */
const COAL_MAX = 180, CARS = [{ cost: { gear: 4, copper: 16, gold: 10, coal: 12 }, label: 'Build the engine', done: 'The engine runs!' }, { cost: { hide: 10, copper: 8, wood: 12 }, label: 'Fit the wheels', done: 'The wheels are on' }, { cost: { copper: 14, wood: 20, wool: 6 }, label: 'Build the body', done: 'The car is finished. Bring coal and drive it!' }];
const carNext = b => CARS[b.stage || 0], carNeeds = b => Object.fromEntries(Object.entries(carNext(b).cost).map(([k, n]) => [k, n - (b.put[k] || 0)]).filter(e => e[1] > 0));
function carModel(b) {
  b.stage ||= 0; b.put ||= {}; b.v = 0; b.steer = 0; b.spin = 0; b.fuel ||= 0; const g = b.m = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(mesh(CARG.frame)); b.parts = [mesh(CARG.engine), new THREE.Group(), mesh(CARG.body)];
  b.wheels = [[-.78, -1.02], [.78, -1.02], [-.78, 1.02], [.78, 1.02]].map(([x, z]) => { const h = new THREE.Group(), w = mesh(CARG.wheel); h.rotation.order = 'YXZ'; h.position.set(x, .42, z); h.add(w); b.parts[1].add(h); return { h, w }; }); for (const p of b.parts) g.add(p); showCar(b);
}
const showCar = b => b.parts.forEach((p, i) => p.visible = i < b.stage);
function fitCar(b) {
  if (!built.some(q => q.k === 'furnace' && far(q, b) < 14)) return say('You need a furnace close to the car'); const n = carNeeds(b), had = {}; for (const k in n) { const m = Math.min(n[k], count(k)); if (m) had[k] = m; }
  if (!Object.keys(had).length) { sfx.swing(); return say('Bring ' + costText(n)); } pay(had); for (const k in had) b.put[k] = (b.put[k] || 0) + had[k]; sfx.metal(b); puff(b.x, b.y + 1, b.z, ['#ffcf6b', '#b8753f'], 14, { w: .8 });
  if (!Object.keys(carNeeds(b)).length) { say(carNext(b).done); b.stage++; b.put = {}; showCar(b); sfx.build(b); if (b.stage === 3) { b.fuel = 40; sfx.horn(b); } } else say('Added ' + costText(had)); save();
}
function dentCar(b, d) { if (b.hp <= 0) return; b.hp = Math.max(0, b.hp - d); play('clunk', b); puff(b.x, b.y + 1, b.z, ['#b8753f', '#5b5f60'], 6); if (b.hp <= 0) { say('The car has broken down. Repair it with copper.'); play('crumble', b); if (P.car === b) getOut(); } }
const discsOf = (b, f) => b.discs.forEach(f);
function getIn(b) { if (b.fuel <= 0 && !count('coal')) return say('The car needs coal to run'); if (placing) stopPlacing(); discsOf(b, gridDel); P.car = b; b.v = 0; P.face = b.ry; view.yaw = b.ry; view.pitch = -.22; camD = 5; P.swing = 0; pending = null; play('start', b); if (!S.drove) { S.drove = 1; say(touching ? 'Left thumb drives. Push up to go, down to reverse' : 'W to go, S to reverse, A and D to steer'); } }
function getOut() {
  const b = P.car; if (!b) return; P.car = null; b.v = 0; BUILD.car.discs.forEach(([o, r, z], i) => { const [x, y] = outOf(b, o, z); b.discs[i].x = x; b.discs[i].z = y; }); discsOf(b, gridAdd);
  for (const [a, c] of [[-1.7, .3], [1.7, .3], [0, 2.6], [0, -2.8]]) { const [x, z] = outOf(b, a, c); let ok = Math.abs(heightAt(x, z) - b.y) < 1.4; near(x, z, 4, q => { if (q.rad && !q.gone && !q.fall && Math.hypot(q.x - x, q.z - z) < q.rad + .3) ok = false; }); P.x = x; P.z = z; if (ok) break; }
  P.y = heightAt(P.x, P.z); P.vx = P.vz = P.vy = 0; P.ground = true; P.wasSwim = true; P.cool = .5; P.moving = 0; camD = 4; save();
}
function drive(dt) {
  const b = P.car, [ix, iz] = input.move(), gas = Math.abs(iz) > .12 ? -iz : 0; if (b.fuel <= 0 && has('coal')) { pull(S.pack, 'coal', 1); hudDirty = true; b.fuel = 45; } if (has('coal') && b.fuel < COAL_MAX - 45) { pull(S.pack, 'coal', 1); hudDirty = true; b.fuel += 45; }
  const run = b.fuel > 0, top = 13.5, h0 = heightAt(b.x, b.z), fx = -Math.sin(b.ry), fz = -Math.cos(b.ry), grade = (heightAt(b.x + fx * 1.2, b.z + fz * 1.2) - heightAt(b.x - fx * 1.2, b.z - fz * 1.2)) / 2.4, wet = h0 < .05 ? .4 : 1;
  if (gas && run) { const want = gas > 0 ? top * gas * wet * clamp(1 - grade * .9, .15, 1.15) : 4.5 * gas; b.v += clamp(want - b.v, -dt * 14, dt * (gas > 0 ? 5.5 : 9)); b.fuel = Math.max(0, b.fuel - dt); if (b.fuel <= 0 && !has('coal')) say('The car is out of coal'); } else b.v *= Math.exp(-dt * 1.3);
  b.steer = lerp(b.steer, Math.abs(ix) > .1 ? -ix : 0, 1 - Math.exp(-dt * 7)); const dr = b.steer * clamp(b.v / 5, -1, 1) * (1.75 - Math.min(.75, Math.abs(b.v) * .055)) * dt; b.ry += dr; view.yaw += dr;
  if (Math.abs(b.v) > 2 && !looks.size && !hadLock) view.yaw = turn(view.yaw, b.ry, 1 - Math.exp(-dt * 1.8));
  const ox = b.x, oz = b.z; b.x += -Math.sin(b.ry) * b.v * dt; b.z += -Math.cos(b.ry) * b.v * dt; let bump = 0;
  for (const e of [-.95, .95]) { const [px, pz] = outOf(b, 0, e); near(px, pz, 4, c => { if (!c.rad || c.gone || c.fall) return; const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz) || .01, w = c.rad + .8; if (d >= w) return;
    if (c.type && TYPES[c.type].tool === 'axe' && !rocky(c.type) && (Math.abs(b.v) > 5.5 || (b.push = (b.push || 0) + dt * Math.abs(gas) * (run ? 1 : 0)) > .9)) { b.push = 0; fell(c, b.x, b.z); addDrop('wood', 3, c.x, c.z).auto = 1; b.v *= .55; dentCar(b, 7); play('crack', c, .8); if (!calm) shake = .3; return; }   // it knocks trees down, at speed or by leaning on them
    b.x += dx / d * (w - d); b.z += dz / d * (w - d); bump = Math.max(bump, Math.abs(dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) / d); }); if (P.car !== b) return; const o = { x: px, z: pz, y: b.y - 2 }; for (const h of hallsAt(px, pz)) if (inside(h, px, pz, .8)) { b.x = ox; b.z = oz; bump = 1; } }
  const h = heightAt(b.x, b.z); if (h < -.55 || h - h0 > Math.hypot(b.x - ox, b.z - oz) * 1.1 + .01 || Math.hypot(b.x, b.z) > 210) { b.x = ox; b.z = oz; bump = 1; } if (bump > .5) { if (Math.abs(b.v) > 6) { dentCar(b, Math.abs(b.v) * 1.5); if (!calm) shake = .25; } b.v *= -.15; if (P.car !== b) return; }
  for (const m of monsters) if (!m.sea && !m.climb && m.rise > .5 && far(m, b) < 1.5 + m.r && Math.abs(b.v) > 3 && !(m.runT > perf)) { m.runT = perf + .7; const s = Math.sign(b.v), k = Math.abs(b.v); hurtMonster(m, k * 11, fx * s, fz * s, k * 1.3); dentCar(b, m.type === 'brute' ? 26 : 5); b.v *= m.type === 'brute' ? .25 : .75; if (P.car !== b) return; }
  for (const a of boars) if (a.scare <= 0 && far(a, b) < 11) spook(a, b.x, b.z);
  b.y = heightAt(b.x, b.z); P.x = b.x; P.z = b.z; P.y = b.y; P.face = b.ry; P.vx = P.vz = 0; P.ground = true; P.swim = false; P.moving = 0; P.top = b.y; P.air = 100; S.stam = Math.min(100, S.stam + 17 * dt);
  const q = (x, z) => heightAt(...outOf(b, x, z)), pitch = Math.atan2(q(0, -1) - q(0, 1), 2), roll = Math.atan2(q(.75, 0) - q(-.75, 0), 1.5) * .85; b.m.position.set(b.x, b.y + (run ? Math.sin(perf * 38) * .006 : 0), b.z); b.m.rotation.set(lerp(b.m.rotation.x, pitch, .2), b.ry, lerp(b.m.rotation.z, roll, .2)); b.spin -= b.v * dt / .42;
  b.wheels.forEach((w, i) => { w.h.rotation.y = i < 2 ? b.steer * .5 : 0; w.w.rotation.x = b.spin; });
  if (run && (b.puffT = (b.puffT || 0) - dt * (1.6 + Math.abs(b.v) * .7)) < 0) { b.puffT = 1; const [x, z] = outOf(b, 0, -1.25); puff(x, b.y + 1.95, z, ['#d8d8d4', '#a9a9a6'], 2, { up: 1.6, g: -1.5, sp: .5, s: .14, life: 1.2 }); play('chuff', b, .8 + Math.abs(b.v) * .03, .9 + Math.abs(b.v) * .035); }
  if (Math.abs(b.v) > 7 && Math.random() < dt * 14) { const [x, z] = outOf(b, rand(-.7, .7), 1.3); puff(x, b.y + .1, z, '#cdb88c', 1, { up: 1, s: .1 }); }
}
function poseDriver(R, b, x, tools) {         // sat down, hands on the wheel
  const v = V(x, -.1, .6).applyEuler(b.m.rotation).add(b.m.position); R.g.position.copy(v); R.g.rotation.copy(b.m.rotation); animate(R, 0, 0, { armL: x < 0 ? .95 : .4, armR: x < 0 ? .95 : .4, foreL: .55, foreR: .55 }); R.legL.rotation.x = R.legR.rotation.x = 1.35; R.shinL.rotation.x = R.shinR.rotation.x = -.95; R.torso.rotation.x = .05; R.head.rotation.x = 0; R.head.rotation.y = b.steer * .4; if (tools) for (const k in toolGeo) tools[k].visible = false;
}


function landed(drop) {                        // anything over about three and a half metres hurts
  if (P.soft) { P.soft = 0; return; } if (drop < 3.5 || P.y < -.4) return; const d = (drop - 3) * 11; S.hp -= d; P.hurt = 1; cause = `${who || 'You'} fell ${Math.round(drop)} metres`; play('land', null, 1.6); sfx.hurt(); if (!calm) shake = .3; if (S.hp > 0) say(drop > 7 ? 'That was a bad fall' : 'You landed hard');
}
const FLOAT = -1.15;                          // feet height when floating at the surface
function swim(dt, h) {
  if (!P.swim) { P.swim = true; if (!P.ground) P.dvy = Math.max(-6, P.vy * .6); else P.dvy = 0; puff(P.x, .1, P.z, '#e6f6f6', 16, { up: 4, w: .4 }); play(P.dvy < -2 ? 'bigsplash' : 'splash'); if (!S.swam) { S.swam = 1; say(touching ? 'Hold the arrow button to dive' : 'Hold Space to dive'); } }
  P.ground = true; P.wasSwim = true; P.vy = 0; P.top = FLOAT; const dive = input.diving(); P.dvy = lerp(P.dvy || 0, dive ? -2.3 : P.y < FLOAT - .05 ? 1.9 : 0, 1 - Math.exp(-dt * 4)); P.y += P.dvy * dt; if (P.y > FLOAT) { P.y = P.y > FLOAT + .3 ? P.y : FLOAT; if (P.y === FLOAT) P.dvy = Math.min(0, P.dvy); else P.dvy -= 12 * dt; } P.y = Math.max(P.y, Math.min(FLOAT, h - .45));
  const far = Math.hypot(P.x, P.z); if (far > 206) { P.x *= 206 / far; P.z *= 206 / far; say('The current is too strong out here'); }
  P.vx *= Math.exp(-dt * 5); P.vz *= Math.exp(-dt * 5); P.moving = Math.hypot(P.vx, P.vz); if (P.moving > .3 && P.swing <= 0) P.face = turn(P.face, Math.atan2(-P.vx, -P.vz), 1 - Math.exp(-dt * 7)); P.step += dt * (1.5 + P.moving * 1.6);
  if (P.y > FLOAT - .3 && P.moving > .8 && Math.random() < dt * 9) puff(P.x, 0, P.z, '#dff2f2', 2, { up: 1.3, sp: 1 }); if ((strokeT -= dt * (.6 + P.moving * .5)) < 0) { strokeT = 1; if (P.y > FLOAT - .55) play('stroke', null, P.moving > .8 ? 1 : .45); }
  const under = P.y < FLOAT - .55; P.air = clamp((P.air ?? 100) + (under ? (relicHas(3) ? -2.1 : -4.2) * (perk('swim', 3, 0) ? .5 : 1) : 45) * dt, 0, 100); if (under && Math.random() < dt * 3) puff(P.x, P.y + 1.3, P.z, '#d8f4f4', 1, { up: 1, g: -3, sp: .3, s: .05 });
  S.stam = clamp(S.stam + (P.sprint ? -9 * (1 - .1 * (level('swim') - 1)) : P.moving > .6 ? -1.6 * (1 - .1 * (level('swim') - 1)) : 5) * dt, 0, 100); if (P.moving > .6) gain('swim', P.moving * dt); if (S.stam <= 1) P.tired = true; if (S.stam > 25) P.tired = false;
  if (P.air <= 0 || S.stam <= 0) { S.hp -= dt * (P.air <= 0 ? 12 : 3); P.hurt = Math.max(P.hurt, .5); cause = `${who || 'You'} drowned`; }
}
function poseSwim() {
  const w = P.step, go = clamp(P.moving / 2, 0, 1), up = P.y > FLOAT - .4 && go < .25, tilt = up ? -.25 : lerp(-.9, -1.45, go) + clamp((P.dvy || 0) * .18, -.4, .4); hero.g.rotation.set(tilt, P.face, 0, 'YXZ'); hero.g.position.set(P.x + Math.sin(P.face) * (up ? 0 : .75), P.y + (up ? -.1 : .82) + Math.sin(perf * 1.6) * .05, P.z + Math.cos(P.face) * (up ? 0 : .75));
  const sw = P.swing > 0; hero.legL.rotation.x = Math.sin(w * 2.4) * .32; hero.legR.rotation.x = -Math.sin(w * 2.4) * .32; hero.shinL.rotation.x = -.25 - Math.max(0, Math.cos(w * 2.4)) * .3; hero.shinR.rotation.x = -.25 - Math.max(0, -Math.cos(w * 2.4)) * .3; hero.armL.rotation.set(up ? .7 + Math.sin(w) * .3 : 1.5 + Math.sin(w) * 1.4, 0, up ? -.9 : -.25); hero.armR.rotation.set(sw ? 2.6 - P.swing * 1.6 : up ? .7 - Math.sin(w) * .3 : 1.5 - Math.sin(w) * 1.4, 0, up ? .9 : .25); hero.foreL.rotation.x = hero.foreR.rotation.x = .35; hero.torso.rotation.x = 0; hero.head.rotation.x = up ? .1 : .7; hero.head.position.y = 1.36;
}
const pose2 = u => Math.sin(clamp(u / .75, 0, 1) * 3.14);
function poseHero(dt) {
  hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.y = P.face;
  P.swing = Math.max(0, P.swing - dt * 2.6); hero.g.rotation.x = 0;
  trail.visible = false; if (P.fly === 'tale') return; if (P.fly) return poseFly(); if (P.car) { poseDriver(hero, P.car, -.33, held); return showGear(false); }
  if (P.swim) { poseSwim(); for (const k of HANDS) held[k].visible = held.now === k; held.torch.visible = false; held.lantern.visible = !!S.torch && has('lantern'); return showGear(true); }
  const u = 1 - P.swing, act = P.swing > 0, stab = held.now === 'spear' || held.now === 'cspear', arc = act ? (u < .3 ? lerp(0, 2.6, u / .3) : lerp(2.6, .2, smooth(.3, .62, u))) : 0;
  const run = clamp(P.moving / 5, 0, 1);
  animate(hero, run * .85, P.step, { armR: held.now === 'bow' ? (act ? 1.55 : .5) : act ? (stab ? 1.35 + Math.sin(u * 3.14) * .25 : arc) : held.now ? .1 + Math.sin(P.step) * run * .4 : undefined, foreR: held.now === 'bow' ? .05 : act ? .22 : held.now ? .45 + run * .3 : undefined, armL: S.torch ? .75 : undefined, foreL: S.torch ? .6 : undefined });
  if (!P.ground) { hero.legL.rotation.x = .8; hero.legR.rotation.x = -.2; hero.shinL.rotation.x = -1; hero.shinR.rotation.x = -.7; }
  hero.torso.rotation.x = hero.head.rotation.x = -run * .1; hero.head.position.y = 1.36 + (calm ? 0 : Math.sin(perf * 2) * .006); hero.head.rotation.x = -run * .1;
  hero.g.position.y += Math.abs(Math.sin(P.step)) * run * .05;
  { const d = held.now === 'shovel' && act && pose2(u); held.shovel.rotation.x = d ? -2.35 + d * .7 : -1.45; if (d !== false && held.now === 'shovel' && act) { hero.armR.rotation.x = .95 - d * .5; hero.armL.rotation.x = 1.15 - d * .5; hero.armL.rotation.z = .42; hero.foreL.rotation.x = .3; hero.foreR.rotation.x = .35; hero.torso.rotation.x = -.18 - d * .3; hero.head.rotation.x = -.3; hero.head.position.z = -.1 - d * .12; } else hero.head.position.z = 0; }
  if (stab && act) { const f = Math.sin(clamp((u - .1) / .5, 0, 1) * 3.14) * .55; held.spear.position.y = held.cspear.position.y = HELD - f; } else held.spear.position.y = held.cspear.position.y = HELD;
  hero.g.rotation.order = 'YXZ'; hero.g.rotation.z = 0;
  if (P.charge > 0) { const k = smooth(0, .4, P.charge), j = P.charge > .4 && !calm ? Math.sin(perf * 60) * .015 : 0; if (stab) { hero.armR.rotation.x = lerp(.4, .75, k); hero.foreR.rotation.x = 1.1 * k; held.spear.position.y = held.cspear.position.y = HELD + .3 * k; } else { hero.armR.rotation.x = lerp(.4, 2.95, k) + j; hero.foreR.rotation.x = .7 * k; } hero.g.rotation.y += -.45 * k; hero.torso.rotation.x = .08 * k; }
  else if (act && !stab && held.now && held.now !== 'bow' && held.now !== 'shovel') hero.g.rotation.y += P.side * (.5 - smooth(.2, .6, u)) * .7;
  if (act && P.heavy) hero.torso.rotation.x -= Math.sin(clamp(u * 1.4, 0, 1) * 3.14) * .35;
  if (P.roll > 0) {
    const q = 1 - P.roll / ROLL; if (P.back) { hero.g.position.y += Math.sin(q * 3.14) * .3; hero.torso.rotation.x = -.35; hero.legL.rotation.x = .7; hero.legR.rotation.x = .2; hero.shinL.rotation.x = hero.shinR.rotation.x = -.8; hero.armL.rotation.x = hero.armR.rotation.x = .9; }
    else { const a = -smooth(0, 1, q) * TAU, m = .72; hero.g.rotation.x = a; hero.g.position.y = P.y + lerp(m, .5, Math.sin(q * 3.14)) - m * Math.cos(a); const z = -m * Math.sin(a); hero.g.position.x += Math.sin(P.face) * z; hero.g.position.z += Math.cos(P.face) * z; const t = Math.sin(q * 3.14); hero.legL.rotation.x = hero.legR.rotation.x = 1.9 * t; hero.shinL.rotation.x = hero.shinR.rotation.x = -2.1 * t; hero.armL.rotation.x = hero.armR.rotation.x = 1.5 * t; hero.foreL.rotation.x = hero.foreR.rotation.x = 1.3 * t; hero.torso.rotation.x = -.35 * t; hero.head.rotation.x = -.5 * t; }
  }
  { const on = act && u > .24 && u < .72 && WEAPON[held.now] && held.now !== 'bow' && held.now !== 'shovel' && P.comboT > perf - .6; trail.visible = !!on; if (on) { const w = Math.min(1.25, WEAPON[held.now].reach / 1.7 * (P.heavy ? 1.15 : 1)); trail.position.set(P.x, P.y + 1.1, P.z); trail.rotation.set(stab ? 0 : -.12, P.face, stab ? 0 : P.side * .55); trail.scale.set(stab ? .12 : w * P.side, 1, w); trail.material.opacity = (P.heavy ? .5 : third() ? .42 : .3) * Math.sin((u - .24) / .48 * 3.14); } }
  for (const k of HANDS) held[k].visible = held.now === k; const lit = !!S.torch; held.lantern.visible = lit && has('lantern'); held.torch.visible = lit && !has('lantern'); showGear(true);
}

/* ---------- monsters and animals ---------- */
const MOB = {
  zombie: { name: 'zombie', hp: 78, sp: 2.1, dmg: 14, r: .34, reach: 1.25, wait: 1.15 },
  crawler: { name: 'reef crawler', hp: 46, sp: 5.4, dmg: 11, r: .55, reach: 1.5, wait: 1.5 },
  shark: { name: 'shark', hp: 95, sp: 5, dmg: 20, r: 1, reach: 1.7, wait: 2 },
  serpent: { name: 'sea serpent', hp: 210, sp: 4.4, dmg: 30, r: 1.1, reach: 2, wait: 2.6 },
  brute: { name: 'mire brute', hp: 240, sp: 2.8, dmg: 34, r: .85, reach: 2.1, wait: 2 }
};
function addMonster(type, x, z, still) {
  const g = suit(type) || (type === 'zombie' ? pick(zombieGeos) : type === 'crawler' ? crawlerG : bruteG), m = { type, ...MOB[type], x, z, y: heightAt(x, z), face: rand(6.28), rig: rigFrom(g), rise: still ? 1 : 0, step: rand(9), cool: rand(1), kx: 0, kz: 0, state: 'hunt', brave: rand(5, 11) / Math.max(1, S.day * .6), stun: 0, pose: rand(.5) };
  if (type === 'zombie' && Math.random() < Math.min(.6, .08 + S.day * .09)) m.sp = 4; m.hp *= 1 + (S.day - 1) * .08; toughen(m);
  m.rig.g.rotation.order = 'YXZ'; m.wind = .3; m.rig.g.position.set(x, m.y - 2, z); scene.add(m.rig.g); monsters.push(m); if (!still) puff(x, m.y, z, ['#f1d9a2', '#c9a86c'], 10, { up: 4 }); return m;
}
function spawnNear(want) {
  if (P.swim) return false;
  for (let i = 0; i < 30; i++) {
    const a = rand(6.28), d = P.x > 500 ? rand(9, 24) : rand(15, S.ring && ringBuilt > .6 ? 48 : 27), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, h = heightAt(x, z); if (S.ring && ringBuilt > .6 && Math.hypot(x - S.ring.x, z - S.ring.z) < S.ring.r + 2) continue;
    if (h < -.6 || h > 55 || P.x > 500 && !(wallDist(x, z) < -1.3) || shackAt(x, z) || hallsAt(x, z).some(q => inside(q, x, z, 1.2))) continue; let ok = true; near(x, z, 4, c => { if (c.rad && Math.hypot(c.x - x, c.z - z) < c.rad + .8) ok = false; }); if (!ok || fires.some(f => f.fuel > 0 && Math.hypot(f.x - x, f.z - z) < 7)) continue;
    const r = Math.random(), type = want || (r < (S.day > 1 || S.lit ? Math.min(.42, .2 + S.day * .03) : .1) && monsters.filter(m => m.type === 'brute').length < 1 + Math.floor(S.day * .6) ? 'brute' : r > (S.day > 1 ? .7 : .82) ? 'crawler' : 'zombie');
    addMonster(type, x, z); return true;
  }
  return false;
}
const BITE = .25, WIND = { zombie: .45, crawler: .4, brute: .85 };
function dropMonster(m, burn) {
  m.dead = true; scene.remove(m.rig.g); const y = m.y + (m.type === 'brute' ? 1.3 : .8);
  puff(m.x, y, m.z, burn ? ['#ffb52e', '#ff6a1f', '#4a4038'] : m.type === 'crawler' ? ['#4a3a3c', '#6d7a4a', '#2e2427'] : ['#5a2a24', '#4a4d42', '#33302b'], burn ? 16 : 20, { w: .4, up: burn ? 4 : 3, lit: burn, g: burn ? 2 : 9, life: 1.1, s: .13 });
}
function hurtMonster(m, dmg, dx, dz, k = 5) {
  m.hp -= dmg; m.stun = m.type === 'brute' ? .08 : .32; const f = m.type === 'brute' ? .25 : 1; m.kx = dx * k * f; m.kz = dz * k * f; m.brave = 0; m.flash = .15;
  puff(m.x, m.y + 1, m.z, m.type === 'crawler' ? '#7d8a50' : '#5e2620', 7); sfx.hit(m); if (m.hp > 0 && Math.random() < .6) cry(m, 'hurt', .8);
  if (m.hp <= 0 && !m.dead) { cry(m, 'die'); m.sea ? dropMonster(m) : topple(m, dx, dz); fallen(m); S.kills++; points2(m); dropKill(m); loot(m); for (const f of folk) if (f.met && !f.inn && far(f, m) < 14 && far(P, m) < 14) trustUp(f, 5); }
}
function loot(m) {                              // every monster leaves meat, and often some other food
  const L = { zombie: { meat: 1, ...(Math.random() < .3 && { fruit: 2 }), ...(Math.random() < .2 && { coconut: 1 }), ...(Math.random() < .25 && { fibre: 1 }) }, crawler: { meat: 2 }, brute: { meat: 4, hide: 2, cooked: 1, gear: 1 }, shark: { fish: 4 }, serpent: { meat: 4, fish: 3, hide: 2, gear: 1 } }[m.type];
  if (S.has.coin && (m.sea || m.type === 'brute')) L.gold = 1; if (m.sea) return give(L); let i = 0; for (const k in L) addDrop(k, L[k], m.x + Math.cos(i * 2.1) * .5 * i, m.z + Math.sin(i++ * 2.1) * .5).auto = 1;
}
// Shack helpers. Local coordinates: the door is in the middle of the +z wall.
const shacks = () => built.filter(b => b.k === 'shelter');
const localTo = (b, x, z) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.ry), s = Math.sin(b.ry); return [dx * c - dz * s, dx * s + dz * c]; };
const outOf = (b, lx, lz) => [b.x + lx * Math.cos(b.ry) + lz * Math.sin(b.ry), b.z - lx * Math.sin(b.ry) + lz * Math.cos(b.ry)];
const insideOf = (b, x, z) => { const [a, c] = localTo(b, x, z); return Math.abs(a) < SHACK.W && Math.abs(c) < SHACK.D; }, shackAt = (x, z) => shacks().find(b => insideOf(b, x, z));
const WALL_H = 2.5, roofY = x => 3.7 - Math.min(2.6, Math.abs(x)) * .533;
function cross(b, W, D, x0, z0, x1, z1) {      // where a straight line enters or leaves a box round b, as [t, local x, local z]
  const [ax, az] = localTo(b, x0, z0), [bx, bz] = localTo(b, x1, z1), out = [];
  for (const [p, q, o0, o1, lim, lim2, side] of [[ax, bx, az, bz, W, D, 0], [az, bz, ax, bx, D, W, 1]]) for (const e of [-lim, lim]) { const t = (e - p) / (q - p); if (t > 0 && t < 1) { const o = lerp(o0, o1, t); if (Math.abs(o) <= lim2) out.push(side ? [t, o, e] : [t, e, o]); } } return out;
}
function walled(x0, y0, z0, x1, y1, z1) {      // true when a house or a wall stands between two points: no hitting through it
  if (hallWall(x0, y0, z0, x1, y1, z1)) return true;
  for (const b of built) {
    if (!['shelter', 'wall', 'gate'].includes(b.k) || Math.hypot(b.x - x0, b.z - z0) > 24) continue; const home = b.k === 'shelter';
    if (home) { const i0 = insideOf(b, x0, z0), i1 = insideOf(b, x1, z1); if (i0 && i1 && (y0 - b.y > 2.5) !== (y1 - b.y > 2.5)) return true; }
    for (const [t, lx, lz] of home ? cross(b, SHACK.W, SHACK.D, x0, z0, x1, z1) : cross(b, 1.2, .12, x0, z0, x1, z1)) { if (lerp(y0, y1, t) - b.y > (home ? WALL_H : 2)) continue; if (home && b.open && lz > 2 && Math.abs(lx) < .62 || b.k === 'gate' && b.open && Math.abs(lx) < .85) continue; return true; }
  } return false;
}
const mobWalled = (m, P = me) => walled(P.x, P.y + 1.1, P.z, m.x, m.y + (m.type === 'brute' ? 1.4 : .6), m.z);
function startClimb(m, b) {                     // reef crawlers go up and over anything you build
  const [lx, lz] = localTo(b, m.x, m.z), c = { b, t: 0, home: b.k === 'shelter' };
  if (!c.home) { const s = lz < 0 ? -1 : 1, x = clamp(lx, -1.05, 1.05); c.pts = [[x, 0, s * .62], [x, 1.7, s * .42], [x, 2.05, 0], [x, 1.7, s * -.42], [x, 0, s * -.95]]; c.dur = [.7, .3, .3, .5]; }
  else {
    const side = SHACK.W - Math.abs(lx) < SHACK.D - Math.abs(lz), inside = insideOf(b, m.x, m.z), s = Math.sign(side ? lx : lz) || 1, x = side ? s : clamp(lx, -1.5, 1.5), z = side ? clamp(lz, -1.5, 1.5) : s, at = (k, y) => side ? [s * (SHACK.W + k), y, z] : [x, y, s * (SHACK.D + k)];
    if (inside) { c.pts = [at(-.6, 0), at(-.3, 1.9), at(.3, 1.9), at(.95, 0)]; c.dur = [.9, .5, .6]; }
    else { const u = b.lvl > 3 ? 2.4 : 0, r = side ? [s * 1.2, 0, z] : [x, 0, s * 1]; r[1] = roofY(r[0]) + u; const e = at(.1, 0); e[1] = roofY(e[0]) + .1 + u; c.pts = [at(.6, 0), at(.38, 2.2 + u), e, r, r, at(-.7, 1.7), at(-.8, 0)]; c.dur = [1.1 + u * .5, .35, .7, b.lvl > 2 ? 18 : 6, .35 + u * .15, .4]; c.roof = 3; if (shackAt(P.x, P.z) === b) say('Something is climbing onto your roof'); }
  }
  c.pts[0] = [lx, 0, lz]; m.climb = c; m.bite = 0;
}
function stepClimb(m, dt) {
  const c = m.climb, b = c.b; m.cool -= dt; m.stun -= dt; m.bite = Math.max(0, (m.bite || 0) - dt); m.flash = Math.max(0, (m.flash || 0) - dt);
  if (m.stun <= 0) c.t += dt; let i = 0, t = c.t; while (i < c.dur.length && t > c.dur[i]) t -= c.dur[i++];
  if (i >= c.dur.length || !built.includes(b)) { m.climb = null; m.rig.g.rotation.x = 0; m.kx = m.kz = 0; if (built.includes(b) && c.roof && shackAt(P.x, P.z) === b) say('It got in!'); return; }
  const k = t / c.dur[i], p = c.pts[i], q = c.pts[i + 1], [x, z] = outOf(b, lerp(p[0], q[0], k), lerp(p[2], q[2], k)), y = b.y + lerp(p[1], q[1], k), g = m.rig.g, scratch = i === c.roof;
  if (!scratch) { const [x2, z2] = outOf(b, ...[i + 1 < c.pts.length - 1 && Math.abs(q[1] - p[1]) > 1 ? c.pts[i + 2] : q].map(v => [v[0], v[2]])[0]); if (Math.hypot(x2 - x, z2 - z) > .05) m.face = turn(m.face, Math.atan2(x - x2, z - z2), 1 - Math.exp(-dt * 14)); }
  else { if (Math.random() < dt * 5) { play('scratch', m, .8); puff(x, y + .1, z, '#a08262', 2, { s: .06 }); b.jolt = .12; } m.bite = .28 + Math.sin(perf * 14) * .2; }
  const up = q[1] - p[1], flat = Math.hypot(q[0] - p[0], q[2] - p[2]), tilt = scratch ? 0 : Math.atan2(up, flat + .01) * .92; m.tilt = lerp(m.tilt || 0, tilt, 1 - Math.exp(-dt * 14)); m.step += dt * 6;
  m.x = x; m.z = z; m.y = y; g.position.set(x, y, z); g.rotation.set(m.tilt, m.face, 0, 'YXZ'); g.scale.setScalar(1 + m.flash * .9); poseMonster(m, scratch ? .5 + Math.sin(perf * 14) * .5 : 0); if (Math.random() < dt * .5) cry(m, 'idle', 1.4);
}
function shackRoute(m, P) {                       // monsters walk round to the door instead of pushing at a wall
  const a = shackAt(P.x, P.z), b = shackAt(m.x, m.z); if (a === b) return null;
  if (m.type === 'brute' && a) return null;    // too big for the door: goes straight through the wall instead
  if (m.type === 'crawler' && !(a || b).open) return null; const h = b || a, [lx, lz] = localTo(h, m.x, m.z), s = lx < 0 ? -1 : 1; let g;
  if (b) g = Math.abs(lx) > .3 && lz < 1.4 ? [0, 1.3] : [0, 3.4]; else if (lz > 1.9 && lz < 2.7 && Math.abs(lx) >= .7 && Math.abs(lx) < 3) g = [lx - s * .4, 3.1]; else if (lz < 2.5 && Math.abs(lx) < 3 && !(lz > 1.5 && Math.abs(lx) < .7)) g = [s * 3.4, lz]; else if (lz < 2.7 && Math.abs(lx) >= 3) g = [s * 3.4, 3.4]; else g = lz > 2.6 && Math.abs(lx) > .2 ? [0, 2.9] : lz > 1.5 ? [0, lz - .4] : [0, .6];
  const [gx, gz] = outOf(h, ...g), l = Math.hypot(gx - m.x, gz - m.z) || 1; return [(gx - m.x) / l, (gz - m.z) / l];
}
function preyOf(m, dt) {
  if (m.prey && (m.preyT -= dt) > 0 && (m.prey === P || !m.prey.down && !m.prey.inn)) return m.prey; let t = P, b = Math.hypot(P.x - m.x, P.z - m.z) * .8; for (const f of folk) if (f.met && !f.down && !f.inn) { const d = Math.hypot(f.x - m.x, f.z - m.z); if (d < b) { b = d; t = f; } } m.preyT = rand(.6, 1.2); return m.prey = t;
}
function stepMonster(m, dt) {
  if (m.sea) return stepSeaMonster(m, dt); if (m.climb) return stepClimb(m, dt);
  const T = preyOf(m, dt), R = m.rig, dx = T.x - m.x, dz = T.z - m.z, d = Math.hypot(dx, dz) || .01, vol = clamp(1 - d / 26, 0, 1);
  if (m.rise < 1) { m.rise += dt / 1.5; R.g.position.y = m.y - (1 - smooth(0, 1, m.rise)) * 2; if (Math.random() < dt * 9) puff(m.x, m.y, m.z, '#e6cc92', 2, { w: .4 }); }
  else {
    m.cool -= dt; m.stun -= dt; const route = hallRoute(m, T, m.r) || shackRoute(m, T); let gx = route ? route[0] : dx / d, gz = route ? route[1] : dz / d, sp = m.sp * (S.lit ? 1.15 : 1);
    if (m.type === 'crawler') {                // darts in, bites, scuttles away again
      if (m.state === 'back') { m.wait2 -= dt; const s = m.side; [gx, gz] = [-gx * .7 + gz * s, -gz * .7 - gx * s]; if (m.wait2 < 0 || d > 11) m.state = 'hunt'; }
      if (S.torch && d < 6 && m.brave > -8) { m.brave -= dt; [gx, gz] = [gz * .9 - gx * .4, -gx * .9 - gz * .4]; }
    }
    const lair = shackAt(T.x, T.z);            // an open door lets them in, fire or no fire
    if (m.type !== 'brute' && !lair?.open) for (const f of fires) if (f.fuel > 0) { // the lesser ones hang back from a campfire, for a while
      const fx = m.x - f.x, fz = m.z - f.z, fd = Math.hypot(fx, fz); if (fd < 5.2) { if (S.day < 2 && !S.lit || m.brave > 0) { m.brave -= dt; const s = m.pose > .25 ? 1 : -1, o = clamp((5.2 - fd) * 1.4, 0, 2); gx = fx / fd * o - fz / fd * s * .4; gz = fz / fd * o + fx / fd * s * .4; sp *= .8; } }
    }
    for (const o of monsters) if (o !== m && !o.dead && !o.sea) { const ax = m.x - o.x, az = m.z - o.z, q = Math.hypot(ax, az), w = m.r + o.r + .15; if (q < w && q > .001) { gx += ax / q * .8; gz += az / q * .8; } }
    const close = !route && d < m.reach + PLAYER_R - .1 && Math.abs(T.y - m.y) < 1.6 && !mobWalled(m, T), moving = m.stun <= 0 && !(m.down > 0) && !(close && m.type !== 'crawler') && !(m.bite > 0);
    const gl = Math.max(1, Math.hypot(gx, gz)); const ox = m.x, oz = m.z;
    if (moving) { m.x += gx / gl * sp * dt; m.z += gz / gl * sp * dt; m.face = turn(m.face, Math.atan2(-gx, -gz), 1 - Math.exp(-dt * 6)); }
    m.x += m.kx * dt; m.z += m.kz * dt; m.kx *= Math.exp(-dt * 6); m.kz *= Math.exp(-dt * 6);
    m.homeHit = null; const hit = collide(m, route && m.type !== 'brute' ? .24 : m.r), house = m.homeHit; { const f = footAt(m.x, m.z, m.y); if (f < -1.4 || f - m.y > STEP * 1.6 || m.y - f > 1.7 && hallOf(ox, oz, m.y)) { m.x = ox; m.z = oz; } }
    if (m.type === 'crawler' && m.state !== 'back' && m.stun <= 0) { const w = hit?.k === 'wall' || hit?.k === 'gate' ? hit : house || (hit?.k === 'shelter' ? hit : null); if (w && (w.k !== 'shelter' || !w.open && (shackAt(T.x, T.z) === w) !== insideOf(w, m.x, m.z))) { startClimb(m, w); return; } }
    if (m.type === 'brute' && (house || hit?.k === 'shelter') && m.cool < 0 && d < 22) { m.cool = m.wait; m.bite = .55; m.wind = .3; m.aim = false; cry(m, 'bite'); const H = house || hit; smash(H, m.dmg); if (H.lvl > 4) hurtMonster(m, 22, -gx, -gz, 3); }
    else if (hit && m.type !== 'crawler' && m.cool < 0 && d < 22) { m.cool = m.wait; m.bite = .5; m.wind = .25; m.aim = false; hurtBuild(hit, m.dmg); if (hit.k === 'spikes' || hit.lvl > 4 || perk('build', 5, 0)) hurtMonster(m, 16, -gx, -gz, 4); }
    const v = Math.hypot(m.x - ox, m.z - oz) / dt; m.step += Math.min(v, 7) * dt * (m.type === 'brute' ? 1.6 : 2.6); m.y = footAt(m.x, m.z, m.y); if (m.y < -.9) m.y = -.9;
    if (close && m.cool < 0 && m.stun <= 0) { m.cool = m.wait + .15; m.wind = WIND[m.type]; m.bite = m.wind + BITE; m.aim = true; cry(m, 'bite'); }
    if (m.bite > 0) { m.bite -= dt; if (m.aim && m.bite < BITE) { m.aim = false; const gap = Math.hypot(T.x - m.x, T.z - m.z); if (m.type === 'brute') { slammed(m); play('stomp', m, 1.6, .8); puff(m.x - Math.sin(m.face) * 1.4, m.y + .1, m.z - Math.cos(m.face) * 1.4, '#cdb583', 14, { up: 2.4, sp: 3.4 }); if (!calm && d < 9) shake = Math.max(shake, .18); } if (T === P && P.safe > 0 && gap < m.reach + 2.4) perfect(m); else if (Math.hypot(T.x - m.x, T.z - m.z) < m.reach + .55 && Math.abs(T.y - m.y) < 1.5 && !mobWalled(m, T)) T === P ? hurtPlayer(m.dmg * (1 + (S.day - 1) * .05), m) : hurtFolk(T, m.dmg, m); if (m.type === 'crawler') { m.state = 'back'; m.wait2 = rand(1.2, 2.4); m.side = pick([-1, 1]); } } }
    if (Math.random() < dt * .12 && vol > 0) cry(m, 'idle', 1.2);
    R.g.position.y = m.y;
  }
  R.g.position.x = m.x; R.g.position.z = m.z; R.g.rotation.y = m.face; const e = m.wind + BITE - m.bite, b = !(m.bite > 0) ? 0 : e < m.wind ? 1.2 * smooth(0, .8, e / m.wind) : 1.2 * (1 - smooth(0, .12, e - m.wind)), lean = !(m.bite > 0) ? 0 : e < m.wind ? .16 * smooth(0, 1, e / m.wind) : -.3 * Math.sin(clamp((e - m.wind) / BITE, 0, 1) * 3.14);
  { const f = Math.floor(m.step / Math.PI); if (f !== m.foot) { m.foot = f; if (d < 40) m.type === 'brute' ? play('stomp', m, 1) : m.type === 'crawler' ? play('skitter', m, 1.3) : play('shuffle', m, 1); } }
  poseMonster(m, b); m.flash = Math.max(0, (m.flash || 0) - dt); R.g.scale.setScalar(1 + m.flash * .9);
  m.reel = (m.reel || 0) * Math.exp(-dt * 7); const q = m.reel * (m.type === 'brute' ? .22 : .5), c = Math.cos(m.face), s = Math.sin(m.face), lx = (m.hx || 0) * c - (m.hz || 0) * s, lz = (m.hx || 0) * s + (m.hz || 0) * c; R.g.rotation.x = lean + lz * q; R.g.rotation.z = -lx * q;
  if (m.down > 0) { m.down -= dt; const k = smooth(0, .22, 1.5 - m.down) * smooth(0, .5, m.down); R.g.rotation.x = lerp(R.g.rotation.x, 1.5 - rise(m, Math.sin(m.face), Math.cos(m.face)), k); R.g.position.y += k * .16; }   // knocked flat, then up again
}
function poseMonster(m, b = 0) {
  const R = m.rig, w = Math.sin(m.step);
  if (m.type === 'zombie') { animate(R, .55, m.step, { armL: 1.35 + m.pose * .4 + b * .7 + w * .08, armR: 1.1 - m.pose * .5 + b * .9 - w * .1, foreL: .25 + m.pose * .5, foreR: .45 }); const jerk = calm ? 0 : Math.pow(Math.max(0, Math.sin(perf * 1.9 + m.pose * 30)), 14) * .35; R.legR.rotation.x *= .45; R.shinR.rotation.x = -.12; R.torso.rotation.x = -.24 - b * .15; R.torso.rotation.z = w * .13 + m.pose * .12; R.head.rotation.x = R.eyes.rotation.x = .1 - jerk * .5; R.head.rotation.y = R.eyes.rotation.y = jerk; R.head.rotation.z = R.eyes.rotation.z = m.pose * .8 - .2; R.head.position.z = R.eyes.position.z = -.13 - b * .03; }
  else if (m.type === 'crawler') { for (let i = 0; i < 6; i++) { const a = Math.sin(m.step * 2.2 + (i % 2 ? 3.14 : 0) + Math.floor(i / 2) * 2); R['l' + i].rotation.y = a * .4; R['l' + i].rotation.z = Math.max(0, a) * (i % 2 ? .25 : -.25); } R.c0.rotation.x = R.c1.rotation.x = .3 + b * .8; R.torso.position.y = R.eyes.position.y = .55 + Math.sin(m.step * 3) * .03; }
  else { animate(R, .5, m.step); R.armL.rotation.x = -w * .4 + b * 2; R.armR.rotation.x = w * .4 + b * 2; R.torso.rotation.z = w * .08; const br = Math.sin(perf * 2.2 + m.pose * 9); R.torso.scale.set(1 + br * .012, 1 + br * .012, 1 + br * .022); R.torso.rotation.x = -b * .22; R.head.rotation.x = R.eyes.rotation.x = br * .04 - b * .2; R.head.rotation.z = R.eyes.rotation.z = w * .07; }
}
/* ---------- survivors ---------- */
// People who wash ashore. Each has a job, a mood that events push up and down, and things to say about it.
const FOLK_MAX = 5, NAMED = ['Mia', 'Tom', 'Ava', 'Kai', 'Ruby', 'Sam', 'Isla', 'Leo', 'Nina', 'Jack', 'Zoe', 'Max', 'Bea', 'Finn'], TRAIT = ['brave', 'gentle', 'grumpy', 'funny'];
const TRUST = { home: 40, wood: 40, stone: 40, food: 40, guard: 60 };   // how much trust each job takes
const JOBS = { home: 'Build our camp', wood: 'Gather wood', stone: 'Gather stone', food: 'Find food', guard: 'Guard the camp' };
const WANT = { wood: ['palm', 'palmB', 'tree', 'tall', 'drift'], stone: ['rock', 'basalt'], food: ['bush', 'palm', 'palmB'], home: ['drift', 'palm', 'palmB', 'tree', 'tall'] };
const STORY = ['I was the cook on a fishing boat. The sea just opened up under us.', 'I was sailing to see my sister. I wonder if she is still waiting.', 'I fix engines. Not much use here, but I can swing a hammer.', 'I held on to a door for two days. I never want to see a door again.', 'I teach at a school. My class would never believe this place.', 'I was asleep when the ship went down. I woke up on the sand.', 'I used to climb trees for a living. Funny how things turn out.'];
const SAY = {
  wary: ['Stay back. I do not know you.', 'What do you want from me?', 'I can look after myself.', 'Why should I trust you?'], warming: ['You are not so bad.', 'Maybe I was wrong about you.', 'You came back. Most people would not.'], trusted: ['All right. I trust you. What do you need?'],
  meet: ['You are real! I thought I was the only one left.', 'Water... thank you. I owe you my life.', 'Where am I? Did anybody else make it?'],
  happy: ['I could almost call this place home.', 'Look at what we have built!', 'Good day today. Really good.'], hopeful: ['We might just get out of here.', 'One more day. We can do one more day.', 'The boat is coming along, isn’t it?'],
  worried: ['I did not sleep much last night.', 'Did you hear that?', 'Are we going to be all right?'], sad: ['I miss home.', 'I do not know how long I can keep this up.', 'Nobody is coming for us, are they?'],
  scared: ['They are here!', 'Stay close to me!', 'Behind you!', 'Get back!'], thirsty: ['Water... please.', 'My mouth is like sand.', 'Can I have a drink from your flask?'], hungry: ['Is there anything to eat?', 'My stomach hurts.', 'I cannot work much longer without food.'], hurt: ['It hurts. I need a bandage.', 'I just need to sit down.'],
  thanks: ['Thank you. I needed that.', 'You are a good friend.', 'I will not forget this.'], night: ['It is getting dark. We should head in.', 'I hate this part of the day.'], rain: ['At least we will not go thirsty.', 'I am soaked through.'], storm: ['That was close!', 'I do not like this thunder.'], fog: ['I cannot see a thing in this fog.'],
  brave: ['Let them come. I am ready.'], gentle: ['The sheep let me pat them today.', 'Remember to rest too, all right?'], grumpy: ['Sand. Sand in everything.', 'Fine. I will do it myself.'], funny: ['I asked a crab for directions. Useless.', 'Five stars for the beach. One star for the zombies.'],
  hut: ['There! My own front door. Well, a curtain.'], wall: ['Another piece up. They will not get through that.'], car: ['You built a CAR? On an ISLAND?', 'Shotgun!', 'Please watch the trees.'], chest: ['If you build a chest, I will keep it full.']
};
let folk = [], ringBuilt = 0;
const total = b => Object.values(b).reduce((a, n) => a + n, 0), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function addFolk(d) {
  const f = { name: '', look: null, trait: 'gentle', story: 0, met: 0, job: 'home', mood: 55, hp: 100, food: 70, water: 65, wpn: '', trust: 8, bag: {}, x: 0, z: 0, chat: 0, down: 0, hutAt: null, ...d };
  if (!f.look) { f.look = randomLook(); f.look.hairC %= 5; } f.y = heightAt(f.x, f.z); f.face = rand(6.28); f.step = rand(6); f.r = .3; f.cool = 0; f.swing = 0; f.kx = f.kz = 0; f.talkT = rand(6, 16); f.stuck = 0; f.side = 1; f.look2 = rand(1);
  f.rig = rigFrom(lookHuman(f.look, 0)); f.tool = {}; for (const k of ['axe', 'spear', 'torch']) { const m = f.tool[k] = mesh(toolGeo[k]); m.position.set(0, HELD, -.02); m.rotation.x = -1.45; (k === 'torch' ? f.rig.foreL : f.rig.foreR).add(m); m.visible = false; } const fl = f.flame = flame(.3); fl.position.y = .48; f.tool.torch.add(fl);
  if (f.wpn) arm2(f); scene.add(f.rig.g); folk.push(f); return f;
}
const arm2 = f => { const p = f.rig.foreR; p.remove(f.tool.spear); const m = f.tool.spear = mesh(toolGeo[f.wpn]); m.position.set(0, HELD, -.02); m.rotation.x = -1.45; m.visible = false; p.add(m); };
const saveFolk = ({ name, look, trait, story, met, job, mood, hp, food, water, wpn, trust, bag, x, z, chat, down, hutAt, fol, tal, q }) => ({ name, look, trait, story, met, job, mood, hp, food, water, wpn, trust, bag, x, z, chat, down, hutAt, fol, tal, q });
function loadFolk(l) { for (const d of l || []) { const f = addFolk({ ...d, ...(d.job === 'follow' && { job: 'home', fol: 1 }), trust: d.trust ?? (d.met ? 70 : 8), bag: { ...d.bag } }); f.hut = f.hutAt && built.find(b => b.k === 'hut' && far(b, f.hutAt) < .5); } S.folk = []; ringBuilt = 0; tagEls(); }
function arrive() {                            // a new face on the sand, not too far from where you landed
  const used = folk.map(f => f.name), free = NAMED.filter(x => !used.includes(x)), n = pick(free.filter(x => !S.lost.some(l => l.name === x))) || pick(free);
  for (let i = 0; i < 60; i++) { const a = spawn.a + rand(-.35, .35); let d = 214; while (d > 60 && heightAt(Math.cos(a) * d, Math.sin(a) * d) < .55) d--; const x = Math.cos(a) * d, z = Math.sin(a) * d; let ok = slopeAt(x, z) < .6 && Math.hypot(x - P.x, z - P.z) > 7; near(x, z, 4, c => { if (c.rad && Math.hypot(c.x - x, c.z - z) < c.rad + .8) ok = false; }); if (!ok) continue;
    { const story = storyFor(); addFolk({ name: n, trait: pick(TRAIT), story, tal: talentFor(story), x, z, hp: 60 }); } tagEls(); if (!folk[S.track]) S.track = folk.length - 1; say('Someone has washed ashore! Look for the pink marker.'); sfx.good(); return true; }
  return false;
}
const campAt = () => built.find(b => b.k === 'shelter') || built.find(b => b.k === 'bed' || b.k === 'mat') || built.find(b => b.k === 'chest') || built.find(b => b.k === 'fire' && !b.theirs) || spawn;
function openSpot(x, z, r) {                   // flat, dry and free of buildings
  const h = heightAt(x, z); if (h < .9 || h > 30 || slopeAt(x, z) > .5 || Math.hypot(x - boat.x, z - boat.z) < r + 4 || ponds.some(q => Math.hypot(q.x - x, q.z - z) < r + 8) || caves.some(c => Math.hypot(c.ex - x, c.ez - z) < r + 5)) return false; return !built.some(b => Math.hypot(b.x - x, b.z - z) < r + (b.k === 'shelter' ? 3.4 : 1.5));
}
function planCamp() {                          // their own base, a short walk from yours
  if (S.site) return S.site; const c = campAt(); for (let i = 0; i < 160; i++) { const a = rand(6.28), d = rand(12, 17 + i * .08), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (openSpot(x, z, 4) && [0, 1.57, 3.14, 4.71].every(q => openSpot(x + Math.cos(q) * 4.5, z + Math.sin(q) * 4.5, 1))) return S.site = { x, z }; } return null;
}
function hutSpot() { const s = planCamp(); if (!s) return null; for (let i = 0; i < 24; i++) { const a = i * 1.2566 + Math.floor(i / 5) * .4, d = 5 + Math.floor(i / 5) * 1.3, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (openSpot(x, z, 1.4) && !folk.some(f => f.hutAt && Math.hypot(f.hutAt.x - x, f.hutAt.z - z) < 3.2)) return { x, z, ry: Math.atan2(s.x - x, s.z - z) }; } return null; }
function planRing() {                          // one wall round both bases
  if (S.ring || !S.site) return; const c = campAt(), r = far(c, S.site) / 2 + 10.5; S.ring = { x: (c.x + S.site.x) / 2, z: (c.z + S.site.z) / 2, r, n: Math.round(r * 6.283 / 2.36) }; say('The survivors want to build a wall around both bases');
}
function ringSpot(i) {
  const R = S.ring, a = i / R.n * 6.2832, x = R.x + Math.cos(a) * R.r, z = R.z + Math.sin(a) * R.r, h = heightAt(x, z); if (h < .1 || slopeAt(x, z) > 1.3 || Math.hypot(x - boat.x, z - boat.z) < 4.5 || ponds.some(q => Math.hypot(q.x - x, q.z - z) < 8.5) || caves.some(c => Math.hypot(c.ex - x, c.ez - z) < 6)) return null;
  const g = Math.round(Math.atan2(boat.z - R.z, boat.x - R.x) / 6.2832 * R.n + R.n) % R.n; return { i, x, z, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), k: i === g || i === (g + Math.floor(R.n / 2)) % R.n ? 'gate' : 'wall' };
}
function nextRing(f) {
  if (!S.ring) return null; let best = null, bd = 1e9, have = 0, all = 0;
  for (let i = 0; i < S.ring.n; i++) { const p = ringSpot(i); if (!p) continue; all++; if (built.some(b => ['wall', 'gate', 'shelter', 'hut'].includes(b.k) && far(b, p) < (b.k === 'shelter' ? 3.3 : 1.25))) { have++; continue; } if (folk.some(o => o !== f && o.seg?.i === i)) continue; const d = far(p, f); if (d < bd) { bd = d; best = p; } }
  ringBuilt = all ? have / all : 0; if (!best && have === all && S.campLv < 3) { S.campLv = 3; say('The wall is finished. This is a proper camp now!'); play('treasure'); for (const o of folk) feel(o, 25); } return best;
}
const trustName = f => f.trust < 20 ? 'Does not trust you' : f.trust < 40 ? 'Warming to you' : f.trust < 60 ? 'Trusts you a little' : f.trust < 80 ? 'Trusts you' : 'Loyal friend';
function trustUp(f, n) {                        // help, talk and protection win people over; being left hungry or hurt loses them
  const was = f.trust; f.trust = clamp(f.trust + n, 0, 100); if (!f.met) return;
  if (was < 40 && f.trust >= 40) { f.job = 'home'; f.goalR = f.seg = null; speak(f, 'trusted'); say(`${f.name} trusts you now and will help`); sfx.good(); } else if (was < 60 && f.trust >= 60) say(`${f.name} would now guard the camp`); else if (was < 80 && f.trust >= 80) say(`${f.name} is a loyal friend. They work faster and fight harder`);
  else if (f.job !== 'wary' && f.trust < 25) { f.job = 'wary'; f.fol = 0; f.at = null; f.goalR = f.seg = null; say(`${f.name} has lost trust in you and stopped helping`); } else if (f.job === 'guard' && f.trust < 45) { f.job = 'home'; say(`${f.name} no longer wants to risk their life for you`); }
}
const feel = (f, n) => { f.mood = clamp(f.mood + n, 0, 100); };
function moodOf(f) {
  if (f.down) return ['hurt', 'Badly hurt']; if (f.fear > 0) return ['scared', f.trait === 'brave' ? 'Fired up' : 'Frightened']; if (f.hp < 35) return ['hurt', 'In pain']; if (f.water < 22) return ['thirsty', f.water < 5 ? 'Desperate for water' : 'Thirsty']; if (f.food < 22) return ['hungry', f.food < 5 ? 'Starving' : 'Hungry']; if (f.glad > 0) return ['thanks', 'Grateful'];
  if (f.job === 'wary') return f.trust < 20 ? ['wary', 'Wary'] : ['warming', 'Unsure']; return f.mood > 74 ? ['happy', 'Happy'] : f.mood > 48 ? ['hopeful', 'Hopeful'] : f.mood > 24 ? ['worried', 'Worried'] : ['sad', 'Miserable'];
}
const voiceOf = f => .82 + ((f.name || 'a').split('').reduce((n, c) => n + c.charCodeAt(0) * 7, 0) % 23) / 23 * .85;
function speak(f, k) { const l = SAY[k]; if (!l) return; let t = pick(l); if (t === f.last && l.length > 1) t = pick(l.filter(x => x !== t)); f.last = f.words = t; f.wordsT = 4.5; const m = moodOf(f)[0]; play('talk', f, 1.5, voiceOf(f) * (m === 'scared' ? 1.16 : ['hurt', 'hungry', 'thirsty', 'sad'].includes(m) ? .92 : 1)); }
function chatter(f) { const m = moodOf(f)[0]; if (['scared', 'hurt', 'hungry', 'thirsty'].includes(m)) return speak(f, m); const q = Math.random(); speak(f, q < .25 && SAY[S.wx] ? S.wx : q < .4 && S.t > .68 && S.t < .8 ? 'night' : q < .62 ? f.trait : m); }
function hurtFolk(f, d, m) {
  f.hp -= d * (f.job === 'guard' ? .45 : .65); f.swing = 0; f.flash = .15; const l = Math.hypot(f.x - m.x, f.z - m.z) || 1; f.kx = (f.x - m.x) / l * 4; f.kz = (f.z - m.z) / l * 4; feel(f, -3); sfx.hit(f); play('hurt', f, 1, voiceOf(f)); puff(f.x, f.y + 1.1, f.z, '#a8322a', 5);
  if (f.hp <= 0) { f.hp = 0; f.down = 1; f.seg = null; feel(f, -18); say(`${f.name} is badly hurt! Bring a bandage.`); for (const o of folk) if (o !== f) feel(o, -8); }
}
function folkDawn() {                          // a new day: breakfast, healing and how the night went
  const chests = built.filter(b => b.k === 'chest' && far(b, campAt()) < 45);
  for (const f of folk) { if (!f.met) continue; f.inn = null; f.food = Math.max(0, f.food - 34); f.water = Math.max(0, f.water - 26); drinkUp(f); if (f.down) { trustUp(f, -12); f.down = 0; f.hp = 40; say(f.name + ' is back on their feet'); } else f.hp = Math.min(100, f.hp + 45); f.chat = 0;
    if (f.food < 60) for (const [k, v] of [['cooked', 60], ['stew', 70], ['fruit', 25], ['coconut', 25]]) { let n = 0; while (f.food < 60 && chests.some(c => sum(c.items, k))) { pull(chests.find(c => sum(c.items, k)).items, k, 1); f.food = Math.min(100, f.food + v); n++; } if (n) feel(f, 6); }
    feel(f, f.food < 20 ? -14 : 3); trustUp(f, f.food < 22 || f.water < 22 ? -10 : f.job === 'wary' ? 2 : 4); feel(f, built.includes(f.hut) ? 6 : -4); if (shacks().some(b => b.lvl > 3)) feel(f, 6); }
}
function drinkUp(f) { while (f.water < 60) { const b = built.find(b => b.k === 'barrel' && b.n > 0 && far(b, campAt()) < 45); if (!b) return; b.n--; f.water = Math.min(100, f.water + 35); } }
const needy = f => f.met && (f.down || f.hp < 35 || f.food < 22 || f.water < 22);
function needs2(f, dt) {                        // hunger and thirst run down; at zero they start to hurt
  f.food = Math.max(0, f.food - dt * .045); f.water = Math.min(100, Math.max(0, f.water + dt * (wx.r > .3 && !f.inn ? .1 : -.095))); if (f.water < 24) drinkUp(f);
  if (f.food <= 0 || f.water <= 0) { f.hp -= dt * .35; if (f.hp <= 0) { f.hp = 0; f.down = 1; f.seg = null; feel(f, -18); say(`${f.name} has collapsed. Bring food and water.`); } } else if (f.food > 25 && f.water > 25) f.hp = Math.min(100, f.hp + dt * .25);
  const k = f.water < 22 ? 'thirsty' : f.food < 22 ? 'hungry' : ''; if (k && f.told !== k) { say(`${f.name} is ${k}`); feel(f, -6); } f.told = k;
}
// Following is separate from the job, so anyone will do it, and stopping puts them back to what they were doing.
function lead(f, on) { f.fol = on ? 1 : 0; f.at = f.spot = f.inn = null; f.seg = f.goalR = null; f.work = 0; f.words = on ? f.job === 'wary' ? 'All right. But I am keeping my distance.' : 'Lead the way.' : f.job === 'wary' ? 'I will wait here, then.' : 'Back to it, then.'; f.wordsT = 4; play('talk', f, 1.5, voiceOf(f)); }
function setJob(f, j) { if (j === 'follow') return lead(f, 1); f.fol = 0; f.job = j; f.seg = f.goalR = null; f.work = 0; speak(f, f.mood < 14 ? 'sad' : f.trait); }
function fell(o, x, z) {                       // take a tree, rock or bush for a survivor, with the same fall as yours
  const T = TYPES[o.type]; o.hp = T.hp; o.gone = S.day + T.back;
  if (isTree(o)) bringDown(o, o.x - x, o.z - z); else if (rocky(o.type)) shatter(o); else puff(o.x, o.y + .5, o.z, '#8f8a86', 10, { w: .5 }); place(o); return T.give;
}
function putAway(f) {                          // unload into the nearest chest at your base; true once empty-handed
  const c = built.filter(b => b.k === 'chest' && far(b, campAt()) < 45).sort((a, b) => far(a, f) - far(b, f))[0]; if (!c) { if (!f.asked) { f.asked = 1; speak(f, 'chest'); } return null; } return c;
}
function walk(f, x, z, dt, sp, stop = .6) {    // straight there, sidestepping what is in the way; walls are crossed at a gate when there is one
  let gx = x, gz = z; const near2 = built.filter(b => b.k === 'gate' && far(b, f) < 40); f.viaOff = (f.viaOff || 0) - dt; if (!f.via && near2.length && f.viaOff < 0 && built.some(b => b.k === 'wall' && far(b, f) < 3.4 && cross(b, 1.3, .3, f.x, f.z, x, z).length)) { f.via = near2.sort((a, b) => far(a, f) + far(a, { x, z }) - far(b, f) - far(b, { x, z }))[0]; f.viaS = Math.sign(localTo(f.via, f.x, f.z)[1]) || 1; f.viaT = 25; }
  if (f.via) { if ((f.viaT -= dt) < 0) f.viaOff = 8; if (f.viaT < 0 || !built.includes(f.via)) f.via = null; else { const [lx, lz] = localTo(f.via, f.x, f.z), s = f.viaS; if (lz * s < -1) { f.via = null; f.viaOff = 5; } else [gx, gz] = outOf(f.via, 0, Math.abs(lx) > .4 && lz * s > .7 ? s * 1.3 : -s * 1.6); } }
  let hr = !f.via && hallRoute(f, { x: gx, z: gz, y: x === P.x && z === P.z ? P.y : undefined }, .3); const dx = gx - f.x, dz = gz - f.z, d = Math.hypot(dx, dz); if (!hr && !f.via && d < stop) { f.v = 0; f.stuck = 0; return true; }
  if (!hr && !f.via) for (const b of built) if ((b.k === 'hut' || b.k === 'shelter') && far(b, f) < 9) { const w = b.k === 'hut' ? 2 : 2.95; if (hr = roundIt(f, { x: gx, z: gz }, .3, b, w, w)) break; }
  if (f.rest > 0) { if (Math.hypot(x - f.restX, z - f.restZ) > 1.2) f.rest = 0; else { f.rest -= dt; f.v = 0; return d < stop + 1.5; } } let ux = hr ? hr[0] : dx / (d || 1), uz = hr ? hr[1] : dz / (d || 1);
  if (f.dodge > 0) { f.dodge -= dt; const c = Math.cos(1.25 * f.side), n = Math.sin(1.25 * f.side); [ux, uz] = [ux * c - uz * n, ux * n + uz * c]; }
  const ox = f.x, oz = f.z; f.x += ux * sp * dt; f.z += uz * sp * dt; f.x += f.kx * dt; f.z += f.kz * dt;
  near(f.x, f.z, 4, c => { if (!c.rad || c.gone || c.fall || c.home || c.own && ['wall', 'gate', 'hut'].includes(c.own.k) || c === f.goalR) return; const ax = f.x - c.x, az = f.z - c.z, q = Math.hypot(ax, az) || .01, w = c.rad + .28; if (q < w) { f.x = c.x + ax / q * w; f.z = c.z + az / q * w; } }); hallPush(f, .28);
  for (const b of built) if (b.k === 'hut' || b.k === 'shelter') { const ax = f.x - b.x, az = f.z - b.z, q = Math.hypot(ax, az) || .01, w = b.k === 'hut' ? 2.25 : 3.2; if (q < w) { const m = Math.min(w - q, dt * 5); f.x += ax / q * m; f.z += az / q * m; } }   // go round houses, never get shut in one
  const h = footAt(f.x, f.z, f.y); if (h < -.8 || h - f.y > Math.hypot(f.x - ox, f.z - oz) * 1.6 + (hr ? .3 : .02)) { f.x = ox; f.z = oz; f.dodge = Math.max(f.dodge || 0, .8); }
  const v = Math.hypot(f.x - ox, f.z - oz) / dt; f.v = v; if (Math.hypot(x - (f.toX ?? 1e9), z - (f.toZ ?? 1e9)) > 1.2 || d < f.toD - .15) { f.toX = x; f.toZ = z; f.toD = d; f.toT = 0; } else if ((f.toT += dt) > 2.5 && d < stop + 1.5) { f.rest = 10; f.restX = x; f.restZ = z; f.toD = 1e9; } if (v < sp * .45) { f.stuck += dt; if (f.stuck > .5 && !(f.dodge > 0)) { f.dodge = rand(.7, 1.5); f.side = Math.random() < .5 ? 1 : -1; } if (f.stuck > 1.6 && d < stop + 4) { f.rest = d < stop + 1.5 ? 10 : 3; f.restX = x; f.restZ = z; f.stuck = f.dodge = 0; } if (f.stuck > 9) { f.stuck = 0; f.goalR = f.seg = f.via = null; if (Math.hypot(f.x - P.x, f.z - P.z) > 26) { f.x = x; f.z = z; } } } else f.stuck = Math.max(0, f.stuck - dt * .4);
  f.face = turn(f.face, Math.atan2(-ux, -uz), 1 - Math.exp(-dt * 8)); return false;
}
function hammer(f, dt, need) { f.v = 0; f.held = 'axe'; f.work = (f.work || 0) + dt * (f.trust >= 80 ? 1.35 : 1); if ((f.cool -= dt) < 0) { f.cool = .7; f.swing = 1; play(f.job === 'stone' ? 'pick' : 'chop', f, .9); } if (f.work < need) return false; f.work = 0; return true; }
function gather(f, kind, dt) {
  if (!f.goalR || f.goalR.gone || f.goalR.fall) { if ((f.seek = (f.seek || 0) - dt) > 0) { f.v = 0; return; } f.seek = 1; const c = campAt(); let b = null, bd = 1e9; for (const o of res) if (WANT[kind].includes(o.type) && !o.gone && !o.fall && o.x < 500 && far(o, c) < 95 && !folk.some(q => q !== f && q.goalR === o)) { const d = far(o, f) + far(o, c) * .5; if (d < bd) { bd = d; b = o; } } f.goalR = b; f.work = 0; if (!b) return; }
  const o = f.goalR, T = TYPES[o.type]; if (!walk(f, o.x, o.z, dt, 2.6, (o.rad || .2) + .85)) return; f.face = turn(f.face, Math.atan2(f.x - o.x, f.z - o.z), .2);
  if (hammer(f, dt, T.tool ? 5.5 : 1.8)) { const g = fell(o, f.x, f.z); for (const k in g) f.bag[k] = (f.bag[k] || 0) + g[k]; f.goalR = null; } else if (f.swing > .97) { o.wob = .25; if (T.tool && f.cool > .6 && far(f, P) < 45 && f.nick !== Math.round(f.work / .7)) { f.nick = Math.round(f.work / .7); chipsFrom(o, f.x, f.z, 2); wound(o, f.x, f.z, f.work / 5.5); } if (far(f, P) < 28) puff(o.x, o.y + 1, o.z, T.tool && !rocky(o.type) ? '#c99f68' : '#8f8a86', 3); }
}
function workHome(f, dt) {                     // own hut first, then a fire, then the wall
  if (!built.includes(f.hut)) {
    f.hut = null; if (!f.hutAt || built.some(b => far(b, f.hutAt) < 1.5)) f.hutAt = hutSpot(); if (!f.hutAt) return gather(f, 'wood', dt); if ((f.bag.wood || 0) < 9) return gather(f, 'home', dt);
    if (walk(f, f.hutAt.x, f.hutAt.z, dt, 2.6, 1.9) && hammer(f, dt, 9)) { f.bag.wood -= 9; const p = f.hutAt; clearRes(p.x, p.z, 1.9); addBuild({ k: 'hut', ...p }); f.hut = built.at(-1); const [x, z] = outOf(f.hut, 0, 2.7); f.x = x; f.z = z; feel(f, 16); speak(f, 'hut'); say(`${f.name} has built a hut`); if (S.campLv < 1) { S.campLv = 1; say('The survivors have started their own base'); } } return;
  }
  const s = S.site; if (!built.some(b => b.k === 'fire' && far(b, s) < 3)) { if ((f.bag.wood || 0) < 5) return gather(f, 'home', dt); if (walk(f, s.x, s.z, dt, 2.6, 1.3) && hammer(f, dt, 5)) { f.bag.wood -= 5; clearRes(s.x, s.z, 1.5); addBuild({ k: 'fire', x: s.x, z: s.z, ry: 0, fuel: 250, theirs: 1 }); } return; }
  const fr = built.find(b => b.k === 'fire' && far(b, s) < 3); if (S.t > .66 && fr.fuel < 160 && f.bag.wood >= 2) { if (walk(f, fr.x, fr.z, dt, 2.6, 1.4)) { f.bag.wood -= 2; fr.fuel = Math.min(400, fr.fuel + 220); } return; }
  planRing(); if (!f.seg && (f.seek2 = (f.seek2 || 0) - dt) < 0) { f.seek2 = 2; f.seg = nextRing(f); if (!f.seg) f.idle = 6; } if (!f.seg) return f.idle > 0 ? (f.idle -= dt, wander(f, dt)) : gather(f, 'wood', dt); if (S.campLv < 2 && ringBuilt > .1) S.campLv = 2;
  if ((f.bag.wood || 0) < 4) f.load = 1; if (f.load) { if ((f.bag.wood || 0) >= 12) f.load = 0; else return gather(f, 'home', dt); } const p = f.seg, k = S.ring; const ix = p.x + (k.x - p.x) / k.r * 1.1, iz = p.z + (k.z - p.z) / k.r * 1.1;
  if (walk(f, ix, iz, dt, 2.6, .7)) { f.face = turn(f.face, Math.atan2(f.x - p.x, f.z - p.z), .2); if (hammer(f, dt, 3.5)) { f.seg = null; f.seek2 = 0; if (Math.hypot(P.x - p.x, P.z - p.z) < 1.4) return; f.bag.wood -= 4; clearRes(p.x, p.z, 1.3); addBuild({ k: p.k, x: p.x, z: p.z, ry: p.ry, open: false }); feel(f, 1); if (Math.random() < .2) speak(f, 'wall'); } }
}
function wander(f, dt) { const c = S.site || campAt(); if (!f.spot || (f.spotT -= dt) < 0) { const a = rand(6.28), d = rand(1.8, 4); f.spot = { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d }; f.spotT = rand(5, 12); } if (walk(f, f.spot.x, f.spot.z, dt, 1.5, .5)) f.face = turn(f.face, Math.atan2(f.x - c.x, f.z - c.z), 1 - Math.exp(-dt * 3)); }
function stepFolk(f, dt) {
  f.fear = Math.max(0, (f.fear || 0) - dt); f.glad = Math.max(0, (f.glad || 0) - dt); f.wordsT = (f.wordsT || 0) - dt; f.swing = Math.max(0, f.swing - dt * 2.4); f.kx *= Math.exp(-dt * 6); f.kz *= Math.exp(-dt * 6); f.held = ''; f.v = 0; f.sit = 0;
  if (!f.met || f.down) { f.ride = 0; return; }
  if (P.car && f.fol && (f.ride || far(f, P) < 8 && !folk.some(o => o.ride))) { if (!f.ride) speak(f, 'car'); f.ride = 1; f.x = P.x; f.z = P.z; needs2(f, dt); return; } if (f.ride) { f.ride = 0; f.x += Math.cos(P.face) * 1.5; f.z -= Math.sin(P.face) * 1.5; }
  needs2(f, dt); if (f.down) return; const n = isNight(), seen = P.x < 500 && far(f, P) < 13;
  if ((f.talkT -= dt) < 0) { f.talkT = rand(14, 30); if (seen && !f.inn) chatter(f); }
  let foe = null, fd = f.job === 'guard' ? 13 : f.fol ? 8 : 3.2; for (const m of monsters) if (!m.sea && m.rise >= 1) { const d = far(m, f); if (d < 13 && !f.inn) { if (!(f.fear > 0)) { feel(f, f.trait === 'brave' ? -1 : -4); if (seen && Math.random() < .7) speak(f, 'scared'); } f.fear = 4; } if (d < fd && !walled(f.x, f.y + 1.1, f.z, m.x, m.y + .8, m.z)) { fd = d; foe = m; } }
  let blind = 0; if (foe) { f.foe = foe; f.foeT = 1; } else if (f.foe && (f.foeT -= dt) > 0 && !f.foe.dead && monsters.includes(f.foe) && far(f.foe, f) < 10) { foe = f.foe; fd = far(foe, f); blind = 1; } else f.foe = null;   // a corner between them for a moment is no reason to turn round
  if (manWalls(f, dt) && !foe) return; if (f.inn) { if (n && built.includes(f.inn)) return; f.inn = null; }
  if (foe) { f.held = 'spear'; const reach = foe.r + 1.5; if (blind || fd > reach) walk(f, foe.x, foe.z, dt, 3.6, blind ? .8 : reach); else { f.face = turn(f.face, Math.atan2(f.x - foe.x, f.z - foe.z), .3); if ((f.cool -= dt) < 0) { f.cool = 1.05; f.swing = 1; const k = foe.hp; hurtMonster(foe, (f.job === 'guard' ? 24 : 13) * (f.trust >= 80 ? 1.35 : 1) * ({ cspear: 1.6, gsword: 2.1, spear: 1.25 }[f.wpn] || 1), (foe.x - f.x) / fd, (foe.z - f.z) / fd, 3); if (foe.dead && k > 0) feel(f, 5); } } return; }
  if (campLife(f, dt)) return;
  if (f.fol) { if (P.x > 500) return wander(f, dt); if (P.swim) return; const d = far(f, P); if (d > 60) { f.x = P.x + 3; f.z = P.z + 3; } const b = shackAt(P.x, P.z); if (b) { const [x, z] = outOf(b, 0, 4.6); if (f.here = walk(f, x, z, dt, d > 9 ? 5.8 : 3.4, f.here ? 1.9 : .7)) f.face = turn(f.face, Math.atan2(f.x - P.x, f.z - P.z), 1 - Math.exp(-dt * 5)); return; } const near2 = (f.job === 'wary' ? 3.2 : 2.6) + (f.here ? 1 : 0); if (d < near2 && Math.abs(P.y - f.y) < 1.2 && !walled(f.x, f.y + 1.1, f.z, P.x, P.y + 1.1, P.z)) { f.here = true; f.stuck = 0; return; } f.here = false; return void walk(f, P.x, P.z, dt, d > 7 ? 5.8 : 3.4, near2); }
  if (n || S.t > .76) {
    if (f.job === 'guard') { const c = S.site || campAt(); f.beat = (f.beat || rand(6)) + dt * .12; f.held = 'spear'; return void walk(f, c.x + Math.cos(f.beat) * 7, c.z + Math.sin(f.beat) * 7, dt, 2, 1); }
    if (built.includes(f.hut)) { const [x, z] = outOf(f.hut, 0, 2.6); if (walk(f, x, z, dt, 3.4, .6)) f.inn = f.hut; return; }
    const c = campAt(); return void walk(f, c.x + Math.cos(f.look2 * 6) * 3.6, c.z + Math.sin(f.look2 * 6) * 3.6, dt, 3.4, .8);
  }
  if (f.job === 'wary') { f.at ||= { x: f.x, z: f.z }; if (!f.spot || (f.spotT -= dt) < 0) { const a = rand(6.28); f.spot = { x: f.at.x + Math.cos(a) * 2.5, z: f.at.z + Math.sin(a) * 2.5 }; f.spotT = rand(6, 14); } return void walk(f, f.spot.x, f.spot.z, dt, 1.3, .5); }
  if (f.mood < 12 || f.food < 6 || f.water < 6) { return wander(f, dt); }
  if (f.job === 'guard') { f.held = 'spear'; const c = S.site || campAt(); f.beat = (f.beat || rand(6)) + dt * .08; return void walk(f, c.x + Math.cos(f.beat) * 8, c.z + Math.sin(f.beat) * 8, dt, 1.6, 1); }
  if (f.job === 'home') return workHome(f, dt);
  if (total(f.bag) >= 9 || f.drop) { const c = putAway(f); if (c) { f.drop = 1; if (walk(f, c.x, c.z, dt, 2.8, shackAt(c.x, c.z) ? 5 : 1.3)) { let left = 0; for (const k in f.bag) { f.bag[k] = stow(c.items, k, f.bag[k]); left += f.bag[k]; if (!f.bag[k]) delete f.bag[k]; } f.drop = 0; play('lid', c, .7); if (left) { speak(f, 'chest'); f.idle = 20; } else if (seen) { f.words = 'That should keep us going.'; f.wordsT = 4; } } return; } if (total(f.bag) >= 24) { const p = campAt(); return void walk(f, p.x + 3, p.z + 3, dt, 2.4, 1.5); } }
  if (f.idle > 0) { f.idle -= dt; return wander(f, dt); } gather(f, f.job, dt);
}
function stepFolks(dt) {
  if (folk.length < FOLK_MAX && !isNight() && !S.lit && P.x < 500 && (S.folkT -= dt) < 0) S.folkT = arrive() ? rand(300, 560) : 10;
  for (const f of folk) stepFolk(f, dt);
  const up = folk.filter(f => f.met && !f.inn && !f.down && !f.sit && !f.ride && f.x < 500); for (const f of up) for (const o of [...up, P]) { if (o === f || o === P && (P.car || P.fly || P.x > 500) || Math.abs(o.y - f.y) > 1.2) continue; const w = o === P ? .62 : .7, dx = f.x - o.x, dz = f.z - o.z, d = Math.hypot(dx, dz); if (d >= w) continue; const a = d > .05 ? Math.atan2(dz, dx) : f.look2 * 6, m = Math.min((w - d) * .3, dt * 1.2), x = f.x, z = f.z; f.x += Math.cos(a) * m; f.z += Math.sin(a) * m; hallPush(f, .28); if (footAt(f.x, f.z, f.y) - f.y > .25 || Math.hypot(f.x - x, f.z - z) > m * 1.5) { f.x = x; f.z = z; } }   // nobody stands inside anybody else
  for (const b of built) if (b.k === 'gate') { const mine = P.car && far(P.car, b) < 6 && P.car.v > .5, who2 = mine || folk.some(f => !f.inn && !f.down && far(f, b) < 1.9 && f.via === b), foe = monsters.some(m => far(m, b) < 4); if (who2 && !b.open) { setDoor(b, true); b.auto = 1; } else if (b.auto && b.open && !who2 && far(b, P) > 1.6 && (b.autoT = (b.autoT || 0) + dt) > (foe ? .3 : 1.4)) { setDoor(b, false); b.auto = b.autoT = 0; } }
}
function asleep(f) {                              // on the mat, for anyone who looks in
  const R = f.rig, b = f.inn, [x, z] = outOf(b, -.92, .62); R.g.visible = true; R.g.rotation.order = 'YXZ'; R.g.rotation.set(1.57, b.ry + Math.PI, 0); R.g.position.set(x, b.y + .42 + Math.sin(perf * 1.4) * .008, z); for (const k of ['legL', 'legR', 'shinL', 'shinR', 'armL', 'armR', 'foreL', 'foreR', 'head', 'torso']) if (R[k]) R[k].rotation.set(0, 0, 0); f.slept = 1;
}
function poseFolk(f, dt) {
  if (f.slept && !f.inn) { f.slept = 0; f.rig.g.rotation.set(0, f.face, 0); }
  const R = f.rig, g = R.g; if (f.inn && f.inn.k === 'hut' && P.x < 500 && far(f.inn, P) < 9) return asleep(f); f.y = footAt(f.x, f.z, f.y); f.flash = Math.max(0, (f.flash || 0) - dt); g.visible = !f.inn && P.x < 500 && far(f, camera.position.x < 500 ? P : f) < 75; if (!g.visible) return;
  if (!f.met || f.down) { g.position.set(f.x, f.y + .16, f.z); g.rotation.set(1.5, f.face, 0, 'YXZ'); animate(R, 0, 0, { armR: .5, foreR: .4 }); R.legL.rotation.x = .25; for (const k in f.tool) f.tool[k].visible = false; if (!f.met) R.armR.rotation.x = 1 + Math.sin(perf * 2.2) * .5; return; }
  if (f.ride && P.car) { for (const k in f.tool) f.tool[k].visible = false; g.scale.setScalar(1); return poseDriver(R, P.car, .33); }
  f.step += (f.v || 0) * dt * 2.1; const run = clamp((f.v || 0) / 5, 0, 1), m = moodOf(f)[0], u = 1 - f.swing, act = f.swing > 0, arc = act ? (u < .3 ? lerp(0, 2.6, u / .3) : lerp(2.6, .2, smooth(.3, .62, u))) : 0, talk = f.wordsT > 0 && run < .1, happy = m === 'happy' && run < .1;
  const lit = isNight() && !f.fol; animate(R, run * .85, f.step, { armR: act ? (f.held === 'spear' ? 1.35 + Math.sin(u * 3.14) * .3 : arc) : f.held ? .15 : talk ? .7 + Math.sin(perf * 5) * .3 : undefined, foreR: act ? .22 : talk ? 1 : undefined, armL: lit ? .75 : m === 'scared' && run < .1 ? 1.5 : undefined, foreL: lit ? .6 : m === 'scared' && run < .1 ? 1.4 : undefined });
  const slump = m === 'sad' || m === 'hungry' || m === 'thirsty' ? -.28 : m === 'hurt' ? -.35 : 0; R.torso.rotation.x = -run * .1 + slump * .4; R.head.rotation.x = -run * .1 + slump; R.head.position.z = slump * .28; const look2 = far(f, P) < 5 && run < .1 && !act; if (look2) { const a = Math.atan2(f.x - P.x, f.z - P.z), d = Math.atan2(Math.sin(a - f.face), Math.cos(a - f.face)); R.head.rotation.y = lerp(R.head.rotation.y, clamp(d, -1, 1), .1); if (Math.abs(d) > .9 && f.wordsT > 0) f.face = turn(f.face, a, .06); } else R.head.rotation.y *= .9;
  { const k = f.sx == null || Math.hypot(f.sx - f.x, f.sz - f.z) > 2 ? 1 : 1 - Math.exp(-dt * 14); f.sx = lerp(f.sx ?? f.x, f.x, k); f.sz = lerp(f.sz ?? f.z, f.z, k); }
  g.position.set(f.sx, f.y + Math.abs(Math.sin(f.step)) * run * .05 + (happy ? Math.max(0, Math.sin(perf * 3 + f.look2 * 6)) * .03 : 0), f.sz); g.rotation.set(0, f.face, 0, 'YXZ'); g.scale.setScalar(1 + f.flash * .4); f.tool.axe.visible = f.held === 'axe'; f.tool.spear.visible = f.held === 'spear'; f.tool.torch.visible = lit && !f.sit; if (lit) flicker(f.flame, .3); sitPose(f);
}
function tagEls() { $('tags').replaceChildren(); for (const f of folk) { const e = f.el = document.createElement('div'), q = document.createElement('q'), n = document.createElement('span'), m = document.createElement('small'), bars = document.createElement('p'); bars.innerHTML = '<i style="--c:#ee5038"><u></u></i><i style="--c:#ffb52e"><u></u></i><i style="--c:#58c7ea"><u></u></i>'; f.elb = bars; e.append(q, n, m, bars); e.hidden = true; $('tags').append(e); f.elq = q; f.eln = n; f.elm = m; } }
const TV = new THREE.Vector3();
function drawTags(dt) {                          // names, moods and speech above their heads
  drawTrack(); showMounds();
  for (const f of folk) {
    if (mode !== 'title') poseFolk(f, dt); else f.rig.g.visible = false; const e = f.el; if (!e) continue; const d = far(f, P), on = mode === 'play' && !f.inn && P.x < 500 && d < (f.wordsT > 0 || needy(f) ? 16 : 9); if (!on) { if (!e.hidden) e.hidden = true; continue; }
    TV.set(f.x, f.y + (f.down || !f.met ? .7 : 1.95), f.z).project(camera); const vis = TV.z < 1 && Math.abs(TV.x) < 1.1; e.hidden = !vis; if (!vis) continue; e.style.transform = `translate(${((TV.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - TV.y) / 2 * innerHeight).toFixed(1)}px) translateY(-100%)`;
    const w = f.wordsT > 0 ? f.words : !f.met ? 'Help... over here...' : '', n = f.met ? f.name : 'Survivor', m = f.met ? moodOf(f)[1] : ''; if (f.elq.textContent !== w) f.elq.textContent = w; if (f.eln.textContent !== n) f.eln.textContent = n; if (f.elm.textContent !== m) f.elm.textContent = m; f.elm.className = needy(f) ? 'need' : ''; f.elb.hidden = !f.met; [f.hp, f.food, f.water].forEach((v, i) => f.elb.children[i].firstChild.style.width = v + '%');
  }
}
// Finding people: a list of everyone, and one person at a time to follow with a marker and a distance
const nameOf = f => f.met ? f.name : 'Someone new';
function wayTo(f) {                             // from inside a cave, count from its entrance and point at the way out
  const c = caveOf(P.x), at = c ? { x: c.ex, z: c.ez } : P, to = c ? c.exit : f, turn = Math.atan2(-(to.x - P.x), -(to.z - P.z)) - view.yaw, a = Math.atan2(Math.sin(turn), Math.cos(turn));
  return { d: Math.round(far(f, at)), side: c ? 'outside the cave' : Math.abs(a) < .5 ? 'ahead' : Math.abs(a) > 2.4 ? 'behind you' : a > 0 ? 'to your left' : 'to your right' };
}
function drawTrack() {
  const f = folk[S.track], t = $('trkL'), e = $('trk'); t.hidden = !f; if (!f) { e.hidden = true; return; }
  const w = wayTo(f), near = w.d < 4 && P.x < 500, line = `${nameOf(f)}: ${near ? 'right here' : `${w.d} m, ${w.side}`}`; if (t.textContent !== line) t.textContent = line;
  TV.set(f.x, f.y + 2.5, f.z).project(camera); const on = mode === 'play' && P.x < 500 && w.d >= 9 && TV.z < 1 && Math.abs(TV.x) < 1 && Math.abs(TV.y) < 1; e.hidden = !on;
  if (on) { e.style.transform = `translate(${((TV.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - TV.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; const n = `${nameOf(f)} ${w.d} m`; if (e.lastChild.textContent !== n) e.lastChild.textContent = n; }
}
function drawPeople() {
  $('ppP').textContent = folk.length ? 'Tap a person to track them. Their marker shows through trees and hills.' : 'Nobody has washed ashore yet. Keep an eye on the beach.';
  $('ppG').innerHTML = folk.map((f, i) => { const w = wayTo(f), on = S.track === i, st = !f.met ? 'Waiting on the beach' : f.down ? 'Collapsed, needs help' : f.water < 22 ? 'Thirsty' : f.food < 22 ? 'Hungry' : f.hp < 35 ? 'Hurt' : f.fol ? 'Following you' : f.job === 'wary' ? trustName(f) : JOBS[f.job]; return `<button data-f="${i}" aria-pressed="${on}">${icon('person')}<span><strong>${nameOf(f)}</strong><small${!f.met || needy(f) ? ' class="no"' : ''}>${st}</small></span><span class="cost">${w.d} m ${w.side}<br>${on ? 'Tracking' : 'Track'}</span></button>`; }).join('');
}
$('ppG').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const i = +b.dataset.f; if (S.track === i) { S.track = -1; drawPeople(); } else { S.track = i; sfx.take(); close(); } });
$('ppX').addEventListener('click', () => close());
let talkF = null;
function openTalk(f) {
  if (f.sos) return rescued(f);
  talkF = f; f.fresh = 0; if (!f.met) { f.met = 1; f.fresh = 1; f.food = 40; f.water = 30; feel(f, 8); speak(f, 'meet'); sfx.good(); f.job = 'wary'; trustUp(f, { grumpy: 2, gentle: 14, funny: 10, brave: 8 }[f.trait]); } else if (f.down) speak(f, 'hurt'); else chatter(f); f.asked = 0; f.face = Math.atan2(f.x - P.x, f.z - P.z); f.goalR = null; if (stepOf(f)?.tell) nextStep(f); show('talk'); drawTalk();
}
function drawTalk() {
  const f = talkF, btn = (a, t, on, off) => `<button data-a="${a}"${on == null ? '' : ` aria-pressed="${on}"`}${off ? ' disabled' : ''}>${t}</button>`, n = total(f.bag);
  const meter = (n, v, c) => `<div class="stat${v < 22 ? ' low' : ''}" style="--c:${c}">${n}<b><i style="width:${v}%"></i></b></div>`; $('tkH').innerHTML = meter('Health', f.hp, '#ee5038') + meter('Food', f.food, '#ffb52e') + meter('Water', f.water, '#58c7ea') + meter('Trust', f.trust, '#9be08a');
  $('tkG').innerHTML = S.pack.map((s, i) => s ? slotHTML(s, i) : '').join('') || '<p>Your backpack is empty.</p>'; $('tkP').textContent = f.wpn ? `Tap something to hand it over. ${f.name} is carrying a ${NAMES[f.wpn].toLowerCase()}.` : 'Tap something to hand it over: food, water, bandages, a weapon or materials.';
  $('tkN').textContent = f.name; $('tkM').textContent = `${trustName(f)}. ${moodOf(f)[1]}. ${f.trait[0].toUpperCase() + f.trait.slice(1)}.`; $('tkS').textContent = '“' + f.words + '”';
  $('tkF').innerHTML = f.down ? '' : `<button class="go" data-a="lead" aria-pressed="${!!f.fol}">${f.fol ? f.job === 'wary' ? 'Wait here' : 'Stop following me' : 'Follow me'}</button>`;
  $('tkQ').innerHTML = talkMind(f);
  $('tkB').innerHTML = (f.down ? '' : `<h3>What should ${f.name} do?</h3><div class="opts">${Object.entries(JOBS).map(([k, t]) => btn('job-' + k, t, !f.fol && f.job === k, f.trust < TRUST[k])).join('')}</div>${f.trust < 60 ? `<p class="hint">${f.trust < 40 ? `${f.name} will not work for you yet. Share food and water, chat, and keep them safe to earn trust.` : 'Guarding takes more trust.'}</p>` : ''}`) + `<h3>Look after ${f.name}</h3><div class="opts">${f.down ? '' : btn('chat', 'Chat')}${n ? btn('take', `Take ${costText(f.bag)}`) : ''}</div>`;
}
function handOver(f, i) {
  const s0 = S.pack[i]; if (!s0) return; const k = s0.k, F = FOOD[k], one = () => { if (--s0.n <= 0) S.pack[i] = null; }; hudDirty = true;
  if (k === 'water') { if (!s0.n) { f.words = 'It is empty. Can you fill it at a pond?'; return; } s0.n--; trustUp(f, f.water < 80 ? 13 : 1); f.water = Math.min(100, f.water + 38); f.glad = 40; feel(f, 6); speak(f, 'thanks'); sfx.drink(); }
  else if (k === 'bandage') { if (f.hp > 97) { f.words = 'I am all right. Keep it.'; return; } one(); trustUp(f, f.down ? 25 : 14); f.hp = Math.min(100, f.hp + 55); f.glad = 60; feel(f, 14); speak(f, 'thanks'); sfx.good(); }
  else if (F) { one(); trustUp(f, f.food > 85 ? 1 : F.food > 30 ? 15 : 7); f.food = Math.min(100, f.food + F.food * 1.4); f.water = Math.min(100, f.water + (F.water || 0) * 1.4); f.hp = Math.min(100, f.hp + (F.hp || 0)); f.glad = 40; feel(f, F.food > 30 ? 12 : 5); speak(f, 'thanks'); sfx.eat(); }
  else if (['spear', 'cspear', 'gsword'].includes(k)) { const old = f.wpn; f.wpn = k; one(); if (old) give({ [old]: 1 }); arm2(f); if (!old) trustUp(f, 16); feel(f, 10); f.words = 'Now I can really fight.'; sfx.good(); play('talk', f, 1.4, voiceOf(f), .5); }
  else if (['wood', 'stone', 'fibre', 'wool', 'hide', 'copper', 'gold', 'coal', 'meat', 'fish'].includes(k)) { const n = Math.min(s0.n, 10); s0.n -= n; if (!s0.n) S.pack[i] = null; f.bag[k] = (f.bag[k] || 0) + n; feel(f, 2); trustUp(f, 1); f.words = k === 'wood' ? 'Good, I can build with that.' : 'I will look after it.'; sfx.take(); }
  else { f.words = 'You had better keep that.'; return; }
  if (f.down && f.hp > 0 && (k === 'bandage' || f.food > 15 && f.water > 15)) { f.down = 0; f.hp = Math.max(f.hp, 30); say(f.name + ' is back on their feet'); } else if (f.down && k !== 'bandage' && f.food > 15 && f.water > 15) { f.down = 0; f.hp = 30; say(f.name + ' is back on their feet'); }
}
$('tkG').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b && talkF) { handOver(talkF, +b.dataset.i); drawTalk(); } });
$('tkX').addEventListener('click', () => close());
for (const id of ['tkB', 'tkF', 'tkQ']) $(id).addEventListener('click', e => {
  const b = e.target.closest('[data-a]'), f = talkF; if (!b || !f) return; const a = b.dataset.a; if (/^(q|row)-/.test(a)) mindTap(a);
  if (a.startsWith('job-') && f.trust >= TRUST[a.slice(4)]) { setJob(f, a.slice(4)); f.words = { home: S.site ? 'I will get back to building.' : 'I will find a good spot near you and build a home.', wood: 'Wood it is. I will put it in your chest.', stone: 'Stone. My back hurts already, but all right.', food: 'I will see what is growing out there.', guard: 'Nothing gets past me.' }[f.job]; play('talk', f, 1.5, voiceOf(f)); }
  if (a === 'lead') { lead(f, !f.fol); say(f.fol ? `${f.name} is following you` : f.job === 'wary' ? `${f.name} will wait here` : `${f.name} has stopped following you`); }
  if (a === 'chat') { if (f.chat === 0) { feel(f, 7); trustUp(f, 9); f.words = STORY[f.story % STORY.length]; f.chat = 1; } else chatter(f); f.wordsT = 4; }
  if (a === 'take') { const o = f.bag; f.bag = {}; give(o); f.words = 'All yours.'; f.wordsT = 3; }
  drawTalk();
});



/* ---------- animals ---------- */
// Land animals are one unbroken skin over a skeleton. A beast is { prims, cell, melt, rough, kind, bones, rigid, paint }:
// bones are [name, parent, from, to, thickness]; rigid parts (eyes, horns, hooves) belong wholly to one bone.
const FUR = 9, WOOL = 10, beasts = {};
function makeBeast(D, far) {                   // far: a coarser skin on the same bones, for animals in the distance
  if (far) { const c = D.cell * 1.75, fat = r => Math.max(r, c * .8); D = { ...D, cell: c, melt: Math.max(D.melt, c * 1.6), prims: D.prims.map(p => typeof p[2] === 'number' ? [p[0], p[1], fat(p[2]), fat(p[3]), p[4]] : [p[0], p[1].map(fat), p[2]]) }; }
  const at = Object.fromEntries(D.bones.map((b, i) => [b[0], i])), groups = [mk([hide1(D.prims, D.cell, D.melt, D.rough || 0, D.kind || FUR)]), ...Object.entries(D.rigid).map(([, p]) => mk(p))], own = [-1, ...Object.keys(D.rigid).map(k => at[k])], g = joinG(groups), p = g.attributes.position, c = g.attributes.color, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new THREE.Color();
  const near = (b, x, y, z) => { const [, , A, B, r] = b, X = B[0] - A[0], Y = B[1] - A[1], Z = B[2] - A[2], t = clamp(((x - A[0]) * X + (y - A[1]) * Y + (z - A[2]) * Z) / (X * X + Y * Y + Z * Z), 0, 1); const e = x - A[0] - X * t, f = y - A[1] - Y * t, h = z - A[2] - Z * t; return Math.sqrt(e * e + f * f + h * h) / r; }, seen = new Map();
  for (let k = 0, i = 0; k < groups.length; k++) for (let e = i + groups[k].attributes.position.count; i < e; i++) {
    if (own[k] >= 0) { si[i * 4] = own[k]; sw[i * 4] = 1; continue; } const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (D.paint) { col.setRGB(c.getX(i), c.getY(i), c.getZ(i)); D.paint(x, y, z, col); c.setXYZ(i, col.r, col.g, col.b); }
    const key = x + ',' + y + ',' + z, was = seen.get(key); if (was != null) { for (let q = 0; q < 4; q++) { si[i * 4 + q] = si[was * 4 + q]; sw[i * 4 + q] = sw[was * 4 + q]; } continue; } seen.set(key, i);
    const w = D.bones.map((b, j) => [1 / (near(b, x, y, z) ** 6 + .02), j]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = w.reduce((a, b) => a + b[0], 0); w.forEach(([v, j], q) => { si[i * 4 + q] = j; sw[i * 4 + q] = v / s; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.computeBoundingSphere(); return { geo: g, bones: D.bones, at };
}
function beastRig(name) {
  const D = beasts[name] ||= (d => Object.assign(makeBeast(d), { lo: makeBeast(d, true).geo }))(BEAST[name]()), g = new THREE.Group(), m = new THREE.SkinnedMesh(D.geo, vc), list = D.bones.map(() => new THREE.Bone()), r = { g, mesh: m, hi: D.geo, lo: D.lo }; m.castShadow = m.receiveShadow = true;
  D.bones.forEach(([k, up, a], i) => { const q = up ? D.bones[D.at[up]][2] : [0, 0, 0]; list[i].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); (up ? list[D.at[up]] : m).add(list[i]); r[k] = list[i]; list[i].rest = list[i].position.clone(); });
  m.updateMatrixWorld(true); m.bind(r.skel = new THREE.Skeleton(list)); m.boundingSphere = D.geo.boundingSphere.clone(); m.boundingSphere.radius *= 1.35; g.add(m); g.rotation.order = 'YXZ'; return r;
}
const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map(p => V(...p))).getPoints(n).map(p => p.toArray()), both = f => [-1, 1].flatMap(f), dim = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
// Hoofed animals, and the rabbit, share one plan. l: half the distance between front and back legs, h and hr: shoulder and rump height.
function quad(o) {
  const { l, h, hr, lx, nb, nk, mz, c, leg: [r0, r1, r2], ear, cell } = o, [cx, cy] = o.chest, [bx, by] = o.belly, [qx, qy] = o.rump, F = o.foot || .05;
  const fj = s => [[s * lx, h * .86, -l], [s * lx * 1.04, h * .56, -l + h * .06], [s * lx, h * .3, -l - h * .015], [s * lx, F, -l - h * .01]], hj = s => [[s * lx, hr * .84, l * .96], [s * lx * 1.08, hr * .55, l * .96 - hr * .12], [s * lx, hr * .33, l * .96 + hr * .13], [s * lx, F, l * .96 + hr * .07]];
  const prims = [[[0, h * .8, -l * .78], [cx, cy, l * .62], c.a], [[0, h * .8, 0], [bx, by, l * 1.02], c.a], [[0, h * .8 - by * .42, l * .02], [bx * .86, by * .68, l * .86], c.b], [[0, hr * .82, l * .82], [qx, qy, l * .5], c.a], [[0, h * .82, -l * .9], nb, cy * .72, o.neck[0], c.a], [nb, nk, o.neck[0], o.neck[1], c.a],
    [nk, [o.head[0], o.head[1], o.head[2]], c.f], [nk, mz, o.snout[0], o.snout[1], c.f], [[mz[0], mz[1], mz[2] + o.snout[1] * .3], [o.snout[1] * .98, o.snout[1] * .9, o.snout[1] * .8], c.m],
    ...both(s => { const a = fj(s), b = hj(s); return [[[s * lx * .9, h * .74, -l * .96], [r0 * 1.25, h * .2, r0 * 1.9], c.a], [a[0], a[1], r0 * 1.15, r0 * .82, c.a], [a[1], a[2], r0 * .8, r1, c.l], [a[2], a[3], r1 * .98, r2, c.l], [[s * lx * .9, hr * .74, l * .92], [r0 * 1.5, hr * .23, r0 * 2.3], c.a], [b[0], b[1], r0 * 1.7, r0 * 1.15, c.a], [b[1], b[2], r0 * 1.05, r1 * .95, c.l], [b[2], b[3], r1 * .95, r2, c.l], [[s * ear[0], ear[1], ear[2]], [s * ear[3], ear[4], ear[5]], ear[6], ear[7], c.e || c.f]]; }),
    [[0, hr * .95, l * 1.2], o.tail, o.tr[0], o.tr[1], c.t || c.a], ...(o.more || [])];
  const bones = [['body', '', [0, h * .8, -l], [0, hr * .82, l], (bx + by) / 2], ['neck', 'body', nb, nk, o.neck[1] * 1.05], ['head', 'neck', nk, mz, o.head[0]], ['tail', 'body', [0, hr * .95, l * 1.22], o.tail, o.tr[0]], ...[['L', -1], ['R', 1]].flatMap(([n, s]) => { const a = fj(s), b = hj(s), e = [s * ear[0], ear[1], ear[2]]; return [['f' + n, 'body', a[0], a[1], r0], ['g' + n, 'f' + n, a[1], a[2], r0 * .85], ['p' + n, 'g' + n, a[2], a[3], r1], ['h' + n, 'body', b[0], b[1], r0 * 1.3], ['k' + n, 'h' + n, b[1], b[2], r0], ['q' + n, 'k' + n, b[2], b[3], r1], ['ear' + n, 'head', e, [s * ear[3], ear[4], ear[5]], ear[6]]]; })];
  const rigid = { head: [...both(s => { const [x, y, z, r] = o.eye; return [blob([s * x, y, z], [r * .75, r, r], '#0d0907', METAL, 10, 8), blob([s * (x - r * .3), y + r * .25, z], [r, r * 1.15, r * 1.35], dim(c.f, .6), FUR, 10, 8), blob([s * o.snout[1] * .45, mz[1] + o.snout[1] * .25, mz[2] - o.snout[1] * .62], [o.snout[1] * .16, o.snout[1] * .2, o.snout[1] * .2], '#1a100c', HIDE, 6, 5)]; }), ...(o.horns || [])], ...(o.hoof ? Object.fromEntries([['L', -1], ['R', 1]].flatMap(([n, s]) => [['p' + n, fj(s)[3]], ['q' + n, hj(s)[3]]]).map(([k, [x, , z]]) => [k, both(t => [[G.cyl(r2 * .62, r2 * .78, F * 1.25, 8), o.hoof, [x + t * r2 * .42, F * .6, z - r2 * .35], [.18, 0, 0], [.8, 1, 1.35], true, STONE]])])) : {}) };
  return { prims, bones, rigid, cell, melt: o.melt || cell * 2.6, rough: o.rough || 0, kind: o.kind, paint: o.paint };
}
const woolly = (on) => () => { const f = '#2f2723', w = '#cfc5b0', skin = '#c9b3a0'; return quad({ l: .27, h: .6, hr: .6, lx: .115, chest: on ? [.25, .25] : [.16, .19], belly: on ? [.27, .27] : [.165, .19], rump: on ? [.26, .25] : [.16, .18], nb: [0, .62, -.38], nk: [0, .78, -.52], mz: [0, .675, -.68], neck: on ? [.15, .105] : [.1, .075], head: [.074, .082, .1], snout: [.066, .046], leg: [.05, .032, .029], ear: [.06, .81, -.48, .17, .77, -.46, .024, .014], eye: [.077, .79, -.56, .019], tail: [0, .42, .43], tr: on ? [.07, .055] : [.03, .02], foot: .045, hoof: '#1c1613', cell: .0225, melt: .08,
  c: { a: on ? w : skin, b: on ? '#b8ad97' : '#d8c6b4', f, m: '#241d1a', l: f, e: f }, more: on ? [[[0, .85, -.43], [.078, .05, .07], w]] : [], paint: on ? (x, y, z, k) => { if (k.r > .3) { const n = Math.sin(x * 61 + y * 37) * Math.sin(z * 53 - y * 41) + Math.sin(x * 23 - z * 31) * .6; k.multiplyScalar(1 + n * .13 - smooth(.5, .3, y) * .3); } } : null, rough: on ? .017 : 0, kind: on ? WOOL : FUR }); };
const antler = s => { const P = [[s * .035, 1.36, -.66], [s * .1, 1.5, -.62], [s * .2, 1.68, -.6], [s * .2, 1.88, -.68], [s * .15, 2, -.76]], b = '#8d7657'; return [...chain(curve(P, 12), .02, .006, b, STONE, 7), ...chain([P[1], [s * .09, 1.58, -.76], [s * .08, 1.66, -.84]], .013, .004, b, STONE, 6), ...chain([P[2], [s * .27, 1.78, -.54], [s * .28, 1.86, -.54]], .012, .004, b, STONE, 6)]; };
const deerOf = stag => () => { const k = stag ? 1 : .9; return quad({ l: .36, h: .88, hr: .93, lx: .095, chest: [.15, .22], belly: [.165, .19], rump: [.15, .2], nb: [0, .96, -.47], nk: [0, 1.3, -.66], mz: [0, 1.185, -.875], neck: [.115, .066], head: [.066, .078, .1], snout: [.06, .036], leg: [.05, .027, .023], ear: [.045, 1.36, -.6, .17, 1.43, -.56, .026, .012], eye: [.071, 1.315, -.715, .021], tail: [0, .72, .52], tr: [.034, .024], foot: .06, hoof: '#1d1512', cell: .022, melt: .085, c: { a: stag ? '#8a5632' : '#9a6339', b: '#d8c2a0', f: '#8a5a37', m: '#3a2a20', l: '#a87c50', e: '#a87c50', t: '#7a4a2c' }, horns: stag ? both(antler) : [],
  paint: (x, y, z, c) => { const up = smooth(.72, .84, y) * (1 - smooth(1.02, 1.1, y)), u = z * 11 + Math.floor(y * 13) * .5, v = y * 13, dx = u - Math.round(u) + Math.sin(Math.round(u) * 7.3 + Math.floor(v)) * .14, dy = v - Math.floor(v) - .5; c.multiplyScalar(1 - .35 * smooth(.035, .005, Math.abs(x)) * smooth(.95, 1, y)); if (up > 0 && Math.abs(x) > .03 && z > -.45) c.lerp(new THREE.Color('#efe2c8'), up * smooth(.3, .2, Math.hypot(dx, dy)) * .85); if (y > .95 && y < 1.25 && z < -.6 && z < -.42 - (y - .9) * .55) c.lerp(new THREE.Color('#dcc8a8'), .5); } }); };
const BEAST = {
  sheep: woolly(true), shorn: woolly(false), stag: deerOf(true), doe: deerOf(false),
  boar: () => quad({ l: .29, h: .66, hr: .58, lx: .12, chest: [.2, .25], belly: [.2, .22], rump: [.17, .19], nb: [0, .57, -.42], nk: [0, .53, -.58], mz: [0, .37, -.9], neck: [.2, .145], head: [.115, .125, .15], snout: [.1, .05], leg: [.064, .035, .03], ear: [.09, .64, -.54, .16, .8, -.5, .04, .013], eye: [.13, .57, -.66, .017], tail: [0, .32, .5], tr: [.022, .016], foot: .045, hoof: '#17110e', cell: .024, melt: .085, rough: .003, c: { a: '#66503e', b: '#46362b', f: '#5a4536', m: '#8a6457', l: '#2b211b', e: '#3a2b22' },
    horns: [...both(s => chain([[s * .055, .38, -.8], [s * .095, .41, -.82], [s * .105, .48, -.79]], .014, .003, '#e6dcc0', METAL, 7)), blob([0, .372, -.945], [.052, .05, .016], '#9c7365', HIDE, 14, 8)], more: [[[0, .72, -.26], [.055, .1, .3], '#2a201a']], paint: (x, y, z, c) => c.multiplyScalar(1 + .28 * Math.sin(x * 90 + z * 14) * Math.sin(y * 34 + z * 9) * .6) }),
  goat: () => quad({ l: .27, h: .66, hr: .64, lx: .1, chest: [.15, .2], belly: [.175, .2], rump: [.145, .17], nb: [0, .74, -.35], nk: [0, .97, -.48], mz: [0, .845, -.655], neck: [.105, .068], head: [.064, .078, .095], snout: [.06, .038], leg: [.048, .03, .025], ear: [.058, .98, -.45, .16, .93, -.44, .024, .012], eye: [.073, .985, -.53, .019], tail: [0, .73, .43], tr: [.03, .018], foot: .05, hoof: '#1a1512', cell: .0225, melt: .075, rough: .003, c: { a: '#b9aa92', b: '#8e7d68', f: '#6e5b48', m: '#d8ccb8', l: '#3e332b', e: '#5a4a3b' },
    horns: [...both(s => chain(curve([[s * .03, 1.03, -.49], [s * .045, 1.17, -.45], [s * .075, 1.27, -.34], [s * .11, 1.28, -.2], [s * .13, 1.21, -.1]], 14), .026, .006, '#6e6252', STONE, 8)), ...chain([[0, .82, -.6], [0, .75, -.6], [0, .69, -.585]], .026, .004, '#d8ccb8', FUR, 7)], paint: (x, y, z, c) => { const k = smooth(-.02, -.12, z + Math.sin(y * 17) * .04) * smooth(.3, .4, y); c.lerp(new THREE.Color('#4a3a2e'), k * .75); c.multiplyScalar(1 - .4 * smooth(.04, .01, Math.abs(x)) * smooth(.75, .8, y)); } }),
  rabbit: () => quad({ l: .085, h: .17, hr: .22, lx: .045, chest: [.055, .062], belly: [.066, .072], rump: [.078, .088], nb: [0, .175, -.12], nk: [0, .225, -.165], mz: [0, .2, -.225], neck: [.05, .04], head: [.042, .046, .052], snout: [.036, .021], leg: [.022, .013, .012], ear: [.017, .26, -.15, .034, .385, -.115, .017, .012], eye: [.044, .235, -.185, .013], tail: [0, .2, .165], tr: [.024, .026], foot: .015, cell: .0105, melt: .032, c: { a: '#8a7355', b: '#cbbfa8', f: '#8f785a', m: '#c9b99e', l: '#9a8465', e: '#7a6248', t: '#efe8da' } }),
  fowl: () => fowlOf(false), cock: () => fowlOf(true),
  lizard: () => { const a = '#5d6344', b = '#a9a27a', j = (s, z, k) => [[s * .06, .13, z], [s * .19, .13, z + k * .04], [s * .2, .02, z - .05]], legs = both(s => [...[[-.2, 1], [.2, -1]].flatMap(([z, k]) => { const p = j(s, z, k); return [[p[0], p[1], .038, .028, a], [p[1], p[2], .026, .018, a], [p[2], [s * .22, .012, z - .1], .017, .01, a]]; })]);
    return { cell: .021, melt: .05, rough: .002, kind: SHELL, prims: [[[0, .13, -.12], [.085, .065, .19], a], [[0, .13, .12], [.095, .068, .2], a], [[0, .105, 0], [.08, .05, .28], b], [[0, .135, -.28], [0, .165, -.42], .055, .045, a], [[0, .17, -.45], [.045, .038, .06], a], [[0, .165, -.45], [0, .155, -.56], .038, .024, a], [[0, .13, .28], [0, .1, .55], .066, .042, a], [[0, .1, .55], [0, .05, .85], .042, .024, a], [[0, .05, .85], [0, .02, 1.15], .024, .006, a], ...legs],
      bones: [['body', '', [0, .13, -.2], [0, .13, .25], .09], ['neck', 'body', [0, .135, -.28], [0, .165, -.42], .05], ['head', 'neck', [0, .165, -.42], [0, .155, -.56], .045], ['t1', 'body', [0, .13, .28], [0, .1, .55], .055], ['t2', 't1', [0, .1, .55], [0, .05, .85], .035], ['t3', 't2', [0, .05, .85], [0, .02, 1.15], .02], ...[['L', -1], ['R', 1]].flatMap(([n, s]) => [['f', -.2, 1], ['h', .2, -1]].flatMap(([q, z, k]) => { const p = j(s, z, k); return [[q + n, 'body', p[0], p[1], .032], [q + '2' + n, q + n, p[1], p[2], .025]]; }))],
      rigid: { head: both(s => [blob([s * .038, .185, -.475], [.009, .011, .012], '#c9a13a', METAL, 8, 6), blob([s * .045, .186, -.478], [.004, .008, .005], '#0a0806', METAL, 6, 5)]) }, paint: (x, y, z, c) => { const k = smooth(.2, .6, Math.sin(z * 34 + Math.sin(x * 40) * .5)) * smooth(.09, .14, y + (z > .3 ? .08 : 0)); c.multiplyScalar(1 - .5 * k); } }; }
};
function fowlOf(cock) {
  const a = cock ? '#8a3a16' : '#8a6a44', n = cock ? '#c9791c' : '#a98552', d = cock ? '#122420' : '#4e3a26', k = cock ? 1 : .88, red = '#b3201c', leg = '#b08a3a', P = p => p.map(v => v * k), S = l => l.map(p => typeof p[2] === 'number' ? [P(p[0]), P(p[1]), p[2] * k, p[3] * k, p[4]] : [P(p[0]), P(p[1]), p[2]]);
  return { cell: .0145, melt: .045, rough: .0016, prims: S([[[0, .25, 0], [.075, .08, .12], a], [[0, .27, .09], [.055, .06, .09], a], [[0, .235, -.07], [.065, .07, .07], cock ? '#1b1a1c' : n], [[0, .28, -.09], [0, .4, -.125], .05, .026, n], [[0, .415, -.135], [.026, .028, .034], n], ...both(s => [[[s * .07, .265, .03], [.022, .055, .105], cock ? '#5a2410' : '#6e5234'], [[s * .035, .2, .01], [s * .04, .13, 0], .034, .014, a]]), [[0, .3, .14], [0, .36, .2], .035, .025, d]]),
    bones: [['body', '', P([0, .25, -.05]), P([0, .27, .1]), .08], ['neck', 'body', P([0, .28, -.09]), P([0, .39, -.12]), .036], ['head', 'neck', P([0, .4, -.125]), P([0, .41, -.17]), .03], ['tail', 'body', P([0, .3, .13]), P([0, .36, .2]), .03], ...[['L', -1], ['R', 1]].flatMap(([q, s]) => [['h' + q, 'body', P([s * .035, .2, .01]), P([s * .04, .13, 0]), .02], ['k' + q, 'h' + q, P([s * .04, .13, 0]), P([s * .042, .01, -.01]), .012]])],
    rigid: { head: [[G.cone(.012 * k, .04 * k, 7), '#c9a24a', P([0, .408, -.182]), [-1.6, 0, 0], undefined, true, STONE], ...[0, 1, 2, 3].slice(0, cock ? 4 : 2).map(i => blob(P([0, .447 + Math.sin(i + .6) * .008, -.158 + i * .014]), P([.005, cock ? .02 : .009, .009]), red, HIDE, 6, 6)), ...both(s => [blob(P([s * .024, .42, -.15]), P([.005, .0065, .0065]), '#120a06', METAL, 7, 6), blob(P([s * .012, .382, -.158]), P([.006, cock ? .02 : .009, .008]), red, HIDE, 6, 6)])], tail: Array.from({ length: cock ? 9 : 7 }, (_, i) => { const t = (i - (cock ? 4 : 3)) / 4, L = cock ? .3 - Math.abs(t) * .06 : .13; return chain(curve([[t * .03, .32, .16], [t * .06, .32 + L * .75, .2 + L * .25], [t * .08, .32 + L * (cock ? .85 : 1), .22 + L * .75], [t * .09, .32 + L * (cock ? .5 : 1.1), .24 + L * 1.1]].map(P), 9), .02 * k, .006 * k, cock && i % 3 === 0 ? '#1d4a3c' : d, HIDE, 5); }).flat(),
      ...Object.fromEntries([['L', -1], ['R', 1]].map(([q, s]) => ['k' + q, [bone(P([s * .04, .135, 0]), P([s * .042, .012, -.01]), .0075 * k, .006 * k, leg, STONE, 6), ...[-.5, 0, .5, 3.14].map(r => bone(P([s * .042, .01, -.01]), P([s * .042 + Math.sin(r) * .035, .005, -.01 - Math.cos(r) * (r > 3 ? .02 : .045)]), .005 * k, .003 * k, leg, STONE, 5))]])) } };
}
const crabG = (() => { let g; return () => g ||= (() => { const a = '#a83c20', b = '#c96a38', leg = (s, i) => { const z = -.03 + i * .035, q = (i - 1) * .35; return mk(chain([[0, 0, 0], [s * .07, .045, q * .06], [s * .125, -.02, q * .1], [s * .145, -.065, q * .11]], .011, .004, i % 2 ? a : b, SHELL, 5)); }, claw = s => mk([...chain([[0, 0, 0], [s * .055, .01, -.05], [s * .03, .02, -.11]], .014, .018, a, SHELL, 6), blob([s * .015, .025, -.14], [.022, .026, .04], b, SHELL, 9, 7), bone([s * .022, .038, -.165], [s * .004, .03, -.215], .013, .003, '#e8d2b0', SHELL, 6), bone([s * .008, .012, -.165], [s * -.004, .02, -.21], .009, .003, '#e8d2b0', SHELL, 6)]);
  return { torso: [mk([hide1([[[0, 0, 0], [.092, .036, .066], a], [[0, .012, -.01], [.075, .036, .05], b], [[0, -.018, 0], [.07, .02, .05], '#e0c49a']], .013, .03, .0022, SHELL), ...both(s => [bone([s * .028, .02, -.055], [s * .032, .062, -.066], .006, .005, a, SHELL, 5), blob([s * .032, .066, -.067], [.009, .01, .009], '#0c0806', METAL, 7, 6)])]), [0, .07, 0]], cL: [claw(-1), [-.07, .07, -.045]], cR: [claw(1), [.07, .07, -.045]], ...Object.fromEntries([-1, 1].flatMap(s => [0, 1, 2, 3].map(i => ['l' + (s > 0 ? 'R' : 'L') + i, [leg(s, i), [s * .075, .07, -.03 + i * .028]]]))) }; })(); })();
// How each kind lives. near: how close you can come; lo, hi: the ground it keeps to; get: what you win.
const KIN = {
  sheep: { name: 'sheep', n: 14, herd: 4, rig: 'sheep', r: .4, hp: 40, walk: .75, run: 3.4, near: 0, lo: 1.6, hi: 13, seen: 72, cry: ['baa', 1], stride: .62, graze: -1.25 }, boar: { name: 'boar', n: 12, herd: 2, rig: 'boar', r: .4, hp: 40, walk: .9, run: 5.6, near: 5.5, lo: 1.8, hi: 14, seen: 72, cry: ['oink', 1], alarm: 'squeal', stride: .6, graze: -.5, get: { meat: 2, hide: 1 } },
  deer: { name: 'deer', n: 12, herd: 4, rig: 'doe', r: .42, hp: 36, walk: .95, run: 7.6, near: 13, lo: 3, hi: 20, seen: 78, cry: ['deer', 1], alarm: 'deer', stride: .95, graze: -1.75, get: { meat: 3, hide: 2 }, leap: 1 }, goat: { name: 'goat', n: 9, herd: 3, rig: 'goat', r: .36, hp: 34, walk: .8, run: 5.2, near: 7, lo: 11, hi: 60, steep: 1.5, seen: 78, cry: ['baa', 1.45], alarm: 'baa', stride: .68, graze: -1.35, get: { meat: 2, hide: 1 } },
  rabbit: { name: 'rabbit', n: 14, herd: 3, rig: 'rabbit', r: .2, hp: 8, walk: 1.1, run: 6.4, near: 7, lo: 2.2, hi: 18, seen: 42, stride: .34, graze: -.35, get: { meat: 1 }, hop: 1 }, fowl: { name: 'jungle fowl', n: 12, herd: 4, rig: 'fowl', r: .22, hp: 8, walk: .55, run: 4.4, near: 4.5, lo: 2.2, hi: 15, seen: 45, cry: ['cluck', 1], alarm: 'cackle', stride: .24, get: { meat: 1 } },
  lizard: { name: 'monitor lizard', n: 6, herd: 1, rig: 'lizard', r: .3, hp: 24, walk: .45, run: 4, near: 4, lo: .9, hi: 9, seen: 50, alarm: 'hissy', stride: .42, get: { meat: 1, hide: 1 } }, crab: { name: 'crab', n: 22, herd: 5, r: .15, hp: 5, walk: .35, run: 2.3, near: 3.2, lo: .12, hi: 1.5, seen: 28, stride: .2, get: { meat: 1 } },
  snake: { name: 'snake', n: 9, herd: 1, r: .25, hp: 14, walk: .45, run: 2.7, near: 0, lo: 2, hi: 17, seen: 38, alarm: 'hissy', stride: .25, get: { meat: 1, hide: 1 } }
};
const SNAKE = 2.1, snakeGeo = () => seaGeo.snake ||= (() => { const rad = z => z < .16 ? .022 + .02 * Math.sin(Math.min(1, z / .12) * 2.2) : lerp(.03, .046, smooth(.16, .7, z)) * Math.pow(clamp((SNAKE - z) / 1.1, 0, 1), .7) + .002;
  return mk([sheet(110, 14, (u, v) => { const z = SNAKE * u ** 1.1, a = v * TAU, q = rad(z) * smooth(-.004, .03, z), flat = z < .15 ? .72 : .9; return [Math.cos(a) * q * (z < .15 ? 1.12 : 1), Math.sin(a) * q * flat, z]; }, (u, v, p) => { const q = rad(p[2]), top = p[1] / q, side = p[0] / q, d = Math.abs(((p[2] * 6.2) % 1) - .5) * 2, k = Math.abs(side) * .9 + d; if (top < -.35) return mixC('#cdbf94', '#a89a70', Math.abs(Math.sin(p[2] * 190)) * .5); if (p[2] < .16) return Math.abs(Math.abs(side) - .75) < .16 && top > -.1 ? '#2a2015' : '#8a7446'; return k < .62 ? '#5a4022' : k < .8 ? '#1e1710' : mixC('#9c854e', '#7c6a3c', Math.abs(Math.sin(p[2] * 95) * Math.sin(v * 40))); }, SHELL),
    ...both(q => [blob([q * .034, .017, .055], [.006, .008, .009], '#c8902a', METAL, 8, 6), blob([q * .038, .017, .054], [.003, .0075, .0025], '#080604', METAL, 6, 5), bone([q * .001, -.004, -.045], [q * .012, -.002, -.075], .002, .001, '#8a1f22', HIDE, 4)]), bone([0, -.006, .01], [0, -.004, -.046], .0025, .002, '#8a1f22', HIDE, 4)]); })();
const snakeRig = () => { const q = seaSkin(snakeGeo(), SNAKE); q.g.children[0].receiveShadow = true; return q; };
// It would rather be left alone: it rears and hisses first, and bites only if you stay close.
function snakeMind(b, d, dt, want) {
  b.cool = (b.cool || 0) - dt; b.jab = Math.max(0, (b.jab || 0) - dt * 4); if (b.scare > 0 || P.x > 500 || P.car || shackAt(P.x, P.z) || inHall) { b.up = 0; return want; } if (d > 4.2) { b.up = 0; b.near = 0; return want; }
  if (!b.up) { b.up = 1; play('hissy', b, 1.5); if (!S.snaked) { S.snaked = 1; say('A snake! Back away and it will leave you alone'); } } else if (Math.random() < dt * .35) play('hissy', b, 1.2);
  b.mood = 'alert'; b.face = turn(b.face, Math.atan2(b.x - P.x, b.z - P.z), 1 - Math.exp(-dt * 5)); b.near = d < 1.9 ? (b.near || 0) + dt : 0;
  if (b.near > .75 && b.cool < 0) { b.cool = 3; b.jab = 1; b.near = 0; hurtPlayer(7, { x: b.x, z: b.z, name: 'snake' }); S.venom = 8; say('Bitten! A bandage stops the venom'); play('hissy', b, 1.8, 1.2); spook(b, P.x, P.z); } return 0;
}
function poseSnake(b, dt) {                      // the body follows the very path the head has taken
  const R = b.rig, T = b.trail ||= Array.from({ length: 60 }, (_, i) => [b.x + Math.sin(b.face) * i * .05 + Math.cos(b.face) * Math.sin(i * .42) * .1, b.z + Math.cos(b.face) * i * .05 - Math.sin(b.face) * Math.sin(i * .42) * .1]); b.way = (b.way || 0) + b.v * dt; b.lift = lerp(b.lift || 0, b.up ? 1 : 0, 1 - Math.exp(-dt * 5));
  const w = Math.sin(b.way * 8.4) * .1, hx = b.x + Math.cos(b.face) * w, hz = b.z - Math.sin(b.face) * w; let g = Math.hypot(hx - T[0][0], hz - T[0][1]); if (g > 3) { b.trail = null; return poseSnake(b, 0); } while (g > .05) { const k = .05 / g; T.unshift([lerp(T[0][0], hx, k), lerp(T[0][1], hz, k)]); T.pop(); g = Math.hypot(hx - T[0][0], hz - T[0][1]); }
  const jab = Math.sin(b.jab * 3.14) * .55, ax = -Math.sin(b.face), az = -Math.cos(b.face); let first = null; for (let i = 0; i < SPN; i++) { const f = i * R.seg / .05, n = Math.min(58, f | 0), t = f - n; let x = lerp(T[n][0], T[n + 1][0], t), z = lerp(T[n][1], T[n + 1][1], t); const up = b.lift * [.3, .3, .22, .08, .01][i] || 0, y = heightAt(x, z) + .034 + up, k = Math.max(0, 1 - i / 4); if (up && i < 3) { x += ax * b.lift * [.0, -.1, -.12][i]; z += az * b.lift * [.0, -.1, -.12][i]; } x += ax * jab * k; z += az * jab * k; first ||= [x, y, z]; R.u.uS.value[i].set(x - first[0], y - first[1], z - first[2]); }
  R.g.position.set(...first); R.g.rotation.set(0, 0, 0); R.g.scale.setScalar(1);
}
const fits = (K, x, z) => { const h = heightAt(x, z); return h > K.lo && h < K.hi && slopeAt(x, z) < (K.steep || .75) && !ponds.some(q => Math.hypot(q.x - x, q.z - z) < 7.6); };
function addAnimal(kind, home, close) {
  const K = KIN[kind]; for (let i = 0; i < 90; i++) { const R = home ? 7 : 0, x = home ? home.x + rand(-R, R) : close ? spawn.x + rand(-52, 52) : rand(-175, 175), z = home ? home.z + rand(-R, R) : close ? spawn.z + rand(-52, 52) : rand(-175, 175); if (!fits(K, x, z) || Math.hypot(x - P.x, z - P.z) < (kind === 'crab' ? 6 : 18)) continue;
    const males = home && boars.some(b => b.home === home && b.male), male = (kind === 'deer' || kind === 'fowl') && !males, rig = kind === 'crab' ? rigFrom(crabG()) : kind === 'snake' ? snakeRig() : beastRig(kind === 'deer' && male ? 'stag' : kind === 'fowl' && male ? 'cock' : K.rig), b = { boar: 1, kind, male, sheep: kind === 'sheep' ? 1 : 0, x, z, y: heightAt(x, z), hp: K.hp, max: K.hp, r: K.r, face: rand(6.28), rig, step: rand(6), v: 0, wait: rand(6), scare: 0, gx: x, gz: z, home: home || { x, z }, size: rand(.92, 1.07), low: 0, mood: 'look', t: rand(9), seen: rand(1) }; if (kind === 'crab') rig.g.rotation.order = 'YXZ'; scene.add(rig.g); boars.push(b); return b; } return null;
}
function addAnimals() { for (const k in KIN) { if (here().skip?.includes(k)) continue; let left = KIN[k].n, i = 0; while (left > 0 && i++ < 30) { const a = addAnimal(k, null, i === 1 && KIN[k].lo < 4); if (!a) continue; left--; for (let j = 1; j < KIN[k].herd && left > 0; j++) if (addAnimal(k, a.home)) left--; } } }
function moreAnimals() { for (const k in KIN) { if (here().skip?.includes(k)) continue; const have = boars.filter(b => b.kind === k), n = KIN[k].n - have.length; for (let i = 0; i < n; i++) addAnimal(k, have.length && Math.random() < .7 ? pick(have).home : null); } }
function stepBoar(b, dt) {
  const K = KIN[b.kind], dx = b.x - P.x, dz = b.z - P.z, d = Math.hypot(dx, dz), R = b.rig; R.g.visible = d < K.seen; if (d > K.seen + 15) return; b.t += dt;
  if (b.scare <= 0) { let fx = 0, fz = 0; if (K.near && d < K.near * (P.sprint ? 1.5 : P.moving < .5 ? .6 : 1) && P.x < 500) { fx = P.x; fz = P.z; } else if ((b.seen -= dt) < 0) { b.seen = .6; const m = monsters.find(m => !m.sea && Math.hypot(m.x - b.x, m.z - b.z) < 8); if (m) { fx = m.x; fz = m.z; } } if (fx || fz) spook(b, fx, fz); }
  let want = 0, dir = b.dir ?? b.face; b.scare -= dt;
  if (b.scare > 0) { want = K.run * (b.scare > .8 ? 1 : .6); const a = Math.atan2(-(b.x - b.fx), -(b.z - b.fz)); if (b.turnT > 0) b.turnT -= dt; else dir = a + Math.sin(b.t * 1.9 + b.size * 40) * .55; }
  else if (b.mood === 'go') { const gx = b.gx - b.x, gz = b.gz - b.z, g = Math.hypot(gx, gz); want = K.walk; dir = Math.atan2(-gx, -gz); if (K.hop) want = Math.sin(b.t * 2.2) > 0 ? K.walk : 0; if (g < .5 || (b.wait -= dt) < 0) { b.mood = Math.random() < .65 ? 'graze' : 'look'; b.wait = rand(4, 11); } }
  else if ((b.wait -= dt) < 0) { if (Math.random() < .4) { b.mood = b.mood === 'graze' ? 'look' : 'graze'; b.wait = rand(2.5, 7); } else { b.mood = 'go'; b.wait = 9; const a = rand(6.28), q = rand(2, K.herd > 1 ? 8 : 14); b.gx = b.home.x + Math.cos(a) * q; b.gz = b.home.z + Math.sin(a) * q; if (Math.random() < .06) { b.home.x += rand(-9, 9); b.home.z += rand(-9, 9); if (!fits(K, b.home.x, b.home.z)) { b.home.x = b.x; b.home.z = b.z; } } } }
  if (b.scare <= 0 && K.near && d < K.near * 1.9 && b.mood !== 'go') b.mood = 'alert'; else if (b.mood === 'alert') b.mood = 'look';
  if (b.kind === 'snake') { want = snakeMind(b, d, dt, want); if (b.up) dir = b.face; }
  b.dir = dir; b.v = lerp(b.v, want, 1 - Math.exp(-dt * (want > b.v ? 5 : 3.5))); const side = b.kind === 'crab' ? 1.57 * (b.side ||= pick([-1, 1])) : 0, was = b.face; if (want > .05) b.face = turn(b.face, dir + side, 1 - Math.exp(-dt * (b.scare > 0 ? 7 : 2.6))); b.lean = lerp(b.lean || 0, clamp(Math.atan2(Math.sin(b.face - was), Math.cos(b.face - was)) / Math.max(dt, .001) * b.v * .03, -.3, .3), 1 - Math.exp(-dt * 6));
  const f = b.face - side, ox = b.x, oz = b.z; b.x -= Math.sin(f) * b.v * dt; b.z -= Math.cos(f) * b.v * dt; collide(b, b.r); const h = heightAt(b.x, b.z), st = Math.hypot(b.x - ox, b.z - oz);
  if (h < K.lo * .5 || h > K.hi + 4 || h - heightAt(ox, oz) > st * (K.steep || 1.1) + .01 || ponds.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 7.2)) { b.x = ox; b.z = oz; b.dir = b.face - side + rand(1.2, 2.4) * (b.spin ||= pick([-1, 1])); b.turnT = .7; b.v *= .6; if (b.scare <= 0) { b.mood = 'look'; b.wait = 1; } }
  if (b.sheep && !!b.shorn !== !!b.bare) { b.bare = b.shorn; scene.remove(R.g); R.skel.dispose(); b.rig = beastRig(b.shorn ? 'shorn' : 'sheep'); scene.add(b.rig.g); return; }
  b.y = heightAt(b.x, b.z); if (!R.g.visible) return; b.step += b.v * dt * Math.PI / (K.stride * (b.v > K.walk * 2.4 ? 1.9 : 1));
  if (d < 45 && K.cry && Math.random() < dt * (b.scare > 0 ? .5 : .035)) play(b.scare > 0 && K.alarm || K.cry[0], b, .8, K.cry[1] * (b.scare > 0 ? 1.1 : 1)); if (b.v > K.run * .6 && d < 18 && !K.hop && b.kind !== 'crab' && b.kind !== 'snake') { const n = Math.floor(b.step / Math.PI); if (n !== b.foot) { b.foot = n; play(b.kind === 'fowl' || b.kind === 'lizard' ? 'leaves' : 'grass', b, .8, .85); } }
  const e = K.stride * .5, pit = Math.atan2(heightAt(b.x - Math.sin(b.face) * e, b.z - Math.cos(b.face) * e) - heightAt(b.x + Math.sin(b.face) * e, b.z + Math.cos(b.face) * e), e * 2); b.pitch = lerp(b.pitch || 0, pit, 1 - Math.exp(-dt * 8)); R.g.position.set(b.x, b.y, b.z); R.g.rotation.set(b.pitch, b.face, b.lean); R.g.scale.setScalar(b.size * (b.male && b.kind === 'deer' ? 1.08 : 1)); if (R.mesh) { const v = Math.hypot(b.x - camera.position.x, b.z - camera.position.z); R.mesh.geometry = v > (R.mesh.geometry === R.lo ? 13 : 15) * (K.stride > .5 ? 1 : .5) ? R.lo : R.hi; R.mesh.castShadow = v < 34; } poseAnimal(b, K, dt, d);
}
function spook(b, x, z) { const K = KIN[b.kind]; for (const o of boars) if (o.kind === b.kind && (o === b || o.home === b.home && Math.hypot(o.x - b.x, o.z - b.z) < 16)) { if (o.scare <= 0 && o === b && K.alarm) play(K.alarm, o, 1); o.scare = rand(2.8, 4.6); o.fx = x; o.fz = z; o.turnT = 0; } }
function poseAnimal(b, K, dt, d) {
  if (b.kind === 'snake') return poseSnake(b, dt);
  const R = b.rig, run = smooth(K.walk * 1.4, K.run * .7, b.v), go = clamp(b.v / K.walk, 0, 1), p = b.step, ease = 1 - Math.exp(-dt * 4), t = b.t; b.low = lerp(b.low, b.mood === 'graze' && b.v < .15 && b.scare <= 0 ? 1 : 0, 1 - Math.exp(-dt * 2.6)); const nib = b.low * Math.sin(t * 7) * .05;
  if (b.kind === 'crab') { for (const s of ['L', 'R']) for (let i = 0; i < 4; i++) { const a = p * 2.4 + i * 1.57 + (s === 'L' ? 0 : 3.14); R['l' + s + i].rotation.set(0, Math.sin(a) * .12 * go, (s === 'L' ? -1 : 1) * Math.max(0, Math.cos(a)) * .45 * go); } const up = b.scare > 0 || b.mood === 'alert' ? .75 : .1 + Math.max(0, Math.sin(t * 1.3)) * .25; R.cL.rotation.x = lerp(R.cL.rotation.x, up, ease); R.cR.rotation.x = lerp(R.cR.rotation.x, up * .8, ease); R.torso.position.y = .07 + Math.abs(Math.sin(p * 2.4)) * .006; return; }
  if (b.kind === 'lizard') { const w = Math.sin(p) * (.12 + .13 * go) * go; R.body.rotation.y = w; R.neck.rotation.y = -w * 1.5 + Math.sin(t * .6) * .3 * (1 - go); R.neck.rotation.x = (b.mood === 'alert' ? .45 : .1) * (1 - run); R.t1.rotation.y = -Math.sin(p - .9) * .35 * go + Math.sin(t * .5) * .1; R.t2.rotation.y = -Math.sin(p - 1.8) * .45 * go + Math.sin(t * .5 - 1) * .15; R.t3.rotation.y = -Math.sin(p - 2.7) * .5 * go; for (const [k, a] of [['fL', 0], ['hR', .3], ['fR', 3.14], ['hL', 3.44]]) { const s = k[1] === 'L' ? -1 : 1, c = Math.max(0, Math.cos(p + a)) * go; R[k].rotation.set(0, s * Math.sin(p + a) * .6 * go, s * c * .4); } return; }
  if (b.kind === 'fowl') { const peck = b.low * (Math.sin(t * 5.5 + b.size * 30) > .2 ? 1 : .35), bob = Math.sin(p * 2) * .22 * go; R.neck.rotation.x = lerp(R.neck.rotation.x, -peck * 2 + bob - run * .7, 1 - Math.exp(-dt * 14)); R.head.rotation.x = peck * .5 - bob + run * .6; R.head.rotation.y = (1 - b.low) * (1 - go) * Math.round(Math.sin(t * 1.7) * 2) * .35; R.body.rotation.x = -peck * .45; R.body.position.y = R.body.rest.y + Math.abs(Math.sin(p)) * .012 * go; R.body.rotation.z = Math.sin(p) * .07 * go; for (const [s, a] of [['L', 0], ['R', 3.14]]) { const c = Math.max(0, Math.cos(p + a)) * go; R['h' + s].rotation.x = Math.sin(p + a) * .65 * go + c * .3 + peck * .45; R['k' + s].rotation.x = -c * 1.1; } R.tail.rotation.x = Math.sin(t * 2) * .06; if (run > .5 && Math.random() < dt * 4) puff(b.x, b.y + .3, b.z, b.male ? '#c9791c' : '#a98552', 1, { up: .8, g: 1.5, s: .035, life: .9 }); return; }
  // hoofed animals and rabbits: a four-beat walk that opens into a bounding gallop
  const A = K.hop ? .8 : lerp(.36, .62, run), gal = K.hop ? 1 : run, ph = { fL: lerp(0, .15, gal), hR: lerp(.8, 3.45, gal), fR: lerp(3.14, -.35, gal), hL: lerp(3.94, 3.0, gal) }, hop = K.hop ? Math.max(0, Math.sin(p)) * .16 * go * (.6 + b.v * .12) : gal * Math.max(0, Math.sin(p + .6)) * .16 * (K.leap ? 1.9 : 1);
  for (const s of ['L', 'R']) { let a = p + ph['f' + s], c = Math.max(0, Math.cos(a)) * go, w = Math.sin(a) * A * go; R['f' + s].rotation.x = w * .8 + c * .3; R['g' + s].rotation.x = c * .35; R['p' + s].rotation.x = -c * (1.1 + gal * .4) - Math.max(0, -w) * .2; a = p + ph['h' + s]; c = Math.max(0, Math.cos(a)) * go; w = Math.sin(a) * A * go; R['h' + s].rotation.x = w * .85 + c * .35; R['k' + s].rotation.x = -c * .7 - Math.max(0, -w) * .15; R['q' + s].rotation.x = c * .75 + Math.max(0, -w) * .25;
    const flick = Math.max(0, Math.sin(t * (s === 'L' ? 1.9 : 2.3) + b.size * 50) - .93) * 9, S = s === 'L' ? -1 : 1; R['ear' + s].rotation.set((b.mood === 'alert' ? -.1 : .15) + run * .5, S * -flick * .7, S * flick * .5); }
  R.body.rotation.x = gal * Math.sin(p + 1.9) * .13 * go; R.body.rotation.z = Math.sin(p) * .025 * go * (1 - gal); R.body.position.y = R.body.rest.y + hop + Math.abs(Math.sin(p)) * .012 * go;
  const chew = b.low > .5 ? 0 : Math.sin(t * 6) * .015 * (1 - go), look = (1 - go) * (1 - b.low); let yaw = Math.sin(t * .43 + b.size * 60) * .5 * look; if (b.mood === 'alert') { const a = Math.atan2(b.x - P.x, b.z - P.z) - b.face; yaw = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1); } b.yaw = lerp(b.yaw || 0, yaw, ease);
  R.neck.rotation.set(b.low * K.graze + nib + (b.mood === 'alert' ? .12 : 0) - run * .28 + Math.sin(p * 2) * .035 * go - R.body.rotation.x * .6, b.yaw * .55, 0); R.head.rotation.set(-b.low * K.graze * .3 + chew + run * .16, b.yaw * .5, 0); R.tail.rotation.set(run * (K.leap ? 1.7 : .7), 0, Math.sin(t * 5) * .25 * Math.max(0, Math.sin(t * .7)));
}
/* birds: two-part wings that beat, glide and bank */
const plume = (s, x0, x1, c0, c1, z0, col, tip, n = 5) => { const at = (u, v) => { const x = lerp(x0, x1, u), c = lerp(c0, c1, u ** 1.6), fing = v > .55 ? (v - .55) * c * .28 * Math.abs(Math.sin(u * n * Math.PI)) : 0; return [s * (x - x0), .035 * (1 - v) * (1 - u * .5) + .012 * Math.sin(u * 3), z0 + lerp(0, .06, u * u) + v * c - fing]; }; return sheet(n * 4, 6, at, (u, v) => u * (x1 / (x1 + .01)) > .72 && v > .15 && tip ? mixC(col, tip, smooth(.7, .82, u)) : mixC(col, dim(col, .72), v * .8 * Math.abs(Math.sin(u * n * Math.PI)))); };
function birdKind({ L, W, c, belly, head, wing, tip, tailC, beak, bl, tail, leg, chord, eye = '#0c0a08', hook }) {
  const h = L * .16, wr = s => ({ a: mk([plume(s, 0, W * .46, chord, chord * .92, -chord * .42, wing, null)]), b: mk([plume(s, 0, W * .54, chord * .92, chord * .16, -chord * .42, wing, tip, 6)]) }), l = wr(-1), r = wr(1);
  return { torso: [mk([hide1([[[0, 0, 0], [h, h * .95, L * .36], c], [[0, -h * .35, -.02 * L], [h * .85, h * .75, L * .3], belly], [[0, h * .3, -L * .28], [0, h * .75, -L * .44], h * .72, h * .56, head], [[0, h * .85, -L * .47], [h * .56, h * .56, h * .68], head], [[0, 0, L * .22], [0, .01, L * .42], h * .62, h * .25, c]], L * .034, L * .08, 0, HIDE), bone([0, h * .8, -L * .47 - h * .55], [0, h * (hook ? .5 : .66), -L * .47 - h * .55 - bl], h * .3, h * .07, beak, STONE, 8), ...(hook ? [bone([0, h * .62, -L * .47 - h * .5 - bl * .85], [0, h * .1, -L * .47 - h * .5 - bl * .9], h * .2, h * .02, beak, STONE, 7)] : []), ...both(s => [blob([s * h * .5, h * 1, -L * .52], [h * .09, h * .13, h * .13], eye, METAL, 7, 6)]), ...Array.from({ length: 7 }, (_, i) => { const a = (i - 3) * (tail > L * .6 ? .05 : .15); return sheet(3, 3, (u, v) => [Math.sin(a) * v * tail + (u - .5) * h * .5 * (1 - v * .4), .012 - Math.abs(i - 3) * .003, L * .36 + Math.cos(a) * v * tail * (1 - Math.abs(i - 3) * (tail > L * .6 ? .13 : .03))], (u, v) => mixC(tailC[0], tailC[1], v)); })]), [0, 0, 0], vc2],
    wL: [l.a, [-h * .7, h * .35, -L * .08], vc2], wR: [r.a, [h * .7, h * .35, -L * .08], vc2], oL: [l.b, [-W * .46, 0, .055], vc2, 'wL'], oR: [r.b, [W * .46, 0, .055], vc2, 'wR'],
    fold: [mk(both(s => [blob([s * h * .86, h * .12, L * .1], [h * .24, h * .72, L * .36], wing, HIDE, 10, 8), bone([s * h * .6, h * .3, L * .3], [s * h * .15, h * .25, L * .62], h * .3, h * .04, tip || wing, HIDE, 6)])), [0, 0, 0]], legs: [mk(both(s => [bone([s * h * .4, -h * .7, L * .05], [s * h * .42, -h * 2.1, L * .03], h * .1, h * .08, leg, STONE, 5), ...[-.5, 0, .5].map(q => bone([s * h * .42, -h * 2.1, L * .03], [s * h * .42 + Math.sin(q) * h * .6, -h * 2.15, L * .03 - Math.cos(q) * h * .7], h * .08, h * .05, leg, STONE, 4))])), [0, 0, 0]] };
}
const BIRDS = {
  gull: () => birdKind({ L: .46, W: .62, chord: .17, c: '#e4e4de', belly: '#f1f0ea', head: '#f1f0ea', wing: '#8d969c', tip: '#1d1f22', tailC: ['#f0efe9', '#e8e7e1'], beak: '#d9a02c', bl: .06, tail: .13, leg: '#c99a4a' }), macaw: () => birdKind({ L: .44, W: .5, chord: .19, c: '#b8231a', belly: '#c02a1c', head: '#bd2418', wing: '#c9961e', tip: '#1d4a9a', tailC: ['#b8231a', '#1d4a9a'], beak: '#d8cfb8', bl: .045, tail: .52, leg: '#3a3632', hook: 1 }),
  eagle: () => birdKind({ L: .8, W: 1.05, chord: .36, c: '#3d2c20', belly: '#4a3626', head: '#d9d4c8', wing: '#38281d', tip: '#1c1511', tailC: ['#d9d4c8', '#cfc9bc'], beak: '#d9a02c', bl: .09, tail: .3, leg: '#c99a3a', hook: 1 })
};
const birdGeo = {}; let flock = [];
function addBird(k, x, z) { const r = rigFrom(birdGeo[k] ||= BIRDS[k]()); r.g.rotation.order = 'YXZ'; r.wL.rotation.order = r.wR.rotation.order = 'ZYX'; for (const n of ['wL', 'wR', 'oL', 'oR']) r[n].children[0].castShadow = true; const b = { k, x, y: heightAt(x, z) + rand(9, 16), z, rig: r, face: rand(6.28), roll: 0, t: rand(99), v: 6, mode: 'fly', hx: x, hz: z, r: rand(7, 16), dir: pick([-1, 1]), wait: rand(8, 30), flap: 0, beat: 0 }; scene.add(r.g); flock.push(b); return b; }
function addBirds() {
  for (const b of flock) scene.remove(b.rig.g); flock = []; for (let i = 0; i < 9; i++) { const a = i < 4 ? spawn.a + rand(-.25, .25) : rand(6.28), d = rand(150, 182); addBird('gull', Math.cos(a) * d, Math.sin(a) * d); }
  for (let g = 0; g < 2; g++) { const a = spawn.a + (g ? rand(1, 5) : rand(-.4, .4)), d = rand(80, 125), lead = addBird('macaw', Math.cos(a) * d, Math.sin(a) * d); for (let i = 1; i < 4; i++) { const m = addBird('macaw', lead.x, lead.z); m.lead = lead; m.ox = (i % 2 ? 1 : -1) * (1 + i * .5); m.oz = 1.2 + i * .9; } } for (const q of peaks.slice(0, 2)) { const e = addBird('eagle', q.x, q.z); e.r = rand(20, 30); }
}
function stepBirds(dt) {
  const out2 = P.x < 500, nightNow = isNight(); for (const b of flock) {
    const R = b.rig, d = Math.hypot(b.x - P.x, b.z - P.z); R.g.visible = out2 && d < (b.k === 'eagle' ? 190 : 120) && !(nightNow && b.k !== 'gull' && b.mode === 'fly' && b.y > 60); if (!out2 || d > 200) continue; b.t += dt; b.wait -= dt; const E2 = b.k === 'eagle', G2 = b.k === 'gull';
    if (b.mode === 'stand') { b.v = 0; if (Math.random() < dt * .4) b.look = rand(-1, 1); b.face += (b.look || 0) * dt * .5; if (d < 6 + (P.sprint ? 3 : 0) && b.wait < 28 || b.wait < 0) { b.mode = 'fly'; b.wait = rand(18, 40); b.vy = 3.4; b.v = 3; b.burst = 1.8; play('wings', b, 1); if (Math.random() < .6) play('gull', b, 1.2, 1, .2); } R.g.position.set(b.x, b.y + Math.abs(Math.sin(b.t * 1.3)) * .004, b.z); R.g.rotation.set(0, b.face, 0); R.fold.visible = R.legs.visible = true; R.wL.visible = R.wR.visible = false; continue; }
    let tx, tz, ty, sp = E2 ? 7 : G2 ? 6.2 : 8.4; if (b.lead) { const f = b.lead.face, c = Math.cos(f), s = Math.sin(f); tx = b.lead.x + c * b.ox + s * b.oz - s * 7; tz = b.lead.z - s * b.ox + c * b.oz - c * 7; ty = b.lead.y + Math.sin(b.t) * .5; sp = clamp(Math.hypot(b.lead.x + c * b.ox + s * b.oz - b.x, b.lead.z - s * b.ox + c * b.oz - b.z) * .5 + 7.8, 7.4, 12); }
    else if (b.mode === 'down') { tx = b.lx; tz = b.lz; ty = heightAt(tx, tz) + .17; const g = Math.hypot(tx - b.x, tz - b.z); sp = clamp(g * .7, 1.2, 6); ty += Math.min(g * .35, 9); if (g < .5 && b.y < ty + .5) { b.mode = 'stand'; b.y = heightAt(b.x, b.z) + .165; b.wait = rand(10, 30); continue; } if (d < 7 || b.wait < -14) { b.mode = 'fly'; b.wait = rand(15, 30); } }
    else { if (!G2 && !E2 && b.wait < 0) { b.wait = rand(16, 34); const a = rand(6.28), q = rand(55, 135); b.hx = Math.cos(a) * q; b.hz = Math.sin(a) * q; } const a = Math.atan2(b.z - b.hz, b.x - b.hx) + b.dir * .55; tx = b.hx + Math.cos(a) * b.r; tz = b.hz + Math.sin(a) * b.r; ty = Math.max(0, heightAt(b.x, b.z), heightAt(tx, tz)) + (E2 ? 17 : G2 ? 8 + Math.sin(b.t * .2) * 4 : 11 + Math.sin(b.t * .3) * 2);
      if (G2 && b.wait < 0) { b.wait = rand(8, 16); for (let i = 0; i < 12; i++) { const q = rand(6.28), e = rand(3, 26), x = b.x + Math.cos(q) * e, z = b.z + Math.sin(q) * e, h = heightAt(x, z); if (h > .25 && h < 1.7 && Math.hypot(x - P.x, z - P.z) > 11) { b.mode = 'down'; b.lx = x; b.lz = z; b.wait = 0; break; } } } }
    const want = Math.atan2(-(tx - b.x), -(tz - b.z)), da = Math.atan2(Math.sin(want - b.face), Math.cos(want - b.face)), tr = clamp(da * 1.8, -1.5, 1.5); b.tr = lerp(b.tr || 0, tr, 1 - Math.exp(-dt * 3)); b.face += b.tr * dt; b.v = lerp(b.v, sp, 1 - Math.exp(-dt * 1.6)); b.x -= Math.sin(b.face) * b.v * dt; b.z -= Math.cos(b.face) * b.v * dt; b.burst = Math.max(0, (b.burst || 0) - dt); b.vy = lerp(b.vy || 0, clamp((ty - b.y) * .8, -3, 3.2), 1 - Math.exp(-dt * 2)); b.y = Math.max(heightAt(b.x, b.z) + .3, b.y + b.vy * dt);
    if (!R.g.visible) continue; const need = b.burst > 0 || b.vy > .7 || b.mode === 'down' && b.v < 3.4 ? 1 : E2 ? Math.max(0, Math.sin(b.t * .35) - .86) * 5 : G2 ? smooth(.1, .5, Math.sin(b.t * .55)) * .8 : .95; b.flap = lerp(b.flap, clamp(need, 0, 1), 1 - Math.exp(-dt * 4)); b.beat += dt * (E2 ? 7 : G2 ? 12 : 16) * (.55 + .45 * b.flap); const w = Math.sin(b.beat), up = (.1 + .62 * w) * b.flap + (1 - b.flap) * (E2 ? .1 : .16), o = (Math.sin(b.beat - 1.1) * .6 - .12) * b.flap - (1 - b.flap) * (G2 ? .28 : .02), sw = (1 - b.flap) * (G2 ? .16 : .04) + Math.max(0, w) * .1 * b.flap;
    R.fold.visible = R.legs.visible = false; R.wL.visible = R.wR.visible = true; R.wR.rotation.set(0, -sw, up); R.wL.rotation.set(0, sw, -up); R.oR.rotation.set(0, -sw * 1.7, o); R.oL.rotation.set(0, sw * 1.7, -o); R.g.position.set(b.x, b.y - w * .035 * b.flap, b.z); R.g.rotation.set(clamp(b.vy * .11, -.4, .45) + (b.mode === 'down' && b.v < 3 ? .4 : 0), b.face, clamp(b.tr * .62, -.75, .75)); if (d < 55 && Math.random() < dt * (E2 ? .05 : .035)) play(E2 ? 'eagle' : G2 ? 'gull' : 'parrot', b, 2);
  }
}
/* swarms: butterflies by day, bats at dusk, fireflies at night. Every one is an instance; the wings beat in the shader. */
const flapT = { value: 0 };
function flapMat(freq, amp, curve, mode = 'flap', side = THREE.DoubleSide) { const m = surface({ side }), base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s); s.uniforms.uT = flapT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>\n', '#include <begin_vertex>\nfloat ph=0.;\n#ifdef USE_INSTANCING\nph=dot(instanceMatrix[3].xyz,vec3(.7,.3,.5))*.6+instanceMatrix[0].x*.4+float(gl_InstanceID)*1.7;\n#endif\n' + (mode === 'flap' ? `float ax=abs(position.x);transformed.y+=sin(uT*${freq.toFixed(2)}+float(gl_InstanceID)*1.7-ax*${curve.toFixed(2)})*ax*${amp.toFixed(3)};\n` : `float tz=smoothstep(-.05,.3,position.z+.05);transformed.x+=sin(uT*${freq.toFixed(2)}+float(gl_InstanceID)*2.3-position.z*${curve.toFixed(2)})*${amp.toFixed(3)}*(tz*position.z*4.+.12);\n`)); }; m.customProgramCacheKey = () => mode + freq + '|' + amp + '|' + curve; return m; }
const wingPair = (f, col, kind = HIDE) => both(s => [sheet(6, 5, (u, v) => { const [x, z] = f(u, v); return [s * x, 0, z]; }, col, kind)]);
let swarms = null;
function makeSwarms() {
  const bf = mk([bone([0, 0, -.03], [0, 0, .035], .005, .003, '#1c1714', FUR, 5), ...wingPair((u, v) => [u * (.052 + .012 * Math.sin(v * 3)), -.045 + v * .075 - u * .02 + (v > .5 ? u * .012 : 0)], (u, v) => u > .8 || Math.abs(v - .52) < .07 ? '#1b1512' : u > .5 && v < .4 ? '#fff6e0' : '#ffffff')]), bat = mk([hide1([[[0, 0, 0], [.032, .03, .055], '#3a2b22'], [[0, .012, -.06], [.024, .024, .026], '#4a372b'], ...both(s => [[[s * .014, .028, -.06], [s * .022, .056, -.055], .01, .004, '#2a1f19']])], .009, .02), ...wingPair((u, v) => [u * .24, -.05 + u * .035 * Math.sin(u * 3.1) + v * (.12 - u * .085) - (v > .8 ? .025 * Math.abs(Math.sin(u * 9.4)) : 0)], (u, v) => Math.abs(Math.sin(u * 9.4)) < .18 || v < .1 ? '#2a1e18' : '#4a3830')]);
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = false; for (let i = 0; i < n; i++) o.setMatrixAt(i, ZERO); scene.add(o); return o; }, col = new THREE.Color(); swarms = { bf: inst(bf, flapMat(17, 1.5, 0), 26), bat: inst(bat, flapMat(19, 1.1, 5), 14), glow: inst(new THREE.SphereGeometry(.034, 6, 5), new THREE.MeshBasicMaterial({ color: '#e8ff7a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 34), b: [], a: [], f: [] };
  for (let i = 0; i < 26; i++) { swarms.bf.setColorAt(i, col.set(pick(['#ffa22e', '#4aa8ff', '#fff2c4', '#ff6a3a', '#ffe14a', '#8ad0ff']))); swarms.b.push({ x: 1e6, z: 0, y: 0, t: rand(99), a: rand(6.28) }); } for (let i = 0; i < 14; i++) swarms.a.push({ x: 1e6, z: 0, y: 5, t: rand(99), a: rand(6.28) }); for (let i = 0; i < 34; i++) swarms.f.push({ x: 1e6, z: 0, t: rand(99) });
}
function stepSwarms(dt) {
  if (!swarms) makeSwarms(); flapT.value = perf; const S2 = swarms, out2 = P.x < 500, day = S.t > .27 && S.t < .7 && wx.r < .3, dusk = S.t > .7 && S.t < .93 || S.t > .17 && S.t < .25, dark = isNight() && wx.r < .3; S2.bf.visible = out2 && day; S2.bat.visible = out2 && dusk; S2.glow.visible = out2 && dark;
  const respot = (q, r, ok) => { const a = rand(6.28), d = rand(5, r), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (ok(heightAt(x, z), x, z)) { q.x = x; q.z = z; q.y = heightAt(x, z) + 1; return true; } q.x = 1e6; return false; };
  if (S2.bf.visible) { S2.b.forEach((q, i) => { q.t += dt; if (Math.hypot(q.x - P.x, q.z - P.z) > 30 && !respot(q, 24, h => h > 1.7 && h < 20)) return S2.bf.setMatrixAt(i, ZERO); q.a += (Math.sin(q.t * 1.7) * 2 + Math.sin(q.t * 4.1) * 1.6) * dt; const rest = Math.sin(q.t * .23 + i) > .72, v = rest ? 0 : 1.1; q.x -= Math.sin(q.a) * v * dt; q.z -= Math.cos(q.a) * v * dt; const y = heightAt(q.x, q.z) + (rest ? .42 : .9 + Math.sin(q.t * 2.3) * .35 + Math.sin(q.t * 6) * .12); q.y = lerp(q.y, y, 1 - Math.exp(-dt * 3)); S2.bf.setMatrixAt(i, M4.compose(V(q.x, q.y, q.z), Q.setFromEuler(E.set(.35, q.a, 0)), V(1, 1, 1))); }); S2.bf.instanceMatrix.needsUpdate = true; }
  if (S2.bat.visible) { S2.a.forEach((q, i) => { q.t += dt; if (Math.hypot(q.x - P.x, q.z - P.z) > 45) { if (!respot(q, 38, h => h > .5)) return S2.bat.setMatrixAt(i, ZERO); q.y += rand(3, 8); } q.a += (Math.sin(q.t * 1.3) * 2.2 + Math.sin(q.t * 3.7 + i) * 2) * dt; q.x -= Math.sin(q.a) * 6 * dt; q.z -= Math.cos(q.a) * 6 * dt; q.y = lerp(q.y, Math.max(0, heightAt(q.x, q.z)) + 5 + Math.sin(q.t * 1.9) * 2.2, 1 - Math.exp(-dt * 1.5)); S2.bat.setMatrixAt(i, M4.compose(V(q.x, q.y, q.z), Q.setFromEuler(E.set(Math.sin(q.t * 1.9) * .2, q.a, (Math.sin(q.t * 1.3) + Math.sin(q.t * 3.7 + i)) * .4)), V(1, 1, 1))); if (Math.random() < dt * .05) play('batty', q, 1.2); }); S2.bat.instanceMatrix.needsUpdate = true; }
  if (S2.glow.visible) { S2.f.forEach((q, i) => { q.t += dt; if (Math.hypot(q.x - P.x, q.z - P.z) > 26 && !respot(q, 22, h => h > 2 && h < 18)) return S2.glow.setMatrixAt(i, ZERO); q.x += Math.sin(q.t * .7 + i) * .3 * dt; q.z += Math.cos(q.t * .6 + i * 2) * .3 * dt; const k = Math.max(0, Math.sin(q.t * 1.5)) ** 3; S2.glow.setMatrixAt(i, M4.compose(V(q.x, heightAt(q.x, q.z) + .7 + Math.sin(q.t * .8 + i) * .4, q.z), Q.identity(), V(k * 1.5, k * 1.5, k * 1.5))); }); S2.glow.instanceMatrix.needsUpdate = true; }
}
/* the sea */
const FISH = [   // body length, height, colour of the back, belly, stripes
  { L: .3, h: .055, w: .035, c: '#4a6a7c', b: '#d5dcd8', s: null }, { L: .24, h: .12, w: .03, c: '#e8b820', b: '#f3e2a0', s: '#17181c' }, { L: .34, h: .085, w: .045, c: '#1f8a8a', b: '#e08a5a', s: '#3a5ab8' }
];
const fin3 = (a, b, t, bow, k, col, tc = .12) => { const q = (u, v) => { const L = p => p.map((x, i) => lerp(x, t[i] + (i === 2 ? (p === b ? tc * (b[2] - a[2]) : 0) : 0), v)), A = L(a), B = L(b); return A.map((x, i) => lerp(x, B[i], u) - (i === 2 ? bow * Math.sin(v * 3.14) * (1 - u) : 0)); }; return sheet(2, 3, q, col); };   // a flat little fin
const fishGeo = ({ L, h, w, c, b, s }) => mk([sheet(10, 8, (u, v) => { const a = v * TAU, p = Math.sin(Math.PI * Math.min(1, u ** .72 * 1.02)) ** .8 * (1 - u * .3) + .015; return [Math.cos(a) * w * p, Math.sin(a) * h * p, (u - .45) * L]; }, (u, v, p) => { const k = s && Math.sin(u * 17 + .6) > .35 ? s : mixC(b, c, smooth(-.4, .35, p[1] / h)); return u < .1 ? dim(k, .8) : k; }), fin3([0, h * .7, -L * .12], [0, h * .3, L * .3], [0, h * 1.6, L * .24], .02, .003, s || c, .3), fin3([0, -h * .7, L * .05], [0, -h * .3, L * .3], [0, -h * 1.4, L * .26], .02, .003, c, .3), fin3([0, h * .12, L * .48], [0, -h * .02, L * .5], [0, h * .95, L * .72], .02, .003, s || c, .5), fin3([0, h * .02, L * .48], [0, -h * .12, L * .5], [0, -h * .95, L * .72], .02, .003, s || c, .5), ...both(q => [fin3([q * w * .8, -h * .1, -L * .16], [q * w * .8, -h * .3, -L * .08], [q * (w + .05), -h * .5, L * .02], .01, .002, b, .3), blob([q * w * .62, h * .16, -L * .34], [.005, .011, .011], '#f2ecd8', METAL, 6, 4), blob([q * (w * .62 + .003), h * .16, -L * .342], [.004, .006, .006], '#0a0a0a', METAL, 5, 3)])]);
const seaGeo = {};
const turtleRig = () => rigFrom(seaGeo.turtle ||= (() => { const sh = '#4f4a2c', lt = '#a08e52', sk = '#59643f', pale = '#c9bd8a', scale = (x, z) => Math.abs(Math.sin(x * 21 + Math.floor(z * 5) * 1.6)) * Math.abs(Math.sin(z * 15.7)), flip = (s, L, w) => mk([sheet(12, 8, (u, v) => { const a = v * TAU, x = u * L, c = w * (1 - u * .72) * Math.sin(Math.PI * Math.min(1, u * .9 + .13)) ** .5; return [s * x, Math.sin(a) * .03 * (1 - u * .8), Math.cos(a) * c + u * u * L * .55]; }, (u, v, p) => scale(p[0] * 1.6, p[2] * 1.7) < .22 ? pale : sk, SHELL)]);
  return { torso: [mk([sheet(20, 28, (u, v) => { const a = v * TAU, r = Math.sin(u * Math.PI / 2), y = Math.cos(u * Math.PI / 2); return [Math.sin(a) * r * .4, y * .2 + (u > .9 ? -.01 : 0), Math.cos(a) * r * (.52 + .06 * Math.cos(a)) + .02]; }, (u, v, p) => { const k = Math.min(Math.abs(p[0]) < .13 ? Math.abs(((p[2] + 2) * 4.6) % 1 - .5) * 2 : Math.abs(((p[2] + 2.1) * 4.6) % 1 - .5) * 2, Math.abs(Math.abs(p[0]) - .13) * 26); return mixC(pale, mixC(sh, lt, Math.max(0, Math.sin(p[0] * 60) * Math.sin(p[2] * 45)) * .6), smooth(.02, .2, k) * smooth(1, .93, u)); }, SHELL), blob([0, -.01, .02], [.36, .07, .5], pale, SHELL, 18, 10)]), [0, 0, 0]], head: [mk([hide1([[[0, 0, .08], [0, .02, -.1], .075, .065, sk], [[0, .03, -.16], [.072, .068, .09], sk], [[0, .0, -.22], [.04, .035, .04], pale]], .018, .04, .001, SHELL), ...both(s => [blob([s * .062, .045, -.19], [.012, .017, .017], '#0c0a08', METAL, 8, 6)])]), [0, .03, -.52]], fl: [flip(-1, .62, .13), [-.3, 0, -.3]], fr: [flip(1, .62, .13), [.3, 0, -.3]], bl: [flip(-1, .28, .09), [-.24, -.01, .4]], br: [flip(1, .28, .09), [.24, -.01, .4]] }; })());
// Dolphins and the whale use the bending skin of the sea monsters, but beat up and down.
const smoothBody = (K, L) => z => { let i = 1; while (i < K.length - 1 && K[i][0] < z) i++; const a = K[i - 1], b = K[i], t = smooth(0, 1, clamp((z - a[0]) / (b[0] - a[0]), 0, 1)); return [1, 2, 3].map(k => lerp(a[k], b[k], t)); };
function whaleish({ K, L, back, side, belly, line, fins, more, nu = 50 }) { const p = smoothBody(K, L); return mk([sheet(nu, 24, (u, v) => { const z = L * u ** 1.15, a = v * TAU, [w, h, c] = p(z); return [Math.cos(a) * w, c + Math.sin(a) * h, z]; }, (u, v, q) => { const [, h, c] = p(q[2]), y = (q[1] - c) / Math.max(h, .001); return mixC(mixC(belly, side, smooth(line - .25, line + .05, y)), back, smooth(.05, .5, y)); }), ...fins(p), ...(more || [])]); }
const dolphinGeo = () => seaGeo.dolphin ||= whaleish({ L: 2.05, K: [[0, .02, .02, -.02], [.04, .035, .03, -.02], [.2, .05, .04, -.02], [.27, .11, .1, .01], [.42, .16, .16, .02], [.75, .215, .22, 0], [1.05, .2, .21, 0], [1.4, .12, .135, .02], [1.75, .045, .065, .035], [2.05, .02, .03, .04]], back: '#46545e', side: '#75858f', belly: '#cfd2ce', line: -.15, fins: () => [finG([0, .19, .82], [0, .17, 1.12], [0, .46, 1.18], .08, .018, '#3d4a54', .12), ...both(s => [finG([s * .15, -.08, .56], [s * .15, -.11, .74], [s * .42, -.27, .86], .07, .014, '#46545e', .15), finG([s * .015, .045, 1.8], [s * .015, .045, 2.03], [s * .3, .045, 2.13], .1, .014, '#3d4a54', .14), blob([s * .125, .035, .37], [.01, .015, .018], '#0a0a0b', METAL, 7, 6), bone([s * .04, -.03, .07], [s * .1, .005, .31], .004, .003, '#2a3238', HIDE, 4)])] });
const whaleGeo = () => seaGeo.whale ||= whaleish({ L: 12, nu: 70, K: [[0, .1, .1, -.2], [.4, .55, .34, -.16], [1.6, .95, .72, -.12], [3.2, 1.2, 1.15, -.08], [5, 1.2, 1.25, 0], [7, .92, .98, .08], [9, .46, .55, .2], [10.8, .16, .26, .28], [12, .06, .1, .3]], back: '#27323a', side: '#34424b', belly: '#b8bcb6', line: -.35, fins: () => [finG([0, 1.02, 7.1], [0, .85, 8.1], [0, 1.45, 8.2], .1, .06, '#222c33', .2), ...both(s => [finG([s * .95, -.45, 2.9], [s * .95, -.55, 3.8], [s * 3.2, -1.5, 5.3], .3, .09, '#6d7a80', .2), finG([s * .06, .3, 10.9], [s * .06, .3, 11.9], [s * 2, .3, 12.5], .35, .07, '#27323a', .16), blob([s * .98, -.1, 1.9], [.05, .08, .09], '#0a0a0b', METAL, 8, 6)])], more: [...both(s => Array.from({ length: 8 }, (_, i) => bone([s * (.12 + i * .1), -.62 + i * .045, .8 + i * .05], [s * (.14 + i * .125), -1.16 + i * .1, 3.7], .02, .012, '#7d8580', HIDE, 4))), ...barnacles([[.3, .42, 1.1, .05], [-.35, .4, 1.3, .06], [.1, .5, 1.5, .045], [-.8, .2, 1.4, .05, 0, .9]])] });
const rayGeo = () => seaGeo.ray ||= mk([...both(s => [sheet(16, 12, (u, v) => { const k = v * 2 - 1, x = u * 1.35, a = Math.abs(k), c = lerp(.62, .06, u ** 1.25); return [s * x, (.13 * (1 - u) ** 1.3 + .008) * Math.sqrt(1 - Math.min(1, a * a)) * (1), k * c + u * u * .32]; }, (u, v) => mixC('#222b33', '#3a4650', u), HIDE), sheet(16, 12, (u, v) => { const k = v * 2 - 1, x = u * 1.35, a = Math.abs(k), c = lerp(.62, .06, u ** 1.25); return [s * x, -(.08 * (1 - u) ** 1.3 + .006) * Math.sqrt(1 - Math.min(1, a * a)), k * c + u * u * .32]; }, () => '#cdd2cf', HIDE), ...chain([[s * .22, 0, -.52], [s * .25, -.03, -.72], [s * .19, -.05, -.82]], .05, .02, '#222b33', HIDE, 7), blob([s * .3, .03, -.5], [.025, .03, .035], '#0a0a0b', METAL, 7, 6)]), ...chain([[0, .02, .55], [0, .02, 1.1], [0, .01, 1.7]], .03, .004, '#222b33', HIDE, 6)]);
const jellyGeo = () => seaGeo.jelly ||= (() => { const g = mk([sheet(10, 18, (u, v) => { const a = v * TAU, r = Math.sin(u * 1.75) * .17; return [Math.cos(a) * r, Math.cos(u * 1.75) * .13 + (u > .92 ? .008 * Math.sin(a * 9) : 0), Math.sin(a) * r]; }, u => mixC('#ffffff', '#f0a8d0', u)), ...Array.from({ length: 10 }, (_, i) => { const a = i * .628, r = .13; return chain([[Math.cos(a) * r, -.02, Math.sin(a) * r], [Math.cos(a) * r * .9, -.2, Math.sin(a) * r * .9 + .02], [Math.cos(a) * r * .7, -.42, Math.sin(a) * r * .7 - .02]], .006, .002, '#f3c4dd', HIDE, 3); }).flat(), ...[0, 1, 2].flatMap(i => chain([[Math.cos(i * 2.1) * .03, .02, Math.sin(i * 2.1) * .03], [Math.cos(i * 2.1) * .05, -.14, Math.sin(i * 2.1) * .05], [Math.cos(i * 2.1) * .03, -.3, .02]], .025, .008, '#ffd8ea', HIDE, 5))]); return g; })();
function seaSkin(geo, L, lift) { const m = bendMat(L / (SPN - 1), [0, 0, 0]), o = new THREE.Mesh(geo, m), g = new THREE.Group(); o.frustumCulled = false; g.add(o); return { g, u: m.userData.u, seg: L / (SPN - 1) }; }
// Lay a body along a path: at(back) gives the point that many metres behind the nose.
function alongPath(r, at, t, amp, k) { const o = at(0); for (let i = 0; i < SPN; i++) { const q = i / (SPN - 1), p = at(i * r.seg); r.u.uS.value[i].set(p[0] - o[0], p[1] - o[1] + Math.sin(t - q * k) * amp * q * q, p[2] - o[2]); } r.g.position.set(...o); }
let sea1 = null;                               // fish, turtles, dolphins, rays, jellyfish and the whale: never hostile
function addSeaLife() {
  if (sea1) { for (const m of [...sea1.meshes, sea1.rays, sea1.jelly]) { scene.remove(m); m.dispose(); } for (const c of sea1.big) scene.remove(c.rig.g); }
  const spotAt = (lo, hi, near2) => { for (let i = 0; i < 300; i++) { const a = near2 ? spawn.a + rand(-.35, .35) : rand(6.28), d = rand(150, 212), x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z); if (h > lo && h < hi) return { x, z, h }; } return { x: spawn.x * 1.15, z: spawn.z * 1.15, h: -3 }; };
  const school = fishMat ||= flapMat(11, .05, 9, 'swim'), many = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; for (let i = 0; i < n; i++) o.setMatrixAt(i, ZERO); scene.add(o); return o; }, col = new THREE.Color(), meshes = FISH.map((f, k) => many(seaGeo['fish' + k] ||= fishGeo(f), school, 80));
  const schools = Array.from({ length: 24 }, (_, i) => ({ ...spotAt(-7.5, -2.2, i < 9), k: i % 3, p: rand(6), r: rand(1.4, 4), s: rand(.6, 1.3) * pick([-1, 1]), away: 0 })), fish = []; schools.forEach((s, i) => { for (let j = 0; j < 10; j++) { const n = Math.floor(i / 3) * 10 + j; meshes[s.k].setColorAt(n, col.setScalar(rand(.85, 1.2))); fish.push({ s, m: meshes[s.k], n, o: rand(1.3), y: rand(-.6, .6), r: rand(-.9, .9), z: rand(.75, 1.3), x: 0, wy: 0, wz: 0, gone: 0, i: fish.length }); } });
  const big = [...Array.from({ length: 7 }, (_, i) => ({ k: 'turtle', ...spotAt(-7, -2, i < 3), p: rand(6), rig: turtleRig() })), ...Array.from({ length: 5 }, (_, i) => ({ k: 'dolphin', p: i, rig: seaSkin(dolphinGeo(), 2.1) })), { k: 'whale', p: 0, t: rand(20, 45), a: spawn.a, rig: seaSkin(whaleGeo(), 12.4) }]; for (const c of big) { c.rig.g.rotation.order = 'YXZ'; scene.add(c.rig.g); }
  const rays = many(rayGeo(), rayMat ||= flapMat(1.9, .42, 1.3), 6), jelly = many(jellyGeo(), jellyMat ||= new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false, emissive: '#7a3a68', emissiveIntensity: .35 }), 22);
  sea1 = { meshes, mesh: meshes[0], schools, fish, big, rays, jelly, ray: Array.from({ length: 6 }, (_, i) => ({ ...spotAt(-9, -3, i < 3), p: rand(6) })), jel: Array.from({ length: 22 }, (_, i) => ({ ...spotAt(-9, -2.4, i < 10), p: rand(6), s: rand(.7, 1.6) })), sp: 0 };
}
let fishMat, rayMat, jellyMat;
function stepSeaLife(dt) {
  if (!sea1) return; const on = P.x < 500; const wet = on && Math.hypot(P.x, P.z) > 118; sea1.rays.visible = sea1.jelly.visible = wet; sea1.meshes.forEach((m, k) => m.visible = wet && sea1.schools.some(s => s.k === k && s.on)); for (const c of sea1.big) c.rig.g.visible = wet || on && c.k === 'whale'; if (!on) return; flapT.value = perf;
  for (const s of sea1.schools) { const d = Math.hypot(P.x - s.x, P.z - s.z); s.on = d < 55; s.away = lerp(s.away, P.swim && d < 3.5 ? .35 : 0, 1 - Math.exp(-dt * 2)); }
  for (const f of sea1.fish) { if (!f.s.on || f.gone > perf) { f.m.setMatrixAt(f.n, ZERO); f.x = 1e6; continue; } const s = f.s, g = Math.sign(s.s), a = perf * s.s * .35 + s.p + f.o + Math.sin(perf * .4 + f.i) * .12, r = s.r + f.r + s.away * 6 + Math.sin(perf * .6 + f.i * 2) * .25; f.x = s.x + Math.cos(a) * r; f.wz = s.z + Math.sin(a) * r; f.wy = clamp(s.h * .5 + f.y + Math.sin(perf * .8 + f.i) * .18, heightAt(f.x, f.wz) + .25, -.35); f.m.setMatrixAt(f.n, M4.compose(V(f.x, f.wy, f.wz), Q.setFromEuler(E.set(Math.cos(perf * .8 + f.i) * .15, -a + (g > 0 ? 3.14 : 0), 0, 'YXZ')), V(f.z, f.z, f.z))); } E.order = 'XYZ'; for (const m of sea1.meshes) m.instanceMatrix.needsUpdate = true;
  sea1.ray.forEach((q, i) => { const a = perf * .055 + q.p, x = q.x + Math.cos(a) * 11, z = q.z + Math.sin(a) * 11, h = heightAt(x, z); sea1.rays.setMatrixAt(i, M4.compose(V(x, clamp(h * .55 + Math.sin(perf * .3 + q.p) * .7, h + .6, -.7), z), Q.setFromEuler(E.set(0, -a + 3.14, 0)), V(1, 1, 1))); }); sea1.rays.instanceMatrix.needsUpdate = true; jellyMat.emissiveIntensity = isNight() ? 1.5 : .3;
  sea1.jel.forEach((q, i) => { const b = (perf * .7 + q.p) % 1, k = b < .3 ? Math.sin(b / .3 * 1.57) : Math.cos((b - .3) / .7 * 1.57), x = q.x + Math.sin(perf * .07 + q.p) * 3, z = q.z + Math.cos(perf * .06 + q.p) * 3, h = heightAt(x, z), s = q.s; sea1.jelly.setMatrixAt(i, M4.compose(V(x, clamp(h * .45 + Math.sin(perf * .23 + q.p) * 1.1 + k * .06, h + .7, -.4), z), Q.setFromEuler(E.set(Math.sin(perf * .3 + q.p) * .25, 0, Math.cos(perf * .27 + q.p) * .25)), V(s * (1 - k * .22), s * (1 + k * .18), s * (1 - k * .22)))); }); sea1.jelly.instanceMatrix.needsUpdate = true;
  const pa = Math.atan2(P.z, P.x), dr = Math.atan2(Math.sin(pa - (sea1.pa ?? pa)), Math.cos(pa - (sea1.pa ?? pa))); sea1.pa = (sea1.pa ?? pa) + clamp(dr, -.05 * dt, .05 * dt); sea1.sp += dt;
  for (const c of sea1.big) { const R = c.rig;
    if (c.k === 'turtle') { const a = perf * .075 + c.p, x = c.x + Math.cos(a) * 7, z = c.z + Math.sin(a) * 7, h = heightAt(x, z), y = clamp(-1 + Math.sin(perf * .25 + c.p) * 1.2, h + .4, -.12), t = perf * 1.35 + c.p, w = Math.sin(t), tw = Math.cos(t); R.g.position.set(x, y + w * -.03, z); R.g.rotation.set(Math.cos(perf * .25 + c.p) * .25, -a + 3.14, 0); R.fl.rotation.set(tw * .45, .1 + w * .15, w * .6); R.fr.rotation.set(tw * .45, -.1 - w * .15, -w * .6); R.bl.rotation.set(0, .5, Math.sin(t - 1) * .2); R.br.rotation.set(0, -.5, -Math.sin(t - 1) * .2); R.head.rotation.set(Math.sin(t) * .06, Math.sin(perf * .4 + c.p) * .3, 0); }
    else if (c.k === 'dolphin') { const v = 5.2, at = s => { const T = sea1.sp - s / v - (c.p % 3) * .42 - (c.p > 2 ? .9 : 0), a = T * v / 24, r = 24 - (c.p % 2) * 2.4 - c.p * .5, j = Math.sin(T * 1.25 + c.p * .5); return [Math.cos(sea1.pa) * 226 + Math.cos(a) * r, j > 0 ? j ** .85 * 1.7 - .55 : j * 1.1 - .55, Math.sin(sea1.pa) * 226 + Math.sin(a) * r]; }; alongPath(R, at, perf * 8 + c.p, .16, 2.4); const y = at(0)[1], up = y > -.05; if (up !== c.up) { c.up = up; const p = at(up ? 0 : 1); if (Math.hypot(P.x - p[0], P.z - p[2]) < 80) { puff(p[0], 0, p[2], '#eaf8f8', up ? 7 : 12, { up: up ? 2.4 : 3.6, w: .3 }); play('splash', { x: p[0], z: p[2] }, 1.3, .9); if (Math.random() < .25) play('dolphin', { x: p[0], z: p[2] }, 1.6); } } }
    else { c.t += dt; const T = 46, u = c.t % T, r = 232; if (u < c.last) { c.a = sea1.pa + rand(-.45, .45); c.dir = pick([-1, 1]); c.breach = Math.random() < .4; c.blow = 0; } c.last = u; const at = s => { const q = u - s / 3.1, a = c.a + (c.dir || 1) * (q - 14) * 3.1 / r, y = c.breach ? (q > 9 && q < 13 ? Math.sin((q - 9) / 4 * Math.PI) * 7.6 - 1.6 : -4) : q < 6 ? lerp(-9, -1.1, smooth(0, 6, q)) : q < 22 ? -1.05 + Math.sin(q * .9) * .35 : lerp(-1.1, -9, smooth(22, 30, q)); return [Math.cos(a) * r, y, Math.sin(a) * r]; }; R.g.visible = u < 32; if (!R.g.visible) continue; alongPath(R, at, c.t * 1.5, .9, 2.6); const n = at(1.4), dd = Math.hypot(P.x - n[0], P.z - n[2]);
      if (!c.breach && u > 6.5 + c.blow * 6 && c.blow < 3) { c.blow++; if (dd < 120) { for (let i = 0; i < 5; i++) puff(n[0], .4 + i * .7, n[2], ['#eef8f8', '#d5e8ea'], 6, { up: 5.5 - i * .5, g: 3.5, w: .15 + i * .1, sp: .8, s: .16, life: 1.6 }); play('blow', { x: n[0], z: n[2] }, 5); if (Math.random() < .5) play('whale', { x: n[0], z: n[2] }, 4, 1, 1.4); } } if (c.breach && !c.blow && u > 13.4) { c.blow = 1; if (dd < 130) { for (let i = 0; i < 4; i++) puff(at(i * 3)[0], .2, at(i * 3)[2], '#eef8f8', 14, { up: 6, w: 1.6, s: .2, life: 1.3 }); play('bigsplash', { x: n[0], z: n[2] }, 5, .6); } } }
  }
}
let seaIn = 6;
function stepSeaSpawns(dt) {                     // day or night, swimming draws them in
  if (!P.swim) { seaIn = Math.min(Math.max(seaIn, 4), 7); return; } if ((seaIn -= dt) > 0) return;
  seaIn = rand(12, 20) / here().seas / (isNight() ? 1.5 : 1) * (relicHas(6) ? 2 : 1) * (perk('swim', 5, 1) ? 2 : 1); if (monsters.filter(m => m.sea).length < (isNight() ? 3 : S.day > 2 ? 2 : 1)) addSeaMonster();
}
function addSeaMonster(want) {
  for (let i = 0; i < 40; i++) { const a = rand(6.28), d = rand(17, 26), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (heightAt(x, z) > -2.6 || Math.hypot(x, z) > 214) continue;
    const type = want || (S.day > 1 && Math.random() < .35 && !monsters.some(m => m.type === 'serpent') ? 'serpent' : 'shark'), face = Math.atan2(-(P.x - x), -(P.z - z)), m = { type, sea: 1, ...MOB[type], x, z, y: -2.2, face, rig: seaRig(type), rise: 1, step: rand(9), cool: 1, kx: 0, kz: 0, stun: 0, side: pick([-1, 1]), state: 'stalk', st: rand(5, 8), v: 2, vy: 0, jaw: 0, away: 0, pts: [] };
    for (let k = 0; k < SPN; k++) m.pts.push(V(x + Math.sin(face) * k * m.rig.seg, m.y, z + Math.cos(face) * k * m.rig.seg)); m.hp *= (1 + (S.day - 1) * .08) * rules().hp; m.max = m.hp; scene.add(m.rig.g); monsters.push(m); bendSpine(m, 0);
    say(type === 'shark' ? 'A fin. Something is circling you' : 'Something huge is moving below you'); play('lurk', null, 1, type === 'shark' ? 1.1 : .85); return true; } return false;
}
function stepSeaMonster(m, dt) {
  const shark = m.type === 'shark', tx = P.x - m.x, tz = P.z - m.z, d = Math.hypot(tx, tz) || .01, hunt = P.swim, bed = heightAt(m.x, m.z); m.cool -= dt; m.stun -= dt; m.st -= dt; let gx = tx / d, gz = tz / d, sp = 2.4, rate = 1.5, gy = -.62, jaw = .08;
  if (!hunt) { m.away += dt; if (m.away > 14 || d > 60) { m.dead = 1; scene.remove(m.rig.g); m.rig.mat.dispose(); return; } } else m.away = 0;
  if (m.stun > 0 && m.state !== 'pass') { m.state = 'pass'; m.st = 2.6; m.side *= -1; }
  if (!hunt) { gx = -gx; gz = -gz; gy = m.away > 4 ? -3 : -.7; }
  else if (m.state === 'stalk') {                // wide circles that tighten, with the fin or the humps showing
    const R = (shark ? 6.5 : 8) + Math.max(0, m.st) * .5, k = clamp((d - R) * .3, -1, 1), ax = gx, az = gz; gx = -az * m.side + ax * k; gz = ax * m.side + az * k; sp = d > 16 ? 5 : shark ? 3.1 : 3.4; gy = shark ? -.58 : -.34 + Math.sin(m.step * .3) * .2; if (m.st < 0 && d < 12) { m.state = shark ? 'charge' : 'rear'; m.st = shark ? 3.2 : 1.5; m.hit = 0; if (!shark) { cry(m, 'bite'); play('bigsplash', m); } else play('splash', m, 1.2, .8); }
  } else if (m.state === 'rear') { sp = d > 5 ? 3.6 : 1; rate = 3; gy = 1.25; jaw = .5; if (m.st < 0) { m.state = 'charge'; m.st = 2.2; } }   // the serpent lifts its head out of the water first
  else if (m.state === 'charge') { sp = shark ? 8.2 : 7.4; rate = d > 3 ? 3.4 : 1.6; gy = P.y + .75; jaw = d < 4.5 ? shark ? .55 : .6 : .15; if (m.st < 0) { m.state = 'pass'; m.st = 2.4; } }
  else if (m.state === 'leap') {                 // a great white can throw its whole weight clear of the water
    gx = -Math.sin(m.face); gz = -Math.cos(m.face); sp = 8.5; rate = .4; jaw = .3; if (m.vy < 0 && m.y < -.4) { m.state = 'pass'; m.st = 1.8; m.vy = -3; puff(m.x, .1, m.z, '#eef8f8', 34, { up: 6.5, w: 1.3, s: .15, life: 1.2 }); play('bigsplash', m, 3, .8); if (!calm && d < 14) shake = Math.max(shake, .14); }
  } else { const f = m.face; gx = -Math.sin(f) + gz * m.side * .25; gz = -Math.cos(f) - gx * m.side * .25; sp = 5.6 * clamp(m.st / 2 + .45, .5, 1); gy = shark ? -1.5 : -2; jaw = m.hit && m.st > 1.6 ? .3 + Math.sin(perf * 30) * .15 : .06; if (m.st < 0) { m.state = 'stalk'; m.st = rand(5, 10) / (isNight() ? 1.6 : 1); m.hit = 0; if (shark && d > 6 && d < 30 && Math.random() < .4 && bed < -4 && heightAt(m.x - Math.sin(m.face) * 9, m.z - Math.cos(m.face) * 9) < -4) { m.state = 'leap'; m.vy = 6.6; m.v = 8; puff(m.x, 0, m.z, '#e6f4f4', 16, { up: 4, w: .8 }); play('bigsplash', m, 2, 1.1); } } }
  const ahead = heightAt(m.x - Math.sin(m.face) * 4, m.z - Math.cos(m.face) * 4), need = shark ? -1.7 : -2.1, shy = clamp((Math.max(ahead, bed) - need) / .8 + .3, 0, 1); if (Math.max(ahead, bed) > need - .24) { const l = Math.hypot(m.x, m.z) || 1; gx = lerp(gx, m.x / l, shy); gz = lerp(gz, m.z / l, shy); rate = Math.max(rate, 3); }   // keep off the shallows
  if (Math.hypot(m.x, m.z) > 218) { gx = -m.x; gz = -m.z; }
  m.v = lerp(m.v, sp, 1 - Math.exp(-dt * (m.state === 'charge' ? 3.2 : 1.6))); const want = Math.atan2(-gx, -gz), da = Math.atan2(Math.sin(want - m.face), Math.cos(want - m.face)), tr = clamp(da * 3, -rate, rate); m.tr = lerp(m.tr || 0, tr, 1 - Math.exp(-dt * 6)); m.face += m.tr * dt;
  m.x += (-Math.sin(m.face) * m.v + m.kx) * dt; m.z += (-Math.cos(m.face) * m.v + m.kz) * dt; m.kx *= Math.exp(-dt * 5); m.kz *= Math.exp(-dt * 5); if (heightAt(m.x, m.z) > need + .5) { const l = Math.hypot(m.x, m.z) || 1; m.x += m.x / l * 3 * dt; m.z += m.z / l * 3 * dt; }
  if (halls.length) { const o = { x: m.x, z: m.z, y: -9 }; hallPush(o, shark ? .8 : 1); m.x = o.x; m.z = o.z; }
  gy = Math.max(gy, heightAt(m.x, m.z) + .55); if (m.state === 'leap') m.vy -= m.y > -.3 ? 11 * dt : 0; else m.vy = lerp(m.vy, clamp((gy - m.y) * 2.4, -3.2, m.state === 'rear' ? 3.4 : 2.6), 1 - Math.exp(-dt * 5)); m.y += m.vy * dt; m.amp = lerp(m.amp || 1, m.state === 'leap' && m.y > .3 ? .35 : m.state === 'charge' || m.state === 'leap' ? 1.5 : clamp(1 + (sp - m.v) * .35, .55, 1.4), 1 - Math.exp(-dt * 2.5)); m.step += dt * (1.6 + m.v * 1.15); m.jaw = lerp(m.jaw, jaw, 1 - Math.exp(-dt * 9)); m.flash = Math.max(0, (m.flash || 0) - dt);
  if (hunt && m.state === 'charge' && d < m.reach && Math.abs(P.y + .9 - m.y) < 1.8 && m.cool < 0) { m.cool = m.wait; m.hit = 1; m.jaw = 0; m.state = 'pass'; m.st = 2.6; m.side = pick([-1, 1]); hurtPlayer(m.dmg * (1 + (S.day - 1) * .05), m); puff(P.x, P.y + 1, P.z, '#7e2620', 16, { up: 1, g: .5, w: .5 }); puff(P.x, 0, P.z, '#e6f4f4', 14, { up: 4, w: .7 }); play('chomp', m, 1, shark ? 1 : .8); play('bigsplash', m, .8); }
  if (m.y > -.95 && m.y < .4 && Math.random() < dt * (3 + m.v * 2.4)) { const k = shark ? 1.7 : 1 + rand(5); puff(m.x + Math.sin(m.face) * k + rand(-.2, .2), 0, m.z + Math.cos(m.face) * k + rand(-.2, .2), '#dff2f2', 1, { up: .8 + m.v * .16, s: .07 }); }
  bendSpine(m, dt);
}
function bendSpine(m, dt) {                      // each point is towed by the one in front; a swimming wave is added on top
  const shark = m.type === 'shark', { u, seg } = m.rig, p = m.pts, T = V(), fx = Math.sin(m.face), fz = Math.cos(m.face); p[0].set(m.x, m.y, m.z);
  for (let i = 1; i < SPN; i++) { T.copy(p[i]).sub(p[i - 1]); if (T.lengthSq() < 1e-6) T.set(fx, 0, fz); if (i < 4) T.normalize().lerp(V(fx, clamp(-(m.vy || 0) / Math.max(2, m.v) * .8, -.9, .9), fz).normalize(), shark ? .5 : i === 1 ? .6 : .2); T.setLength(seg); p[i].copy(p[i - 1]).add(T); if (!shark && m.state === 'rear' && i > 4) p[i].y = lerp(p[i].y, -.8, 1 - Math.exp(-dt * 6)); else if (!shark && i > 2) p[i].y = lerp(p[i].y, -.6 + Math.sin(m.step * .3 - i * .55) * .2 * clamp(i / 5, 0, 1), 1 - Math.exp(-dt * 2.4)); const b = heightAt(p[i].x, p[i].z) + .4; if (p[i].y < b) p[i].y = b; if (shark && i > 5) p[i].y = lerp(p[i].y, p[4].y, .04); }
  for (let i = 0; i < SPN; i++) { const q = i / (SPN - 1), a = (shark ? .045 + .36 * q * q : .1 + .5 * Math.pow(q, .8)) * (m.amp || 1), w = Math.sin(m.step * (shark ? 1.35 : .85) - q * (shark ? 3.9 : 10.5)) * a * (i ? 1 : .6), j = p[Math.min(i + 1, SPN - 1)], k = p[Math.max(i - 1, 0)], dx = j.x - k.x, dz = j.z - k.z, l = Math.hypot(dx, dz) || 1; u.uS.value[i].set(p[i].x - m.x + dz / l * w, p[i].y - m.y, p[i].z - m.z - dx / l * w); }
  seaT.value = perf; seaN.value = 1 - U.uDay.value; u.uJaw.value = m.jaw; u.uRoll.value = clamp((m.tr || 0) * (shark ? .28 : .1), -.6, .6); { const w = m.rig.wake, on = m.y > -.98 && m.y < .5 && m.state !== 'leap', k = shark ? 1.25 : .5; w.visible = on && m.v > .8; if (w.visible) { w.position.set(fx * k, sea.position.y + .05 - m.y, fz * k); w.rotation.y = m.face; w.scale.set(.9 + m.v * .22, 1, 1.6 + m.v * .75); } wakeM.uniforms.uL.value = .16 + .84 * U.uDay.value; } m.rig.g.position.set(m.x, m.y, m.z); m.rig.mat.color.setScalar(1 + m.flash * 4 || 1);
}
/* ---------- the mosquito ---------- */
// Harmless on its own, unbearable in practice. It turns up at dusk, whines round your head, sips a little health and staggers off full.
const skeeterG = (() => { const d = '#3b332c', e = '#6b5d4c', leg = s => mk([0, 1, 2].flatMap(i => chain([[s * .02, -.02, -.03 + i * .03], [s * .12, .05, -.07 + i * .07], [s * .17, -.12, -.1 + i * .12], [s * .2, -.2, -.1 + i * .15]], .006, .003, d, SHELL, 4))); return {
  torso: [mk([blob([0, .02, 0], [.05, .055, .065], e, SHELL), ...Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, y = 1 - i / 22; return bone([Math.cos(a) * .04, .04 * y + .02, Math.sin(a) * .05], [Math.cos(a) * .062, .075 * y + .02, Math.sin(a) * .075], .003, .001, d, SHELL, 3); }), blob([0, .015, -.085], [.032, .034, .032], d, SHELL), ...chain([[0, 0, -.11], [0, -.03, -.19], [0, -.06, -.26]], .006, .0015, d, SHELL, 5), ...[-1, 1].flatMap(s => [blob([s * .032, .042, -.098], [.03, .034, .03], '#f2eee2', METAL), blob([s * .036, .046, -.125], [.011, .013, .008], '#120e0c', METAL, 8, 6), bone([s * .012, .045, -.1], [s * .05, .1, -.17], .003, .001, d, SHELL, 4)])]), [0, 0, 0]],
  belly: [mk([blob([0, -.012, .11], [.032, .034, .09], '#a8322a', FLESH), ...[0, 1, 2, 3].map(i => [G.cyl(.034 - Math.abs(i - 1.4) * .003, .034 - Math.abs(i - 1.4) * .003, .01, 12), d, [0, -.012, .055 + i * .034], [1.57, 0, 0], undefined, true, SHELL])]), [0, .01, .02]], legs: [leg(1), [0, 0, 0]], legs2: [leg(-1), [0, 0, 0]] }; })();
const wingG = (() => { const g = new THREE.CircleGeometry(.5, 14); g.scale(.36, .1, 1); g.rotateX(-1.57); g.translate(.19, 0, 0); return g; })(), wingM = new THREE.MeshBasicMaterial({ color: '#e8f0f0', transparent: true, opacity: .38, side: THREE.DoubleSide, depthWrite: false });
let skeeter = null, skeetIn = 8, skeetN = 0;
const isDusk = () => S.t > .69 && S.t < .87;
function dropSkeeter() { if (skeeter) scene.remove(skeeter.rig.g); skeeter = null; skeetIn = rand(14, 26); }
function addSkeeter() { const r = rigFrom(skeeterG), a = rand(6.28); r.w = [-1, 1].map(s => { const h = new THREE.Group(), w = new THREE.Mesh(wingG, wingM); h.position.set(s * .02, .06, 0); h.scale.x = s; h.add(w); r.g.add(h); return h; }); r.g.rotation.order = 'YXZ'; skeeter = { x: P.x + Math.cos(a) * 9, y: P.y + 3, z: P.z + Math.sin(a) * 9, rig: r, state: 'buzz', st: rand(4, 7), full: 0, t: rand(9), name: 'mosquito', a: rand(6.28) }; scene.add(r.g); skeetN++; if (skeetN === 1) say('Bzzzzzz. Oh no. A mosquito.'); }
function stepSkeeter(dt) {
  const calmAir = P.x < 500 && !P.swim && !P.car && !inHall && !(shackAt(P.x, P.z) && !shackAt(P.x, P.z).open), smoky = fires.some(f => f.fuel > 0 && Math.hypot(f.x - P.x, f.z - P.z) < 3.6), q = skeeter;
  if (!isDusk()) skeetN = 0; if (!q) { if (isDusk() && calmAir && skeetN < 3 && (skeetIn -= dt) < 0) addSkeeter(); return; }
  q.t += dt; q.st -= dt; if (q.state !== 'off' && (!calmAir || !isDusk())) { q.state = 'off'; q.st = 6; }
  const hx = P.x, hy = P.y + 1.62, hz = P.z; let tx, ty, tz, k = 3.2;
  if (q.state === 'buzz') { const r = smoky ? 4.5 : .75 + Math.sin(q.t * .9) * .35; tx = hx + Math.cos(q.t * 2.6 + q.a) * r + Math.sin(q.t * 7.3) * .25; tz = hz + Math.sin(q.t * 2.6 + q.a) * r + Math.cos(q.t * 6.1) * .25; ty = hy + .15 + Math.sin(q.t * 3.7) * .3; if (smoky && !q.cough) { q.cough = 1; say('The mosquito hates your campfire smoke'); } if (q.st < 0 && !smoky) { q.state = 'sip'; q.st = 3.4; q.sip = 0; } }
  else if (q.state === 'sip') { const a = P.face + .9; tx = hx - Math.sin(a) * .2; tz = hz - Math.cos(a) * .2; ty = hy - .12; k = 9; const near1 = Math.hypot(q.x - tx, q.y - ty, q.z - tz) < .35; if (near1) { const n = Math.min(dt * 2.6, Math.max(0, S.hp - 12)); S.hp -= n; q.full += n; if (!q.sip) { q.sip = 1; say(pick(['Slurp. It is drinking you.', 'Ouch! Tiny vampire.', 'It has brought its own straw.'])); play('slurp', q, 1.2); } } if (q.st < 0) { q.state = 'off'; q.st = 7; if (q.full > .5) { say(pick(['Burp. The mosquito thanks you for dinner.', 'It can barely fly. Worth it, apparently.', 'It rates you five stars.'])); play('burp', q, 1.2, 1.5, .35); } } }
  else { const l = 2.2 + (7 - q.st) * 1.6; tx = hx + Math.cos(q.a) * l + Math.sin(q.t * 5) * .5; tz = hz + Math.sin(q.a) * l + Math.cos(q.t * 4) * .5; ty = heightAt(tx, tz) + 1.4 + Math.sin(q.t * 3) * .5 + (7 - q.st) * .25; k = 1.8; if (q.st < 0) return dropSkeeter(); }
  const e = 1 - Math.exp(-dt * k), ox = q.x, oz = q.z; q.x = lerp(q.x, tx, e); q.y = lerp(q.y, ty, e); q.z = lerp(q.z, tz, e); const sip = q.sip && q.state === 'sip', face = sip ? Math.atan2(-(hx - q.x), -(hz - q.z)) : Math.atan2(-(q.x - ox), -(q.z - oz)), R = q.rig, fat = 1 + q.full * .16;
  R.g.position.set(q.x, q.y, q.z); R.g.rotation.set(sip ? -.35 : Math.sin(q.t * 4) * .15 - q.full * .04, turn(R.g.rotation.y, face, .25), Math.sin(q.t * 6) * (.1 + q.full * .04)); R.g.scale.setScalar(1.15); R.belly.scale.set(fat, fat, 1 + q.full * .05); R.belly.rotation.x = q.full * .06; for (const w of R.w) w.rotation.z = Math.sin(q.t * (sip ? 20 : 95)) * (sip ? .15 : .75) + .25;
}
function swat() {
  const q = skeeter; if (!q) return; P.swing = 1; sfx.swing(); const easy = q.state === 'sip' || q.full > 3;
  if (Math.random() < (easy ? .75 : .42)) { puff(q.x, q.y, q.z, q.full > .5 ? ['#a8322a', '#3b332c'] : ['#3b332c', '#6b5d4c'], 9, { w: .1, s: .05, up: 1 }); play('splat'); if (q.full > .5) { S.hp = Math.min(100, S.hp + q.full); say('Splat! You got your blood back.'); } else say(pick(['Splat! Sweet silence.', 'Got it! The whole beach applauds.'])); dropSkeeter(); }
  else { say(pick(['Missed. It is laughing at you.', 'You slapped your own ear.', 'So close. Bzzzz.'])); play('hit', null, .5, 1.5); q.a = rand(6.28); q.t += 1.3; if (q.state === 'sip') { q.state = 'buzz'; q.sip = 0; q.st = rand(1.5, 3); } }
}
function hurtPlayer(d, m) {
  if (mode !== 'play' || tale) return; d *= rules().dmg; touched(m); if (P.car) d *= .5; if (m.sea && relicHas(6)) d *= .5; if (m.sea && perk('swim', 5, 0)) d *= .5; S.hp -= d * (S.has.mail ? .42 : S.has.vest ? .65 : 1) * (S.has.cloak ? .85 : 1); P.hurt = 1; if (!calm) shake = .25; sfx.hurt(); const a = Math.atan2(P.z - m.z, P.x - m.x); P.vx += Math.cos(a) * 5; P.vz += Math.sin(a) * 5; cause = (/^[aeiou]/.test(m.name) ? 'An ' : 'A ') + m.name + ' got ' + (who || 'you');
}

/* ---------- the Red Tide: a boss night on night 3 and every fourth night after ---------- */
// Three waves come with the dark: the dead from the shore, crawlers, then the Drowned King. Everything is worked out from the
// clock, so a saved game picks up where it was. S.kHp is the King's health left, S.redDone the day he was beaten.
const redDay = () => !S.won && S.redDone !== S.day && (S.lit || S.day >= 3 && (S.day - 3) % 4 === 0), redNight = () => redDay() && isNight();
const nightK = () => S.t > .5 ? (S.t - .785) / .45 : (S.t + .215) / .45, WAVES = ['The dead walk in from the sea', 'Crawlers, over the walls', 'The Drowned King'], waveNow = () => { const k = nightK(); return k < .2 ? 0 : k < .4 ? 1 : 2; };
const KS = 9, UP = 1.12, FORE = 1.02, HAND = .34, LEG = .72, HIP = 1.36, SHO = [.74, 1.12, -.02], HEART = [0, .74, -.3], LEDGE = [0, .56, -.72];
let king = null, kingG = null, redK = 0, tideK = 0, cine = 0, waveWas = -1, waveIn = 0, waveLeft = 0, fleeIn = 0, burning = [];
function kingGeos() {
  const a = '#4b5750', b = '#38423e', p = '#77806c', dk = '#140c0c', bn = '#b9ad8c', h = '#a39a80', wd = '#5d4a35', wd2 = '#463829', iron = '#5a4636', rag = '#7f7a66', fine = o => { const t = o.attributes.tx; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * 5, t.getY(i) * 5); return o; }, M = parts => fine(mk(parts));
  const spar = (p0, p1, r, c = wd) => bone(p0, p1, r, r * .8, c, WOOD, 9), ribs = [0, 1, 2, 3].flatMap(i => [-1, 1].flatMap(s => chain([[s * .4, 1 - i * .13, -.2], [s * .33, .98 - i * .13, -.4], [s * .13, .95 - i * .135, -.5]], .034, .018, bn, STONE, 7)));
  const torso = M([hide1([[[0, .03, .02], [.4, .27, .29], b], [[0, .38, .03], [.33, .34, .25], a], [[0, .9, .02], [.6, .44, .4], a], ...[-1, 1].flatMap(s => [[[s * .2, 1.24, .05], [s * .76, 1.13, -.02], .2, .19, a], [[s * .34, 1.03, -.26], [.24, .15, .13], p], [[s * .42, .62, .02], [.16, .4, .22], b], [[s * .1, .28, -.2], [.09, .1, .07], p]]), [[0, 1.2, .24], [.4, .28, .26], b], [[0, .76, -.36], [.27, .29, .3], null]], .05, .14, .007), ...ribs, blob([0, .76, -.1], [.27, .29, .1], dk),
    ...[0, 1, 2, 3, 4, 5].map(i => bone([0, 1.42 - i * .22, .42 + Math.sin(i * .7) * .05], [(i % 2 - .5) * .1, 1.66 - i * .24, .7 - i * .03], .07 - i * .005, .006, bn, STONE, 7)),
    spar([.02, .5, .4], [0, .52, -1.02], .05), [G.cyl(.056, .056, .05, 10), iron, [0, .52, -.95], [1.57, 0, 0], undefined, true, METAL],                 // the mast that went through him: somewhere to stand
    spar([-.34, 1.1, .3], [-.62, 2.12, .5], .042, wd2), spar([-.98, 1.72, .5], [-.2, 1.86, .36], .024), spar([.3, 1.1, .32], [.5, 1.86, .56], .036, wd2),
    ...[0, 1, 2, 3].map(i => [G.box(.15, .5 + (i % 2) * .2, .012), i % 2 ? rag : '#6b6655', [-.86 + i * .17, 1.5 - (i % 2) * .08, .47 - i * .03], [.1, .12, (i - 1.5) * .05], undefined, undefined, CLOTH]),
    ...[0, 1, 2, 3, 4].map(i => [G.box(.52 - i * .05, .1, .03), i % 2 ? '#8a3f33' : '#7f7763', [.72 + i * .012, 1.4 - i * .085, -.05 - i * .035], [-.5, .25, -.38], undefined, undefined, BARK]), spar([.52, 1.2, -.24], [.62, 1.5, .1], .022, wd2), spar([.86, 1.06, -.2], [.96, 1.34, .1], .022, wd2),        // part of a hull, worn as armour
    ...barnacles([[-.5, 1.3, -.1, .075, -.3, .5], [-.4, 1.36, .05, .055, 0, .3], [-.62, 1.22, .06, .05, .3, .9], [-.56, .8, -.06, .055, 0, 1.2], [.5, .66, -.1, .06, 0, -1.2], [.2, .1, -.24, .045, -1.2, 0], [-.22, .16, -.23, .035, -1.2, 0]]),
    ...kelp([[-.5, 1.2, -.24, .9, 1], [-.36, 1.12, -.36, .6, 2], [.36, 1.12, -.37, .7, 3], [.52, 1.1, -.22, .8, 1], [-.6, 1.16, .1, 1, 2], [.3, .1, -.26, .5, 1], [-.1, .1, -.28, .6, 2]]),
    ...Array.from({ length: 12 }, (_, i) => { const q = i / 12 * TAU; return [G.box(.2, .5 + (i % 3) * .16, .014), i % 2 ? '#3c3a30' : '#4c4738', [Math.cos(q) * .39, -.2 - (i % 3) * .07, Math.sin(q) * .3], [Math.sin(q) * -.1, -q + 1.57, 0], undefined, undefined, CLOTH]; })]);
  const crown = Array.from({ length: 9 }, (_, i) => { const q = i / 9 * TAU, l = [.34, .2, .27][i % 3]; return bone([Math.cos(q) * .185, .2, Math.sin(q) * .2 + .01], [Math.cos(q) * .25, .2 + l, Math.sin(q) * .27 + .02], .03, .006, i % 2 ? wd : '#b8963f', i % 2 ? WOOD : METAL, 7); });
  const head = M([hide1([[[0, .08, .02], [.2, .22, .23], p], [[-.13, .12, -.16], [.13, .12, -.16], .045, .045, a], [[0, -.03, -.13], [.11, .11, .11], a], [[0, -.17, -.1], [.12, .05, .12], a], [[0, .05, .08], [0, -.12, .34], .15, .19, a], ...[-1, 1].flatMap(s => [[[s * .085, .05, -.2], [.055, .05, .08], null], [[s * .12, -.03, -.12], [.05, .06, .07], p], [[s * .02, -.025, -.23], [.014, .03, .04], null]]), [[0, -.11, -.17], [.09, .035, .1], null]], .024, .05, .003),
    [G.cyl(.205, .2, .07, 20), '#a8883c', [0, .2, .01], undefined, [1, 1, 1.08], true, METAL], ...crown, ...[-3, -2, -1, 0, 1, 2, 3].map(i => bone([i * .024, -.075, -.215 + Math.abs(i) * .012], [i * .024, -.12, -.22 + Math.abs(i) * .012], .01, .003, bn, STONE, 5)),
    ...kelp(Array.from({ length: 11 }, (_, i) => [(i - 5) * .026, -.17, -.17 + Math.abs(i - 5) * .016, .42 + (i * 7 % 5) * .07, i, i % 3 ? '#38462c' : '#56613a'])), ...barnacles([[.15, .1, -.1, .03, 0, -1.2], [-.16, .02, -.06, .035, 0, 1.2]])]);
  const eyes = mk([-1, 1].map(s => [G.ball(.026, 10, 8), '#fff', [s * .085, .052, -.185]])), heart = M([hide1([[[0, 0, 0], [.13, .16, .12], '#b8402a'], [[-.05, .08, 0], [.08, .09, .08], '#c9553a'], [[.06, .07, .01], [.075, .08, .08], '#a83522'], [[-.03, .12, 0], [-.07, .27, .05], .035, .025, '#8a2a1c'], [[.05, .12, 0], [.1, .26, .05], .035, .025, '#8a2a1c']], .02, .05, .004), ...[0, 1, 2, 3, 4].map(i => { const q = -.9 + i * .45, x = Math.sin(q); return chain([[x * .05, .12, -.09], [x * .1, .02, -.122 + Math.abs(x) * .03], [x * .05, -.1, -.1]], .009, .004, '#5a120c', FLESH, 5); }).flat()]);
  const up = s => M([hide1([[[0, 0, 0], [.2, .21, .2], a], [[0, -.04, 0], [0, -UP, 0], .15, .1, a], [[s * .06, -.42, -.05], [.09, .25, .1], p], [[0, -UP, 0], [.115, .12, .115], b]], .045, .09, .006), ...barnacles([[s * .17, -.2, -.05, .045, 0, s * -1.3], [s * .15, -.6, -.03, .035, 0, s * -1.3], [s * .14, -.75, .03, .045, 0, s * -1.4]]), ...kelp([[s * .1, -.3, -.12, .5, 1], [0, -.7, .1, .45, 2]])]);
  const fore = s => M([hide1([[[0, 0, 0], [0, -FORE, 0], .105, .078, b], [[s * .03, -.3, -.03], [.11, .26, .11], a], [[0, -FORE, 0], [.09, .08, .08], b]], .042, .08, .006), ...barnacles([[s * .1, -.45, .02, .04, 0, s * -1.4], [s * .1, -.6, -.03, .03, 0, s * -1.4]]), ...kelp([[s * .06, -.2, .1, .5, 2]])]);
  const hand = s => M([hide1([[[0, -.1, 0], [.115, .14, .055], b], ...[-.085, -.03, .03, .085].flatMap(x => [[[x, -.18, 0], [x * 1.4, -.32, -.02], .034, .028, b], [[x * 1.4, -.32, -.02], [x * 1.5, -.44, -.075], .028, .02, b]]), [[s * -.09, -.06, -.02], [s * -.19, -.18, -.06], .038, .025, b]], .028, .05, .004), ...[-.085, -.03, .03, .085].map(x => bone([x * 1.5, -.43, -.07], [x * 1.55, -.53, -.13], .019, .002, bn, STONE, 6))]);
  const link = (x, y, z, i) => [new THREE.TorusGeometry(.052, .015, 6, 10), iron, [x, y, z], [i % 2 ? 1.57 : 0, i * .5, i % 2 * .6], undefined, true, METAL];
  const cuff = M([[G.cyl(.125, .125, .15, 18), iron, [0, -FORE + .1, 0], undefined, undefined, true, METAL], ...[-1, 1].map(s => [G.cyl(.133, .133, .025, 18), '#7b6148', [0, -FORE + .1 + s * .06, 0], undefined, undefined, true, METAL]), ...Array.from({ length: 34 }, (_, i) => { const q = i * .52; return link(Math.cos(q) * (.13 - i * .0004), -FORE + .24 + i * .0135, Math.sin(q) * .13, i); }), ...Array.from({ length: 11 }, (_, i) => link(.1 + i * .055, -FORE + .1 - Math.sin(i / 10 * 3.14) * .02 + (i > 5 ? -.0 : 0), .1 + Math.sin(i * .8) * .05, i))]);
  const lock = mk([[G.box(.09, .1, .05), '#fff', [0, -FORE + .1, -.135]], [new THREE.TorusGeometry(.035, .012, 6, 12), '#fff', [0, -FORE + .16, -.135]]]);
  const th = M([hide1([[[0, .02, 0], [0, -LEG, 0], .2, .13, b], [[0, -.3, -.06], [.16, .28, .13], a], [[0, -LEG, -.02], [.14, .13, .14], a]], .05, .09, .006)]), sh = M([hide1([[[0, 0, 0], [0, -LEG, 0], .125, .1, b], [[0, -.25, .06], [.12, .24, .1], a], [[0, -LEG + .05, -.1], [.16, .08, .26], b]], .05, .09, .006), ...barnacles([[.1, -.3, -.05, .045, 0, -1.4], [-.1, -.45, -.05, .05, 0, 1.4], [.05, -.55, -.1, .035, -1.4, 0]]), ...kelp([[.08, -.1, -.1, .5, 1], [-.1, -.2, .05, .45, 2]])]);
  return { torso, head, eyes, heart, up: [up(-1), up(1)], fore: [fore(-1), fore(1)], hand: [hand(-1), hand(1)], cuff, lock, th, sh };
}
const DOWN = V(0, -1, 0), kv = Array.from({ length: 8 }, () => V());
function limb(A, B, a, c, l1, l2, bend) {        // two bones from a to c, with the joint pushed towards bend; returns where the end really got to
  const d = kv[0].copy(c).sub(a), L = Math.min(d.length(), (l1 + l2) * .995); d.normalize(); const q = (L * L + l1 * l1 - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)), n = kv[1].copy(bend).addScaledVector(d, -bend.dot(d)).normalize(), e = kv[2].copy(a).addScaledVector(d, q).addScaledVector(n, h), end = kv[3].copy(a).addScaledVector(d, L);
  A.position.copy(a); A.quaternion.setFromUnitVectors(DOWN, kv[4].copy(e).sub(a).normalize()); B.position.copy(e); B.quaternion.setFromUnitVectors(DOWN, kv[4].copy(end).sub(e).normalize()); return end;
}
function kingRig() {
  const o = kingG ||= kingGeos(), g = new THREE.Group(), R = { g }, add = (n, ge, to = g, m) => { const l = R[n] = new THREE.Group(), x = mesh(ge, m); if (m) x.castShadow = false; l.add(x); to.add(l); return l; };
  g.rotation.order = 'YXZ'; g.scale.setScalar(KS); add('torso', o.torso).rotation.order = 'YXZ'; add('head', o.head, R.torso).position.set(0, 1.42, -.2); add('eyes', o.eyes, R.head, glow('#ffb14a')); add('heart', o.heart, R.torso, new THREE.MeshLambertMaterial({ color: '#c23a20', emissive: '#ff3a12', emissiveIntensity: .6, fog: false })).position.set(...HEART);
  for (const i of [0, 1]) { add('up' + i, o.up[i]); add('fo' + i, o.fore[i]); add('ha' + i, o.hand[i]); add('th' + i, o.th); add('sh' + i, o.sh); }
  R.cuff = new THREE.Group(); R.cuff.add(mesh(o.cuff)); R.lock = new THREE.Mesh(o.lock, new THREE.MeshBasicMaterial({ color: '#ffb52e', fog: false })); R.cuff.add(R.lock); R.light = new THREE.PointLight('#ff5a2a', 0, 60, 1.4); R.light.position.set(0, .74, -.7); R.torso.add(R.light); return R;
}
const chainMax = () => 170 + 40 * (S.kings || 0), kingMax = () => (1900 + 500 * Math.min(5, S.kings || 0)) * rules().boss;
function kingGoal() { const c = caveOf(P.x); return c ? { x: c.ex, z: c.ez } : P; }
function raiseKing() {                          // he stands up out of the sea, on the side of the island nearest to you
  if (here().boss) return raiseBoss(here().boss);
  const G0 = kingGoal(), a = Math.atan2(G0.z, G0.x); let d = Math.hypot(G0.x, G0.z); while (d < 205 && heightAt(Math.cos(a) * d, Math.sin(a) * d) > -3) d += 2; d += 16; const R = kingRig(), x = Math.cos(a) * d, z = Math.sin(a) * d, max = kingMax();
  king = { x, z, y: -6, deep: 1, face: Math.atan2(x - G0.x, z - G0.z), rig: R, st: 'rise', t: 0, n: 0, max, hp: Math.max(max * .08, max * (S.kHp ?? 1)), chain: chainMax(), side: 1, crouch: 0, lean: 0, step: 0, foot: 0, hot: 0, hand: [V(), V()], want: [V(), V()], tx: x, tz: z, phase: 0, next: 'slam' };
  king.part = { chain: { king: 1, part: 'chain', type: 'king', name: 'the chain', r: 1.9, x, z, y: 0, get hp() { return king?.chain; }, get max() { return chainMax(); } }, heart: { king: 1, part: 'heart', type: 'king', name: 'the heart', r: 2, x, z, y: 9, get hp() { return king?.hp; }, get max() { return king?.max; } } };
  scene.add(R.g); if (P.x < 500 && mode === 'play') cine = 4.6; play('kingUp', null, 1.1); play('bigsplash', king, 2.4, .6); pop('The Drowned King'); if (!calm) shake = 1.2;
  for (const m of monsters) if (!m.sea) m.stun = Math.max(m.stun, 1.5); poseKing(0);
}
function dropKing() { if (!king) return; king.part.chain.dead = king.part.heart.dead = true; king.rig.light?.dispose?.(); LANE.visible = false; scene.remove(king.rig.g); king = null; if (P.ride) letGo(false); }
const kLocal = (x, y, z) => { const k = king, c = Math.cos(k.face), s = Math.sin(k.face), dx = (x - k.x) / KS, dz = (z - k.z) / KS; return V(dx * c - dz * s, (y - k.y) / KS, dx * s + dz * c); };
const kWorld = (v, out = V()) => { const k = king, c = Math.cos(k.face), s = Math.sin(k.face); return out.set(k.x + (v.x * c + v.z * s) * KS, k.y + v.y * KS, k.z + (-v.x * s + v.z * c) * KS); };
const onTorso = p => { const T = king.rig.torso; return V(...p).applyEuler(T.rotation).add(T.position); };
function setKing(st) { const k = king; k.st = st; k.t = 0; k.hit = 0; }
function hitAround(x, z, r, dmg, what) {        // a blow from something thirty metres tall lands on everything
  if (P.x < 500 && !P.ride && Math.hypot(P.x - x, P.z - z) < r) { if (P.safe > 0) perfect(king); else { hurtPlayer(dmg, { name: what, x, z }); P.vx *= 2; P.vz *= 2; } }
  for (const f of folk) if (f.met && !f.down && !f.inn && Math.hypot(f.x - x, f.z - z) < r) hurtFolk(f, dmg * .6, { x, z });
  for (const m of monsters) if (!m.sea && !m.dead && Math.hypot(m.x - x, m.z - z) < r) hurtMonster(m, 120, (m.x - x) / r, (m.z - z) / r, 9);
  for (const b of [...built]) if (Math.hypot(b.x - x, b.z - z) < r + (b.k === 'shelter' ? 2 : 0)) b.k === 'shelter' ? smash(b, 70) : BUILD[b.k].hp < 1e8 && hurtBuild(b, 95);
  let n = 0; near(x, z, 8, o => { if (n < 4 && o.type && !o.gone && !o.fall && o.rad && !TYPES[o.type].pick && Math.hypot(o.x - x, o.z - z) < r) { n++; fell(o, x, z); } });
  const h = Math.max(0, heightAt(x, z)); puff(x, h + .3, z, h > .1 ? ['#cdb583', '#8f7a55', '#6f5a40'] : ['#e6f6f6', '#b8dcdc'], 46, { w: r * .5, up: 9, sp: 9, s: .26, life: 1.3 }); play('stomp', { x, z }, 2.4, .5); play('kingHit', { x, z }, 1.2); if (!calm) shake = Math.max(shake, clamp(1.1 - Math.hypot(P.x - x, P.z - z) / 60, .15, .8));
}
const kCirc = (() => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), tell('#ee3a22')), b = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 48).rotateX(-Math.PI / 2), tell('#ffb09a')); a.material.opacity = .4; g.add(a, b); g.visible = false; for (const m of g.children) m.renderOrder = 6; scene.add(g); return g; })();
const kRing = (() => { const m = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64).rotateX(-Math.PI / 2), tell('#ffd9a0')); m.visible = false; m.renderOrder = 6; scene.add(m); return m; })();
const rockG = mk([[lumpy(G.ico(1.5, 1), .3, 5), '#6f6a66', [0, 0, 0], undefined, [1.1, .9, 1], 2, STONE], ...barnacles([[.9, .8, .4, .3, 0, -.6], [-.8, .7, -.5, .26, .3, .6]])]), kRock = mesh(rockG); kRock.visible = false; scene.add(kRock);
let wave = null, rock = null;
function shock(x, z, r, dmg) { wave = { x, z, r: 2, max: r, dmg, hit: 0 }; }
function stepKing(dt) {
  if (king.kind) return stepBoss(dt);
  const k = king, T = kingGoal(), R = k.rig; k.t += dt; k.hot = Math.max(0, k.hot - dt * 4); const dx = T.x - k.x, dz = T.z - k.z, d = Math.hypot(dx, dz) || .01, sd = k.side, s2 = 1 - sd; let crouch = 0, lean = .1, move = 0;
  const rest = i => { const s = i ? 1 : -1; return V(s * (.98 + Math.sin(perf * .7) * .03), .62 + Math.sin(perf * .7 + i) * .03, -.12 + Math.sin(k.step + (i ? 3.14 : 0)) * .28); }; for (const i of [0, 1]) k.want[i].copy(rest(i));
  const ground = Math.max(-7, heightAt(k.x, k.z)), handAt = (x, y, z) => kLocal(x, y, z);
  if (k.st === 'rise') { const q = smooth(0, 6.2, k.t); k.deep = 1 - q; crouch = .7 * (1 - smooth(3, 6.4, k.t)); lean = .5 * (1 - smooth(3.4, 6.6, k.t)); if (Math.random() < dt * 26) { const a = rand(6.28); puff(k.x + Math.cos(a) * 6, .4, k.z + Math.sin(a) * 6, ['#f6d2c4', '#d98a78', '#e6f6f6'], 5, { up: 11, sp: 5, s: .28, w: 1 }); } if (!k.hit && k.t > 4.6) { k.hit = 1; play('kingRoar', null, 1.2); if (!calm) shake = .8; } if (k.t > 4.4) { const w = smooth(4.4, 5.4, k.t) * (1 - smooth(6, 7, k.t)); for (const i of [0, 1]) k.want[i].lerp(V(i ? 1.7 : -1.7, 2.5, -.5), w); lean -= .35 * w; } if (k.t > 7.2) setKing('walk'); }
  else if (k.st === 'walk') {
    k.face = turn(k.face, Math.atan2(-dx, -dz), 1 - Math.exp(-dt * 1.5)); const far0 = d > 19; if (far0) move = d > 45 ? 11 : 6.5; else if (d < 11) move = -4;
    if (P.x < 500 && !P.ride && k.t > 1.3 && d < 62 && mode === 'play') { if (d < 22 && k.next !== 'rock') setKing('slam'); else if (k.next === 'rock' && k.t > 2 || k.t > 7) setKing('throw'); }
  } else if (k.st === 'slam') {                  // the marked ground is where the fist comes down; it follows you until the last moment
    const U0 = 1.75, L = k.lock; if (k.t < 1.15) { k.tx = P.x; k.tz = P.z; const l = Math.hypot(k.tx - k.x, k.tz - k.z), m = 20.5; if (l > m) { k.tx = k.x + (k.tx - k.x) / l * m; k.tz = k.z + (k.tz - k.z) / l * m; } k.face = turn(k.face, Math.atan2(k.x - k.tx, k.z - k.tz), 1 - Math.exp(-dt * 2.6)); }
    const gy = Math.max(-.6, heightAt(k.tx, k.tz)), hit = handAt(k.tx, gy + .22 * KS, k.tz), up = V(sd ? .75 : -.75, 3.3, -.15), u = smooth(0, 1.2, k.t), v = clamp((k.t - 1.5) / .25, 0, 1) ** 2, w = smooth(5.6, 6.6, k.t);
    k.want[sd].lerp(up, u).lerp(hit, v * (1 - w)); crouch = lerp(0, .74, v * (1 - w)); lean = lerp(lerp(.1, -.18, u), .72, v * (1 - w));
    kCirc.visible = k.t < U0; kCirc.position.set(k.tx, gy + .15, k.tz); kCirc.scale.set(5, 1, 5); kCirc.children[0].scale.setScalar(Math.max(.05, k.t / U0));
    if (!k.hit && k.t >= U0) { k.hit = 1; hitAround(k.tx, k.tz, 5, 40, 'drowned king'); shock(k.tx, k.tz, 17, 15); k.n++; } if (k.t > 6.6) { k.next = k.n % 3 === 2 ? 'rock' : k.n % 3 === 0 ? 'roar' : 'slam'; if (k.next === 'roar') setKing('roar'); else setKing('walk'); }
  } else if (k.st === 'throw') {
    const u = smooth(0, 1.3, k.t), v = smooth(1.5, 1.95, k.t); k.want[s2].lerp(V(s2 ? .8 : -.8, .3, -1.1), smooth(0, .6, k.t) * (1 - smooth(.6, 1.2, k.t))); k.want[s2].lerp(V(s2 ? .9 : -.9, 3.2, .35), smooth(.6, 1.3, k.t)).lerp(V(s2 ? .2 : -.2, 1.9, -1.9), v).lerp(rest(s2), smooth(2.4, 3.2, k.t)); lean = .1 + .3 * u * (1 - v) * (k.t < .8 ? 1 : -1) + .35 * v * (1 - smooth(2.4, 3.2, k.t)); k.face = turn(k.face, Math.atan2(-dx, -dz), 1 - Math.exp(-dt * 2));
    if (!k.hit && k.t > 1.7) { k.hit = 1; const h = kWorld(k.hand[s2]), b = Math.random() < .35 && built.filter(b => BUILD[b.k].hp < 1e8 && b.k !== 'car' && Math.hypot(b.x - k.x, b.z - k.z) < 60), o = b && b.length ? pick(b) : { x: T.x + P.vx * .9, z: T.z + P.vz * .9 }; rock = { x0: h.x, y0: h.y, z0: h.z, x: o.x, z: o.z, t: 0, L: 1.7 }; kRock.visible = true; play('swing', k, 3, .35); } if (k.t > 3.3) { k.next = 'slam'; setKing('walk'); }
  } else if (k.st === 'roar') { const w = smooth(.2, .9, k.t) * (1 - smooth(2.2, 3, k.t)); for (const i of [0, 1]) k.want[i].lerp(V(i ? 1.75 : -1.75, 2.1, -.6), w); lean = .1 - .4 * w; if (!k.hit && k.t > .7) { k.hit = 1; play('kingRoar', null, 1.1); if (!calm) shake = .7; say('He calls up more of the dead'); for (let i = 0; i < 3 + Math.min(3, S.kings || 0); i++) spawnNear('zombie'); } if (k.t > 3) { k.next = 'slam'; setKing('walk'); } }
  else if (k.st === 'down') {                    // the chain has broken and he is on his knees, with one arm on the ground to climb
    const u = smooth(0, .8, k.t), gy = Math.max(-.6, heightAt(k.tx, k.tz)); crouch = .78 * u; lean = lerp(.72, P.ride ? .16 : .42, smooth(0, 1.4, k.t)); k.want[sd].copy(handAt(k.tx, gy + .16 * KS, k.tz)); k.want[s2].lerp(V(s2 ? .75 : -.75, .16, -.75), u);
    if (P.ride ? P.ride.t > 11 : k.t > 13) { if (P.ride) letGo(true); play('kingRoar', k, 1); k.side = s2; k.chain = chainMax(); k.phase = 0; k.next = 'roar'; k.n++; setKing('roar'); }
  } else if (k.st === 'die') { const u = smooth(0, 1.6, k.t), v = smooth(1.8, 5.4, k.t); crouch = .8 * u; lean = lerp(.3, -.55, smooth(.3, 1.6, k.t)); for (const i of [0, 1]) k.want[i].lerp(V(i ? 1.2 : -1.2, .9, .3), u); k.deep = v * .9; k.hot = 1; if (Math.random() < dt * 30) { const p = kWorld(onTorso([rand(-.5, .5), rand(0, 1.3), -.4])); puff(p.x, p.y, p.z, ['#ff6a3c', '#ffc36b', '#3a4a44'], 4, { lit: 1, up: 6, sp: 5, s: .24, life: 1.4 }); } if (!k.hit && k.t > 1.7) { k.hit = 1; if (!calm) shake = .9; play('collapse', k, 1.6, .6); } if (k.t > 5.8) { wonNight(); return; } }
  else if (k.st === 'leave') { k.face = turn(k.face, Math.atan2(-k.x, -k.z), 1 - Math.exp(-dt * 2)); move = 13; k.deep = smooth(2, 7, k.t); if (k.t > 7) return dropKing(); }
  if (move) { const sp = move * dt; k.x -= Math.sin(k.face) * sp; k.z -= Math.cos(k.face) * sp; k.step += sp * .19; const f = Math.floor(k.step / Math.PI); if (f !== k.foot) { k.foot = f; const s = f % 2 ? 1 : -1, x = k.x + Math.cos(k.face) * s * 2.6 - Math.sin(k.face) * 3, z = k.z - Math.sin(k.face) * s * 2.6 - Math.cos(k.face) * 3, h = heightAt(x, z); play('stomp', { x, z }, 2, .45); if (!calm) shake = Math.max(shake, clamp(.45 - d / 130, 0, .4)); puff(x, Math.max(0, h) + .2, z, h > .1 ? ['#cdb583', '#8f7a55'] : ['#f1d6cc', '#e6f6f6'], 18, { up: 6, sp: 6, s: .24, w: 1.4 }); let n = 0; near(x, z, 4, o => { if (n < 3 && o.type && !o.gone && !o.fall && o.rad && !TYPES[o.type].pick && Math.hypot(o.x - x, o.z - z) < 4) { n++; fell(o, k.x, k.z); } }); } }
  k.y = lerp(k.y, ground, 1 - Math.exp(-dt * 2.2)); k.crouch = lerp(k.crouch, crouch, 1 - Math.exp(-dt * 9)); k.lean = lerp(k.lean, lean, 1 - Math.exp(-dt * 9)); poseKing(dt); if (k.st !== 'leave' && k.st !== 'die') S.kHp = Math.max(.01, k.hp / k.max);
}
function poseKing(dt) {
  const k = king, R = k.rig, g = R.g, sink = k.deep * (k.st === 'die' ? 24 : 33), sway = Math.sin(k.step) * .05, br = Math.sin(perf * 1.3); g.position.set(k.x, k.y - sink, k.z); g.rotation.y = k.face; const hip = HIP - k.crouch + Math.abs(Math.sin(k.step)) * .03;
  R.torso.position.set(0, hip, k.crouch * .1); R.torso.rotation.set(-k.lean, sway, -sway * .7); R.torso.scale.set(1 + br * .008, 1, 1 + br * .014); const look = k.st === 'rise' || k.st === 'roar' ? .1 : .3; R.head.rotation.set(-look + k.lean * .8 + (k.st === 'roar' || k.st === 'rise' && k.t > 4.4 ? .5 * smooth(0, 1, k.t % 9 - .2) : 0), Math.sin(perf * .6) * .08, 0);
  for (const i of [0, 1]) {
    const s = i ? 1 : -1, sh = onTorso([s * SHO[0], SHO[1], SHO[2]]), e = 1 - Math.exp(-dt * (k.st === 'slam' && k.t > 1.45 && k.t < 2.2 ? 60 : 8)); dt ? k.hand[i].lerp(k.want[i], e) : k.hand[i].copy(k.want[i]);
    const c = k.hand[i], end = limb(R['up' + i], R['fo' + i], sh, c, UP, FORE, V(s * .9, -.1, .55)), H = R['ha' + i]; H.position.copy(end); k['end' + i] = (k['end' + i] || V()).copy(end); const flat = k.crouch > .4 && i === k.side || k.st === 'down' ? 1 : 0; H.quaternion.copy(R['fo' + i].quaternion); if (flat) H.quaternion.slerp(Q.setFromEuler(E.set(-1.45, 0, 0)), smooth(.4, .7, k.crouch));
    const a = k.step + (i ? 0 : 3.14), fl = V(s * .3, hip, k.crouch * .1), kneel = smooth(.35, .7, k.crouch), fx = Math.sin(a) * .34, fy = Math.max(0, Math.cos(a)) * .22 * clamp(Math.abs(Math.sin(k.step * 2)) + .3, 0, 1) * (k.st === 'walk' || k.st === 'leave' ? 1 : 0);
    limb(R['th' + i], R['sh' + i], fl, V(s * .34, fy + .05, lerp(fx, i === k.side ? .75 : -.25, kneel)), LEG, LEG, V(0, .1, -1));
  }
  const ok = k.chain > 0 && !['down', 'die'].includes(k.st); R.cuff.visible = ok; if (ok && R.cuff.parent !== R['fo' + k.side]) R['fo' + k.side].add(R.cuff); const free = k.st === 'slam' && k.t > 1.75 && k.t < 5.7; R.lock.material.color.set(free ? (Math.sin(perf * 12) > 0 ? '#fff0b8' : '#ff9a2e') : '#a8662a');
  const beat = Math.pow(Math.max(0, Math.sin(perf * (k.hp < k.max * .35 ? 9 : 5))), 6); R.heart.scale.setScalar(1 + beat * .14 + k.hot * .12); { const m = R.heart.children[0].material; m.emissive.set('#e02a0c').lerp(PC.set('#ffd890'), clamp(beat * .25 + k.hot * .8, 0, 1)); m.emissiveIntensity = .45 + beat * .35 + k.hot * .6; } R.light.intensity = (P.ride || k.st === 'down' ? 260 : 150) * (.7 + beat * .6);
  const h = kWorld(onTorso(HEART)), a = k.part.heart; a.x = h.x; a.y = h.y - 1 - sink; a.z = h.z; const c = kWorld(k['end' + k.side].clone()), q = k.part.chain; q.x = lerp(k.tx, c.x, .5); q.z = lerp(k.tz, c.z, .5); q.y = heightAt(q.x, q.z);
}
function stepShock(dt) {                         // the ring that runs out from a slam: jump it or roll through it
  if (wave) { const w = wave; w.r += dt * 13; const h = Math.max(-.3, heightAt(w.x, w.z)); kRing.visible = true; kRing.position.set(w.x, Math.max(h, Math.min(P.y, h + 3)) + .2, w.z); kRing.scale.set(w.r, 1, w.r); kRing.material.opacity = .85 * (1 - w.r / w.max); const d = Math.hypot(P.x - w.x, P.z - w.z); for (let i = 0; i < 2; i++) { const a = rand(6.28), x = w.x + Math.cos(a) * w.r, z = w.z + Math.sin(a) * w.r, y = heightAt(x, z); puff(x, Math.max(0, y) + .1, z, y > 0 ? '#cdb583' : '#e6f6f6', 2, { up: 3, s: .14 }); }
    if (!w.hit && Math.abs(d - w.r) < 1 && d > 4.5 && P.x < 500 && !P.ride) { w.hit = 1; if (P.safe > 0) perfect(king); else if (P.ground) hurtPlayer(w.dmg, { name: king?.nm || 'drowned king', x: w.x, z: w.z }); } if (w.r > w.max) { wave = null; kRing.visible = false; } }
  if (rock) { const r = rock; r.t += dt / r.L; const u = Math.min(1, r.t), y1 = Math.max(0, heightAt(r.x, r.z)); kRock.position.set(lerp(r.x0, r.x, u), lerp(r.y0, y1, u) + Math.sin(u * 3.14) * 9, lerp(r.z0, r.z, u)); kRock.rotation.set(perf * 4, perf * 3, 0); kCirc.visible = true; kCirc.position.set(r.x, y1 + .15, r.z); kCirc.scale.set(3.6, 1, 3.6); kCirc.children[0].scale.setScalar(Math.max(.05, u)); if (u >= 1) { hitAround(r.x, r.z, 3.6, 30, 'rock thrown by the drowned king'); kRock.visible = kCirc.visible = false; rock = null; } }
  else if (king?.st !== 'slam' && !king?.circ) kCirc.visible = false;
}
function hurtKing(o, d, far0) {                  // o is the part that was hit; from a distance the ribs stop most of it
  if (king?.kind) return hurtBoss(o, d, far0);
  if (S.truth) d *= 1.25;
  if (far0 && o.part === 'heart' && king?.st !== 'down') d *= .3;
  const k = king; if (!k || o.dead || k.st === 'die' || k.st === 'rise' || k.st === 'leave') return; const x = o.part === 'heart' ? o.x : P.x - Math.sin(P.face) * 1.4, z = o.part === 'heart' ? o.z : P.z - Math.cos(P.face) * 1.4, y = o.part === 'heart' ? o.y + 1 : P.y + 1; k.hot = 1;
  if (o.part === 'chain') { k.chain -= d; play('metal', { x, z }, 1.3, .7); puff(x, y, z, ['#ffe2a8', '#ffb52e', '#fff'], 14, { lit: 1, sp: 5, up: 4, s: .06, life: .5 }); if (k.chain <= 0) { k.chain = 0; setKing('down'); k.phase = 0; play('kingBreak', { x, z }, 1.3); play('kingRoar', k, .9, 1.2); pop('Chain broken'); say('Climb his arm and strike the heart!'); if (!calm) { shake = .5; slowT = .6; } } return; }
  k.hp -= d; k.phase += d; play('hit', { x, z }, 1.3, .6); if (P.ride) play('kingHurt', null, .7); puff(x, y, z, ['#ff6a3c', '#ffc36b', '#7a1a10'], 14, { lit: 1, sp: 5, up: 3, s: .13, life: .8 }); S.kHp = Math.max(.01, k.hp / k.max);
  if (k.hp <= 0) { k.hp = 0; if (P.ride) letGo(true); setKing('die'); play('kingRoar', null, 1.2, .75); pop('The King falls'); slowT = calm ? 0 : 1.1; wave = null; rock = null; kRing.visible = kRock.visible = kCirc.visible = false; }
  else if (P.ride && k.phase > k.max * .37) { say('He shakes you off!'); P.ride.t = 99; }
}
/* climbing him */
function grabArm() { const k = king; if (!k || k.st !== 'down') return; P.ride = { t: 0, up: 1 }; P.charge = P.roll = 0; pending = null; P.swing = 0; k.t = 0; play('leaves', null, 1, .6); say(touching ? 'Hit the heart! Tap jump to let go' : 'Hit the heart! Space to let go'); }
function rideKing(dt) {
  const k = king, r = P.ride; if (!k) return letGo(false); r.t += dt; const hand = kWorld(k['end' + k.side].clone()), el = kWorld(k.rig['fo' + k.side].position.clone()), sh = kWorld(onTorso([(k.side ? 1 : -1) * SHO[0] * .8, SHO[1] + .16, -.1])), led = kWorld(onTorso([LEDGE[0], LEDGE[1] + .02, LEDGE[2]])), pts = [V(P.x, P.y, P.z), hand, el, sh, led], L = 2.6;
  if (r.t < L) { if (!r.p0) r.p0 = pts[0].clone(); pts[0] = r.p0; el.y += 1; hand.y += .8; const q = r.t / L * 4, i = Math.min(3, Math.floor(q)), u = smooth(0, 1, q - i), p = pts[i].clone().lerp(pts[i + 1], u); if (i === 3) p.y += Math.sin(u * 3.14) * 1.2; P.moving = 5; P.step += dt * 13; P.face = turn(P.face, i < 3 ? Math.atan2(P.x - pts[i + 1].x, P.z - pts[i + 1].z) : k.face + Math.PI, 1 - Math.exp(-dt * 10)); P.x = p.x; P.y = p.y; P.z = p.z; if (Math.random() < dt * 8) play('rock', null, .8); }
  else { P.x = led.x; P.y = led.y; P.z = led.z; P.moving = 0; P.face = k.face + Math.PI; r.up = 0; if (input.jump()) return letGo(true); }
  if (r.t < L + .5) { view.yaw = turn(view.yaw, k.face + Math.PI + (r.t < L ? .5 : 0), 1 - Math.exp(-dt * 4)); view.pitch = lerp(view.pitch, -.12, 1 - Math.exp(-dt * 3)); } P.vx = P.vz = P.vy = 0; P.ground = true; P.swim = false; P.top = P.y; P.wasSwim = false; S.stam = Math.min(100, S.stam + 12 * dt);
}
function letGo(fling) { const k = king; P.ride = null; P.ground = false; P.vy = fling ? 5 : 0; P.top = P.y; P.soft = 1; if (k && fling) { const l = Math.hypot(P.x, P.z) || 1; P.vx = -P.x / l * 11; P.vz = -P.z / l * 11; P.vy = 7; } P.charge = 0; pending = null; }
/* the night itself */
function wonNight() {
  const B = foe(); dropKing(); S.kings = (S.kings || 0) + 1; S.redDone = S.day; S.kHp = undefined; const first = !S.has.tide; S.has.tide = (S.has.tide || 0) + 1; S.felled = 1; for (const m of monsters) if (!m.sea) dropMonster(m, true); monsters = monsters.filter(m => m.sea); spawnLeft = waveLeft = 0; give({ gold: 5 }); play('treasure', null, 1.4); hudDirty = true; trophy(B?.trophy || 'king'); if (partsDue()) say(`Take a piece of ${B?.it || 'him'} with the star button.`);
  pop('Red Tide broken'); say(first ? 'You took the Tide Heart. Heavy blows now send out a wave that throws back everything near you.' : 'The Tide Heart grows stronger.'); for (const f of folk) if (f.met) feel(f, 25); if (folk.some(friend)) { S.feast = 1; say('This calls for a feast. Bring hot meals to the camp fire tomorrow.'); } save(); if (S.daily) setTimeout(() => { if (S.daily && mode === 'play') endDaily('won'); }, 3500);
}
function tideWave() {                            // the trophy: a heavy blow that lands sends a ring through the crowd
  const r = 5 + Math.min(3, S.has.tide), d = 18 + 12 * S.has.tide; tideRing.t = 0; tideRing.r = r; tideRing.m.position.set(P.x, P.y + .25, P.z); play('stroke', null, 1.6, .6); play('stomp', null, 1.2, .9);
  for (const m of [...monsters]) if (!m.sea && !m.dead && !m.climb && far(m, P) < r && Math.abs(m.y - P.y) < 3 && !mobWalled(m)) { const l = far(m, P) || .1; hurtMonster(m, d, (m.x - P.x) / l, (m.z - P.z) / l, 11); if (!m.dead && m.type === 'zombie') { m.down = 1.5; m.stun = 1.5; } }
}
const tideRing = { t: 9, r: 6, m: (() => { const m = new THREE.Mesh(new THREE.RingGeometry(.72, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe6ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.visible = false; scene.add(m); return m; })() };
function spawnShore(type) {                      // up out of the shallows on your side of the island, when that is close enough to matter
  if (P.x > 500) return spawnNear(type); const a = Math.atan2(P.z, P.x) + rand(-.28, .28); let d = Math.hypot(P.x, P.z) * .8; while (d < 205 && heightAt(Math.cos(a) * d, Math.sin(a) * d) > -.2) d += 1; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - P.x, z - P.z) > 58 || Math.hypot(x - P.x, z - P.z) < 9 || heightAt(x, z) < -1.2) return spawnNear(type); const m = addMonster(type, x, z); puff(x, .1, z, ['#f1c6b8', '#e6f6f6'], 16, { up: 5, sp: 2 }); if (m.type === 'zombie') m.sp = Math.max(m.sp, 3.2); return true;
}
function stepRed(g, dt) {                        // g is game time, dt is real time, so that he can move while the world holds its breath
  const day = redDay(), n = isNight(), on = day && n; redK = lerp(redK, (on ? 1 : day && S.t > .66 && S.t < .8 ? smooth(.66, .785, S.t) * .8 : 0) * (king?.st === 'die' ? 1 - smooth(2, 5.6, king.t) : 1), 1 - Math.exp(-dt * .9));
  const w = on ? waveNow() : -1; tideK = lerp(tideK, day && (S.t > .7 && !n || on && w < 2) ? smooth(.7, .77, S.t < .5 ? 1 : S.t) : 0, 1 - Math.exp(-dt * (w === 2 ? 1.6 : .6))); $('when').classList.toggle('red', day);
  if (day && !n && S.t > .55 && S.t < .785 && (fleeIn -= dt) < 0) { fleeIn = 1.2; if (S.fled !== S.day) { S.fled = S.day; say('The animals are running from the shore.'); play('gull', null, 1); } for (const b of boars) if (b.scare <= 0 && b.kind !== 'crab' && Math.hypot(b.x, b.z) > 70 && Math.random() < .5) { b.scare = rand(3, 5); b.fx = b.x * 1.2; b.fz = b.z * 1.2; b.turnT = 0; } }
  if (day && S.t > .72 && !n && S.ebb !== S.day) { S.ebb = S.day; say('The sea is pulling back.'); play('kingUp', null, .5); }
  if (on && w !== waveWas) { waveWas = w; waveIn = 1.5; waveLeft = Math.round([9 + Math.min(8, S.day), 6 + Math.min(6, S.day >> 1), 99][w] * rules().n); if (w < 2) { pop('Wave ' + (w + 1)); say(waveText(w) + '.'); } play('kingHorn', null, 1); if (w === 2 && !king) raiseKing(); } if (!on) waveWas = -1;
  if (on && mode === 'play' && (!king || king.st !== 'die') && waveLeft > 0 && (waveIn -= g) < 0 && monsters.filter(m => !m.sea).length < (w === 2 ? king?.kind ? 3 : 5 : 11) * Math.min(1.2, rules().n)) { const t = w === 1 && Math.random() < .75 ? 'crawler' : w === 0 && Math.random() < .12 ? 'brute' : 'zombie'; if ((w === 1 ? spawnNear(t) : spawnShore(t))) waveLeft--; waveIn = w === 2 ? rand(8, 12) : rand(2.4, 4.6); }
  if (king) { if (!on && king.st !== 'leave' && king.st !== 'die') { if (P.ride) letGo(true); setKing('leave'); say(foe()?.back || 'The King walks back into the sea. He will return.'); S.kHp = undefined; } if (g > 0) stepKing(cine > 0 ? dt : watchT > 0 ? g * .15 : g); }
  stepShock(g); if (tideRing.t < .5) { tideRing.t += g; const u = tideRing.t / .5; tideRing.m.visible = u < 1; tideRing.m.scale.setScalar(Math.max(.1, tideRing.r * smooth(0, 1, u))); tideRing.m.material.opacity = .8 * (1 - u); }
  for (const f of burning) { f.t -= g; if ((f.n -= g) < 0 && !f.m.dead) { f.n = .5; hurtMonster(f.m, 7, 0, 0, 0); } if (!f.m.dead && Math.random() < g * 22) puff(f.m.x, f.m.y + rand(.4, 1.5), f.m.z, ['#ffb52e', '#ff6a1f'], 1, { lit: 1, up: 2, g: -1, s: .1 }); } burning = burning.filter(f => f.t > 0 && !f.m.dead);
  for (const b of built) { if (b.k === 'ballista') stepBallista(b, g); else if (b.k === 'bell') stepBell(b, g); }
}
function drawBoss() {
  const on = redNight() && mode === 'play', b = $('boss'); b.hidden = !on; if (!on) return; const w = waveNow(), k = king, t = k?.kind ? bossTip() : k ? k.st === 'rise' ? 'He rises' : k.st === 'down' && !P.ride ? 'Climb his arm!' : P.ride ? 'Strike the heart!' : k.st === 'slam' && k.t > 1.75 && k.t < 5.7 ? 'Hit the chain on his wrist!' : '' : ''; $('boN').textContent = k ? foe()?.king || 'The Drowned King' : `Wave ${w + 1} of 3`; $('boT').textContent = k ? t : waveText(w); $('boB').hidden = !k; if (k) $('boB').firstChild.style.width = k.hp / k.max * 100 + '%';
}
function redSky() {                              // called at the end of light()
  const q = U.uRed.value = redK * (P.x > 500 ? 0 : 1); if (q < .01) return; const mx = (v, a, b, c) => v.set(lerp(v.x, a, q), lerp(v.y, b, q), lerp(v.z, c, q)); mx(U.uTop.value, .13, .015, .03); mx(U.uHor.value, .62, .12, .07); mx(U.uSunC.value, 1, .35, .2); const h = U.uHor.value; if (camera.position.y > sea.position.y) { scene.fog.color.setRGB(h.x, h.y, h.z, THREE.SRGBColorSpace); U.uFar.value = scene.fog.far = lerp(scene.fog.far, 230, q); U.uNear.value = scene.fog.near = lerp(scene.fog.near, 24, q); }
  sun.color.lerp(PC.set('#ff9a78'), q * .8); sun.intensity = lerp(sun.intensity, 2.3, q); hemi.color.lerp(PC.set('#d77a68'), q * .75); hemi.groundColor.lerp(PC.set('#4a2a2a'), q * .6); hemi.intensity = lerp(hemi.intensity, 1.9, q);
}
/* defences */
function stepBallista(b, dt) {
  b.load = Math.max(0, (b.load || 0) - dt); const m = aimOf(b); if (m) { const a = Math.atan2(b.x - m.x, b.z - m.z), y = (m.king ? m.y : m.y + .8) - b.y - 1.1; b.aim = turn(b.aim ?? b.ry, a, 1 - Math.exp(-dt * 6)); b.tip = lerp(b.tip || 0, Math.atan2(y, far(m, b)), 1 - Math.exp(-dt * 6)); } b.head.rotation.set(b.tip || 0, (b.aim ?? b.ry) - b.ry, 0); b.bolt.visible = b.load < .6;
}
const chainOpen = () => king?.st === 'slam' && king.t > 1.75 && king.t < 5.4;
function aimOf(b) { if (chainOpen() && far(king.part.chain, b) < 50) return king.part.chain; if (king && !['rise', 'leave', 'die'].includes(king.st) && far(king.part.heart, b) < 65) return king.part.heart; let t = null, d = 42; for (const m of monsters) if (!m.sea && !m.dead && m.rise > .5 && far(m, b) < d) { d = far(m, b); t = m; } return t; }
function fireBallista(b) {
  if (b.load > 0) return; const m = aimOf(b); if (!m) return say('Nothing to shoot at'); if (!count('wood')) return say('It needs 1 wood for a bolt'); pay({ wood: 1 }); hudDirty = true; b.load = 3; const a = new THREE.Mesh(boltGeo, vc); a.position.set(b.x, b.y + 1.15, b.z); scene.add(a); shots.push({ a, m, t: 0, dmg: m.king ? 150 : 190, over: 1, v: 48 }); play('bow', b, 1.6, .5); play('thunk', b, 1.2, .6); if (!calm) shake = Math.max(shake, .15);
}
function ringBell(b) { b.rung = 1.6; b.quiet = 14; play('bell', b, 1.5); let n = 0; for (const f of folk) if (f.met && !f.down && f.job !== 'wary' && far(f, b) < 120) { f.inn = null; f.call = 26; f.callAt = b; n++; } return n; }
function stepBell(b, dt) {
  b.rung = Math.max(0, (b.rung || 0) - dt); b.quiet = Math.max(0, (b.quiet || 0) - dt); b.head.rotation.z = Math.sin(b.rung * 9) * .5 * b.rung;
  if (b.quiet <= 0 && P.x < 500 && (monsters.some(m => !m.sea && !m.dead && far(m, b) < 20) || redDay() && S.t > .77 && S.t < .79)) { ringBell(b); b.quiet = 40; if (far(b, P) < 90) say('The bell is ringing. Something is coming.'); }
}
function manWalls(f, dt) {                       // on a Red Tide, or when the bell rings, your people stand by the walls and shoot
  if (f.call > 0) f.call -= dt; if (!(redNight() || f.call > 0) || f.job === 'wary' || f.fol || P.x > 500) return false; f.inn = null; const c = f.call > 0 && built.includes(f.callAt) ? f.callAt : campAt(), i = folk.indexOf(f), w = built.filter(b => (b.k === 'wall' || b.k === 'gate') && far(b, c) < 18); let x, z;
  if (w.length) { const b = w[Math.floor((i + .5) / folk.length * w.length) % w.length], l = far(b, c) || 1; x = b.x + (c.x - b.x) / l * 1.4; z = b.z + (c.z - b.z) / l * 1.4; } else { x = c.x + Math.cos(i * 1.7) * 5; z = c.z + Math.sin(i * 1.7) * 5; }
  const there = walk(f, x, z, dt, 4.2, 1), k = king && !['rise', 'leave', 'die'].includes(king.st) && far(king.part.heart, f) < 60 ? king.part.heart : null; let m = null, d = 24; for (const q of monsters) if (!q.sea && !q.dead && q.rise >= 1 && far(q, f) < d) { d = far(q, f); m = q; } const t = m || k;
  if (there && t) { f.held = ''; f.face = turn(f.face, Math.atan2(f.x - t.x, f.z - t.z), .2); if ((f.shotT = (f.shotT ?? rand(2)) - dt) < 0) { f.shotT = rand(1.9, 2.8); f.swing = 1; const a = new THREE.Mesh(arrowGeo, vc); a.position.set(f.x, f.y + 1.4, f.z); scene.add(a); shots.push({ a, m: t, t: 0, dmg: 12 * (f.trust >= 80 ? 1.35 : 1), over: 1, by: f }); play('bow', f, .7); } } return true;
}
const boltGeo = mk([[G.cyl(.035, .035, 1.7, 7), '#a17a4e', [0, 0, 0], [1.57, 0, 0]], [G.cone(.08, .28, 6), '#a9adb0', [0, 0, -.95], [-1.57, 0, 0]], ...[0, 1.57].map(r => [G.box(.24, .012, .3), '#8a3f33', [0, 0, .7], [0, 0, r]])]);
buildGeo.ballista0 = mk([...[-1, 1].flatMap(s => [[G.box(.14, .14, 1.7), '#6f543b', [s * .42, .12, 0]], [G.box(.12, .95, .12), '#8d6841', [s * .28, .58, 0], [0, 0, s * .22]]]), ...[-.6, .6].map(z => [G.box(1, .12, .16), '#7a5836', [0, .14, z]]), [G.cyl(.1, .12, .5, 10), '#5d4631', [0, .85, 0]]]);
const ballHead = mk([[G.box(.18, .14, 1.9), '#8d6841', [0, 0, -.1]], [G.box(.3, .2, .4), '#6f543b', [0, 0, -.7]], ...[-1, 1].flatMap(s => [bone([s * .1, 0, -.75], [s * .62, 0, -.82], .06, .05, '#a17a4e', WOOD, 7), bone([s * .62, 0, -.82], [s * 1.05, 0, -.52], .05, .025, '#a17a4e', WOOD, 7), bone([s * 1.05, 0, -.52], [0, .07, .55], .012, .012, '#d8cfae', CLOTH, 5)]), [G.cyl(.06, .06, .5, 8), '#5b5f60', [0, -.02, .72], [0, 0, 1.57], undefined, undefined, METAL], ...[-1, 1].map(s => [G.box(.04, .3, .04), '#a17a4e', [s * .27, 0, .72], [.5, 0, 0]])]);
buildGeo.bell0 = mk([...[-1, 1].flatMap(s => [bone([s * .6, 0, .3], [s * .5, 2.3, 0], .07, .06, '#8d6841', WOOD, 8), bone([s * .6, 0, -.3], [s * .5, 2.3, 0], .07, .06, '#7a5836', WOOD, 8)]), [G.cyl(.06, .06, 1.35, 8), '#a17a4e', [0, 2.28, 0], [0, 0, 1.57]]]);
const bellHead = mk([[new THREE.LatheGeometry([[.02, 0], [.12, -.02], [.17, -.12], [.19, -.3], [.24, -.42], [.31, -.5], [.29, -.52], [.2, -.42]].map(p => new THREE.Vector2(...p)), 20), '#b08a3c', [0, -.06, 0], undefined, undefined, true, METAL], [G.ball(.06, 8, 6), '#4a4035', [0, -.52, 0], undefined, undefined, true, METAL], [G.cyl(.015, .015, .5, 6), '#4a4035', [0, -.3, 0], undefined, undefined, true, METAL]]);
const joined = (a, b, y) => { const m = b.clone().translate(0, y, 0), o = new THREE.BufferGeometry(); for (const n of Object.keys(a.attributes)) { const s = a.attributes[n].itemSize, A = a.attributes[n].array, B = m.attributes[n].array, c = new Float32Array(A.length + B.length); c.set(A); c.set(B, A.length); o.setAttribute(n, new THREE.BufferAttribute(c, s)); } return o; };
buildGeo.ballista = joined(buildGeo.ballista0, ballHead, 1.12); buildGeo.bell = joined(buildGeo.bell0, bellHead, 2.2);

/* ---------- gathering and using things ---------- */
const NAMES = { glider: 'Glider', raft: 'Raft', shovel: 'Shovel', pick: 'Pickaxe', coal: 'Coal', copper: 'Copper', gold: 'Gold', cspear: 'Copper spear', gsword: 'Gold sword', bow: 'Bow', arrow: 'Arrows', farrow: 'Fire arrows', lantern: 'Lantern', stew: 'Stew', water: 'Water flask', axe: 'Basic axe', sharp: 'Sharp axe', spear: 'Spear', torch: 'Torch', wool: 'Wool', wood: 'Wood', stone: 'Stone', fibre: 'Fibre', fruit: 'Fruit', coconut: 'Coconut', gear: 'Old gear', meat: 'Raw meat', fish: 'Raw fish', cooked: 'Meal', hide: 'Hide', bandage: 'Bandage' };
const STACK = { shovel: 1, water: 1, axe: 1, sharp: 1, spear: 1, pick: 1, cspear: 1, gsword: 1, bow: 1, lantern: 1, stew: 5, torch: 1, fruit: 10, coconut: 10, meat: 10, fish: 10, cooked: 10, bandage: 10 }, FLASK = 5, stackOf = k => STACK[k] || 20;
const hasLight = () => has('torch') || has('lantern');
const chestsNear = () => built.filter(b => b.k === 'chest' && Math.hypot(b.x - P.x, b.z - P.z) < 12);
const has = k => S.pack.some(s => s && s.k === k), sum = (l, k) => l.reduce((a, s) => a + (s && s.k === k ? s.n : 0), 0);
const count = k => sum(S.pack, k) + chestsNear().reduce((a, c) => a + sum(c.items, k), 0);   // chests close by count for crafting
function stow(list, k, n) {                    // fills matching stacks, then empty slots; returns what did not fit
  if (k === 'water') { const i = list.indexOf(null); if (i < 0) return n; list[i] = { k, n }; return 0; }
  for (const s of list) if (n && s && s.k === k && s.n < stackOf(k)) { const m = Math.min(n, stackOf(k) - s.n); s.n += m; n -= m; }
  for (let i = 0; i < list.length && n > 0; i++) if (!list[i]) { const m = Math.min(n, stackOf(k)); list[i] = { k, n: m }; n -= m; } return n;
}
function pull(list, k, n) { for (let i = list.length - 1; i >= 0 && n > 0; i--) { const s = list[i]; if (s && s.k === k) { const m = Math.min(n, s.n); s.n -= m; n -= m; if (!s.n) list[i] = null; } } return n; }
function addDrop(k, n, x, z, y) { const m = mesh(['meat', 'fish', 'cooked'].includes(k) ? meatGeo : buildGeo.sack), d = { drop: 1, k, n, x, z, m }; d.y = footAt(x, z, y ?? -99); m.position.set(x, d.y, z); m.rotation.y = rand(6); world.add(m); drops.push(d); return d; }
function give(o) {
  const got = []; let full = false;
  for (const k in o) { const left = stow(S.pack, k, o[k]); if (o[k] > left) got.push(`+${o[k] - left} ${NAMES[k].toLowerCase()}`); if (left) { full = true; addDrop(k, left, P.x + rand(-1, 1), P.z + rand(-1, 1), P.y); } }
  if (got.length) { say(got.join(', ')); sfx.take(); } if (full) say('Backpack full. The rest is on the ground.'); hudDirty = true;
}
const can = c => Object.entries(c).every(([k, n]) => count(k) >= n);
const pay = c => { for (const k in c) { let n = pull(S.pack, k, c[k]); for (const b of chestsNear()) n = pull(b.items, k, n); } hudDirty = true; };
const STAGES = [{ cost: { wood: 24, copper: 6 }, label: 'Build the hull', done: 'The hull is finished' }, { cost: { wood: 12, fibre: 8 }, label: 'Raise the mast', done: 'The mast is up' }, { cost: { wool: 8, fibre: 6 }, label: 'Sew the sail', done: 'The sail is ready' }, { cost: { coconut: 5, cooked: 3 }, label: 'Load supplies', done: 'The boat is ready to sail' }];
const needs = () => Object.fromEntries(Object.entries(STAGES[S.stage].cost).map(([k, n]) => [k, n - (S.put[k] || 0)]).filter(e => e[1] > 0));
const costText = c => Object.entries(c).map(([k, n]) => `${n} ${NAMES[k].toLowerCase()}`).join(', ');
function findTarget() {
  if (P.car) return { o: P.car, x: P.car.x, z: P.car.z, kind: 'exit', label: P.car.fuel > 0 ? 'Get out' : 'Out of coal. Get out', bar: P.car.fuel / COAL_MAX, noRing: 1 };
  if (P.fly) return P.fly === 'zip' ? null : { o: P, x: P.x, z: P.z, kind: 'off', label: flyLabel(), noRing: 1 };
  const fx = -Math.sin(view.yaw), fz = -Math.cos(view.yaw), hx = -Math.sin(P.face), hz = -Math.cos(P.face); let best = null, bs = 1e9;
  const test = (o, x, z, rad, range, t, bias = 0) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) - rad; if (d > range) return; const l = Math.hypot(dx, dz) || .01, a = Math.max((dx * fx + dz * fz) / l * .9, (dx * hx + dz * hz) / l); if (a < (d > 3.5 ? .72 : .1) && d > .5) return; const s = d - a * 1.3 + bias; if (s < bs) { bs = s; best = { o, x, z, ...t() }; } };
  if (P.ride) { const o = king?.part.heart; return P.ride.up || !o ? null : { o, x: o.x, z: o.z, kind: 'mob', label: 'Strike the heart', noRing: 1 }; }
  const wp = weapon(), reach = WEAPON[wp]?.reach ?? 1.7, shoot = wp === 'bow' ? 17 : 0;
  if (king?.kind && P.x < 500 && wp !== 'bow') { const b = bossAim(reach); if (b) return b; }
  if (king && P.x < 500) { const c = king.part.chain, e = king.part.heart; if (king.st === 'down') { if (far(c, P) < 6.5) return { o: c, x: c.x, z: c.z, kind: 'climb', label: 'Climb his arm', noRing: 1 }; } else if (king.st === 'slam' && king.t > 1.75 && king.t < 5.7 && far(c, P) < 5.4) return { o: c, x: c.x, z: c.z, kind: 'mob', label: 'Break the chain', bar: c.hp / c.max, noRing: 1 };
    if (shoot && !['rise', 'die', 'leave'].includes(king.st) && far(e, P) < 48 && (e.x - P.x) * fx + (e.z - P.z) * fz > far(e, P) * .8 && !monsters.some(m => !m.sea && far(m, P) < 9)) return { o: e, x: e.x, z: e.z, kind: 'mob', label: king.kind ? `Shoot the ${king.nm}` : 'Shoot the heart', noRing: 1 }; }
  for (const m of monsters) if (m.rise > .5 && !mobWalled(m)) test(m, m.x, m.z, m.r, shoot || reach + .5, () => ({ kind: 'mob', label: 'Attack ' + m.name, bar: m.hp / m.max }), -20);
  for (const b of boars) if (!b.sheep) b.kind === 'crab' && !shoot ? test(b, b.x, b.z, b.r, 1.7, () => ({ kind: 'crab', label: 'Catch crab' }), -2) : test(b, b.x, b.z, b.r, shoot || reach + .2, () => ({ kind: 'mob', label: 'Hunt ' + KIN[b.kind].name, bar: b.hp / b.max }), -5); else if (!b.shorn) test(b, b.x, b.z, b.r, 1.6, () => ({ kind: 'shear', label: 'Shear sheep' }), -3);
  if (skeeter && Math.abs(skeeter.y - P.y - 1.5) < 1.2 && Math.hypot(skeeter.x - P.x, skeeter.z - P.z) < 2.1 && !(best && best.kind === 'mob')) return { o: skeeter, x: skeeter.x, z: skeeter.z, kind: 'swat', label: 'Swat the mosquito', noRing: 1 };
  for (const d of drops) if (Math.abs((d.y ?? P.y) - P.y) < 3 || !halls.length) test(d, d.x, d.z, .3, 1.5, () => ({ kind: 'drop', label: `Pick up ${d.n} ${NAMES[d.k].toLowerCase()}` }), .2);
  near(P.x, P.z, 4, o => { if (o.type && !o.gone && !o.fall) test(o, o.x, o.z, o.rad || .3, 1.5, () => ({ kind: 'res', label: TYPES[o.type].label, bar: o.hp < TYPES[o.type].hp ? o.hp / TYPES[o.type].hp : null })); });
  for (const b of built) {
    if (b.k === 'fire') test(b, b.x, b.z, .5, 1.8, () => count('meat') || count('fish') ? { kind: 'cook', label: b.fuel > 0 ? count('meat') ? 'Cook meat' : 'Cook fish' : 'Relight with 1 wood' } : { kind: 'fuel', label: b.fuel > 0 ? 'Add wood to fire' : 'Relight with 1 wood', bar: b.fuel / 400 }, -.5);
    else if (b.k === 'bed' || b.k === 'mat') test(b, b.x, b.z, .8, 1.5, () => ({ kind: 'rest', label: isNight() ? 'Sleep until dawn' : 'Rest until dusk' }));
    else if (b.k === 'furnace') test(b, b.x, b.z, .7, 1.5, () => ({ kind: 'furn', label: 'Use furnace' }));
    else if (b.k === 'barrel') test(b, b.x, b.z, .4, 1.4, () => ({ kind: 'barrel', label: b.n ? 'Drink rainwater' : 'Barrel is empty until dawn or rain', bar: b.n / 6 }));
    else if (b.k === 'shelter') { const [x, z] = outOf(b, 0, SHACK.D); test(b, x, z, .4, 1.3, () => b.frame < frameOf(b) * .8 && !monsters.some(m => !m.sea) ? { kind: 'prop', label: 'Repair house with 2 wood', bar: b.frame / frameOf(b) } : b.hp <= 0 ? { kind: 'mend', label: 'Rebuild door with 3 wood', cost: 3 } : b.hp < b.max * .7 && !monsters.some(m => !m.sea) ? { kind: 'mend', label: 'Repair door with 1 wood', bar: b.hp / b.max } : { kind: 'door', label: b.open ? 'Close door' : 'Open door', bar: b.hp < b.max ? b.hp / b.max : null }, .2); }
    else if (b.k === 'car') test(b, b.x, b.z, 1.2, 1.4, () => carNext(b) ? { kind: 'carfit', label: `${carNext(b).label} (${costText(carNeeds(b))} to go)` } : b.hp <= 0 || b.hp < b.max * .5 && !monsters.some(m => !m.sea) && count('copper') ? { kind: 'carfix', label: 'Repair car with 1 copper', bar: Math.max(.01, b.hp / b.max) } : { kind: 'drive', label: 'Drive the car', bar: b.fuel / COAL_MAX }, -.2);
    else if (b.k === 'ballista' && (b.hp > b.max * .5 || monsters.some(m => !m.sea) || king)) test(b, b.x, b.z, .8, 1.5, () => ({ kind: 'ballista', label: b.load > 0 ? 'Winding' : 'Fire the ballista (1 wood)', bar: b.load > 0 ? 1 - b.load / 3 : null }), -.4);
    else if (b.k === 'bell') test(b, b.x, b.z, .5, 1.4, () => ({ kind: 'bell', label: 'Ring the bell' }), -.2);
    else if (b.k === 'chest') test(b, b.x, b.z, .5, 1.5, () => ({ kind: 'chest', label: 'Open chest' }), -.3);
    else if (b.k === 'gate' && b.hp > b.max * .6) test(b, b.x, b.z, .5, 1.2, () => ({ kind: 'door', label: b.open ? 'Close gate' : 'Open gate' }), .2);
    else if (b.hp < b.max) test(b, b.x, b.z, .8, 1.2, () => ({ kind: 'mend', label: 'Repair with 1 wood', bar: b.hp / b.max }), .5);
  }
  if (!S.lit && !S.won) test(boat, boat.x, boat.z, 1.8, 1.9, () => S.stage < 4 ? { kind: 'boat', label: `${STAGES[S.stage].label} (${costText(needs())} to go)` } : { kind: 'sail', label: 'Get ready to sail at dawn' }, -.6);
  for (const c of caves) test(c, c.ex, c.ez, .8, 2.2, () => ({ kind: 'cave', label: 'Enter the cave' })); { const c = caveOf(P.x); if (c) test(c, c.exit.x, c.exit.z, .8, 2.6, () => ({ kind: 'leave', label: 'Leave the cave' }), .3); }
  for (const f of folk) if (!f.inn && P.x < 500) test(f, f.x, f.z, .3, 1.7, () => ({ kind: 'talk', label: f.met ? f.down ? 'Help ' + f.name : 'Talk to ' + f.name : 'Help the survivor' }), -.4);
  for (const m of mounds) if (m.m.visible) test(m, m.x, m.z, .5, 1.4, () => ({ kind: 'dig', label: has('shovel') ? ['Dig here', 'Dig up the bones', 'Dig out the crate'][m.kind] : 'Something is buried here. Craft a shovel', bar: m.work ? 1 - m.work / digStrokes() : null }), .1);
  secretTargets(test); palTargets(test); campTargets(test);
  if (!S.looted) test(ruin, ruin.x, ruin.z, 1.7, 2, () => ({ kind: 'loot', label: 'Search the old chest' }));
  if (P.y < .2 && P.x < 500 && sea1) { let f0 = null, fd = 2.5; for (const f of sea1.fish) if (f.s.on) { const d = Math.hypot(f.x - P.x, f.wz - P.z, (f.wy - P.y - .9) * .5); if (d < fd) { fd = d; f0 = f; } } if (f0 && (!best || best.kind !== 'mob')) best = { o: f0, x: f0.x, z: f0.wz, kind: 'fish', label: 'Catch fish', noRing: 1 }; }
  if (!best && P.x < 500) for (const q of ponds) { const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < 8.3 && P.y < q.y + .75) best = { o: q, x: q.x, z: q.z, kind: 'drink', label: 'Drink fresh water', noRing: 1 }; }
  return best;
}
const WEAPON = { gsword: { dmg: 72, reach: 2, arc: .2 }, cspear: { dmg: 54, reach: 2.6, arc: .65 }, spear: { dmg: 34, reach: 2.5, arc: .7 }, sharp: { dmg: 30, reach: 1.7, arc: .45 }, axe: { dmg: 22, reach: 1.7, arc: .45 }, pick: { dmg: 20, reach: 1.7, arc: .5 }, shovel: { dmg: 18, reach: 1.9, arc: .45 }, bow: { dmg: 40, reach: 1.7, arc: 1 } };
const axeKind = () => has('sharp') ? 'sharp' : has('axe') ? 'axe' : '', armed = k => k && has(k) && (k !== 'bow' || has('arrow') || has('farrow'));
const weapon = () => armed(S.weapon) ? S.weapon : ['gsword', 'cspear', 'spear', 'sharp', 'axe', 'pick'].find(has) || '';
function act() {
  if (P.cool > 0 || pending || P.roll > 0) return; if (placing) { P.cool = .4; return finishPlace(); }
  const t = target; if (P.fly) { if (P.fly !== 'zip') stopFly(); return; } P.cool = .52;
  if (t?.kind === 'dig' && !has('shovel')) return say('Craft a shovel to dig here');
  if (!t || t.kind === 'mob' || t.kind === 'res' || t.kind === 'dig') {
    if (S.stam < 4) P.cool = .8; S.stam = Math.max(0, S.stam - 4);
    held.now = t?.kind === 'dig' ? 'shovel' : t?.kind === 'res' ? (rocky(t.o.type) && has('pick') ? 'pick' : TYPES[t.o.type].tool ? axeKind() : '') : weapon();
    P.swing = 1; P.heavy = 0; P.face = t ? Math.atan2(-(t.x - P.x), -(t.z - P.z)) : view.yaw; if (!t || t.kind === 'mob') { nextSwing(); if (perk('fight', 3, 0)) P.cool = .4; } pending = { t, in: .17 }; sfx.swing(); return;
  }
  P.face = Math.atan2(-(t.x - P.x), -(t.z - P.z)); P.cool = .4; const o = t.o;
  if (t.kind === 'drink') { S.water = Math.min(100, S.water + 18); const fl = S.pack.find(s => s?.k === 'water'); if (fl && fl.n < FLASK) { fl.n = FLASK; hudDirty = true; say('Water flask filled'); } sfx.drink(); if (fl) play('pour', null, 1, 1, .9); puff(P.x - Math.sin(P.face) * .7, o.y + .1, P.z - Math.cos(P.face) * .7, '#c8f2f2', 6, { up: 2 }); S.drank = 1; }
  if ((t.kind === 'cook' || t.kind === 'fuel') && o.fuel <= 0) { if (count('wood')) { pay({ wood: 1 }); o.fuel = 100; play('ignite', o); } else say('You need wood to relight it'); }
  else if (t.kind === 'cook') { pay(count('meat') ? { meat: 1 } : { fish: 1 }); give({ cooked: 1 }); play('sizzle', o, 1.3); cooked(1); }
  else if (t.kind === 'fuel') { if (o.fuel > 360) say('The fire is well fed'); else if (count('wood') || count('coal')) { const w = count('wood') > 0; pay(w ? { wood: 1 } : { coal: 1 }); o.fuel = Math.min(400, o.fuel + (w ? 55 : 170)); play('ignite', o, .7); play('thunk', o, .7); puff(o.x, o.y + .5, o.z, '#ffb52e', 8, { lit: 1, g: 1 }); } else say('You need wood'); }
  if (t.kind === 'mend') { const c = t.cost || 1; if (count('wood') >= c) { pay({ wood: c }); const was = o.hp; o.hp = Math.min(o.max, Math.max(0, o.hp) + 40 * c * mendK()); gain('build', c); if (o.k === 'shelter' && was <= 0) setDoor(o, true); sfx.build(o); } else say('You need wood'); }
  if (t.kind === 'prop') { if (count('wood') >= 2) { pay({ wood: 2 }); o.frame = Math.min(frameOf(o), o.frame + frameOf(o) * .15 * mendK()); gain('build', 2); lean(o); sfx.build(o); } else say('You need 2 wood'); }
  if (['place', 'idol', 'bottle', 'zip', 'board'].includes(t.kind)) return useSecret(t); if (t.kind === 'spot') return raidSpot(o);
  if (t.kind === 'pal') return usePal(o); if (['station', 'quest', 'trader', 'feast'].includes(t.kind)) return useCamp(t);
  if (t.kind === 'swat') return swat();
  if (t.kind === 'climb') return grabArm();
  if (t.kind === 'ballista') return fireBallista(o);
  if (t.kind === 'bell') { const n = ringBell(o); say(n ? 'Your people are coming to the bell' : 'The bell rings out over the island'); }
  if (t.kind === 'rest') rest(o);
  if (t.kind === 'chest') { chest = o; play('lid', o); show('bag'); }
  if (t.kind === 'fish') { P.swing = 1; if (Math.random() < .6) { o.gone = perf + 120; give({ fish: 1 }); play('splash', o, .7, 1.3); } else { sfx.swing(); say('It slipped away'); } o.s.away = 1.2; }
  if (t.kind === 'carfit') fitCar(o);
  if (t.kind === 'carfix') { if (count('copper')) { pay({ copper: 1 }); o.hp = Math.min(o.max, o.hp + 60); sfx.metal(o); } else say('You need copper to repair it'); }
  if (t.kind === 'drive') getIn(o);
  if (t.kind === 'exit') return getOut();
  if (t.kind === 'talk') openTalk(o);
  if (t.kind === 'furn') show('craft');
  if (t.kind === 'door') { setDoor(o, !o.open); play(o.open ? 'doorO' : 'doorC', o); }
  if (t.kind === 'barrel') { if (!o.n) return say('It fills when it rains, and every dawn'); o.n--; S.water = Math.min(100, S.water + 25); const fl = S.pack.find(s => s?.k === 'water'); if (fl) { fl.n = FLASK; hudDirty = true; } sfx.drink(); }
  if (t.kind === 'cave' || t.kind === 'leave') travel(o, t.kind === 'cave');
  if (t.kind === 'crab') { P.swing = 1; if (Math.random() < .55) { o.dead = 1; scene.remove(o.rig.g); give({ meat: 1 }); play('skitter', o, 1.5); } else { sfx.swing(); say(pick(['It got away sideways', 'Pinched! It slipped free'])); spook(o, P.x, P.z); } }
  if (t.kind === 'shear') { o.shorn = S.day + 1; spook(o, P.x, P.z); puff(o.x, o.y + .6, o.z, '#f6f0e2', 12, { up: 2, g: 5 }); play('snip', o); play('baa', o, .8); give({ wool: 2 }); }
  if (t.kind === 'drop') { const left = stow(S.pack, o.k, o.n); if (left === o.n) say('Your backpack is full'); else { sfx.take(); hudDirty = true; if (left) o.n = left; else { world.remove(o.m); drops.splice(drops.indexOf(o), 1); } } }
  if (t.kind === 'loot') { S.looted = 1; play('lid', o); play('treasure', null, .8, 1, .4); say('Someone lived here before you'); give({ bandage: 3, wool: 2 }); save(); }
  if (t.kind === 'boat') {
    const n = needs(), had = {}; for (const k in n) { const m = Math.min(n[k], count(k)); if (m) had[k] = m; }
    if (!Object.keys(had).length) { sfx.swing(); return say('Bring ' + costText(n)); }
    pay(had); for (const k in had) S.put[k] = (S.put[k] || 0) + had[k]; sfx.build(boat); puff(boat.x, boatG.position.y + 1, boat.z, '#c99f68', 14, { w: 1.2 });
    if (!Object.keys(needs()).length) { say(STAGES[S.stage].done); S.stage++; S.put = {}; play('treasure'); showBoat(); } else say('Added ' + costText(had)); save();
  }
  if (t.kind === 'sail') { S.lit = true; sfx.dusk(); say('The high tide at dawn will float the boat.'); say('One last night. Stay alive.'); if (isNight()) spawnLeft += 8; save(); }
}
function travel(c, into) {                     // through a mine entrance, with a short fade
  mode = 'rest'; $('black').style.opacity = 1; stopPlacing();
  setTimeout(() => {
    for (const m of monsters) scene.remove(m.rig.g); spawnLeft += monsters.length; monsters = []; spawnIn = 5;
    if (into) { P.x = c.start.x; P.z = c.start.z; const n = c.nodes[1]; view.yaw = P.face = Math.atan2(c.start.x - c.x - n.x, c.start.z - n.z); } else { P.x = c.ex + Math.cos(c.ea) * 2.8; P.z = c.ez + Math.sin(c.ea) * 2.8; view.yaw = P.face = Math.atan2(-Math.cos(c.ea), -Math.sin(c.ea)); }
    P.vx = P.vz = 0; P.y = heightAt(P.x, P.z); P.ground = true; view.pitch = -.15; camD = 2; cullIn = 0; target = null; $('black').style.opacity = 0; mode = 'play';
    if (into && !S.torch) say(hasLight() ? 'It is dark in here. Light your ' + (has('lantern') ? 'lantern' : 'torch') + '.' : 'It is dark in here. A torch would help.'); save();
  }, 650);
}
function hitMob(m, dmg, dx, dz) {
  if (m.king) return hurtKing(m, dmg, 1);
  if (!m.boar) return hurtMonster(m, dmg, dx, dz);
  m.hp -= dmg; puff(m.x, m.y + .4, m.z, '#b8543c', 6); sfx.hit(m); spook(m, P.x, P.z); play(KIN[m.kind].alarm || 'hit', m, m.hp <= 0 ? 1.2 : .8); if (m.hp <= 0 && !m.dead) { m.dead = 1; scene.remove(m.rig.g); puff(m.x, m.y + .5, m.z, ['#8a5a3c', '#6b432c'], 14); give(KIN[m.kind].get); }
}
let shots = [];
function shootArrow(m) {
  const hot = has('farrow'); pull(S.pack, hot ? 'farrow' : 'arrow', 1); hudDirty = true; const a = new THREE.Mesh(arrowGeo, vc); a.position.set(P.x - Math.sin(P.face) * .5, P.y + 1.35, P.z - Math.cos(P.face) * .5); scene.add(a); if (hot) { const f = flame(.16); f.position.z = -.4; a.add(f); } shots.push({ a, m, t: 0, dmg: hot ? 52 : 0, hot }); play('bow');
}
function stepShots(dt) {
  for (const s of shots) { s.t += dt; const m = s.m, p = s.a.position, to = V(m.x, m.y + (m.boar ? KIN[m.kind].stride * .7 : m.type === 'crawler' ? .5 : 1), m.z), d = p.distanceTo(to), k = dt * (s.v || 34); if (s.hot && Math.random() < dt * 40) puff(p.x, p.y, p.z, ['#ffb52e', '#ff6a1f'], 1, { lit: 1, up: 1, g: 0, s: .07 }); if (!s.over && !m.boar && !m.king && walled(p.x, p.y, p.z, to.x, to.y, to.z)) { scene.remove(s.a); s.done = 1; play('thunk', to); continue; } s.a.lookAt(p.x * 2 - to.x, p.y * 2 - to.y, p.z * 2 - to.z); if (m.dead || s.t > 2) s.done = 1; else if (d < k + .3) { s.done = 1; const l = Math.hypot(to.x - P.x, to.z - P.z) || 1; const dg = (s.dmg || WEAPON.bow.dmg) * edge(0) * forge('bow'); if (partOf('bow') === 'chain' && landFoe(m) && d < 30) yanks.push({ m, t: 1.1 }); hitMob(m, dg, (to.x - P.x) / l, (to.z - P.z) / l); partHit(m, dg, 0, Math.random() < .4); if (s.hot && !m.king && !m.boar && !m.dead) burning.push({ m, t: 3.2, n: .5 }); } else p.lerp(to, k / d); if (s.done) scene.remove(s.a); }
  shots = shots.filter(s => !s.done);
}
function strike(t, h = 0) {
  if (held.now === 'shovel' && (!t || t.kind === 'dig')) return dig(t?.o);
  const fx = -Math.sin(P.face), fz = -Math.cos(P.face), w = WEAPON[held.now] || { dmg: 11, reach: 1.7, arc: .45 }, fin = !h && third(), ctr = P.counter > 0, dmg = w.dmg * (h || (fin ? 1.35 : 1)) * (ctr ? 1.6 : 1) * edge(h) * forge(held.now); let hit = false; if (h) hook(fx, fz);
  if (held.now === 'bow') { if (t?.kind === 'mob' && !t.o.dead && (has('arrow') || has('farrow'))) shootArrow(t.o); return; }
  for (const m of [...monsters, ...boars.filter(b => !b.sheep && b.kind !== 'crab')]) {
    const dx = m.x - P.x, dz = m.z - P.z, d = Math.hypot(dx, dz) || .01; if (m.rise < .5 || d - m.r > w.reach + (h ? 1.1 : .7) || (dx * fx + dz * fz) / d < w.arc - (h ? .3 : 0) || !m.boar && mobWalled(m)) continue; hit = true; const dm = perk('fight', 5, 1) && !m.boar && m.hp < m.max * .25 ? m.hp + 1 : dmg; landHit(m, dm, dx / d, dz / d, h, fin); partHit(m, dm, h, fin);
  }
  if (t?.o?.king && king && !t.o.dead) { hit = true; hurtKing(t.o, dmg * (t.o.part === 'heart' ? 1.7 : 1) * (partOf(held.now) ? 1.2 : 1)); freeze = Math.max(freeze, h ? .1 : .05); }
  if (hit && h && S.has.tide && !P.ride && partOf(held.now) !== 'chain') tideWave();
  if (hit) { P.kick = h ? 1 : fin ? .7 : .4; if (!calm) shake = Math.max(shake, h ? .2 : fin ? .12 : .06); if (h) play('land', null, 1.1, .8); if (ctr) { P.counter = 0; pop('Counter'); } }
  if (hit || t?.kind !== 'res' || t.o.gone) return; const o = t.o, T = TYPES[o.type]; if (T.pick && !has('pick')) { play('rock', null, 2); return say('You need a pickaxe to mine this'); } o.hp -= rocky(o.type) && has('pick') ? 2 : T.tool ? (has('sharp') ? 3 : has('axe') ? 1.7 : 1) : 1; if (T.tool || T.pick) o.hp -= (rocky(o.type) && has('pick') ? 2 : has('sharp') ? 3 : has('axe') ? 1.7 : 1) * ((1 + .1 * (level('chop') - 1)) * (perk('chop', 5, 0) ? 2 : 1) - 1); o.wob = .3;
  const stone = rocky(o.type), y = o.y + (T.tool && !stone ? 1.1 : .5); puff(lerp(P.x, o.x, .7), y, lerp(P.z, o.z, .7), T.pick ? { coal: ['#25252c', '#6b666c'], copper: ['#e07a3a', '#3fa58c'], gold: ['#ffcf33', '#fff0a0'] }[o.type] : stone ? ['#b4b0ab', '#7a767c'] : T.tool ? ['#d0a470', '#8a6440'] : ['#6cb23c', '#c6b34a'], T.tool ? 5 : 8, T.tool ? { s: .05 } : {}); if (T.tool) stone ? sfx.stone(o) : sfx.chop(o); else play('leaves', o, 1.2);
  if (T.tool) { chipsFrom(o, P.x, P.z, stone ? 3 : 4); if (o.hp > 0) wound(o, P.x, P.z, 1 - o.hp / T.hp); }
  if (o.hp > 0) return; o.hp = T.hp; o.gone = S.day + T.back; if (stone) play('crumble', o); else if (T.tool) play('crack', o);
  if (isTree(o)) bringDown(o, o.x - P.x, o.z - P.z); else if (stone) shatter(o);
  place(o); give(spoils(T));
}
function rest(bed) {
  const n = isNight(), close = monsters.some(m => !m.sea && Math.hypot(m.x - P.x, m.z - P.z) < 15);
  if (redNight()) return say('Nobody sleeps through a Red Tide'); if (S.lit && n) return say('Not tonight. Stay alive until dawn.'); if (close) return say('They are too close to sleep');
  const home = shackAt(bed.x, bed.z), roof = home && !home.open && home.hp > 0 || !!bed.hall, fire = fires.some(f => f.fuel > 0 && Math.hypot(f.x - bed.x, f.z - bed.z) < 8), woken = n && !roof && Math.random() < (fire ? .2 : .45) * (bed.k === 'mat' ? 1.2 : 1);
  mode = 'rest'; $('black').style.opacity = 0; setTimeout(() => $('black').style.opacity = 1, 700);
  { const [x, z] = outOf(bed, 0, .82); hero.g.rotation.set(1.57, bed.ry + Math.PI, 0, 'YXZ'); hero.g.position.set(x, bed.y + (bed.k === 'mat' ? .2 : .62), z); hero.head.rotation.x = 0; for (const k of ['legL', 'legR', 'shinL', 'shinR', 'armL', 'armR', 'foreL', 'foreR']) hero[k].rotation.x = 0; for (const k in toolGeo) held[k].visible = false; showGear(false); }
  setTimeout(() => {
    $('black').style.opacity = 0; mode = 'play'; S.stam = 100; S.hp = Math.min(100, S.hp + (woken ? 15 : home && home.lvl > 1 ? 100 : 50)); S.food = Math.max(8, S.food - 14); S.water = Math.max(8, S.water - 16);
    if (!n) { S.t = .77; say('Rested. The sun is going down.'); }
    else if (woken) { say('Something woke you!'); play('snarl', null, 1.3); for (let i = 0; i < 3; i++) spawnNear(); }
    else { if (home && n) home.hp = Math.max(20, home.hp - 40); for (const f of fires) f.fuel = Math.max(1, f.fuel - 120); S.t = .234; }
    hudDirty = true;
  }, 1700);
}
/* ---------- digging ---------- */
// Mounds of disturbed earth hide things. Every find teaches you a little: a better digger senses mounds from further off,
// needs fewer strokes, finds better things and, from level 3, can spot buried crates.
const DIG_LV = [0, 6, 18, 38, 70], MOUNDS = 40, RELICS = ['Brass compass', 'Silver locket', 'Ship’s bell', 'Glass float', 'Old sextant', 'Pocket watch', 'Carved whale tooth', 'Jade figurine'];
const digLevel = () => DIG_LV.filter(n => S.dig >= n).length, digStrokes = () => Math.max(2, 6 - digLevel()) - (perk('dig', 3, 1) ? 1 : 0), senseR = () => 18 + digLevel() * 12 + (perk('dig', 3, 0) ? 35 : 0);
const earthG = (c1, c2, n, r, h) => [blob([0, 0, 0], [r, h, r * .9], c1, STONE, 18, 8), ...Array.from({ length: n }, (_, i) => { const a = i * 2.4, d = r * (.35 + (i * .37 % 1) * .7), s = .05 + (i * .61 % 1) * .09; return [lumpy(G.ico(s, 1), .35, i + 1), i % 3 ? c1 : c2, [Math.cos(a) * d, h * .75 * Math.max(0, 1 - d / r) + s * .3, Math.sin(a) * d], [i, i * 2, 0], undefined, undefined, STONE]; })];
const moundG = [
  mk([...earthG('#5f4a35', '#77634a', 22, .7, .2), bone([.2, .1, .1], [.5, .42, -.05], .02, .008, '#6f5c44', BARK, 5)]),
  mk([...earthG('#57442f', '#77634a', 20, .8, .2), ...[0, 1, 2].map(i => chain([[-.2 + i * .16, .05, .1], [-.24 + i * .16, .3, .02], [-.16 + i * .16, .4, -.16]], .024, .012, '#cfc3a4', STONE, 6)).flat(), blob([.36, .19, .2], [.1, .1, .12], '#cfc3a4', STONE), ...[-1, 1].map(s => blob([.36 + s * .038, .2, .1], [.024, .026, .02], '#1c1511', STONE, 6, 5))]),
  mk([...earthG('#5f4a35', '#77634a', 18, .85, .18), [G.box(.7, .42, .5), '#6d4a2b', [0, .14, 0], [.3, .5, .22]], ...[-.26, .26].map(x => [G.box(.07, .45, .53), '#2e3134', [x * .88, .14 + x * .2, x * -.42], [.3, .5, .22], undefined, undefined, METAL])])];
const holeG = [['#5f4a35', '#3a2c1f'], ['#a8906a', '#7d6847']].map(([a, b]) => mk([blob([0, .015, 0], [.42, .03, .4], b, STONE, 16, 5), blob([0, .035, 0], [.27, .02, .25], '#17100b', STONE, 14, 5), ...Array.from({ length: 20 }, (_, i) => { const q = i / 20 * 6.283, s = .08 + (i * .61 % 1) * .08, d = .47 + (i * .37 % 1) * .12; return [lumpy(G.ico(s, 1), .35, i + 1), a, [Math.cos(q) * d, s * .3, Math.sin(q) * d], [i, 0, i], undefined, undefined, STONE]; })]));
let mounds = [], holes = [], digAt = null;
const lieFlat = (m, x, z, turn2 = 0) => { const n = V(heightAt(x - .5, z) - heightAt(x + .5, z), 1, heightAt(x, z - .5) - heightAt(x, z + .5)).normalize(); m.position.set(x, heightAt(x, z), z); m.quaternion.setFromUnitVectors(V(0, 1, 0), n).multiply(Q.setFromAxisAngle(V(0, 1, 0), turn2)); };
const diggable = (x, z) => P.x > 500 ? 'The cave floor is solid rock' : heightAt(x, z) < .35 ? 'Too wet to dig here' : slopeAt(x, z) > .85 ? 'Too steep to dig here' : shackAt(x, z) || hallOf(x, z, P.y) ? 'Not inside the house' : built.some(b => Math.hypot(b.x - x, b.z - z) < 1.6) || Math.hypot(boat.x - x, boat.z - z) < 3.4 ? 'No room to dig here' : '';
function addHole(x, z) { const m = mesh(holeG[heightAt(x, z) < 2.4 ? 1 : 0], vc, false); m.receiveShadow = true; lieFlat(m, x, z, x * 7); world.add(m); holes.push({ x, z, m }); if (holes.length > 16) world.remove(holes.shift().m); }
function addMounds() {                           // own random numbers, so the rest of the island stays as it was
  for (const m of mounds) scene.remove(m.m); for (const q of holes) world.remove(q.m); mounds = []; holes = []; digAt = null; const R = rng(S.seed * 7 + 4242);
  for (let i = 0; i < 6000 && mounds.length < MOUNDS; i++) {
    const n = mounds.length, a = n < 5 ? spawn.a + (R() - .5) * .8 : R() * 6.283, l = Math.hypot(spawn.x, spawn.z), d = n < 5 ? l - 8 - R() * 45 : Math.sqrt(R()) * 185, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z);
    if (h < 1.1 || h > 34 || slopeAt(x, z) > .45 || Math.hypot(x - spawn.x, z - spawn.z) < 7 || Math.hypot(x - boat.x, z - boat.z) < 6 || Math.hypot(x - ruin.x, z - ruin.z) < 5 || S.lm.some((q, i) => q && i < 9 && Math.hypot(x - q[0], z - q[1]) < (i === 4 ? 14 : 9)) || ponds.some(q => Math.hypot(q.x - x, q.z - z) < 11) || caves.some(c => Math.hypot(c.ex - x, c.ez - z) < 7) || mounds.some(m => Math.hypot(m.x - x, m.z - z) < 11)) continue;
    let ok = true; near(x, z, 4, c => { if (Math.hypot(c.x - x, c.z - z) < (c.rad || .4) + 1) ok = false; }); if (!ok) continue;
    const kind = n % 7 === 6 ? 2 : n % 3 === 1 ? 1 : 0, m = mesh(moundG[kind]); lieFlat(m, x, z, R() * 6.283); m.visible = false; scene.add(m); mounds.push({ i: n, x, z, kind, m, work: 0 });
  }
  for (const [x, z] of S.holes) addHole(x, z);
}
const buried = m => !(S.dug[m.i] > S.day) && (m.kind < 2 || digLevel() > 2);
function showMounds() { for (const m of mounds) m.m.visible = P.x < 500 && Math.hypot(m.x - P.x, m.z - P.z) < 75 && buried(m) && !built.some(b => Math.hypot(b.x - m.x, b.z - m.z) < 1.8); }
const nearMound = () => mounds.reduce((a, m) => { const d = Math.hypot(m.x - P.x, m.z - P.z); return m.m.visible && d < senseR() && d < (a?.d ?? 1e9) ? { m, d } : a; }, null)?.m;
function relic() { const left = RELICS.map((_, i) => i).filter(i => !S.relics.includes(i)); if (!left.length) return false; const i = pick(left); S.relics.push(i); say(`Treasure found: ${RELICS[i]} (${S.relics.length} of ${RELICS.length})`); play('treasure'); if (S.relics.length === RELICS.length) { say('You have every treasure on the island!'); give({ gold: 12 }); } return true; }
const learn = n => gain('dig', n);
function finds(kind) {
  const lv = digLevel(), o = {}, add = l => { const [k, n] = pick(l); o[k] = (o[k] || 0) + n; };
  if (kind === 2) { o.gold = 2 + Math.floor(rand(2)); add([['copper', 4], ['arrow', 8], ['bandage', 3]]); }
  if (kind === 1 || Math.random() < .35 + lv * .08) add([['copper', 2], ['bandage', 1], ['arrow', 4], ['coal', 3], ['wool', 1], ['cooked', 1]]);
  if (kind < 2) add([['stone', 3], ['coal', 2], ['fibre', 3], ['wood', 2], ['hide', 1]]);
  if (kind < 2 && Math.random() < .02 + lv * .04) o.gold = 1; return o;
}
function dig(m) {                                // one stroke of the shovel; m is a mound, or nothing for plain ground
  const x = m ? m.x : P.x - Math.sin(P.face) * 1.05, z = m ? m.z : P.z - Math.cos(P.face) * 1.05, no = m ? '' : diggable(x, z) || (holes.some(q => Math.hypot(q.x - x, q.z - z) < 1.3) ? 'You have already dug here' : ''); if (no) return say(no);
  if (!m && !(digAt && Math.hypot(digAt.x - x, digAt.z - z) < .8)) digAt = { x, z, work: 0 }; const d = m || digAt; d.work++; S.food = Math.max(0, S.food - .25);
  sfx.dig(); puff(d.x, heightAt(d.x, d.z) + .15, d.z, heightAt(d.x, d.z) < 2.4 ? ['#c9ad80', '#a8906a'] : ['#6b533b', '#4d3b2a'], 12, { w: .4, up: 3.2, s: .09 }); if (d.work < digStrokes()) return;
  addHole(d.x, d.z); S.holes = holes.map(q => [q.x, q.z]); digAt = null;
  if (m) { S.dug[m.i] = S.day + 4; m.work = 0; m.m.visible = false; const first = !S.dig, lv = digLevel(); if (first || Math.random() < [.05, .15, .3][m.kind] + lv * .02) relic(); const got = finds(m.kind); if (perk('dig', 5, 1)) for (const k in got) got[k] *= 2; if (perk('dig', 5, 0)) got.gold = (got.gold || 0) + 1; give(got); learn(m.kind ? m.kind * 2 + 1 : 2); hudDirty = true; return; }
  const r = Math.random(), lv = digLevel(); if (r < .01 + lv * .005 && relic()) return learn(2); if (r < .4 + lv * .08) { give(pick([{ stone: 1 }, { stone: 2 }, { fibre: 1 }, { coal: 1 }, { wood: 1 }])); learn(1); } else say('Nothing here');
}
const digLine = () => { const l = digLevel(), n = DIG_LV[l]; return `Digging level ${l}${n ? `, ${S.dig} of ${n} points to level ${l + 1}` : ', the highest'}. ${S.relics.length ? `Treasures (${S.relics.length} of ${RELICS.length}): ${S.relics.map(i => RELICS[i]).join(', ')}.` : 'No treasures found yet.'}`; };

const FOOD = { fruit: { food: 14, water: 8 }, coconut: { food: 9, water: 26 }, water: { water: 24 }, cooked: { food: 45, hp: 8 }, stew: { food: 80, water: 30, hp: 25 }, bandage: { hp: 38 } }, EAT = Object.keys(FOOD);
function eat(k) {
  if (!['play', 'bag'].includes(mode) || !has(k)) return; const f = FOOD[k]; if (k === 'bandage' && S.hp > 97) return say('You are not hurt');
  if (k === 'water') { const s = S.pack.find(s => s?.k === 'water' && s.n > 0); if (!s) return say('The flask is empty. Fill it at a pond.'); s.n--; hudDirty = true; } else pull(S.pack, k, 1), hudDirty = true;
  for (const s in f) S[s] = Math.min(100, S[s] + f[s]); k === 'bandage' ? (S.venom = 0, play('bag', null, 1.3)) : k === 'water' ? sfx.drink() : sfx.eat(); meal(k);
}
function useSlot(i) {
  const s = S.pack[i]; if (!s) return; if (FOOD[s.k]) return eat(s.k); if (s.k === 'torch' || s.k === 'lantern') return torch();
  if (WEAPON[s.k] && S.wname[s.k]) say(S.wname[s.k]);
  if (WEAPON[s.k]) { if (s.k === 'bow' && !has('arrow') && !has('farrow')) return say('You need arrows'); S.weapon = held.now = s.k; hudDirty = true; return; } chest = null; sel = i; show('bag');
}

/* ---------- crafting and building ---------- */
const RECIPES = [
  { group: 'Tools and weapons' },
  { id: 'spear', name: 'Spear', cost: { wood: 4, stone: 3, fibre: 2 }, item: 1, text: 'A good first weapon with a long reach' },
  { id: 'shovel', name: 'Shovel', cost: { wood: 3, stone: 3, fibre: 2 }, item: 1, text: 'Digs up buried things. Look for mounds, or hold it and dig anywhere' },
  { id: 'pick', name: 'Pickaxe', cost: { wood: 3, stone: 5, fibre: 2 }, item: 1, text: 'Mines coal, copper and gold in the caves' },
  { id: 'sharp', name: 'Sharp axe', cost: { axe: 1, wood: 3, stone: 6, fibre: 2 }, item: 1, text: 'Chops almost twice as fast' },
  { id: 'bow', name: 'Bow', cost: { wood: 5, fibre: 6 }, item: 1, text: 'Hits from far away. Tap it in your backpack to use it' },
  { id: 'arrow', name: '6 arrows', cost: { wood: 2, stone: 1, fibre: 1 }, item: 1, many: 6, text: 'Ammunition for the bow' },
  { id: 'farrow', name: '6 fire arrows', cost: { arrow: 6, coal: 2, fibre: 2 }, item: 1, many: 6, hot: 1, text: 'Hit harder and keep burning. The bow uses these first' },
  { id: 'lantern', name: 'Lantern', cost: { torch: 1, copper: 3, gold: 2, coal: 2 }, item: 1, furn: 1, text: 'Lights up far more than a torch' },
  { id: 'cspear', name: 'Copper spear', cost: { spear: 1, copper: 5, coal: 2 }, item: 1, furn: 1, text: 'Hits much harder than a stone spear' },
  { id: 'gsword', name: 'Gold sword', cost: { wood: 2, gold: 6, coal: 3 }, item: 1, furn: 1, text: 'The strongest weapon. Sweeps through a crowd' },
  { group: 'Home and camp' },
  { id: 'fire', name: 'Campfire', cost: { wood: 5, stone: 4 }, build: 1, text: 'Cooks meat. Keeps most monsters back for a while' },
  { id: 'shelter', name: 'Wooden shack', cost: { wood: 21, stone: 6, fibre: 4 }, build: 1, text: 'A door that shuts, but brutes can smash it and crawlers climb it' },
  { id: 'house', up: 1, get name() { return upGoal()?.name || 'Stronghold'; }, get cost() { return upGoal()?.cost || {}; }, get text() { return upGoal()?.text || 'As good as a house gets'; } },
  { id: 'mat', name: 'Leaf mat', cost: { wood: 2, fibre: 5 }, build: 1, text: 'Somewhere to sleep from day one, but you may be woken' },
  { id: 'bed', name: 'Bed', cost: { wood: 5, wool: 2 }, build: 1, text: 'Sleep the night away, safest behind a closed door' },
  { id: 'car', name: 'Steam car', cost: { wood: 30, copper: 12, fibre: 10 }, build: 1, furn: 1, text: 'The hardest thing to build. This is only the frame: the engine, wheels and body come after' },
  { id: 'chest', name: 'Storage chest', cost: { wood: 6, fibre: 2 }, build: 1, text: 'Holds 21 stacks. Crafting nearby uses what is inside' },
  { id: 'furnace', name: 'Furnace', cost: { stone: 14, coal: 4 }, build: 1, text: 'Stand near it to make things from metal' },
  { id: 'barrel', name: 'Rain barrel', cost: { wood: 6, copper: 2 }, build: 1, text: 'Six drinks at home, filled by rain and every dawn' },
  { id: 'post', name: 'Torch post', cost: { wood: 2, fibre: 1, coal: 1 }, build: 1, text: 'A light that never burns out' },
  { group: 'Defence' },
  { id: 'wall', name: 'Palisade', cost: { wood: 4 }, build: 1, text: 'Snaps to the last piece, so you can wall in your base' },
  { id: 'gate', name: 'Gate', cost: { wood: 6, fibre: 1 }, build: 1, text: 'A door for your wall. Survivors open and shut it themselves' },
  { id: 'spikes', name: 'Spikes', cost: { wood: 3, fibre: 1 }, build: 1, text: 'Wounds anything that attacks it' },
  { id: 'ballista', name: 'Ballista', cost: { wood: 16, stone: 6, fibre: 8 }, build: 1, text: 'Aims itself. Fire it with the big button, 1 wood a shot. Hurts even a giant' },
  { id: 'bell', name: 'Warning bell', cost: { wood: 6, copper: 3, fibre: 2 }, build: 1, text: 'Rings when monsters come near, and calls your people to defend it' },
  { group: 'Ways to travel' },
  { id: 'glider', name: 'Glider', cost: { wood: 6, fibre: 8, hide: 2 }, tool: 1, silk: 1, text: 'Jump off anything high, then jump again to open it' },
  { id: 'raft', name: 'Raft', cost: { wood: 14, fibre: 8 }, tool: 1, sea: 1, text: 'Launch it from the beach. Sharks leave it alone' },
  { group: 'Armour' },
  { id: 'vest', name: 'Hide vest', cost: { hide: 3, fibre: 4 }, tool: 1, text: 'Worn. Cuts damage by a third' },
  { id: 'mail', name: 'Copper armour', cost: { copper: 8, coal: 3, hide: 2 }, tool: 1, furn: 1, text: 'Worn. Cuts damage by more than half' },
  { id: 'furs', name: 'Fur coat', cost: { hide: 3, wool: 3 }, tool: 1, text: 'Worn over everything. Keeps out most of the cold' },
  { group: 'Food, healing and carrying' },
  { id: 'stew', name: 'Stew', cost: { meat: 1, fruit: 2, coconut: 1 }, item: 1, many: 1, hot: 1, text: 'Fills you right up and heals a little' },
  { id: 'bandage', name: 'Bandage', cost: { fibre: 3 }, item: 1, many: 1, text: 'Restores health when used' },
  { id: 'bag', name: 'Bigger backpack', cost: { hide: 4, wool: 2 }, tool: 1, text: 'Seven more spaces, 21 in all' }
];
const line = (a, b, z, n, r) => Array.from({ length: n }, (_, i) => [lerp(a, b, i / (n - 1)), r, z]);
const BUILD = { fire: { hp: 1e9, discs: [[0, .55]] }, wall: { hp: 130, discs: [[-.9, .42], [-.3, .42], [.3, .42], [.9, .42]] }, gate: { hp: 170, discs: [[-1.05, .2], [1.05, .2]] }, hut: { hp: 260, discs: [...line(-1.5, 1.5, -1.5, 8, .22), ...line(-1.3, 1.5, 0, 7, .22).flatMap(([z, r]) => [[-1.5, r, z], [1.5, r, z]]), ...line(-1.2, -.85, 1.5, 2, .2), ...line(.85, 1.2, 1.5, 2, .2)] }, spikes: { hp: 100, discs: [[-.7, .5], [0, .5], [.7, .5]] }, ballista: { hp: 220, discs: [[0, .6]] }, bell: { hp: 200, discs: [[-.55, .3], [.55, .3]] }, bed: { hp: 1e9, discs: [] }, mat: { hp: 1e9, discs: [] }, chest: { hp: 1e9, discs: [[0, .5]] }, furnace: { hp: 1e9, discs: [[0, .75]] }, barrel: { hp: 1e9, discs: [[0, .42]] }, post: { hp: 1e9, discs: [[0, .15]] },
  car: { hp: 400, discs: [[0, .8, -.85], [0, .8, 0], [0, .8, .85]] },
  shelter: { hp: 300, discs: [...line(-2.3, -.78, 2.1, 5, .2), ...line(.78, 2.3, 2.1, 5, .2), ...line(-2.3, 2.3, -2.1, 13, .2), ...line(-2.1, 2.1, 0, 12, .2).flatMap(([z, r]) => [[-2.3, r, z], [2.3, r, z]])] } };
const lacks = r => r.silk && !S.has.silk ? 'Needs silk. Find the crashed plane' : r.sea && !shoreAt() ? 'Stand on the beach to build it' : r.up ? myHouse() ? '' : shacks().length ? 'Stand next to your house to upgrade it' : 'Build a wooden shack first' : r.furn && Math.hypot(place3(7).x - P.x, place3(7).z - P.z) > 10 && !built.some(b => b.k === 'furnace' && Math.hypot(b.x - P.x, b.z - P.z) < 8) ? 'Needs a furnace close by' : r.hot && !fires.some(f => f.fuel > 0 && Math.hypot(f.x - P.x, f.z - P.z) < 8) ? 'Needs a burning campfire close by' : '';
const owned = r => r.up ? !upGoal() : r.id === 'car' ? built.some(b => b.k === 'car') : r.tool ? !!S.has[r.id] : r.item && !r.many && (has(r.id) || r.id === 'spear' && has('cspear'));
const ghostMat = new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: .5, depthWrite: false });
function craft(r) {
  if (owned(r)) return; if (lacks(r)) return say(lacks(r)); if (!can(r.cost)) { say(`${r.name}: you need ${costText(r.cost)}`); return; }
  if (r.up) { upgradeHouse(); drawCraft(); return; }
  if (r.build && P.car) return say('Get out of the car first');
  if (r.build) { close(); placing = { r, m: new THREE.Mesh(buildGeo[r.id], ghostMat) }; scene.add(placing.m); say(touching ? 'Aim, then tap the hammer to place it' : 'Click to place, Q to cancel'); touchUI(); return; }
  pay(r.cost); noteMade(r.id); sfx.craft(); if (['shovel', 'pick', 'cspear', 'sword', 'mail', 'lantern', 'sharp'].includes(r.id)) sfx.metal(); if (r.tool) { S.has[r.id] = 1; if (r.id === 'vest' || r.id === 'mail') dress(); if (r.id === 'bag') { fitPack(); dress(); } } else { give({ [r.id]: r.many || 1 }); if (WEAPON[r.id] && r.id !== 'pick' && r.id !== 'shovel' && r.id !== 'bow') S.weapon = held.now = r.id; } hudDirty = true;
  if (r.id === 'raft') launchRaft(); if (r.id === 'stew') cooked(2);
  say(r.name + ' made'); drawCraft(); touchUI(); save();
}
function stepPlacing() {
  const p = placing, home = p.r.id === 'shelter', d = home ? 4.6 : p.r.id === 'car' ? 3.4 : 2.3; p.x = P.x - Math.sin(view.yaw) * d; p.z = P.z - Math.cos(view.yaw) * d; p.ry = view.yaw; p.y = heightAt(p.x, p.z);
  if (p.r.id === 'wall' || p.r.id === 'gate') {  // line up with the end of a piece that is already there
    let e = null, ed = 2; for (const b of built) if (b.k === 'wall' || b.k === 'gate') for (const s of [-1.2, 1.2]) { const [ex, ez] = outOf(b, s, 0), d2 = Math.hypot(p.x - ex, p.z - ez); if (d2 < ed && Math.hypot(p.x - b.x, p.z - b.z) > 1.3) { ed = d2; e = [ex, ez, b]; } }
    if (e) { const l = Math.hypot(p.x - e[0], p.z - e[1]); let dx = (p.x - e[0]) / l, dz = (p.z - e[1]) / l; if (l < .4) { const q = Math.hypot(e[0] - e[2].x, e[1] - e[2].z); dx = (e[0] - e[2].x) / q; dz = (e[1] - e[2].z) / q; } p.x = e[0] + dx * 1.2; p.z = e[1] + dz * 1.2; p.ry = Math.atan2(-dz, dx); p.y = heightAt(p.x, p.z); }
  }
  p.ok = !hallsAt(p.x, p.z).some(h => inside(h, p.x, p.z, home ? 3 : 1)) && p.y > .15 && slopeAt(p.x, p.z) < (home ? .5 : P.x > 500 ? 2 : .75) && !(home && (P.x > 500 || p.y < .9 || Math.hypot(p.x - boat.x, p.z - boat.z) < 7 || caves.some(c => Math.hypot(p.x - c.ex, p.z - c.ez) < 8))) && (P.x < 500 || wallDist(p.x, p.z) < -1) && !ponds.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 7); if (p.r.id === 'car' && P.x > 500) p.ok = false; const rr = home ? 2.9 : p.r.id === 'car' ? 1.7 : p.r.id === 'post' ? .2 : .5;
  near(p.x, p.z, 4, o => { if (!o.gone && (o.rad || o.type === 'bush') && Math.hypot(o.x - p.x, o.z - p.z) < rr + (o.rad || .3) + (o.own || o.home ? -.25 : 0)) p.ok = false; });
  p.m.position.set(p.x, p.y, p.z); p.m.rotation.y = p.ry; ghostMat.color.set(p.ok ? '#7dffb0' : '#ff5a48');
}
function finishPlace() { const p = placing; if (!p.ok) return say(inHall ? 'Not inside this old building' : 'No room to build here'); pay(p.r.cost); gain('build', p.r.id === 'wall' || p.r.id === 'spikes' ? 1 : 3); noteMade(p.r.id); hudDirty = true; addBuild({ k: p.r.id, x: p.x, z: p.z, ry: p.ry, fuel: p.r.id === 'fire' ? 250 : 0, n: p.r.id === 'barrel' ? 6 : 0, open: p.r.id === 'shelter' }); sfx.build(p); if (p.r.id === 'fire') play('ignite', p, 1, 1, .6); puff(p.x, p.y + .5, p.z, '#d8c566', 14, { w: .8 }); if (p.r.id === 'wall' && can(p.r.cost) || p.r.id === 'spikes' && can(p.r.cost)) return; stopPlacing(); save(); }
function stopPlacing() { if (!placing) return; scene.remove(placing.m); placing = null; hudDirty = true; touchUI(); }
function addBuild(b) {
  stumpAt = null; for (const f of [...logs]) if (logGap(f, b.x, b.z)[0] < (b.k === 'shelter' ? 4 : 1.6)) dropLog(f);
  const T = BUILD[b.k], home = b.k === 'shelter'; if (home) { clearRes(b.x, b.z, 3.4); flatten(b.x, b.z, 3.9, 7.5); } else if (b.k === 'hut') { clearRes(b.x, b.z, 2.5); flatten(b.x, b.z, 2.5, 2.6); } b.y = heightAt(b.x, b.z); b.max = (home ? LEVELS[b.lvl || 0].door : T.hp) * (b.theirs ? 1 : solid2()); if (!Number.isFinite(b.hp) || b.hp > b.max) b.hp = b.max;
  if (home) { houseModel(b); if (!b.theirs) hangOn(b); } else if (b.k === 'car') carModel(b); else b.m = b.k === 'wall' ? new THREE.Object3D() : mesh(buildGeo[b.k + '0'] || buildGeo[b.k], b.k === 'hut' ? vcIn : vc); if (b.k === 'wall') wallsDirty = true;
  if (b.k === 'ballista') { b.head = new THREE.Group(); b.head.rotation.order = 'YXZ'; b.head.position.y = 1.12; b.bolt = mesh(boltGeo); b.bolt.position.set(0, .12, -.15); b.head.add(mesh(ballHead), b.bolt); b.m.add(b.head); } if (b.k === 'bell') { b.head = mesh(bellHead); b.head.position.y = 2.2; b.m.add(b.head); }
  b.m.position.set(b.x, b.y, b.z); b.m.rotation.y = b.ry; world.add(b.m);
  b.discs = T.discs.map(([o, r, z = 0]) => { const [x, y] = outOf(b, o, z), c = { x, z: y, rad: r, own: !home && T.hp < 1e8 ? b : null, home: home && b, solid: 1 }; gridAdd(c); return c; });
  if (home) { if (!(b.frame > 0)) b.frame = frameOf(b); lean(b); b.gate = [-.4, 0, .4].map(o => { const [x, z] = outOf(b, o, SHACK.D); return { x, z, rad: .24, own: b, solid: 1 }; }); setDoor(b, b.open || b.hp <= 0); }
  if (b.k === 'gate') { b.door = mesh(gateDoor); b.door.position.set(-.9, 0, 0); b.m.add(b.door); b.gate = [-.65, -.22, .22, .65].map(o => { const [x, z] = outOf(b, o, 0); return { x, z, rad: .24, own: b, solid: 1 }; }); setDoor(b, b.open); }
  if (b.k === 'furnace') { b.f = flame(.32); b.f.position.set(0, .22, .7); b.m.add(b.f); } if (b.k === 'post') { b.f = flame(.42); b.f.position.y = 1.8; b.m.add(b.f); }
  if (b.k === 'chest') { b.items ||= []; while (b.items.length < 21) b.items.push(null); } if (b.k === 'fire') { b.f = flame(.9); b.f.position.y = .15; b.m.add(b.f); fires.push(b); } built.push(b);
}
function setDoor(b, open) { b.gate.forEach(gridDel); b.open = open; b.door.visible = b.hp > 0; b.door.rotation.y = open ? -1.95 : 0; if (!open && b.hp > 0) b.gate.forEach(gridAdd); }
const LEVELS = [{ name: 'Wooden shack', frame: 620, door: 300 },
  { name: 'Log cabin', frame: 1000, door: 480, cost: { wood: 40, fibre: 10 }, text: 'Upgrade 1 of 5. Thick log walls and a porch' },
  { name: 'Cottage', frame: 1500, door: 650, cost: { wood: 30, stone: 40, wool: 4 }, text: 'Upgrade 2 of 5. A chimney and a lamp, and sleep inside heals you fully' },
  { name: 'Stone house', frame: 2300, door: 900, cost: { stone: 70, wood: 25, copper: 8 }, text: 'Upgrade 3 of 5. Crawlers need three times as long to get in' },
  { name: 'Two-storey house', frame: 3200, door: 1200, cost: { stone: 60, wood: 50, copper: 18, wool: 8 }, text: 'Upgrade 4 of 5. Survivors are happier living beside it' },
  { name: 'Stronghold', frame: 4600, door: 1700, cost: { stone: 100, wood: 60, copper: 26, gold: 10 }, text: 'Upgrade 5 of 5. A tower, and it wounds anything that attacks it' }];
const frameOf = b => LEVELS[b.lvl || 0].frame, myHouse = () => shacks().filter(b => Math.hypot(b.x - P.x, b.z - P.z) < 9).sort((a, b) => far(a, P) - far(b, P))[0];
const upGoal = () => LEVELS[(myHouse() || shacks()[0] || { lvl: 0 }).lvl + 1 || 1];
function houseModel(b) { const H = houseGeo(b.lvl ||= 0); b.m = new THREE.Group(); b.m.add(mesh(H.base), b.roof = mesh(H.roof)); b.walls = H.walls.map(g => { const w = mesh(g); b.m.add(w); return w; }); b.door = mesh(H.door); b.door.position.set(-.55, 0, SHACK.D); b.m.add(b.door); }
function upgradeHouse() {
  const b = myHouse(), L = LEVELS[b.lvl + 1]; pay(L.cost); world.remove(b.m); b.lvl++; houseModel(b); b.m.position.set(b.x, b.y, b.z); world.add(b.m); b.frame = L.frame; b.hp = b.max = L.door * solid2(); hangOn(b); gain('build', 6); lean(b); setDoor(b, b.open);
  for (let i = 0; i < 4; i++) puff(b.x + rand(-2.4, 2.4), b.y + rand(.5, 3), b.z + rand(-2.4, 2.4), ['#d8c566', '#c99f68', '#b4b0ab'], 12, { w: 1 }); sfx.build(b); play('build', b, 1, .85, .8); play('treasure', null, .8, 1, 1.4); say(`Your house is now a ${L.name.toLowerCase()}`); for (const f of folk) if (f.met) feel(f, 8); save();
}
function lean(b) { const k = 1 - b.frame / frameOf(b); b.m.rotation.set(k * .05, b.ry, k * -.09, 'YXZ'); b.roof.rotation.z = k > .5 ? (k - .5) * .16 : 0; b.roof.position.y = k > .5 ? -(k - .5) * .25 : 0; }
function smash(b, d) {                          // a brute swinging at the house itself
  const was = b.frame; b.frame -= d; b.jolt = .35; play('smash', b); puff(b.x + rand(-2, 2), b.y + 1.3, b.z + rand(-2, 2), ['#8b6b4a', '#a08262', '#6f543b'], 14, { w: .9, s: .14 }); if (!calm && Math.hypot(P.x - b.x, P.z - b.z) < 9) shake = .3; lean(b);
  if (was > frameOf(b) * .95) say('A brute is smashing your house!'); else if (was > frameOf(b) * .4 && b.frame <= frameOf(b) * .4) say('The house is about to fall. Get out!'); if (b.frame > 0) return;
  const inside = insideOf(b, P.x, P.z); world.remove(b.m); b.discs.forEach(gridDel); b.gate.forEach(gridDel); built.splice(built.indexOf(b), 1); for (let i = 0; i < 4; i++) puff(b.x + rand(-2, 2), b.y + 1, b.z + rand(-2, 2), ['#8b6b4a', '#a3633f', '#7b8583', '#6f543b'], 16, { w: 1.2, s: .2, up: 5 }); play('collapse', b);
  addDrop('wood', 8, b.x, b.z); splinter(b.x, b.y + 1.4, b.z, 40, 2.4); say('Your house has been destroyed'); if (inside) { S.hp -= 18; P.hurt = 1; sfx.hurt(); cause = `The house fell on ${who || 'you'}`; } save();
}
let wallsDirty = true; const wallI = new THREE.InstancedMesh(buildGeo.wall, vc, 200); wallI.castShadow = wallI.receiveShadow = true; wallI.frustumCulled = false; scene.add(wallI);
function drawWalls() { if (!wallsDirty) return; wallsDirty = false; let i = 0; for (const b of built) if (b.k === 'wall' && i < 200) { b.m.updateMatrix(); wallI.setMatrixAt(i++, b.m.matrix); } wallI.count = i; wallI.instanceMatrix.needsUpdate = true; }
function hurtBuild(b, d) { if (b.k === 'car') return dentCar(b, d); if (b.k === 'wall') wallsDirty = true; b.hp -= d; if (b.k === 'shelter') { play('knock', b); const [x, z] = outOf(b, 0, SHACK.D); puff(x, b.y + 1, z, '#74937a', 6); if (b.hp <= 0) { b.hp = 0; setDoor(b, true); play('smash', b); say('They broke down your door!'); } return; } b.shake = .2; play('knock', b); puff(b.x, b.y + 1, b.z, '#c99f68', 6); splinter(b.x, b.y + .9, b.z, b.hp <= 0 ? 14 : 2); if (b.hp <= 0) { world.remove(b.m); b.discs.forEach(gridDel); b.gate?.forEach(gridDel); built.splice(built.indexOf(b), 1); if (b.k === 'hut') say(`${folk.find(f => f.hut === b)?.name || 'Someone'}'s hut has been destroyed`); puff(b.x, b.y + .8, b.z, ['#a17a4e', '#d0ab78'], 20, { w: .8, s: .15 }); play('smash', b); } }
function showBoat() { boatG.parts.forEach((m, i) => m.visible = i <= S.stage); }

/* ---------- HUD and menus ---------- */
const ICON = {
  lamp: 'M9 1h6l1 4H8zM9 6h6v4H9zM8 11h8l2 12H6zM0 5l6 1.500v2L0 10zM24 5l-6 1.500v2l6 1.500z', plane: 'M11 2c0-2 2-2 2 0v6l9 5v3l-9-3v6l3 2v2l-4-1-4 1v-2l3-2v-6l-9 3v-3l9-5z', temple: 'M9 2h6v4h3v5h3v6h2v5h-8v-6H9v6H1v-5h2v-6h3V6h3z', mast: 'M11 8h2l5 15h-2.500l-1.200-4H9.700l-1.200 4H6zM10.400 16h3.200L12 11zM12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM6.500 1L8 2.300a4 4 0 0 0 0 5.400L6.500 9a6 6 0 0 1 0-8zM17.500 1a6 6 0 0 1 0 8L16 7.700a4 4 0 0 0 0-5.400z', whale: 'M2 12c0-4 4-6 8-6 5 0 8 3 9 7 1-2 0-4-2-5 3-1 5-1 6 0-1 5-3 11-10 11C6 19 2 17 2 12zM6 10.500a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z', flame: 'M13 1c1 4 7 7 7 13a8 8 0 0 1-16 0c0-3 2-5 3-7 1 2 2 3 3 3 1-3 1-6 3-9zM12 13c-2 2-3 3-3 5a3 3 0 0 0 6 0c0-2-1-3-3-5z', ask: 'M7 8c0-4 2-6 5-6s5.500 2 5.500 5c0 4-4 4.500-4 8h-3c0-5 4-5 4-8 0-1.200-1-2-2.400-2S10 6 10 8zM10.300 17.500h3.400V21h-3.400z', bottle: 'M10 1h4v6c3 1 4 3 4 6v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8c0-3 1-5 4-6zM9 14v5h6v-5z', raft: 'M2 14h20v3H2zM2 18h20v3H2zM11 1h2v12h-2zM14 2l6 9h-6z', watch: 'M10 0h4v3h-1v1a10 10 0 1 1-2 0V3h-1zM12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM11 9h2v5l3 2-1 1.700-4-2.700z', star: 'M12 1l3.300 7.200 7.700.900-5.700 5.300 1.500 7.700L12 18.300 5.200 22.100l1.500-7.700L1 9.100l7.700-.900z', glider: 'M12 4l11 9-7-1.500-4 2.500-4-2.500L1 13zM11 15h2l1 6h-4z',
  paw: 'M7 3c1.700 0 2.600 1.700 2.600 3.500S8.700 10 7 10 4.400 8.300 4.400 6.500 5.300 3 7 3zM17 3c1.700 0 2.600 1.700 2.600 3.500S18.700 10 17 10s-2.600-1.700-2.600-3.500S15.300 3 17 3zM2.800 9.500c1.500 0 2.400 1.400 2.400 3s-.900 2.700-2.300 2.700S.600 13.800.600 12.300s.800-2.800 2.200-2.800zM21.200 9.500c1.400 0 2.200 1.300 2.200 2.800s-.900 2.900-2.300 2.900-2.300-1.100-2.300-2.700.900-3 2.400-3zM12 11c3.500 0 7 4.200 7 7.200 0 2-1.500 3.300-3.300 3.300-1.500 0-2.300-.700-3.700-.700s-2.200.700-3.700.700C6.500 21.500 5 20.200 5 18.200 5 15.200 8.500 11 12 11z', bird: 'M14 2c3 0 5 2 5 5l3 2.500-3 .800c0 5-2.500 8.700-7 9.700l1 3h-2l-1.500-3L4 23l3-6c-1-6 1-11 4-13.500C12 2.500 13 2 14 2zM15 5.500a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z', skull: 'M12 2c5.500 0 9 3.700 9 8.500 0 3-1.400 5-3.500 6.200V20H15v2h-2v-2h-2v2H9v-2H6.500v-3.300C4.400 15.500 3 13.500 3 10.500 3 5.700 6.500 2 12 2zM8.500 9a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zM15.500 9a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600z', link: 'M9.500 6.500l3-3a5.600 5.600 0 0 1 8 8l-3 3-1.900-1.900 3-3a2.900 2.900 0 0 0-4.200-4.200l-3 3zM14.500 17.500l-3 3a5.600 5.600 0 0 1-8-8l3-3 1.900 1.900-3 3a2.900 2.900 0 0 0 4.200 4.200l3-3zM8 14.200L14.200 8 16 9.800 9.800 16z', crown: 'M2 6l5 5 5-8 5 8 5-5-2 12H4zM4 19.500h16V22H4z',
  farrow: 'M2 22l1-3L13 9l2 2L5 21zM17 1c1 2 5 4 5 7.500a4.500 4.500 0 0 1-9 0C13 6 16 4 17 1z', ballista: 'M11 2h2v5c4 0 7 2 9 6l-2 1c-2-3-4-4-7-4v5l5 7h-3l-3-4-3 4H6l5-7v-5c-3 0-5 1-7 4l-2-1c2-4 5-6 9-6z', bell: 'M11 1h2v2c4 1 6 4 6 8v5l2 3H3l2-3v-5c0-4 2-7 6-8zM9 20h6a3 3 0 0 1-6 0z',
  roll: 'M12 4a8 8 0 1 1-7.7 5.800l2.900.800A5 5 0 1 0 12 7v3.500L6.500 5.800 12 1z', 
  list: 'M3 4h4v4H3zM9 5h12v2H9zM3 10h4v4H3zM9 11h12v2H9zM3 16h4v4H3zM9 17h12v2H9z',
  shovel: 'M16 2l6 6-1.500 1.500-2.200-2.200-7 7 2.200 2.200-5 5.200c-2 1-5 1-6.500.300C1 20 1.500 17 2.500 15.500l5-5 2.200 2.200 7-7-2.200-2.200z',
  gear: 'M10 1h4l.6 3 2 .9L19.300 3.300l2.800 2.800-1.700 2.600.9 2 3 .6v3l-3 .7-.9 2 1.700 2.600-2.800 2.800-2.700-1.700-2 .9-.6 3h-4l-.6-3-2-.9-2.700 1.700-2.800-2.800 1.700-2.600-.9-2-3-.7v-3l3-.6.9-2-1.700-2.600 2.800-2.800 2.700 1.600 2-.9zM12 8a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z', car: 'M3 11l3-6h9l4 6 3 1v5h-2a3 3 0 0 1-6 0h-4a3 3 0 0 1-6 0H2v-5zM7 7l-2 4h5V7zM12 7v4h4l-2-4zM7 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', person: 'M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 22v-6c0-3 3-5 7-5s7 2 7 5v6z', talk: 'M3 4h18v12H11l-5 5v-5H3zM7 8v2h10V8zM7 11v2h7v-2z', camp: 'M12 3l10 18h-7l-3-6-3 6H2z', gate: 'M2 4h3v17H2zM19 4h3v17h-3zM5 7h14v2H5zM7 10h4v11H7zM12 10h5v11h-5z', bubble: 'M9 6a7 7 0 1 1 0 14A7 7 0 0 1 9 6zM18 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM6 11c1-2 2-2 4-2-2 1-3 2-3 4z', fish: 'M2 12c3-6 10-8 15-3l5-4v14l-5-4c-5 5-12 3-15-3zM7 10a1.300 1.300 0 1 0 .1 0z', mat: 'M2 15l5-7h15l-5 7zM2 16h15v3H2zM8 10l-2 3h3l2-3z',
  heart: 'M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z', food: 'M14 3a7 7 0 0 1 4 12c-2 2-5 2-7 1l-4 4a2 2 0 1 1-3 1 2 2 0 1 1 1-3l4-4C6 9 9 3 14 3z', drop: 'M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z', bolt: 'M14 2 4 14h6l-1 8 11-13h-7z',
  wood: 'M4 8l12-5 4 4-1 5-12 6-4-4zM5 10l3 3v3l-3-3z', stone: 'M7 5l8-2 6 7-2 9-11 2-6-7z', fibre: 'M11 22C10 14 7 9 3 6c5 1 8 5 9 9 0-6 1-10 4-13-1 6-1 11-2 14 1-4 4-7 8-8-5 4-7 8-8 14z', fruit: 'M12 7c1-3 3-5 6-5 0 3-2 5-5 5 5-1 8 3 7 8s-5 8-8 7c-4 1-8-2-8-7s3-9 8-8z', coconut: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8 8a1.6 1.6 0 1 0 .1 0zM13 7a1.6 1.6 0 1 0 .1 0zM11 12a1.6 1.6 0 1 0 .1 0z', meat: 'M9 4c6-3 13 1 12 8s-9 10-14 7c-5-2-4-8-1-9 2-1 1-4 3-6zM15 9a2 2 0 1 0 .1 0z',
  hide: 'M7 2l3 3h4l3-3 1 5 4 2-3 5 2 6-6-1-3 3-3-3-6 1 2-6-3-5 4-2z', bandage: 'M3 14 14 3a5 5 0 0 1 7 7L10 21a5 5 0 0 1-7-7zM11 8l5 5-3 3-5-5z', axe: 'M5 22 3 20 13 9l-2-3c3-4 7-5 10-3 1 4-1 8-4 9l-3-1z', spear: 'M3 22 2 21 14 9l-1-2 9-5-5 9-2-1z', torch: 'M12 1c3 3 4 5 4 7a4 4 0 0 1-8 0c0-3 3-4 4-7zM8 13h8l-2 9h-4z', sharp: 'M4 22 2 20 12 9l-1-4c4-4 8-4 11-1 1 5-1 9-6 10l-3-2zM18 2l4 4', wool: 'M7 7a4 4 0 0 1 8-1 4 4 0 0 1 5 5 4 4 0 0 1-2 7 4 4 0 0 1-7 1 4 4 0 0 1-7-3 4 4 0 0 1 0-6 4 4 0 0 1 3-3z', water: 'M9 2h6v3h-1v2c3 1 5 4 5 7a7 7 0 0 1-14 0c0-3 2-6 5-7V5H9zM7.500 14h9c0-2-1-4-3-5h-3c-2 1-3 3-3 5z', bed: 'M2 4h3v8h17v8h-3v-3H5v3H2zM6 7h5v4H6zM12 7h7a3 3 0 0 1 3 4H12z', chest: 'M3 10V8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2h-7V9h-4v1zM3 12h7v3h4v-3h7v8H3z', bag: 'M8 5a4 4 0 0 1 8 0c3 1 4 4 4 7v10H4V12c0-3 1-6 4-7zM10 5h4a2 2 0 0 0-4 0zM7 13v5h10v-5zM11 13h2v2h-2z', boat: 'M11 2v13H3zM13 5l7 10h-7zM2 17h20l-4 5H6z', pick: 'M2 9C8 2 16 2 22 9l-3-1c-2-1-3-2-5-2l-1 16h-2L10 6c-2 0-3 1-5 2z', coal: 'M8 3l7 1 6 6-2 8-8 3-8-5 1-8zM9 7l-3 4 4 1zM14 8l2 5 3-2z', copper: 'M3 15l4-7h10l4 7-2 5H5zM8 10l-2 4h12l-2-4z', gold: 'M7 5h10l2 6H5zM2 13h9l1 7H1zM13 13h9l1 7H12z', cspear: 'M3 22 2 21 13 10l-3-1 2-2 2 1 8-6-6 8 1 2-2 2-1-3z', gsword: 'M22 2l-2 7L10 17l2 2-2 2-3-3-3 4-2-2 4-3-3-3 2-2 2 2 8-10z', bow: 'M5 2c10 1 16 7 17 17l-2 1C19 12 12 5 4 4zM5 3l15 16-1 1L4 4zM3 21l7-7 1 1-7 7z', arrow: 'M22 2l-3 8-2-2L8 17l1 3-3 2-1-3-3-1 2-3 3 1 9-9-2-2z', lantern: 'M9 2h6v2h-2v2h3l2 4H6l2-4h3V4H9zM7 11h10v8H7zM5 20h14v2H5zM10 13v4h4v-4z', stew: 'M2 11h20c0 5-3 8-6 9H8c-3-1-6-4-6-9zM7 9c-2-3 2-3 0-6h2c2 3-2 3 0 6zM13 9c-2-3 2-3 0-6h2c2 3-2 3 0 6z', mail: 'M6 2h3l3 3 3-3h3l4 5-3 4v11H5V11L2 7zM9 9v3h6V9zM9 15v3h6v-3z', furnace: 'M9 1h6v5l5 4v12H4V10l5-4zM8 13v6h8v-6zM12 13c2 2 2 3 2 5h-4c0-2 1-3 2-5z', barrel: 'M7 2h10c3 6 3 14 0 20H7C4 16 4 8 7 2zM5 7h14v2H5zM5 15h14v2H5z', post: 'M12 1c3 3 4 5 4 6a4 4 0 0 1-8 0c0-2 3-3 4-6zM8 12h8l-2 3v7h-4v-7z', cave: 'M2 21c0-10 4-18 10-18s10 8 10 18h-5c0-6-2-10-5-10s-5 4-5 10z', fire: 'M12 1c4 5 7 7 7 12a7 7 0 0 1-14 0c0-3 2-4 3-6 1 2 2 2 2 2 0-3 0-5 2-8zM4 21h16v2H4z', wall: 'M3 7l2-4 2 4v14H3zM10 7l2-4 2 4v14h-4zM17 7l2-4 2 4v14h-4zM2 11h20v2H2z', spikes: 'M2 20 8 4l2 16zM9 20l5-16 2 16zM15 20l7-15v15z', vest: 'M6 2h3l3 5 3-5h3l3 7-3 2v11H6V11L3 9z', furs: 'M8 1h8l2 3 5 9-4 2-1-2v10h-5V7l-1 1-1-1v16H6V13l-1 2-4-2 5-9z', shelter: 'M12 3 23 21h-6l-5-9-5 9H1z',
  hand: 'M8 12V5a1.5 1.5 0 0 1 3 0V3.5a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v7c0 5-3 8-7 8-3 0-5-1-7-5l-3-5c0-2 2-2 3-1z', jump: 'M12 3l8 9h-5v9H9v-9H4z', hammer: 'M4 7l5-5 7 3-2 3 8 9-3 3-9-8-2 2z', x: 'M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z'
}; ICON.cooked = ICON.food; ICON.house = ICON.shelter;
const TINT = { farrow: '#ff9a3c', bell: '#ffd84a', coal: '#aab0bc', copper: '#ff9a58', gold: '#ffd84a', gear: '#c9b48a', cspear: '#ff9a58', gsword: '#ffd84a', mail: '#ff9a58', lantern: '#ffe08a' };
const icon = k => `<svg class="i"${TINT[k] ? ` style="color:${TINT[k]}"` : ''} viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[k]}"/></svg>`;
const STATS = [['hp', 'heart', '#ee5038', 'Health'], ['food', 'food', '#ffb52e', 'Hunger'], ['water', 'drop', '#58c7ea', 'Thirst'], ['stam', 'bolt', '#b7dc5a', 'Energy'], ['air', 'bubble', '#dff6ff', 'Air'], ['heat', 'flame', '#ff9a4a', 'Warmth']];
$('stats').innerHTML = STATS.map(([k, i, c, n]) => `<div class="stat" id="s-${k}" style="--c:${c}" role="img" aria-label="${n}"><span style="color:${c}">${icon(i)}</span><b><i></i></b></div>`).join('');
let hudDirty = true, touching = isTouch, says = [];
function say(t) { says = says.filter(x => x.isConnected); if (says.length && says.at(-1).textContent === t) return; const p = document.createElement('p'); p.textContent = t; $('toast').append(p); says.push(p); if (says.length > 3) says.shift().remove(); setTimeout(() => p.remove(), 3400); }
const slotHTML = (s, i, on) => s ? `<button data-i="${i}" class="${FOOD[s.k] ? 'eat' : ''}${on ? ' on' : ''}" aria-label="${NAMES[s.k]}, ${s.n}">${icon(s.k)}${s.k === 'water' ? `<b>${s.n}/${FLASK}</b>` : stackOf(s.k) > 1 ? `<b>${s.n}</b>` : ''}</button>` : `<button data-i="${i}" class="none" aria-label="Empty space"></button>`;
// The bottom bar can show the pack or the things you craft most. Slots keep their place while the bar is open, so a tap never lands on something that just moved.
const STARTERS = ['fire', 'spear', 'shovel', 'pick', 'mat', 'bandage', 'shelter', 'chest', 'arrow', 'bow', 'wall', 'bed', 'furnace', 'sharp', 'spikes', 'gate', 'stew', 'vest', 'barrel', 'post', 'bag', 'ballista', 'bell', 'farrow', 'lantern', 'cspear', 'mail', 'gsword', 'glider', 'raft', 'house', 'car'];
const SHORT = { glider: 'Glider', raft: 'Raft', ballista: 'Ballista', bell: 'Bell', farrow: 'Fire arrows', fire: 'Fire', pick: 'Pickaxe', mat: 'Mat', shelter: 'Shack', chest: 'Chest', arrow: 'Arrows', wall: 'Wall', sharp: 'Axe', vest: 'Vest', furs: 'Fur coat', barrel: 'Barrel', post: 'Post', bag: 'Big pack', cspear: 'Spear', mail: 'Armour', gsword: 'Sword', house: 'Upgrade', car: 'Car' };
let craftBar = false, barIds = [], barHTML = '';
const recipe = id => RECIPES.find(r => r.id === id), noteMade = id => { S.made[id] = (S.made[id] || 0) + 1; };
function fillBar(fresh1) {
  if (fresh1) barIds = []; const rank = id => (S.made[id] || 0) * 10 - STARTERS.indexOf(id) * .1 - (lacks(recipe(id)) ? 3 : 0), spare = STARTERS.filter(id => knows(recipe(id)) && !barIds.includes(id) && !owned(recipe(id))).sort((a, b) => rank(b) - rank(a));
  for (let i = 0; i < 7; i++) if (!barIds[i] || owned(recipe(barIds[i]))) barIds[i] = spare.shift();
}
function toggleBar(on = !craftBar) { craftBar = on; if (on) fillBar(true); drawInv(); }
function drawBar() {
  fillBar(); const t = barIds.map((id, i) => { if (!id) return '<button class="none" aria-label="Empty space"></button>'; const r = recipe(id), ok = !lacks(r) && can(r.cost); return `<button data-c="${i}" class="mk${ok ? ' ok' : ''}${placing?.r === r ? ' on' : ''}" aria-label="Craft ${r.name.toLowerCase()}, ${costText(r.cost)}">${icon(id)}<small>${SHORT[id] || r.name}</small></button>`; }).join('') + `<button data-all="1" class="mk" aria-label="Everything you can craft">${icon('list')}<small>All</small></button>`;
  if (t !== barHTML || !$('inv').querySelector('[data-all]')) $('inv').innerHTML = barHTML = t;
}
function tapBar(i) { const r = recipe(barIds[i]); if (!r) return; const same = placing?.r === r; stopPlacing(); if (!same) craft(r); hudDirty = true; }
function drawInv() { hudDirty = false; $('bCraft').classList.toggle('on', craftBar); if (craftBar) { drawBar(); if (S.torch && !hasLight()) S.torch = 0; return touchUI(); } const w = weapon(); $('inv').innerHTML = S.pack.slice(0, 7).map((s, i) => slotHTML(s, i, s && (s.k === 'torch' || s.k === 'lantern' ? S.torch : s.k === w))).join('') + `<button data-bag="1" aria-label="Open backpack">${icon('bag')}<b>${S.pack.filter(Boolean).length}/${S.pack.length}</b></button>`; if (S.torch && !hasLight()) S.torch = 0; touchUI(); }
function goal() {
  const n = isNight(), of = (k, c) => `${NAMES[k].toLowerCase()} ${Math.min(count(k), c)}/${c}`, list = c => { const t = Object.entries(c).map(([k, v]) => of(k, v)).join(', '); return t[0].toUpperCase() + t.slice(1); };
  if (sos) return sosLines();
  if (S.won) return ['You could leave any time', 'The boat is waiting'];
  if (redNight()) return king ? foe() ? ['Bring down ' + foe().king.replace('The', 'the'), foe().how] : ['Bring down the King', 'Break the chain, climb, hit the heart'] : ['Hold your camp', foe()?.call || 'The King comes with the third wave'];
  if (redDay() && S.t > .4) return ['The Red Tide comes tonight', 'Build walls and a ballista, and make arrows'];
  if (S.lit) return ['Survive until dawn', 'Then the tide takes you home'];
  if (n && S.day < 3) return ['Survive the night', 'Stay by a fire and fight what comes'];
  if (!built.some(b => b.k === 'fire')) return ['Build a campfire before dark', list({ wood: 5, stone: 4 })];
  if (!has('spear') && !has('cspear')) return ['Craft a spear', list({ wood: 4, stone: 3, fibre: 2 })];
  if (!built.some(b => b.k === 'bed' || b.k === 'mat')) return ['Make somewhere to sleep', 'A leaf mat, or a bed from ' + list({ wood: 5, wool: 2 }).toLowerCase()];
  if (S.stage < 1 && !has('pick')) return ['Craft a pickaxe', list({ wood: 3, stone: 5, fibre: 2 })];
  if (S.stage < 1 && needs().copper && count('copper') < needs().copper) return ['Mine copper for the boat', caveOf(P.x) ? of('copper', needs().copper) + '. Look for orange rock.' : 'The caves are marked on the compass'];
  if (S.stage < 4) return ['Boat: ' + STAGES[S.stage].label.toLowerCase(), 'Still needs ' + costText(needs())];
  return ['The boat is ready', 'Go to it and get ready to sail'];
}
let barT = 0; const cx = $('compass').getContext('2d'); let pathCache = {};
function drawHud() {
  for (const [k] of STATS) { const e = $('s-' + k); const v = k === 'air' ? P.air : S[k]; e.querySelector('i').style.width = v + '%'; e.classList.toggle('low', v < 22 && k !== 'stam'); if (k === 'air') e.hidden = v > 99; if (k === 'heat') e.hidden = isle !== 'ice'; }
  if (craftBar && perf > barT) { barT = perf + .4; hudDirty = true; } if (hudDirty) drawInv(); const hr = Math.floor(S.t * 24), mi = Math.floor(S.t * 144 % 6) * 10;
  $('when').textContent = `Day ${S.day}, ${hr}:${String(mi).padStart(2, '0')}`; const [a, b] = goal(); $('g1').textContent = a; $('g2').textContent = b; { const t = king || sos || S.daily ? '' : trail3(), e = $('g3'); if (e.textContent !== t) e.textContent = t; } { const e = $('scL'), t = S.daily ? `Score ${(S.score + Math.round((king ? 1 - king.hp / king.max : 0) * 600)).toLocaleString('en-AU')}` : ''; if (e.textContent !== t) e.textContent = t; e.hidden = !t; } drawPowers();
  $('aimT').textContent = P.charge > .4 ? 'Let go to strike' : placing ? (placing.ok ? 'Place ' + placing.r.name.toLowerCase() : 'No room here') : target ? target.label : ''; const bar = !placing && target?.bar; $('aimB').hidden = bar == null || bar === false; if (bar) $('aimB').firstChild.style.width = bar * 100 + '%';
  $('fx').style.opacity = clamp(P.hurt * .8 + (S.hp < 30 ? .35 + Math.sin(perf * 5) * .1 : 0), 0, 1);
  const c = $('compass'), w = c.clientWidth, h = c.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, w, h);
  const span = 1.5, X = ang => { const d = Math.atan2(Math.sin(ang - view.yaw), Math.cos(ang - view.yaw)); return Math.abs(d) < span ? w / 2 - d / span * w / 2 : null; }, fade = x => 1 - Math.pow(Math.abs(x / w * 2 - 1), 3);
  cx.textAlign = 'center'; cx.shadowColor = 'rgba(0,0,0,.7)'; cx.shadowBlur = 3; cx.fillStyle = '#f6efdf'; cx.font = '700 17px "Barlow Semi Condensed",sans-serif';
  for (let i = 0; i < 16; i++) { const x = X(i * Math.PI / 8); if (x == null) continue; cx.globalAlpha = fade(x); if (i % 4) cx.fillRect(x - 1, 6, 2, i % 2 ? 4 : 7); else cx.fillText('NWSE'[i / 4], x, 16); }
  const mark = (k, col, tx, tz) => { const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz); if (d < 4) return; const x = X(Math.atan2(-dx, -dz)); if (x == null) return; cx.save(); cx.globalAlpha = Math.max(.25, fade(x)); cx.translate(x - 8, 19); cx.scale(.68, .68); cx.fillStyle = col; cx.fill(pathCache[k] ||= new Path2D(ICON[k]), 'evenodd'); cx.restore(); };
  const inC = caveOf(P.x); if (inC) { mark('cave', '#e9f7ff', inC.exit.x, inC.exit.z); cx.globalAlpha = 1; return; }
  const nc = caves.reduce((a, b) => Math.hypot(a.ex - P.x, a.ez - P.z) < Math.hypot(b.ex - P.x, b.ez - P.z) ? a : b); mark('cave', '#d9c2ff', nc.ex, nc.ez);
  const q = ponds.reduce((a, b) => Math.hypot(a.x - P.x, a.z - P.z) < Math.hypot(b.x - P.x, b.z - P.z) ? a : b); mark('drop', '#6fd6f5', q.x, q.z); { const m = has('shovel') && nearMound(); if (m) mark('shovel', '#e8b878', m.x, m.z); } mark('boat', '#ffb52e', boat.x, boat.z); if (S.raft && !P.fly) mark('raft', '#8fe0ea', S.raft.x, S.raft.z); palMarks(mark); campMarks(mark); if (S.goTo) { const q = placeAt(S.goTo); mark('star', '#ff9a58', q.x, q.z); } else if (relicHas(0)) { const q = nearSecret(); if (q) mark('star', '#ffe08a', q.x, q.z); } if (!S.looted) mark('chest', '#f6efdf', summit.x, summit.z); for (const f of folk) mark('person', !f.met || f.down ? '#ff7d8f' : needy(f) ? '#ffb52e' : f === folk[S.track] ? '#ffffff' : '#a9c4bd', f.x, f.z); { const b = built.find(b => b.k === 'car'); if (b) mark('car', '#ff9a58', b.x, b.z); } if (S.site) mark('camp', '#9be08a', S.site.x, S.site.z); const camp = built.find(b => b.k === 'shelter') || built.find(b => b.k === 'bed') || fires.filter(f => !f.theirs).at(-1); if (camp) mark('shelter', '#ff8a70', camp.x, camp.z);
  cx.globalAlpha = 1;
}
function drawCraft() {
  $('list').innerHTML = RECIPES.map((r, i) => { if (r.group) { const q = RECIPES.slice(i + 1), e = q.findIndex(x => x.group); return q.slice(0, e < 0 ? 99 : e).some(knows) ? `<h3>${r.group}</h3>` : ''; } if (!knows(r)) return ''; const own = owned(r), no = own ? '' : lacks(r); return `<button data-r="${i}" aria-disabled="${!!own || !!no || !can(r.cost)}">${icon(r.id)}<span><strong>${r.name}</strong><small>${no ? `<span class="no">${no}</span>` : r.text}</small></span><span class="cost">${own ? r.up ? 'Fully upgraded' : 'You have it' : Object.entries(r.cost).map(([k, n]) => `<span class="${count(k) < n ? 'no' : ''}" aria-label="${count(k)} of ${n} ${NAMES[k]}">${icon(k)}${Math.min(count(k), n)}/${n}</span>`).join('')}</span></button>`; }).join('') + mysteries();
}
// backpack and chest screen
let chest = null, sel = -1;
function drawBag() {
  const s = S.pack[sel]; $('bagT').textContent = chest ? 'Chest' : 'Backpack'; $('bagP').textContent = chest ? 'Tap a stack to move it between your backpack and the chest.' : s ? armName(s.k) + '. Tap another space to move it there.' : 'Tap something to use, move or drop it. The top row is the one you see while playing.';
  $('bagD').textContent = has('shovel') || S.dig ? digLine() : ''; $('bagD').hidden = !!chest || !(has('shovel') || S.dig); $('packG').innerHTML = S.pack.map((x, i) => slotHTML(x, i, !chest && i === sel)).join(''); $('chestW').hidden = !chest; if (chest) $('chestG').innerHTML = chest.items.map((x, i) => slotHTML(x, i)).join('');
  $('bagR').hidden = !!chest || !S.relics.length; $('bagR').innerHTML = relicLines(); $('bagUse').hidden = !!chest || !s || !FOOD[s.k]; $('bagDrop').hidden = !!chest || !s;
}
function shift(from, to, i) { const s = from[i]; if (!s) return; const left = stow(to, s.k, s.n); if (left === s.n && s.n) say('No space'); if (left) s.n = left; else from[i] = null; sfx.take(); hudDirty = true; drawBag(); }
$('packG').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; if (chest) shift(S.pack, chest.items, +b.dataset.i); else { const i = +b.dataset.i; if (sel >= 0 && sel !== i && S.pack[sel]) { [S.pack[sel], S.pack[i]] = [S.pack[i], S.pack[sel]]; sel = -1; hudDirty = true; play('tick', null, 1.4); } else sel = sel === i ? -1 : i; drawBag(); } });
$('chestG').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) shift(chest.items, S.pack, +b.dataset.i); });
$('bagUse').addEventListener('click', () => { const s = S.pack[sel]; if (s) eat(s.k); drawBag(); });
$('bagDrop').addEventListener('click', () => { const s = S.pack[sel]; if (!s) return; addDrop(s.k, s.n, P.x + rand(-1, 1), P.z + rand(-1, 1)); S.pack[sel] = null; hudDirty = true; play('land', null, .5); drawBag(); });
$('bagX').addEventListener('click', () => close());
const SCREENS = { bag: 'bag', title: 'title', look: 'look', craft: 'craft', paused: 'paused', dead: 'dead', won: 'won', talk: 'talk', people: 'people', map: 'map', note: 'note', legend: 'legend', trade: 'trade', chart: 'chart', photo: 'photoS', card: 'cardS', daily: 'dailyS' };
function show(m) {
  mode = m; for (const s in SCREENS) $(SCREENS[s]).hidden = s !== m; $('hud').hidden = !['play', 'craft', 'rest', 'bag', 'talk', 'people', 'map', 'note', 'legend', 'trade'].includes(m); $('fx').style.opacity = 0;
  $('keys').hidden = touching; if (m !== 'play') { input.clear(); if (document.pointerLockElement) document.exitPointerLock(); } touchUI(); if (m === 'craft') drawCraft(); if (m === 'people') drawPeople(); if (m === 'map') drawMap(); if (m === 'legend') drawLegendary(); if (m === 'trade') drawTrade(); if (m === 'bag') drawBag(); else sel = -1; if (m === 'play') canvas.focus({ preventScroll: true });
}
const close = () => { show('play'); lock(); };
function touchUI() { $('touch').hidden = !touching || mode !== 'play'; $('bTorch').hidden = !hasLight(); $('bTorch').classList.toggle('on', !!S.torch); $('bCancel').hidden = !placing; $('bCraft').hidden = $('bBag').hidden = $('bRoll').hidden = !!placing; actIcon = ''; }
let chWas = 0, actIcon = ''; $('bJump').innerHTML = icon('jump'); $('bRoll').innerHTML = icon('roll'); $('bCraft').innerHTML = icon('hammer'); $('bBag').innerHTML = icon('bag'); $('bTorch').innerHTML = icon('torch'); $('bCancel').innerHTML = icon('x'); $('pause').innerHTML = icon('pause'); $('bFolk').innerHTML = icon('person');
function drawAct() { const ch = P.charge > .4 ? 1 : P.charge / .4, q = Math.round(ch * 20); if (q !== chWas) { chWas = q; $('bAct').style.boxShadow = q ? `0 0 0 ${3 + q * .35}px rgba(255,181,46,${.25 + q * .035})` : ''; } const k = placing ? 'hammer' : !target || target.kind === 'mob' ? weapon() || 'hand' : target.kind === 'res' && TYPES[target.o.type].tool ? (rocky(target.o.type) && has('pick') ? 'pick' : 'axe') : { dig: 'shovel', fish: 'fish', cave: 'cave', leave: 'cave', door: 'shelter', furn: 'furnace', barrel: 'drop', drink: 'drop', cook: 'food', fuel: 'wood', sail: 'boat', boat: 'hammer', chest: 'chest', loot: 'chest', mend: 'hammer', prop: 'hammer', carfit: 'hammer', carfix: 'hammer', drive: 'car', exit: 'x', off: 'x', pal: 'paw', station: 'camp', quest: 'star', trader: 'gold', feast: 'food', board: 'raft', bottle: 'bottle', talk: 'talk', rest: 'bed' }[target.kind] || 'hand'; if (k !== actIcon) $('bAct').innerHTML = icon(actIcon = k); }
function help() { $('help').innerHTML = (touching ? [['Left thumb', 'move, push to the edge to run'], ['Right thumb', 'drag to look around'], ['Big button', 'attack, gather, drink, build. Hold it in a fight to wind up a heavy blow'], ['Red Tide', 'on night 3 and every fourth night after, a giant comes. Dodge the marked ground, and read the line under its name to see how to hurt it'], ['Roll button', 'dodge. Roll just as a monster strikes to slow time and hit back harder'], ['Arrow button', 'jump. Hold it while swimming to dive'], ['Hammer', 'switch the bottom bar between your backpack and crafting. Tap All for the full list'], ['Pause', 'photo mode, how hard the game is, and the island of the day'], ['Star button', 'your skills, weapons, companion and trophies'], ['Survivors', 'talk to them. Each has a talent and a story of their own'], ['Compass', 'tap it to open the map and your journal'], ['Person', 'find anyone who has washed ashore'], ['Shovel', 'tap it in your backpack to hold it, then the big button digs anywhere'], ['Backpack', 'open it with the round button. Tap food to eat it, a weapon to hold it, materials to drop them']] : [['W A S D', 'move, Shift to run, Space to jump or dive'], ['Mouse', 'look, click or E to use and attack. Hold it in a fight for a heavy blow'], ['R', 'roll. Roll just as a monster strikes to slow time and hit back harder'], ['C', 'switch the bottom bar to crafting, then 1 to 7 makes things. Tab opens the full list'], ['1 to 7', 'use that backpack space, or pick that weapon'], ['B', 'open backpack'], ['F', 'find your people'], ['Shovel', 'pick it from your backpack, then click to dig anywhere'], ['T', 'torch on or off']]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }

// character screen
let lookBack = 'new', spin = 0;
function drawLook() {
  $('opts').innerHTML = Object.entries(LOOKS).map(([k, o]) => `<h3 id="h-${k}">${o.label}</h3><div class="opts" role="group" aria-labelledby="h-${k}">${(o.opts || o.sw).map((v, i) => `<button id="o-${k}-${i}" data-k="${k}" data-i="${i}" aria-pressed="${look[k] === i}" ${o.sw ? `class="sw" style="--s:${v}" aria-label="${o.label} ${i + 1}"` : ''}>${o.sw ? '' : v}</button>`).join('')}</div>`).join(''); drawWhere();
}
function openLook(back) { lookBack = back; $('begin').textContent = back === 'new' ? 'Wash ashore' : 'Done'; $('who').value = who; spin = 0; P.swing = 0; if (back === 'new') clearMobs(); drawLook(); dress(); show('look'); }
$('opts').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; look[b.dataset.k] = +b.dataset.i; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b); dress(); });
$('dice').addEventListener('click', () => { look = randomLook(); drawLook(); dress(); });
$('who').addEventListener('input', e => who = e.target.value.trim());
$('begin').addEventListener('click', () => { store('deadtide-look', { look, who }); audioOn(); if (lookBack === 'new') { startNew(); } else { show('play'); lock(); } });

/* ---------- secrets of the island: landmarks, story, map, treasures and ways to travel ---------- */
const PLACES = [
  { id: 'light', name: 'The old lighthouse', icon: 'lamp', r: 30, act: () => S.light ? 'Look out from the lighthouse' : 'Relight the lamp (4 wood, 3 coal, 1 copper)', cost: { wood: 4, coal: 3, copper: 1 } },
  { id: 'plane', name: 'The crashed plane', icon: 'plane', r: 24, act: () => 'Search the wreck' },
  { id: 'ship', name: 'The sunken ship', icon: 'boat', r: 26, act: () => 'Open the captain’s chest' },
  { id: 'tunnel', name: 'The smugglers’ tunnel', icon: 'cave', r: 14, act: () => 'Go down the tunnel' },
  { id: 'temple', name: 'The jungle temple', icon: 'temple', r: 28, act: () => 'Open the temple chest' },
  { id: 'mast', name: 'The radio mast', icon: 'mast', r: 26, act: () => S.radio ? 'Read the logbook again' : 'Repair the radio (3 copper, 4 fibre)', cost: { copper: 3, fibre: 4 } },
  { id: 'whale', name: 'The whale graveyard', icon: 'whale', r: 28, act: () => 'Search the bones' },
  { id: 'vent', name: 'The volcano vent', icon: 'flame', r: 26, act: () => 'Pick through the hot rocks' }
];
const NOTES = {
  b0: ['A message in a bottle', 'To whoever is washed up here next.\n\nBury nobody below the tide line. They do not stay buried. Go to the lighthouse and light it if you can. It was never there for the ships.\n\nIda Marsh, lighthouse keeper, 1911', ['light']],
  b1: ['A stained page', 'The company dug for salt and found a chain, each link as thick as a man. The foreman had it cut and sold the iron.\n\nThat night the whole crew of the ferry walked up the beach. The ferry sank in March.\n\nLook at the carvings in the jungle. Somebody knew.', ['temple', 'vent']],
  b2: ['A captain’s last letter', 'We are the Meridian, eleven souls, going down in sight of land. The whales came ashore ahead of us, every one, as if something had frightened them out of the water.\n\nMy chest is on the deck. You are welcome to it.', ['ship', 'whale']],
  b3: ['A pilot’s note', 'Engine gone, put her down in the trees. There is a radio mast on the mountain and it still has a voice in it. I heard it say my name.\n\nThe silk in the wreck is good. If I had two arms I would build wings and go.\n\nRuth Calder, 1974', ['plane', 'mast']],
  b4: ['A smuggler’s receipt', 'Twelve crates through the hole, in at one side of the island and out at the other before the dogs had their boots on.\n\nThe lads will not go down after dark now. They say there is something in there that breathes when the tide does.', ['tunnel']],
  b5: ['A new bottle, still dry', 'There is a light across the water from my island. I have been signalling it every night for a year and last night somebody signalled back.\n\nIt was you, wasn’t it? Please say it was you.', []],
  light: ['The keeper’s log', '3 March. The company has ordered the lamp put out to save oil. I told them what it is for. They laughed.\n\n4 March. Dark. He is moving under the water.\n\n5 March. The drowned came to the door and asked me, very politely, to leave it dark.', []],
  plane: ['The flight recorder', '“There’s someone standing in the sea. No, not wading. Standing. He’s as tall as the... turn, turn, turn.”\n\nThe parachute silk is still packed. It would make a fine pair of wings.', []],
  ship: ['The Meridian’s log', 'Every name on the crew list has been crossed out in the same wet hand. Under the last one somebody has written: HE COUNTS US.\n\nAnyone who drowns here belongs to him.', []],
  tunnel: ['Scratched on the tunnel wall', 'He was a king once. His own people chained him under the sea, and he let them, because he knew they would forget why.\n\nThree things hold him: a light to watch him, a bell to wake the living, a fire to keep the iron hot.', []],
  temple: ['The temple carving', 'A king wades into the sea with a chain on each wrist. Behind him his people hold up a lamp, a bell and a burning mountain.\n\nIn the last picture the people are gone, and the king is looking at you.', []],
  mast: ['The operator’s logbook', 'All stations quiet since Tuesday. One voice left on the short wave, very young, on another island. Calls itself Wren.\n\nIf you mend this set, talk to her. She has been alone a long time.', []],
  whale: ['Cut into a rib', 'They were not hunted. They swam until there was no more sea.\n\nThe oldest one has a tooth missing, taken clean out, and a line of tally marks where it was. Forty one.', []],
  vent: ['On a company helmet', 'Hot enough to weld a link as thick as a man. We could mend the chain here. The foreman will not hear of it.\n\nIf you are reading this and he is walking, break the iron he still wears. It is the only thing that hurts him.', []],
  r0: ['Radio: a voice', '“Hello? Oh. Oh, you’re real.\n\nI’m Wren. I’m on Ash Key, I think I can see your island when the air is clear. Don’t switch off. I’ll call you every day, all right? Every day.”', []],
  r1: ['Radio: Wren, second call', '“Do yours only come at night too? Mine wait in the shallows until the sun goes. I used to know some of them.\n\nI count them in. It’s always the same number. When one of mine dies there’s one more the next night.”', []],
  r2: ['Radio: Wren, third call', '“I found the salt company’s maps. There were seven islands. Seven lighthouses. They put every lamp out in the same week.\n\nYours is the only one I’ve ever seen lit.”', []],
  r3: ['Radio: Wren, fourth call', '“Last night the sea here went red and a giant walked out of it. But you had one too, didn’t you? The same night. I heard yours over the radio.\n\nSo there’s more than one king.”', []],
  r4: ['Radio: Wren, last call', '“My batteries are nearly gone, so listen. When your boat is finished don’t sail for home. Home put the lamps out.\n\nSail east. Bring a light. I’ll be the one waving.”', []]
};
const NOTE_IDS = Object.keys(NOTES);
const POWERS = [
  'Shows the nearest secret as a star on your compass',
  'Pulls you back from death once a day',
  'Ring it once a day to drive off every monster on land',
  'Your breath lasts twice as long underwater',
  'You see twice as far when the map draws itself',
  'Slows everything but you for three seconds',
  'Sharks and serpents come less often and bite half as hard',
  'Hunger and thirst come a third more slowly'
];
const relicHas = i => S.relics.includes(i);
let marksG = null, bottles = [], lampG = null, beamG = null, lavaL = null, idols = [], templeDoor = null, mastLamp = null, zipLine = null, watchT = 0, gliderM = null, raftM = null, seenAt = 0, smoke = [], smokeTex = null, stoneT = 0, mapBase = null, mapSeed = null, noteBack = 'play', mapHits = [];
const SEEN = 55, SCELL = 8; let seen = new Uint8Array(SEEN * SEEN);
const packSeen = () => { let s = ''; for (let i = 0; i < seen.length; i += 4) s += (seen[i] | seen[i + 1] << 1 | seen[i + 2] << 2 | seen[i + 3] << 3).toString(16); return s; };
const openSeen = s => { seen = new Uint8Array(SEEN * SEEN); for (let i = 0; i < (s || '').length; i++) { const v = parseInt(s[i], 16); for (let k = 0; k < 4; k++) if (v >> k & 1 && i * 4 + k < seen.length) seen[i * 4 + k] = 1; } };
const local = (o, x, z) => [o.x + x * Math.cos(o.a) + z * Math.sin(o.a), o.z - x * Math.sin(o.a) + z * Math.cos(o.a)];
const place3 = i => { const q = S.lm[i]; return { x: q[0], z: q[1], a: q[2] }; };

/* models, made the first time they are needed */
const LG = {}, lgeo = (k, f) => LG[k] ||= f();
function shipHull(inside) {
  const g = new THREE.PlaneGeometry(1, 1, 30, 14), p = g.attributes.position, c = [], col = new THREE.Color(), L = 17;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .5, v = p.getY(i) * 2, w = 2.7 * Math.pow(Math.max(0, Math.sin(Math.PI * (.06 + u * .9))), .55) * (inside ? .94 : 1), a = v * 1.5, sheer = Math.pow(Math.abs(u - .5) * 2, 3) * 1.5, up = 1 - Math.cos(a), torn = Math.abs(v) > .85 && noise(u * 22 + (v > 0 ? 9 : 0), 3) > .55 ? .5 : 0;
    p.setXYZ(i, Math.sin(a) * w, up * (3.1 + sheer) - torn + (inside ? .1 : 0), (u - .5) * L); col.set(['#4e4232', '#5b4c38', '#43392c'][Math.floor(Math.abs(v) * 7) % 3]).lerp(PC.set('#4d6348'), noise(u * 12, v * 5 + 4) * .7); c.push(col.r, col.g, col.b);
  }
  g.toNonIndexed; const n = g.toNonIndexed(), cc = [], ix = g.index.array; for (const i of ix) cc.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]); n.userData.cols = cc; return n;
}
const GEO = {
  lampOut: () => mk([[G.cyl(.6, .6, 1.2, 14), '#59696c', [0, 0, 0]]]),
  hatch: () => mk([
    ...Array.from({ length: 11 }, (_, i) => [boulder(100 + i, 9, 3), ['#827c76', '#6d6a6c', '#8d8780'][i % 3], [Math.cos(i * .571) * 1.35, .15, Math.sin(i * .571) * 1.35], [0, i, 0], [.45, .4, .45]]),
    [G.cyl(1.15, 1.15, .06, 20), '#050607', [0, .12, 0]], [G.box(1.1, .1, 2), '#6b5236', [-1.5, .75, 0], [0, 0, 1.15], undefined, undefined, BARK], [G.box(1.1, .1, 2), '#7a5e3e', [1.5, .7, 0], [0, 0, -1.05], undefined, undefined, BARK],
    ...[-.3, .3].map(x => [G.cyl(.05, .05, 1.8, 6), '#8a6440', [x, .5, .75], [-.25, 0, 0], undefined, undefined, BARK]), ...[.3, .7, 1.1].map(y => [G.cyl(.04, .04, .6, 6), '#8a6440', [0, y, .8 - y * .1], [0, 0, 1.571], undefined, undefined, BARK]),
    [G.cyl(.08, .1, 2.3, 7), '#6b5236', [1.7, 1.1, 1.2], undefined, undefined, undefined, BARK], [G.box(.6, .08, .08), '#6b5236', [1.45, 2.15, 1.2], undefined, undefined, undefined, BARK], [G.box(.26, .34, .26), '#d8a23a', [1.2, 1.9, 1.2], undefined, undefined, undefined, METAL],
    [G.box(.9, .7, .8), '#7a5e3e', [-1.9, .35, 1.6], [0, .4, 0], undefined, undefined, BARK], [G.cyl(.36, .36, .9, 12), '#6b5236', [-2.3, .45, .5], undefined, undefined, undefined, BARK]
  ]),
  idol: () => mk([[G.box(1, .4, 1), '#6a6a58', [0, .15, 0], undefined, undefined, undefined, STONE], [G.box(.7, 1.5, .5), '#86826e', [0, 1, 0], undefined, undefined, undefined, STONE], [G.box(.95, .85, .6), '#908c78', [0, 2, 0], undefined, undefined, undefined, STONE]]),
  sign0: () => mk([[G.cyl(.17, .17, .12, 14), '#fff', [0, 0, 0], [1.571, 0, 0]], ...Array.from({ length: 8 }, (_, i) => [G.box(.06, .12, .1), '#fff', [Math.sin(i * .785) * .29, Math.cos(i * .785) * .29, 0], [0, 0, -i * .785]])]),
  sign1: () => mk([[new THREE.TorusGeometry(.22, .07, 6, 16, 3.9).rotateZ(-.4), '#fff', [0, 0, 0]]]),
  sign2: () => mk([-.16, .02, .2].flatMap(y => [-.18, 0, .18].map((x, i) => [G.box(.2, .06, .1), '#fff', [x, y, 0], [0, 0, i % 2 ? .5 : -.5]]))),
  door: () => mk([[G.box(1.7, 2.3, .3), '#94907c', [0, 1.1, 0], undefined, undefined, undefined, STONE], [G.box(.2, 1.6, .1), '#5d5d4c', [0, 1.1, -.18]], [G.box(1, .2, .1), '#5d5d4c', [0, 1.5, -.18]]]),
  tower2: () => { const H2 = 15, at = (s, t, y) => [s * lerp(1.25, .32, y / H2), y, t * lerp(1.25, .32, y / H2)], red = y => Math.floor(y / 2.5) % 2 ? '#c4c0b4' : '#a8412f', out = []; const bar = (a, b, r, c) => { const d = V(...b).sub(V(...a)), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); out.push([G.cyl(r, r, l, 5), c, a.map((v, i) => (v + b[i]) / 2), [e.x, e.y, e.z], undefined, undefined, METAL]); }, cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let y = 0; y < H2; y += 2.5) cs.forEach(([s, t], i) => { const [s2, t2] = cs[(i + 1) % 4]; bar(at(s, t, y), at(s, t, y + 2.5), .07, red(y)); bar(at(s, t, y), at(s2, t2, y + 2.5), .035, red(y)); bar(at(s, t, y + 2.5), at(s2, t2, y + 2.5), .035, red(y)); });
    out.push([G.cyl(.05, .07, 3, 6), '#c4c0b4', [0, H2 + 1.4, 0], undefined, undefined, undefined, METAL], [G.cyl(.7, .2, .3, 16), '#b4b1a6', [.6, 10.5, 0], [0, 0, -1.3], undefined, undefined, METAL], [G.box(.7, .9, .5), '#3c4244', [0, .45, 1.1], undefined, undefined, undefined, METAL]);
    for (const [s, t] of cs) bar([s * .5, 11, t * .5], [s * 4.6, 0, t * 4.6], .02, '#55585a'); return mk(out); },
  whale: () => { const one = (ox, oz, s, ry) => { const c = Math.cos(ry), n = Math.sin(ry), at = (x, y, z) => [ox + (x * c + z * n) * s, y * s, oz + (-x * n + z * c) * s], b = ['#d8cfb8', '#cbc1a8', '#e2dac6'], out = []; for (let i = 0; i < 11; i++) { const r = 2.1 * Math.sin(.5 + i * .23); out.push([new THREE.TorusGeometry(r, .11, 6, 14, 2.5), b[i % 3], at(0, .1, i * .85), [0, ry, 0], [s, s * 1.25, s * 1.2], 2, SHELL], [G.cyl(.24, .28, .6, 8), b[i % 3], at(0, .16, i * .85), [1.571, 0, -ry], [s, s, s], undefined, SHELL]); }
      for (let i = 0; i < 6; i++) out.push([G.cyl(.18 - i * .02, .2 - i * .02, .6, 7), b[i % 3], at(0, .12, 9.4 + i * .7), [1.571, 0, -ry], [s, s, s], undefined, SHELL]);
      out.push([G.cone(1.15, 4.4, 9), b[0], at(0, .55, -3), [-1.571, ry, 0], [s, s, s * .6], 2, SHELL], [G.ball(1.1), b[1], at(0, .75, -.9), undefined, [s * 1.1, s * .85, s], true, SHELL], ...[-1, 1].flatMap(q => [[bone([0, 0, 0], [q * .5, 0, -4.4], .16, .09, b[2], SHELL)[0], b[2], at(q * 1.1, .15, -.6), [0, ry, 0], [s, s, s], undefined, SHELL], [G.ball(.27), '#2a2620', at(q * .95, .85, -1.3), undefined, [s, s, s]]])); return out; };
    return mk([...one(0, 0, 1.25, .3), ...one(-7.5, 4, .85, -1.1), ...one(8, 2, .7, 1.9), ...Array.from({ length: 14 }, (_, i) => [G.cyl(.07, .1, .8 + (i % 3) * .3, 6), '#d8cfb8', [Math.sin(i * 2.4) * (4 + i * .4), .08, Math.cos(i * 2.4) * (4 + i * .4)], [1.5, i, 0], undefined, undefined, SHELL])]); },
  vent: () => mk([
    ...Array.from({ length: 20 }, (_, i) => [boulder(300 + i, 10, 3), ['#2f2b2c', '#3b3434', '#262325'][i % 3], [Math.cos(i * .314) * (3.3 + (i % 3) * .35), .25 + (i % 4) * .14, Math.sin(i * .314) * (3.3 + (i % 3) * .35)], [0, i, 0], [.95, .8 + (i % 3) * .25, .95]]),
    ...Array.from({ length: 16 }, (_, i) => [boulder(330 + i, 9, 3), '#3b3434', [Math.cos(i * .39 + .2) * (5 + (i % 4) * .7), .02, Math.sin(i * .39 + .2) * (5 + (i % 4) * .7)], [0, i, 0], [.5, .35, .5]])
  ]),
  post: () => mk([[G.cyl(.14, .18, 3.6, 8), '#7a5e3e', [-.7, 1.7, 0], [0, 0, -.1], undefined, undefined, BARK], [G.cyl(.14, .18, 3.6, 8), '#7a5e3e', [.7, 1.7, 0], [0, 0, .1], undefined, undefined, BARK], [G.cyl(.1, .1, 2, 8), '#6b5236', [0, 3.25, 0], [0, 0, 1.571], undefined, undefined, BARK], [G.cyl(.17, .17, .14, 12), '#8c8c88', [0, 3.05, 0], [1.571, 0, 0], undefined, undefined, METAL]]),
  bottle: () => mk([[G.cyl(.11, .11, .34, 10), '#6fae8c', [0, .12, 0], [0, 0, 1.45]], [G.cyl(.045, .1, .14, 9), '#6fae8c', [-.23, .15, 0], [0, 0, 1.45]], [G.cyl(.05, .05, .07, 8), '#a5825a', [-.32, .16, 0], [0, 0, 1.45]], [G.cyl(.05, .05, .26, 7), '#f1e6c8', [.02, .19, 0], [0, 0, 1.45]]]),
  glider: () => { const tri = new THREE.BufferGeometry(), N = 10, p = [], c = [], q = new THREE.Color(), pt = (u, v) => { const x = u * 2.9 * v, z = -1.25 + v * 2.3 - Math.abs(u) * .12, y = -Math.abs(u) * v * .5 + Math.sin(Math.abs(u) * Math.PI) * .22 * v; return [x, y, z]; };
    for (let i = -N; i < N; i++) { const a = pt(i / N, 1), b = pt((i + 1) / N, 1), n = [0, 0, -1.25]; p.push(...n, ...a, ...b); q.set(Math.abs(i + .5) < 3 ? '#e8dfc8' : Math.abs(i + .5) < 7 ? '#d9632c' : '#e8dfc8'); for (let k = 0; k < 3; k++) c.push(q.r, q.g, q.b); } tri.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); tri.computeVertexNormals(); tri.userData.cols = c;
    return mk([[tri, '#fff', [0, 0, 0], undefined, undefined, undefined, CLOTH], [G.cyl(.035, .035, 3.8, 6), '#8a6440', [1.42, -.22, -.12], [1.571, 0, -.9]], [G.cyl(.035, .035, 3.8, 6), '#8a6440', [-1.42, -.22, -.12], [1.571, 0, .9]], [G.cyl(.035, .035, 2.4, 6), '#8a6440', [0, .02, -.1], [1.571, 0, 0]], [G.cyl(.03, .03, 1.15, 6), '#5d4631', [0, -.95, -.25], [0, 0, 1.571]], [G.cyl(.02, .02, 1.1, 5), '#5d4631', [.3, -.45, -.2], [0, 0, .5]], [G.cyl(.02, .02, 1.1, 5), '#5d4631', [-.3, -.45, -.2], [0, 0, -.5]]]); },
  raft: () => mk([...Array.from({ length: 7 }, (_, i) => [G.cyl(.17, .18, 3.1 + (i % 3) * .16, 9), i % 2 ? '#8a6440' : '#7a5836', [-1.02 + i * .34, .05, 0], [1.571, 0, 0], undefined, undefined, BARK]), ...[-1.1, 0, 1.1].map(z => [G.cyl(.07, .07, 2.5, 7), '#a17a4e', [0, .24, z], [0, 0, 1.571], undefined, undefined, BARK]), ...[-1.1, 1.1].flatMap(z => [-.68, 0, .68].map(x => [G.box(.12, .1, .3), '#d8c566', [x, .27, z]])), [G.box(.7, .4, .5), '#7a5e3e', [.6, .45, 1.1], [0, .3, 0], undefined, undefined, BARK], [G.cyl(.05, .06, 1.7, 7), '#6b5236', [-.8, 1, 1.25], undefined, undefined, undefined, BARK], [G.box(.24, .3, .24), '#d8a23a', [-.8, 1.95, 1.25], undefined, undefined, undefined, METAL]])
};
const SHIP0 = () => [
    [shipHull(0), '#fff', [0, 0, 0], undefined, undefined, 2, BARK], [shipHull(1), '#fff', [0, 0, 0], undefined, undefined, 2, BARK],
    ...Array.from({ length: 13 }, (_, i) => i === 5 || i === 9 ? null : [G.box(4.7 - Math.abs(i - 6) * .22, .12, .72), i % 2 ? '#5d5140' : '#514636', [0, 2.35, -5.4 + i * .85], [0, 0, (i % 3 - 1) * .02], undefined, undefined, BARK]).filter(Boolean),
    [G.cyl(.16, .24, 8.8, 10), '#5b4c38', [0, 5.6, -2], [.1, 0, .06], undefined, undefined, BARK], [G.cyl(.09, .1, 4.4, 8), '#5b4c38', [.3, 7.4, -2.2], [0, .3, 1.5], undefined, undefined, BARK], [G.cyl(.18, .24, 3.2, 10), '#5b4c38', [0, 3.6, 3.4], [-.25, 0, -.1], undefined, undefined, BARK],
    [G.box(1.2, .7, .75), '#7a5836', [.7, 2.75, 1.2], [0, .4, 0], undefined, undefined, BARK], [G.box(1.26, .1, .8), '#d8b04a', [.7, 2.95, 1.2], [0, .4, 0], undefined, undefined, METAL],
    ...barnacles(Array.from({ length: 34 }, (_, i) => { const u = noise(i * 3.1, 1) * 1.6 - .8, s = i % 2 ? 1 : -1; return [s * (2.2 - Math.abs(u)), 1.4 + noise(i, 6) * 1.2, u * 7, .1 + noise(i, 9) * .08, 0, -s * 1.2]; })),
    ...kelp(Array.from({ length: 20 }, (_, i) => [(i % 2 ? 1 : -1) * 2.3, 2.7, -5 + i * .5, 1.1 + noise(i, 2), i, '#52682f']))
  ];
/* ---------- buildings you can walk into ---------- */
// A hall is a box (or a round tower) with real walls, floors, doorways and stairs. Everything that walks asks footAt() for
// the floor under it. w and d are half sizes; iw and id the inside. Far away a hall is one plain block; close by it is hollow.
let halls = [], hallMap = new Map(), spots = [], hallNear = [], hallT = 0, inHall = null;
const STEP = .6, LANE_W = 1.05, hallKey = (x, z) => (Math.floor(x / 16) + 200) * 1000 + Math.floor(z / 16) + 200, NOHALL = [];
const hallsAt = (x, z) => hallMap.get(hallKey(x, z)) || NOHALL;
function clearHalls() { for (const h of halls) h.near?.geometry.dispose(); halls = []; hallMap = new Map(); spots = []; hallNear = []; inHall = null; }
function addHall(h) {
  Object.assign(h, { ry: h.ry || 0, t: h.t ?? .24, n: h.n || 1, fh: h.fh || 3.1, doors: h.doors || [], things: [] }); h.iw ??= h.w - h.t; h.id ??= h.d - h.t; h.lim = h.round ? h.w : Math.hypot(h.w, h.d); h.top = h.y + (h.round ? h.H : h.n * h.fh);
  if (h.stairs) { h.hl = Math.min(h.fh * .54, h.iw - 1.05); h.lz = -h.id; } halls.push(h);
  const r = h.lim + 5; for (let i = Math.floor((h.x - r) / 16); i <= Math.floor((h.x + r) / 16); i++) for (let j = Math.floor((h.z - r) / 16); j <= Math.floor((h.z + r) / 16); j++) { const k = hallKey(i * 16 + 1, j * 16 + 1); (hallMap.get(k) || hallMap.set(k, []).get(k)).push(h); } return h;
}
const laneOf = k => k % 2, dirOf = k => k % 2 ? -1 : 1, rampY = (h, k, lx) => h.y + k * h.fh + clamp((lx * dirOf(k) + h.hl) / (2 * h.hl), 0, 1) * h.fh;
const inLane = (h, k, lx, lz) => Math.abs(lx) < h.hl && lz >= h.lz + laneOf(k) * LANE_W - .01 && lz < h.lz + (laneOf(k) + 1) * LANE_W;
const flights = h => h.stairs ? h.flat ? h.n : h.n - 1 : 0, holeAt = (h, k, lx, lz) => k > 0 && k <= flights(h) && inLane(h, k - 1, lx, lz);
const turnOf = (h, lx, lz) => { const a = (Math.atan2(lx, lz) - h.a0) / TAU; return a - Math.floor(a); };
function footIn(h, lx, lz, y, g) {              // the highest floor or step this body can stand on, or the ground outside
  let b = g; const up = v => { if (v <= y + STEP && v > b) b = v; };
  if (h.round) { const r = Math.hypot(lx, lz); if (r < h.w + .1) { up(h.y); const a = turnOf(h, lx, lz), T = h.H / h.pitch; if (r < h.rAt(y) - .1) for (let n = Math.max(0, Math.floor((y - h.y) / h.pitch) - 1); n + a <= T; n++) up(h.y + (n + a) * h.pitch); if (!(r < h.R1 - .25 && ((T - a) % 1 + 1) % 1 < .8)) up(h.y + h.H); } else if (r < h.Rg) up(h.y + h.H); }
  else if (Math.abs(lx) < h.w && Math.abs(lz) < h.d) { for (let k = 0; k <= h.n; k++) if ((k < h.n || h.flat) && !holeAt(h, k, lx, lz)) up(h.y + k * h.fh); for (let k = 0; k < flights(h); k++) if (inLane(h, k, lx, lz)) up(rampY(h, k, lx)); }
  if (h.y > g && h.low0) for (const d of h.doors) if (d.k === 0) { const [u, v] = sideOf(h, d, lx, lz), L = (h.y - g) * 1.15 + .35; if (Math.abs(u - d.u) < d.w + .35 && v > -.3 && v < L) up(lerp(h.y, g, clamp(v / L, 0, 1))); }
  return b;
}
const sideOf = (h, d, lx, lz) => h.round ? [lx * Math.cos(d.a) - lz * Math.sin(d.a), lx * Math.sin(d.a) + lz * Math.cos(d.a) - h.w] : d.s < 2 ? [lx, (d.s ? -lz : lz) - h.d] : [lz, (d.s === 3 ? -lx : lx) - h.w];   // along the wall, and out from it
const atSide = (h, d, u, v) => h.round ? [u * Math.cos(d.a) + (v + h.w) * Math.sin(d.a), -u * Math.sin(d.a) + (v + h.w) * Math.cos(d.a)] : d.s < 2 ? [u, (d.s ? -1 : 1) * (h.d + v)] : [(d.s === 3 ? -1 : 1) * (h.w + v), u];
function footAt(x, z, y) { const g = heightAt(x, z); if (x > 500) return g; let b = logs.length ? Math.max(g, logTop(x, z, y)) : g; for (const h of hallsAt(x, z)) if (!h.solid && Math.abs(x - h.x) < h.lim + 5 && Math.abs(z - h.z) < h.lim + 5) { const [lx, lz] = localTo(h, x, z); b = Math.max(b, footIn(h, lx, lz, y, g)); } return b; }
const inside = (h, x, z, pad = 0) => { const [a, b] = localTo(h, x, z); return h.round ? Math.hypot(a, b) < h.w + pad : Math.abs(a) < h.w + pad && Math.abs(b) < h.d + pad; };
const hallOf = (x, z, y, roof) => x > 500 ? null : hallsAt(x, z).find(h => !h.solid && y > h.y - .5 && y < h.top + (roof ? 1.5 : -.4) && inside(h, x, z)) || null;
const openDoor = d => !d.shut || !d.shut();
function hallPush(o, r) {                       // walls, stairs seen from the side, stair wells and furniture
  if (o.x > 500) return; for (const h of hallsAt(o.x, o.z)) {
    let [lx, lz] = localTo(h, o.x, o.z); if (h.round ? Math.hypot(lx, lz) > Math.max(h.w, h.Rg) + r : Math.abs(lx) > h.w + r || Math.abs(lz) > h.d + r) continue; const y = o.y ?? h.y, x0 = lx, z0 = lz;
    if (h.round) {
      let q = Math.hypot(lx, lz) || .01; const to = v => { lx *= v / q; lz *= v / q; q = v; }, R = h.rAt(y);
      if (y > h.y + h.H - .55) { if (y < h.y + h.H + .6 && q > h.Rg - r - .06 && q < h.Rg + r) to(h.Rg - r - .06); if (y < h.y + h.H + .5 && q < h.R1 - .25) { const f = footIn(h, lx, lz, y, -99); if (h.y + h.H - f > .9) to(h.R1 - .22); } if (q < .62 + r) to(.62 + r); }
      else if (y > h.y - 3) { const d = h.doors[0], [u, v] = sideOf(h, d, lx, lz), gap = y < h.y + 1.2 && Math.abs(u - d.u) < d.w && v > -1.6; if (q < .3 + r) to(.3 + r); else if (q > R - h.t - r && q < R + r) { if (gap) { const c = clamp(u, d.u - d.w + r * .8, d.u + d.w - r * .8), [a, b] = atSide(h, d, c, v); lx = a; lz = b; } else to(q < R - h.t / 2 ? R - h.t - r : R + r); } }
    } else {
      const k = clamp(Math.floor((y + .7 - h.y) / h.fh), 0, h.n); if (y > h.top - .3 && !h.solid) { if (!h.flat) continue; if (y < h.top + .5 && Math.abs(lx) < h.w && Math.abs(lz) < h.d) { lx = clamp(lx, r - h.iw, h.iw - r); lz = clamp(lz, r - h.id, h.id - r); } } else if (h.solid || y < h.y - 1.1) { if (y > h.top) continue; const px = h.w + r - Math.abs(lx), pz = h.d + r - Math.abs(lz); if (px < pz) lx = Math.sign(lx) * (h.w + r); else lz = Math.sign(lz) * (h.d + r); }
      else if (!(Math.abs(lx) < h.iw - r && Math.abs(lz) < h.id - r)) { let ok = false;
        for (const d of h.doors) if (d.k === k && openDoor(d)) { const [u, v] = sideOf(h, d, lx, lz), th = d.s < 2 ? h.d - h.id : h.w - h.iw; if (Math.abs(u - d.u) < d.w && v < r && v > -th - r - .05) { const e = Math.max(.02, d.w - r * .85); if (Math.abs(u - d.u) > e) [lx, lz] = atSide(h, d, clamp(u, d.u - e, d.u + e), v); ok = true; break; } }
        if (!ok) { if (Math.abs(lx) < (h.iw + h.w) / 2 && Math.abs(lz) < (h.id + h.d) / 2) { lx = clamp(lx, r - h.iw, h.iw - r); lz = clamp(lz, r - h.id, h.id - r); } else { const px = h.w + r - Math.abs(lx), pz = h.d + r - Math.abs(lz); if (px < pz) lx = Math.sign(lx) * (h.w + r); else lz = Math.sign(lz) * (h.d + r); } } }
      if (h.stairs && !h.solid) {
        for (let f = 0; f < flights(h); f++) if (inLane(h, f, lx, lz)) { const q = rampY(h, f, lx) - y, edge = h.lz + (laneOf(f) + 1) * LANE_W; if (q > STEP && q < 2.2 && z0 > edge - .55) lz = edge + .02; }        // the side of the stairs
        if (k > 0 && Math.abs(y - h.y - k * h.fh) < .35 && holeAt(h, k, lx, lz) && h.y + k * h.fh - rampY(h, k - 1, lx) > .9) { const edge = h.lz + (laneOf(k - 1) + 1) * LANE_W; if (lz > edge - .5) lz = edge + .02; }      // the rail round the well
      }
      for (const t of h.things) if (t.k === k) { const dx = lx - t.x, dz = lz - t.z, q = Math.hypot(dx, dz) || .01; if (q < t.r + r) { lx = t.x + dx / q * (t.r + r); lz = t.z + dz / q * (t.r + r); } }
    }
    if (lx !== x0 || lz !== z0) [o.x, o.z] = outOf(h, lx, lz);
  }
}
function wallAt(x, y, z, pad = 0, skip) {        // true inside a wall or a floor
  for (const h of hallsAt(x, z)) { if (h === skip || y > h.top + (h.flat || h.round ? .1 : 1.3) + pad) continue; const [lx, lz] = localTo(h, x, z);
    if (h.round) { const q = Math.hypot(lx, lz), R = h.rAt(y); if (q < R + pad) { const d = h.doors[0], [u] = sideOf(h, d, lx, lz); if (q > R - h.t - pad && !(y < h.y + 2.2 && Math.abs(u) < d.w)) return true; } continue; }
    if (Math.abs(lx) > h.w + pad || Math.abs(lz) > h.d + pad) continue; if (h.solid || y < h.y - .1) return true; const k = clamp(Math.floor((y - h.y) / h.fh), 0, h.n - 1);
    if (Math.abs(lx) > h.iw - pad || Math.abs(lz) > h.id - pad) { if (!h.doors.some(d => { if (d.k !== k || !openDoor(d)) return false; const [u] = sideOf(h, d, lx, lz); return Math.abs(u - d.u) < d.w - pad * .5 && y < h.y + k * h.fh + 2.3; })) return true; }
    else for (let j = 1; j <= h.n; j++) if (Math.abs(y - h.y - j * h.fh + .12) < .14 + pad && !holeAt(h, j, lx, lz)) return true; } return false;
}
const inBlock = (x, z, pad = 0) => blocks.some(b => Math.abs(x - b.x) < b.w + pad && Math.abs(z - b.z) < b.d + pad);
function hallWall(x0, y0, z0, x1, y1, z1) { if (x0 > 500 || !halls.length || !hallsAt(x0, z0).length && !hallsAt(x1, z1).length) return false; const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0, y1 - y0) / .2); for (let i = 1; i < n && i < 160; i++) { const t = i / n; if (wallAt(lerp(x0, x1, t), lerp(y0, y1, t), lerp(z0, z1, t))) return true; } return false; }
// Which way to walk next to reach T: round to the door, through it, and up or down the stairs. Null when the way is clear.
// Round the outside of a building that stands between m and T, by whichever corners make the shortest way. Null when the way is clear.
function roundIt(m, T, r, h, W, D) {
  const e = r - .05, cl = Math.min, [ax, az] = localTo(h, m.x, m.z); let [bx, bz] = localTo(h, T.x, T.z); const cut = (x0, z0, x1, z1) => { let a = 0, b = 1; for (const [p, d, l] of [[x0, x1 - x0, W + e], [z0, z1 - z0, D + e]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) >= l) return false; continue; } let t0 = (-l - p) / d, t1 = (l - p) / d; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = cl(b, t1); } return b - a > 1e-4; };
  const go = (x, z) => { const [X, Z] = outOf(h, x, z), l = Math.hypot(X - m.x, Z - m.z) || 1; return [(X - m.x) / l, (Z - m.z) / l]; }, out = (x, z, k) => W - Math.abs(x) < D - Math.abs(z) ? [(Math.sign(x) || 1) * (W + k), z] : [x, (Math.sign(z) || 1) * (D + k)];
  if (Math.abs(bx) < W + e && Math.abs(bz) < D + e) [bx, bz] = out(bx, bz, r); if (!cut(ax, az, bx, bz)) return null; if (Math.abs(ax) < W + e && Math.abs(az) < D + e) return go(...out(ax, az, r + .5));
  const k = r + .35, C = [[W + k, D + k], [-W - k, D + k], [-W - k, -D - k], [W + k, -D - k]], wet = C.map(([x, z]) => heightAt(...outOf(h, x, z)) < -.6 ? 60 : 0), J = C.map(([x, z], i) => wet[i] + (cut(x, z, bx, bz) ? 1e6 : Math.hypot(x - bx, z - bz)));
  for (let n = 0; n < 3; n++) for (let i = 0; i < 4; i++) for (const j of [(i + 1) % 4, (i + 3) % 4]) J[i] = cl(J[i], wet[i] + J[j] + Math.hypot(C[i][0] - C[j][0], C[i][1] - C[j][1]));
  let B = null, bd = 1e9; C.forEach(([x, z], i) => { const q = Math.hypot(x - ax, z - az); if (q < .25 || cut(ax, az, x, z)) return; if (q + J[i] < bd) { bd = q + J[i]; B = C[i]; } }); return B && go(...B);
}
function goRound(m, T, r, skip) { let b = null, bd = 1e9; for (const h of hallsAt(m.x, m.z)) { if (h === skip || (m.y ?? h.y) > h.top - .3) continue; const W = h.round ? Math.max(h.w, h.Rg || 0) : h.w, q = roundIt(m, T, r, h, W, h.round ? W : h.d); if (q) { const d = Math.hypot(h.x - m.x, h.z - m.z); if (d < bd) { bd = d; b = q; } } } return b; }
function hallRoute(m, T, r = .4) {
  if (!halls.length || m.x > 500) return null; const a = hallOf(m.x, m.z, m.y, 1), b = hallOf(T.x, T.z, T.y ?? heightAt(T.x, T.z), 1); if (a === b && !a) return goRound(m, T, r); const h = a || b; if (a !== b && !h.doors.some(openDoor)) return null;
  const [lx, lz] = localTo(h, m.x, m.z), go = (x, z) => { const [X, Z] = outOf(h, x, z), l = Math.hypot(X - m.x, Z - m.z) || 1; return !a && goRound(m, { x: X, z: Z }, r, h) || [(X - m.x) / l, (Z - m.z) / l]; };
  if (a) {
    if (h.round) { const up = a === b ? T.y - m.y : -9, g = m.y - h.y; if (Math.abs(up) < .3 || a !== b && g < .5) { if (a === b) return null; } else { const an = Math.atan2(lx, lz) + (up > 0 ? .5 : -.5), q = lerp(.3, h.rAt(m.y) - h.t, .55); return go(Math.sin(an) * q, Math.cos(an) * q); } }
    else { const k0 = clamp(Math.floor((m.y + .3 - h.y) / h.fh), 0, h.n), k1 = a === b ? clamp(Math.floor((T.y + .3 - h.y) / h.fh), 0, h.n) : 0, off = m.y - h.y - k0 * h.fh;
      if (h.stairs) { for (let f = 0; f < flights(h); f++) if (inLane(h, f, lx, lz) && Math.abs(rampY(h, f, lx) - m.y) < .5 && (off > .25 || k1 !== k0)) { const up = a === b && T.y > m.y + .2; return go(dirOf(f) * (up ? 1 : -1) * (h.hl + .5), h.lz + (laneOf(f) + .5) * LANE_W); }
        if (k0 !== k1) { if (Math.abs(lx) > h.iw - r - .05 || Math.abs(lz) > h.id - r - .05) return go(clamp(lx, .9 - h.iw, h.iw - .9), clamp(lz, .9 - h.id, h.id - .9)); const f = k1 > k0 ? k0 : k0 - 1, sx = dirOf(f) * (k1 > k0 ? -1 : 1) * (h.hl + .4), zc = h.lz + (laneOf(f) + .5) * LANE_W; if (Math.abs(lx - sx) > .45 && lz < h.lz + 2 * LANE_W) return go(Math.abs(lx) > h.hl ? lx : lx, h.lz + 2 * LANE_W + .5); if (Math.abs(lx - sx) > .45) return go(sx, Math.max(lz, h.lz + 2 * LANE_W + .3)); if (Math.abs(lz - zc) > .3) return go(sx, zc); return go(0, zc); } }
      if (a === b) return null; }
  }
  let D = null, best = 1e9; for (const d of h.doors) if (d.k === 0 && openDoor(d)) { const [X, Z] = outOf(h, ...atSide(h, d, d.u || 0, .8)), q = Math.hypot(X - m.x, Z - m.z) + Math.hypot(X - T.x, Z - T.z) * .3; if (q < best) { best = q; D = d; } } if (!D) return null;
  const [u, v] = sideOf(h, D, lx, lz), du = D.u || 0, th = h.round ? h.t : D.s < 2 ? h.d - h.id : h.w - h.iw, near1 = Math.abs(u - du) < D.w * .72;
  if (a) return near1 || v < -th - 1 ? go(...atSide(h, D, du, near1 ? 1.3 : -th - .5)) : go(...atSide(h, D, du, Math.min(v, -th - .5)));
  if (near1 && v < 1.6) return go(...atSide(h, D, du, -th - .9)); const half1 = h.round ? h.w : D.s < 2 ? h.w : h.d, s = Math.sign(u) || 1; if (v > .25) return go(...atSide(h, D, du, Math.min(v, 1.1))); return Math.abs(u) > half1 + r + .1 ? go(...atSide(h, D, s * (half1 + r + .6), 1.2)) : go(...atSide(h, D, s * (half1 + r + .7), v));
}

/* the look of them. Indoors, whatever stands between the camera and you is cut away. */
const cutU = { uCut: { value: new THREE.Vector4(0, 0, 0, 0) }, uCutD: { value: V(0, 0, 1) }, uCutY: { value: 1e9 } };
const vcIn = (() => { const m = surface({ side: THREE.DoubleSide }), base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s); Object.assign(s.uniforms, cutU); s.vertexShader = 'varying vec3 vCw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCw=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = 'uniform vec4 uCut;uniform vec3 uCutD;uniform float uCutY;varying vec3 vCw;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(uCut.w>0.&&distance(vCw.xz,uCut.xz)<uCut.w){if(vCw.y>uCutY)discard;if(vCw.y>uCut.y+.32&&dot(vCw-vec3(uCut.x,uCut.y+1.1,uCut.z),uCutD)>.5)discard;}'); }; m.customProgramCacheKey = () => 'cut'; return m; })();
const WIN = [.62, 2.37], bays = (h, s) => { const L = (s < 2 ? h.w : h.d) * 2, n = Math.floor(L / 2.5); return Array.from({ length: n }, (_, q) => (q + .5) / n * L - L / 2); };
const doorAt = (h, k, s, u) => h.doors.find(d => d.k === k && d.s === s && Math.abs(d.u - u) < .9);
function hallHollow(h) {                         // walls with real openings, floors, stairs and what people left behind
  const P1 = [], { w, d, fh, n, t } = h, st = h.st, B = (sx, sy, sz, c, x, y, z, r, k) => P1.push([G.box(sx, sy, sz), c, [x, y, z], r, undefined, undefined, k ?? st.kind]), wall = (s, a, b, y0, y1, c) => { if (b - a < .02 || y1 - y0 < .02) return; const m = (a + b) / 2, q = (s < 2 ? h.d : h.w) - t / 2; s < 2 ? B(b - a, y1 - y0, t, c, m, (y0 + y1) / 2, (s ? -1 : 1) * q) : B(t, y1 - y0, b - a, c, (s === 3 ? -1 : 1) * q, (y0 + y1) / 2, m); };
  for (let k = 0; k < n; k++) { const y = k * fh; for (let s = 0; s < 4; s++) {
    const half1 = s < 2 ? w : d - t, holes = bays(h, s).map(u => { const o = doorAt(h, k, s, u); return o ? [o.u - o.w, o.u + o.w, 0, 2.3] : [u - .62, u + .62, ...WIN]; }).filter(q => q[1] < half1 && q[0] > -half1); let a = -half1; for (const q of holes) { wall(s, a, q[0], y, y + fh, st.c); wall(s, q[0], q[1], y, y + q[2], st.c); wall(s, q[0], q[1], y + q[3], y + fh, st.c); if (q[2] && st.frame) { const m = (q[0] + q[1]) / 2, z = (s < 2 ? h.d : h.w) - t / 2, f = (sx, sy, u, v) => s < 2 ? B(sx, sy, .06, st.frame, m + u, y + v, (s ? -1 : 1) * z, undefined, BARK) : B(.06, sy, sx, st.frame, (s === 3 ? -1 : 1) * z, y + v, m + u, undefined, BARK); f(.05, 1.75, 0, 1.5); f(1.24, .05, 0, 1.5); } a = q[1]; } wall(s, a, half1, y, y + fh, st.c); } }
  const slab = (x0, x1, z0, z1, y, c) => { if (x1 - x0 > .02 && z1 - z0 > .02) B(x1 - x0, .2, z1 - z0, c, (x0 + x1) / 2, y - .1, (z0 + z1) / 2, undefined, st.floorK); }; slab(-w + t, w - t, -d + t, d - t, .012, st.floor);
  for (let k = 1; k <= (h.flat ? n : n - 1); k++) { const y = k * fh, c = k === n ? st.c2 : st.floor; if (k > flights(h)) { slab(-w + t, w - t, -d + t, d - t, y, c); continue; } const z0 = h.lz + laneOf(k - 1) * LANE_W, z1 = z0 + LANE_W; slab(-w + t, w - t, -d + t, z0, y, c); slab(-w + t, w - t, z1, d - t, y, c); slab(-w + t, -h.hl, z0, z1, y, c); slab(h.hl, w - t, z0, z1, y, c); for (let i = 0; i <= 5; i++) B(.05, .95, .05, st.rail, -h.hl + i * h.hl * .4, y + .47, z1 + .04, undefined, METAL); B(h.hl * 2, .06, .07, st.rail, 0, y + .95, z1 + .04, undefined, METAL); }
  for (let k = 0; k < flights(h); k++) { const z = h.lz + (laneOf(k) + .5) * LANE_W, s = dirOf(k), m = 11, dx = h.hl * 2 / m; for (let i = 0; i < m; i++) { const top = (i + .7) / m * fh, t1 = Math.min(top, .46); B(dx + .02, t1, LANE_W - .04, i % 2 ? st.step : mixC(st.step, '#000000', .12), s * (-h.hl + (i + .5) * dx), k * fh + top - t1 / 2, z, undefined, st.floorK); if (i % 3 === 1) B(.05, .95, .05, st.rail, s * (-h.hl + (i + .5) * dx), k * fh + top + .45, z + LANE_W / 2 - .04, undefined, METAL); } const len = Math.hypot(h.hl * 2, fh); B(len, .07, .07, st.rail, 0, (k + .5) * fh + .95, z + LANE_W / 2 - .04, [0, 0, s * Math.atan2(fh, h.hl * 2)], METAL); }
  for (const f of h.fit || []) { const [x, z, a, k, kind, v] = f, c = Math.cos(a), q = Math.sin(a), at = (u, y, o) => [x + u * c + o * q, k * fh + y, z - u * q + o * c]; for (const [g, col, p = [0, 0, 0], r = [0, 0, 0], sc, soft, kd] of FIT[kind](v)) P1.push([g, col, at(...p), [r[0], r[1] + a, r[2]], sc, soft, kd]); }
  return P1;
}
// Furniture: the back of each piece is at z = -.4, the front looks towards +z.
const FIT = {
  desk: v => [[G.box(1.4, .07, .7), '#6b4c30', [0, .76, 0], undefined, undefined, undefined, BARK], ...[-.6, .6].map(x => [G.box(.08, .74, .6), '#5a3f28', [x, .37, 0], undefined, undefined, undefined, BARK]), [G.box(.42, .32, .05), '#20282b', [-.2, .98, -.1], [-.12, .2, 0], undefined, undefined, METAL], [G.box(.3, .02, .22), '#ded6bf', [.35, .81, .08], [0, .4 + v, 0]], [G.box(.45, .05, .45), '#3d4a50', [.1, .45, .75], [.1, v * 2, .05], undefined, undefined, CLOTH], [G.box(.42, .5, .05), '#3d4a50', [.1, .72, .96], [.2, v, 0], undefined, undefined, CLOTH], [G.cyl(.03, .03, .42, 6), '#2a2e30', [.1, .22, .75]]],
  shelf: v => [[G.box(1.3, 2, .06), '#5a4029', [0, 1, -.33], undefined, undefined, undefined, BARK], ...[-.64, .64].map(x => [G.box(.05, 2, .4), '#6b4c30', [x, 1, -.16], undefined, undefined, undefined, BARK]), ...[.12, .62, 1.12, 1.62].map((y, i) => [G.box(1.26, .05, .38), '#7a5836', [0, y, -.16], [0, 0, i === 2 && v > .6 ? .12 : 0], undefined, undefined, BARK]), ...Array.from({ length: 13 }, (_, i) => [G.box(.07 + (i % 3) * .02, .26 + (i % 4) * .03, .22), ['#7a2f28', '#2f4a5a', '#8a7a3c', '#3f5a3a', '#6a5a72'][(i + Math.floor(v * 9)) % 5], [-.5 + (i * .37 + v) % 1 * 1, [.12, .62, 1.12][i % 3] + .17, -.14], [0, 0, i % 5 === 0 ? .3 : 0]])],
  bed: v => [[G.box(1, .16, 1.9), '#5a4a3c', [0, .3, .5], undefined, undefined, undefined, METAL], [G.box(.92, .2, 1.8), '#b8ad94', [0, .46, .5], undefined, undefined, undefined, CLOTH], [G.box(.7, .12, .4), '#d8cfba', [0, .6, -.15], [0, .1, 0], undefined, undefined, CLOTH], [G.box(.96, .07, 1), ['#6d4a42', '#4a5d68', '#66704a'][Math.floor(v * 3)], [.03, .58, .85], [.02, .06, .03], undefined, undefined, CLOTH], ...[[-.46, -.4], [.46, -.4], [-.46, 1.4], [.46, 1.4]].map(([x, z]) => [G.cyl(.035, .035, z < 0 ? 1 : .6, 6), '#3a3a38', [x, z < 0 ? .5 : .3, z], undefined, undefined, undefined, METAL])],
  sofa: v => [[G.box(1.7, .35, .75), '#6a4038', [0, .28, 0], undefined, undefined, undefined, CLOTH], [G.box(1.7, .6, .2), '#5d3730', [0, .65, -.3], [-.12, 0, 0], undefined, undefined, CLOTH], ...[-.85, .85].map(x => [G.box(.2, .55, .8), '#5d3730', [x, .4, 0], undefined, undefined, undefined, CLOTH]), [G.box(.75, .16, .62), '#7a4a40', [-.4, .5, .03], [.03, .05, .04], undefined, undefined, CLOTH], [G.box(.75, .16, .62), '#74463c', [.4, .5, .06], [.05, -.08, -.08], undefined, undefined, CLOTH]],
  plant: v => [[G.cyl(.24, .18, .4, 10), '#8a5a3c', [0, .2, 0]], ...Array.from({ length: 11 }, (_, i) => [G.box(.09, .8 + (i % 3) * .3, .02), ['#4f7434', '#6a8a3e', '#3f5f30'][i % 3], [Math.sin(i * 2.4) * .22, .75 + (i % 3) * .12, Math.cos(i * 2.4) * .22], [Math.cos(i * 2.4) * .6, i * 2.4, -Math.sin(i * 2.4) * .3], undefined, undefined, CLOTH])],
  rubble: v => [...Array.from({ length: 9 }, (_, i) => [boulder(400 + i, 8, 1), ['#8d8778', '#77705f', '#a09a88'][i % 3], [Math.sin(i * 2.4 + v) * .16 * Math.sqrt(i), .06 + (i < 3 ? .1 : 0), Math.cos(i * 2.4 + v) * .16 * Math.sqrt(i)], [i, i, 0], [.17, .12, .15].map(q => q * (1.2 - i * .06))]), [G.cyl(.02, .02, .9, 5), '#6b3d28', [.1, .3, 0], [.6, 0, .8], undefined, undefined, METAL]],
  barrel: v => [[G.cyl(.32, .32, .9, 14), v > .5 ? '#7a3a28' : '#3f5a5c', [0, .45, 0], undefined, undefined, 2, METAL], ...[.15, .45, .75].map(y => [G.cyl(.335, .335, .04, 14), '#2f3536', [0, y, 0], undefined, undefined, 2, METAL])],
  crate: v => [[G.box(.8, .66, .66), '#8a6440', [0, .33, 0], [0, v * .3, 0], undefined, undefined, BARK], ...[-.3, .3].map(x => [G.box(.07, .7, .7), '#6b4c30', [x, .34, 0], [0, v * .3, 0], undefined, undefined, BARK]), [G.box(.86, .08, .1), '#c9a04a', [0, .5, .32], [0, v * .3, 0], undefined, undefined, METAL]],
  cabinet: v => [[G.box(.9, 1.5, .5), '#5d6c66', [0, .75, -.12], undefined, undefined, undefined, METAL], ...[-.22, .22].map(x => [G.box(.41, 1.36, .03), '#72837b', [x, .77, .14], undefined, undefined, undefined, METAL]), ...[-.05, .05].map(x => [G.box(.03, .2, .04), '#d8b04a', [x, .8, .17], undefined, undefined, undefined, METAL])],
  safe: v => [[G.box(.8, .85, .62), '#2f3a3e', [0, .43, -.05], undefined, undefined, undefined, METAL], [G.box(.66, .7, .04), '#445256', [0, .43, .27], undefined, undefined, undefined, METAL], [G.cyl(.12, .12, .06, 16), '#d8b04a', [.08, .47, .31], [1.57, 0, 0], undefined, undefined, METAL], [G.box(.04, .2, .05), '#d8b04a', [-.2, .47, .3], undefined, undefined, undefined, METAL]],
  stove: v => [[G.box(.8, .8, .6), '#34383a', [0, .42, 0], undefined, undefined, undefined, METAL], [G.box(.5, .3, .03), '#15181a', [0, .42, .31], undefined, undefined, undefined, METAL], [G.cyl(.09, .09, 1.7, 8), '#2a2d2f', [.2, 1.6, -.15], undefined, undefined, undefined, METAL], [G.cyl(.16, .14, .2, 12), '#8a6a4a', [-.18, .92, 0], undefined, undefined, undefined, METAL]],
  table: v => [[G.box(1.2, .07, .9), '#7a5836', [0, .75, 0], undefined, undefined, undefined, BARK], ...[[-.5, -.35], [.5, -.35], [-.5, .35], [.5, .35]].map(([x, z]) => [G.box(.08, .74, .08), '#5a4029', [x, .37, z], undefined, undefined, undefined, BARK]), [G.cyl(.11, .08, .06, 10), '#c9bfa6', [.2, .81, .1]], [G.cyl(.04, .05, .22, 8), '#4f7f68', [-.25, .9, -.1]], [G.box(.42, .45, .4), '#5a4029', [.1, .22, .85], [0, v, 0], undefined, undefined, BARK]]
};
const SEARCH = { cabinet: 'Search the cabinet', crate: 'Search the crate', safe: 'Open the old safe', desk: 'Search the desk' }, FIT_R = { desk: .55, shelf: .5, bed: .6, sofa: .6, plant: .25, rubble: .3, barrel: .35, crate: .42, cabinet: .42, safe: .42, stove: .42, table: .55 };
function furnish(h, R, kinds) {                  // along the walls, clear of doors and stairs
  h.fit = []; const { iw, id } = h, z0 = h.stairs ? h.lz + 2 * LANE_W + .8 : -id + .5; let j = 0;
  for (let k = 0; k < h.n; k++) { const S0 = [], clear = (x, z) => !h.doors.some(d => { if (d.k !== k) return false; const [a, b] = atSide(h, d, d.u, -.6); return Math.hypot(a - x, b - z) < 1.55; }); for (let x = -iw + .85; x <= iw - .8; x += 1.75) S0.push([x, id - .46, Math.PI]); for (let z = z0; z < id - 1.5; z += 1.75) S0.push([iw - .46, z, -Math.PI / 2], [-iw + .46, z, Math.PI / 2]); if (!h.stairs) for (let x = -iw + .85; x <= iw - .8; x += 1.75) S0.push([x, -id + .46, 0]);
    let got = 0; const want = k === h.n - 1 && h.n > 2 ? 'safe' : R() < .5 ? 'cabinet' : 'crate'; for (let i = S0.length - 1; i > 0; i--) { const q = Math.floor(R() * (i + 1)); [S0[i], S0[q]] = [S0[q], S0[i]]; }
    for (const [x, z, a] of S0) { const r = R(), v = R(), v2 = R(); if (!clear(x, z)) continue; if (got && r > .62) continue; const kind = !got ? want : kinds[Math.floor(v2 * kinds.length)]; h.fit.push([x, z, a, k, kind, v]); h.things.push({ k, x, z, r: FIT_R[kind] }); if (SEARCH[kind] && (!got || kind !== 'desk' || v < .5)) { const [X, Z] = outOf(h, x + Math.sin(a) * .35, z + Math.cos(a) * .35); spots.push({ id: `${h.name}.${j++}`, x: X, z: Z, y: h.y + k * h.fh, kind, tier: k / Math.max(3, h.n) + (kind === 'safe' ? 1 : 0), v }); } got++; } }
}
const TOWN = ['desk', 'desk', 'shelf', 'shelf', 'sofa', 'plant', 'rubble', 'rubble', 'cabinet', 'crate', 'bed', 'barrel'], HOMELY = ['shelf', 'bed', 'table', 'sofa', 'stove', 'barrel', 'crate', 'plant', 'cabinet'];
function hallShell(h) {                          // seen from outside at any distance
  const P1 = [], { w, d, st, n, fh } = h, H0 = n * fh, low = h.low ?? 1.5; if (h.flat) for (const s of [-1, 1]) P1.push([G.box(w * 2, .55, .22), st.c, [0, H0 + .27, s * (d - .11)], undefined, undefined, undefined, st.kind], [G.box(.22, .55, d * 2 - .44), st.c, [s * (w - .11), H0 + .27, 0], undefined, undefined, undefined, st.kind]); P1.push([G.box(w * 2, low, d * 2), st.c2, [0, -low / 2, 0], undefined, undefined, undefined, STONE]);
  if (st.gable) { const rise = w * .62, len = Math.hypot(w + .35, rise), a = Math.atan2(rise, w + .35); for (const s of [-1, 1]) P1.push([G.box(len, .12, d * 2 + .8), st.roof, [s * (w + .35) / 2, H0 + rise / 2 + .04, 0], [0, 0, -s * a], undefined, undefined, st.roofK]); for (const s of [-1, 1]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, H0, 0, w, H0, 0, 0, H0 + rise * .96, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); P1.push([g, st.c, [0, 0, s * (d - .1)], undefined, undefined, undefined, st.kind]); } P1.push([G.box(.18, .14, d * 2 + .9), st.c2, [0, H0 + rise + .06, 0], undefined, undefined, undefined, st.roofK]); }
  for (const o of h.doors) if (o.k === 0 && o.s != null) { const rise = h.low0 ?? 0; if (rise > .12) { const m = Math.ceil(rise / .2), L = rise * 1.15 + .35; for (let i = 0; i < m; i++) { const [x, z] = atSide(h, o, o.u, L * (i + .5) / m), y = -(i + .5) / m * rise; P1.push([G.box(o.s < 2 ? o.w * 2 + .5 : L / m + .02, rise - (i / m) * rise + .4, o.s < 2 ? L / m + .02 : o.w * 2 + .5), st.c2, [x, y - (rise - (i / m) * rise + .4) / 2, z], undefined, undefined, undefined, STONE]); } } }
  return P1.concat(h.extra || []);
}
function hallFar(h) {                            // a plain block with painted windows
  const P1 = [], { w, d, st, n, fh } = h; P1.push([G.box(w * 2, n * fh, d * 2), st.c, [0, n * fh / 2, 0], undefined, undefined, undefined, st.kind]);
  for (let k = 0; k < n; k++) for (let s = 0; s < 4; s++) for (const u of bays(h, s)) { const o = doorAt(h, k, s, u), [x, z] = atSide(h, { s }, o ? o.u : u, .01), y = o ? 1.15 : 1.5, H0 = o ? 2.3 : 1.75, W = o ? o.w * 2 : 1.24; P1.push([G.box(s < 2 ? W : .05, H0, s < 2 ? .05 : W), '#141b1c', [x, k * fh + y, z], undefined, undefined, undefined, METAL]); } return P1;
}
function showHall(h, root) { const g = h.g = new THREE.Group(); g.position.set(h.x, h.y, h.z); g.rotation.y = h.ry; const own = (o, sh) => { o.userData.own = 1; o.castShadow = o.receiveShadow = true; g.add(o); return o; }; h.far = own(mesh(mk(hallShell(h).concat(hallFar(h))), vc)); root.add(g); }
function stepHalls(dt) {                         // hollow out the buildings you are near, one at a time, and look into the one you are in
  const out = P.x < 500; if (out && (hallT -= dt) < 0) { hallT = .2; let todo = null, bd = 1e9; const on = detail > 1 ? 15 : 24; for (const h of halls) if (h.far) { const q = Math.hypot(P.x - h.x, P.z - h.z) - h.lim; if (h.near && q > on + 9) { h.g.remove(h.near); h.near.geometry.dispose(); h.near = null; h.far.visible = true; } else if (!h.near && q < on && q < bd) { bd = q; todo = h; } }
    if (todo) hollow(todo); }
  inHall = out && !P.car && !P.fly ? hallOf(P.x, P.z, P.y) : null; if (inHall && inHall.far && !inHall.near) hollow(inHall);
}
function hollow(h) { h.near = mesh(mk(hallHollow(h).concat(hallShell(h))), vcIn); h.near.userData.own = 1; h.g.add(h.near); h.far.visible = false; }
function aimCut(fx, fy, fz, cy) {               // after the camera has been placed
  const c = cutU.uCut.value, hut = !inHall && P.x < 500 && built.find(b => b.k === 'hut' && Math.abs(b.x - P.x) < 1.6 && Math.abs(b.z - P.z) < 1.6), h = inHall || hut; if (!h || !['play', 'rest', 'photo', 'card'].includes(mode)) { c.w = 0; return; }
  const y = inHall ? P.ground ? P.y : footAt(P.x, P.z, P.y) : P.y, lid = y + (h.lid ?? (inHall && !h.round ? h.fh - .32 : 2.05)); c.set(P.x, y, P.z, inHall ? h.lim + 4 : 2.6); cutU.uCutD.value.set(-fx, -fy * .4, -fz).normalize(); cutU.uCutY.value = cy > lid - .3 ? lid - .1 : 1e9;
}
const RAID = [[{ wood: 3 }, { fibre: 3 }, { stone: 3 }, { wool: 1 }, { coconut: 2 }], [{ cooked: 1 }, { bandage: 1 }, { arrow: 5 }, { coal: 2 }, { copper: 1, coal: 1 }, { gear: 1 }], [{ copper: 3 }, { bandage: 2, cooked: 1 }, { arrow: 10 }, { gear: 2 }, { coal: 4 }], [{ gold: 2 }, { gold: 1, copper: 3 }, { gold: 1, bandage: 2 }]];
const spotLabel = s => s.label || SEARCH[s.kind];
function spotTargets(test) { for (const s of spots) if (Math.abs(s.x - P.x) + Math.abs(s.z - P.z) < 5 && Math.abs(s.y - P.y) < 1.3 && !(S.raid || []).includes(s.id)) test(s, s.x, s.z, .4, 1.5, () => ({ kind: 'spot', label: spotLabel(s) }), -.2); }
function raidSpot(s) { (S.raid ||= []).push(s.id); play(s.kind === 'crate' ? 'lid' : 'metal', s, .9, s.kind === 'crate' ? 1 : .7); puff(s.x, s.y + .8, s.z, ['#d8cfb8', '#a89f88'], 8, { up: 1.4, sp: 1 }); const q = Math.min(3, Math.floor(s.tier * 2 + s.v * .9)), l = RAID[s.kind === 'safe' ? 3 : Math.min(2, q)]; give(s.loot || l[Math.floor(s.v * 97) % l.length]); if (S.raid.length === 1) say('Every old building has something left in it'); save(); }

/* old houses on the islands that never had a city */
const OLD = [
  { n: 1, w: 3.8, d: 3.1, fh: 2.8, door: 0, st: { c: '#7d8a80', c2: '#6a5f50', floor: '#8a6a48', floorK: BARK, step: '#7a5836', rail: '#5a4029', kind: BARK, frame: '#d8d0ba', gable: 1, roof: '#7a3f30', roofK: METAL } },       // a ranger's cabin
  { n: 2, w: 4.4, d: 3.7, fh: 2.95, door: 0, stairs: 1, flat: 1, st: { c: '#a8a08c', c2: '#7d7767', floor: '#6f6a5e', floorK: STONE, step: '#8a8474', rail: '#4a5450', kind: STONE } },                               // a research station
  { n: 2, w: 4.2, d: 3.6, fh: 2.9, door: 0, stairs: 1, st: { c: '#b59a78', c2: '#7a6a58', floor: '#7a5836', floorK: BARK, step: '#8a6440', rail: '#5a4029', kind: STONE, frame: '#4a3524', gable: 1, roof: '#8a5a3c', roofK: BARK } },   // a planter's house
  { n: 1, w: 3.4, d: 4.4, fh: 3.1, door: 0, st: { c: '#86694a', c2: '#5d4a36', floor: '#6b563e', floorK: BARK, step: '#7a5836', rail: '#5a4029', kind: BARK, gable: 1, roof: '#6d6a5e', roofK: METAL } }                 // a boat shed
];
function chooseHouses() {                        // its own dice, so nothing else on the island moves
  const R = rng(S.seed * 31 + 4099), out = [], ok = (x, z, gap) => Math.hypot(x - spawn.x, z - spawn.z) > 24 && Math.hypot(x - boat.x, z - boat.z) > 20 && Math.hypot(x - ruin.x, z - ruin.z) > 16 && !ponds.some(q => Math.hypot(q.x - x, q.z - z) < 15) && !caves.some(c => Math.hypot(c.ex - x, c.ez - z) < 15) && !out.some(q => Math.hypot(q[0] - x, q[1] - z) < gap) && !S.lm.slice(0, 9).some(q => q && Math.hypot(q[0] - x, q[1] - z) < 22) && !(S.builds || []).some(b => Math.hypot(b.x - x, b.z - z) < 14) && !(S.site && Math.hypot(S.site.x - x, S.site.z - z) < 24) && !lavaPts.some(p => Math.hypot(p.x - x, p.z - z) < 11);
  const zip = (x, z) => { if (!S.lm[9]) return false; const [a, b, c, d] = S.lm[9], ex = c - a, ez = d - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez), 0, 1); return Math.hypot(a + ex * t - x, b + ez * t - z) < 9; };
  for (let i = 0; i < 6; i++) { let b = null; const far0 = i === 0 ? 42 : 60 + i * 22; for (let t = 0; t < 700; t++) { const a = R() * TAU, d = Math.sqrt(R()) * 185, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z); if (h < 1.9 || h > 19 || !ok(x, z, 38) || zip(x, z)) continue; let f = 0; for (let k = 0; k < 8; k++) f = Math.max(f, Math.abs(heightAt(x + Math.cos(k * .785) * 6, z + Math.sin(k * .785) * 6) - h)); if (f > 2.6) continue; const s = -f * 1.5 - Math.abs(Math.hypot(x - spawn.x, z - spawn.z) - far0) * .05; if (!b || s > b.s) b = { x, z, s }; } const turn1 = Math.floor(R() * 4) * Math.PI / 2 + (R() - .5) * .5; if (b) out.push([+b.x.toFixed(2), +b.z.toFixed(2), +turn1.toFixed(3), i % 4]); }
  return out;
}
function addHouses() {
  if (isle === 'city') return; S.old ||= chooseHouses(); const R = rng(S.seed * 37 + 51), root = new THREE.Group(); world.add(root);
  S.old.forEach(([x, z, ry, k], i) => { const o = OLD[k], r = Math.hypot(o.w, o.d); clearRes(x, z, r + 1.6); flatten(x, z, r + .6, r + 5); const h = addHall({ ...o, x, z, ry, y: heightAt(x, z) + .22, low: 1.2, low0: .22, name: `${isle}o${i}`, flat: !!o.flat, st: { ...o.st } }); const bs = bays(h, 0); h.doors.push({ k: 0, s: 0, u: bs[Math.floor(bs.length / 2)], w: .68 }); if (isle === 'ice') h.st.roof = '#dfe8ec', h.st.c2 = '#9aa4a6'; if (isle === 'fire') h.st.c = mixC(h.st.c, '#2f2826', .55), h.st.roof = '#3a302d';
    const ivy = isle === 'green' ? ['#4a6335', '#5d7440'] : isle === 'ice' ? ['#dfeaf0', '#c4d6de'] : ['#3a302c', '#4d3a30']; h.extra = Array.from({ length: 9 }, (_, j) => { const s = R() < .5 ? 1 : 3, u = (R() - .5) * (s === 1 ? h.w : h.d) * 1.8, l = .7 + R() * 1.8, [a, b] = atSide(h, { s }, u, .05); return [G.box(s === 1 ? .5 + R() * .8 : .08, l, s === 1 ? .08 : .5 + R() * .8), ivy[j % 2], [a, h.n * h.fh - l / 2, b], undefined, undefined, undefined, CLOTH]; });
    furnish(h, R, HOMELY); showHall(h, root); });
}
/* the insides of the landmarks */
const LIGHT = { H: 13.3, pitch: 2.7, R0: 2.95, R1: 2.2, Rg: 3.35, a0: Math.PI + .55 }, shellG = (r1, r0, h, a = 0, l = TAU) => new THREE.CylinderGeometry(r1, r0, h, 30, 1, true, a, l), flatRing = (r0, r1, a = 0, l = TAU) => new THREE.RingGeometry(r0, r1, 32, 1, a - Math.PI / 2, l).rotateX(-Math.PI / 2);
const ringBox = (w, d, iw, id, y0, y1, z, c, zi = z) => { const o = [], b = (x0, x1, z0, z1) => o.push([G.box(x1 - x0, y1 - y0, z1 - z0), c, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], undefined, undefined, undefined, STONE]); b(-w, -iw, z - d, z + d); b(iw, w, z - d, z + d); b(-iw, iw, zi + id, z + d); b(-iw, iw, z - d, zi - id); return o; };
GEO.tower = () => {
  const { H: H0, pitch, R0, R1, Rg, a0 } = LIGHT, y0 = .25, R = y => lerp(R0, R1, clamp((y - y0) / H0, 0, 1)), gap = .25, P1 = [], T = H0 / pitch, last = a0 + T * TAU;
  for (let i = 0; i < 6; i++) { const a = y0 + (i ? 2.35 + (i - 1) * (H0 - 2.35) / 5 : 0), b = y0 + 2.35 + i * (H0 - 2.35) / 5, arc = i ? [0, TAU] : [Math.PI + gap, TAU - gap * 2]; for (const [t, c] of [[0, i % 2 ? '#d9d2c2' : '#a8412f'], [.22, i ? '#b9b09c' : '#a39a86']]) P1.push([shellG(R(b) - t, R(a) - t, b - a, ...arc), c, [0, (a + b) / 2, 0], undefined, undefined, 2, STONE]); }
  for (const s of [-1, 1]) P1.push([G.box(.16, 2.4, .5), '#8c867d', [s * .8, 1.45, -R0 + .12], undefined, undefined, undefined, STONE]); P1.push([G.box(1.9, .3, .62), '#8c867d', [0, 2.75, -R0 + .1], undefined, undefined, undefined, STONE], [G.box(.62, 2.1, .07), '#4a3a2a', [-1.12, 1.3, -R0 - .3], [0, -.9, 0], undefined, undefined, BARK]);
  P1.push([G.cyl(R0 + .5, R0 + .7, .35, 24), '#8c867d', [0, .07, 0], undefined, undefined, 2, STONE], [G.box(1.6, .16, .5), '#8c867d', [0, .06, -R0 - .75], undefined, undefined, undefined, STONE], [G.cyl(.3, .3, H0, 12), '#8c867d', [0, y0 + H0 / 2, 0], undefined, undefined, 2, STONE]);
  const m = 15; for (let i = 0; i < T * m; i++) { const u = (i + .6) / m, a = a0 + u * TAU, y = y0 + u * pitch, r = R(y) - .22, q = (r + .28) / 2; if (y > y0 + H0 + .02) break; P1.push([G.box(r - .28, .16, q * TAU / m * 1.16), i % 2 ? '#7c766c' : '#87816f', [Math.sin(a) * q, y - .08, Math.cos(a) * q], [0, a - Math.PI / 2, 0], undefined, undefined, STONE]); }
  P1.push([flatRing(R1 - .24, Rg), '#5c5f60', [0, y0 + H0, 0], undefined, undefined, undefined, METAL], [flatRing(.3, R1 - .2, last, .2 * TAU), '#5c5f60', [0, y0 + H0 + .005, 0], undefined, undefined, undefined, METAL], [shellG(Rg, Rg - .5, .4), '#3a3a3c', [0, y0 + H0 - .2, 0], undefined, undefined, 2, METAL], [G.cyl(.62, .7, 1, 16), '#3a3a3c', [0, y0 + H0 + .45, 0], undefined, undefined, 2, METAL],
    ...Array.from({ length: 8 }, (_, i) => [G.cyl(.05, .05, 2.7, 5), '#2e2e30', [Math.cos(i * .785 + .39) * (R1 - .05), y0 + H0 + 1.35, Math.sin(i * .785 + .39) * (R1 - .05)], undefined, undefined, undefined, METAL]), ...Array.from({ length: 18 }, (_, i) => [G.cyl(.03, .03, 1, 4), '#2e2e30', [Math.cos(i * .349) * (Rg - .06), y0 + H0 + .5, Math.sin(i * .349) * (Rg - .06)], undefined, undefined, undefined, METAL]), ...[.55, 1].map(y => [new THREE.TorusGeometry(Rg - .06, .035, 5, 36).rotateX(1.571), '#2e2e30', [0, y0 + H0 + y, 0], undefined, undefined, undefined, METAL]),
    [G.cone(R1 + .35, 1.4, 20), '#7d2f24', [0, y0 + H0 + 3.4, 0], undefined, undefined, undefined, METAL], [G.ball(.22), '#3a3a3c', [0, y0 + H0 + 4.2, 0], undefined, undefined, undefined, METAL]);
  for (const [y, a] of [[4.6, 1], [7.4, 4.4], [10, 2.6], [12, 5.6]]) P1.push([G.box(.55, .85, .5), '#2a3335', [Math.sin(a) * (R(y) - .1), y, Math.cos(a) * (R(y) - .1)], [0, a, 0]], [G.box(.42, .7, .56), '#cfe2e4', [Math.sin(a) * (R(y) - .1), y, Math.cos(a) * (R(y) - .1)], [0, a, 0]]);
  for (let i = 0; i < 11; i++) { const a = i * .571 + .3; if (Math.sin(a) * 4 > -3) P1.push([boulder(60 + i, 9, 3), ['#827c76', '#6d6a6c', '#8d8780'][i % 3], [Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5], [0, i, 0], [.8, .6, .8].map(q => q * (.7 + (i % 3) * .25))]); } return mk(P1);
};
GEO.plane = (old => () => { const seat = (x, z) => [[G.box(.5, .14, .5), '#5a3a34', [x, .62, z], undefined, undefined, undefined, CLOTH], [G.box(.5, .75, .12), '#6a443c', [x, 1, z + .24], [.1, 0, 0], undefined, undefined, CLOTH], [G.box(.42, .36, .4), '#4a4d4c', [x, .42, z], undefined, undefined, undefined, METAL]], tube = (r, z0, z1, c, k = METAL) => [shellG(r, r, z1 - z0), c, [0, 1.35, (z0 + z1) / 2], [1.571, 0, 0], undefined, 2, k];
  return mk([tube(1.62, -3.3, 1.7, '#c9c6b8'), tube(1.54, -3.3, 1.7, '#a7a596', CLOTH), tube(1.65, .5, 1.1, '#b8542c'), ...Array.from({ length: 13 }, (_, i) => [G.box(.5, .5 + (i % 3) * .22, .04), i % 2 ? '#c9c6b8' : '#8d8b80', [Math.sin(i * .483) * 1.58, 1.35 + Math.cos(i * .483) * 1.58, 1.8 + (i % 2) * .1], [Math.cos(i * .483) * .3, -Math.sin(i * .483) * .3, -i * .483], undefined, undefined, METAL]), [G.ball(1.6), '#b9b6a8', [0, 1.33, -3.3], undefined, [1, .98, 1.05], true, METAL], [G.box(1.9, .7, .5), '#1d272b', [0, 2.15, -4.3], [-.55, 0, 0]],
    [G.box(2.5, .1, 5), '#6d6a5e', [0, .32, -.8], undefined, undefined, undefined, METAL], ...[-1.9, -.9, .1].flatMap(z => [...seat(-.88, z), ...seat(.88, z)]), [G.box(1.9, .8, .3), '#2a3234', [0, .8, -3.1], undefined, undefined, undefined, METAL], ...Array.from({ length: 9 }, (_, i) => [G.cyl(.07, .07, .04, 10), ['#d8d0b4', '#b8542c', '#7fa08a'][i % 3], [-.7 + (i % 5) * .35, i < 5 ? 1.06 : .88, -2.93], [1.571, 0, 0]]), [G.box(.7, .42, .55), '#e2ddcf', [0, .58, -2.45], [0, .3, 0], undefined, undefined, CLOTH], [G.box(.74, .06, .1), '#b8542c', [0, .78, -2.45], [0, .3, 0]], ...[-1.6, -.6, .4].flatMap(z => [-1, 1].map(s => [G.cyl(.25, .25, .14, 12), '#d5e6ea', [s * 1.53, 1.75, z], [0, 0, 1.571 - s * .25]])),
    ...old()]); })(() => [[G.cyl(1.2, .4, 4.2, 16), '#c2bfb1', [1.3, .85, 6.4], [1.571, 0, .32], undefined, 2, METAL], [G.box(.14, 2.6, 1.6), '#b8542c', [1.95, 2.2, 8.2], [-.35, .32, .12], undefined, undefined, METAL], [G.box(4.6, .12, 1.2), '#c9c6b8', [1.9, 1.1, 8.1], [0, .32, .16], undefined, undefined, METAL], [G.box(6.4, .22, 1.9), '#bdbaad', [4.4, .95, -.9], [0, -.22, -.1], undefined, undefined, METAL], [G.cyl(.5, .42, 1.7, 14), '#6f6f6c', [3.8, .82, -1.7], [1.571, 0, .2], undefined, 2, METAL], ...[0, 2.09, 4.19].map(a => [G.box(.16, 1.5, .06), '#2c2c2e', [4 + Math.sin(a) * .7, .9 + Math.cos(a) * .7, -2.65], [0, 0, -a], undefined, undefined, METAL]), [G.box(5, .2, 1.8), '#b3b0a3', [-5.6, .55, 2.6], [.1, .9, .28], undefined, undefined, METAL], [G.box(1.7, .08, 1), '#c9c6b8', [-2.9, .1, 4.4], [.1, .5, .06], undefined, undefined, METAL], [G.box(.9, .06, .7), '#b8542c', [-1.9, .12, 6.3], [.08, 1.4, 0], undefined, undefined, METAL], ...Array.from({ length: 7 }, (_, i) => [boulder(80 + i, 8, 3), '#5f7440', [Math.sin(i * 2.2) * 1.8, .1, -3 + i * .9], undefined, [.5, .24, .5], undefined, CLOTH])]);
GEO.temple = () => { const c = ['#7d7a68', '#86826e', '#7a7866', '#8a8672'], trim = '#6a6a58', moss = (w, d, y, i) => Array.from({ length: Math.round(w) }, (_, k) => [boulder(200 + k + i * 9, 8, 2), '#566b3c', [-w / 2 + k + .4, y, 4.5 - d / 2 + .1], undefined, [.5, .13 + (k % 3) * .06, .35], undefined, CLOTH]), pier = (x0, x1, y0, y1, z0, z1, col) => [G.box(x1 - x0, y1 - y0, z1 - z0), col, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], undefined, undefined, undefined, STONE], full = (w, h, d, y, i) => [[G.box(w, h, d), c[i], [0, y + h / 2 - .2, 4.5], undefined, undefined, undefined, STONE], [G.box(w + .35, .3, d + .35), trim, [0, y + h - .25, 4.5], undefined, undefined, undefined, STONE], ...moss(w, d, y + h - .1, i)];
  return mk([pier(-6, -2.6, -.2, 2.3, 0, 9, c[0]), pier(2.6, 6, -.2, 2.3, 0, 9, c[0]), pier(-2.6, 2.6, -.2, 2.6, 7.1, 9, c[0]), pier(-2.6, -.8, -.2, 2.6, 0, 1.9, c[0]), pier(.8, 2.6, -.2, 2.6, 0, 1.9, c[0]), pier(-.8, .8, 2.35, 2.6, 0, 1.9, c[0]), ...ringBox(6.17, 4.67, 2.6, 2.6, 1.95, 2.3, 4.5, trim), ...moss(12, 9, 2.2, 0), ...ringBox(4.7, 3.4, 2.6, 2.6, 2.25, 3.4, 4.5, c[1]), [G.box(9.4, 1, 6.8), c[1], [0, 3.9, 4.5], undefined, undefined, undefined, STONE], [G.box(9.75, .3, 7.15), trim, [0, 4.15, 4.5], undefined, undefined, undefined, STONE], ...moss(9.4, 6.8, 4.3, 1), ...full(6.6, 1.9, 4.6, 4.4, 2), ...full(3.6, 1.5, 2.6, 6.3, 3),
    pier(-1.7, -.8, -.2, 2.95, -.6, .2, trim), pier(.8, 1.7, -.2, 2.95, -.6, .2, trim), pier(-.8, .8, 2.35, 2.95, -.6, .2, trim), [G.box(3.9, .5, 1.1), '#8a8672', [0, 3.1, -.3], undefined, undefined, undefined, STONE],
    ...[[-5, -3, 3.4], [5, -3, 2.1], [-5, -7, 1.5], [5, -7, 3.8]].flatMap(([x, z, h]) => [[G.cyl(.42, .5, h, 12), '#86826e', [x, h / 2 - .1, z], [0, 0, h < 2 ? .08 : 0], undefined, undefined, STONE], [G.box(1.15, .3, 1.15), '#7a7866', [x, .05, z], undefined, undefined, undefined, STONE]]), [G.cyl(.42, .42, 2, 12), '#86826e', [3.6, .35, -5.4], [1.571, 0, .7], undefined, undefined, STONE],
    ...Array.from({ length: 28 }, (_, i) => [G.box(1.5, .12, 1.5), i % 3 ? '#74725f' : '#66684f', [-2.4 + (i % 4) * 1.6, .02, 6.4 - Math.floor(i / 4) * 1.6 - (i > 15 ? 1.6 : 0)], [0, (i % 5) * .02, 0], undefined, undefined, STONE]), ...kelp(Array.from({ length: 18 }, (_, i) => [-5.8 + i * .68, 2.1 + (i % 3) * .05, -.12, .8 + noise(i, 4) * 1.2, i, '#4f7434']).filter(q => Math.abs(q[0]) > .9)),
    ...[-1, 1].flatMap(s => [[G.cyl(.3, .36, 3.4, 10), '#6d6a58', [s * 2.15, 1.6, 2.4], undefined, undefined, undefined, STONE], [G.cyl(.3, .36, 3.4, 10), '#6d6a58', [s * 2.15, 1.6, 6.6], undefined, undefined, undefined, STONE], [G.cyl(.34, .18, .3, 12), '#8a6a3a', [s * 1.6, .85, 6.2], undefined, undefined, undefined, METAL], [G.cyl(.08, .16, .7, 8), '#6d6a58', [s * 1.6, .35, 6.2], undefined, undefined, undefined, STONE], [G.box(.12, .3, .9), '#a5752c', [s * 2.54, 2, 4.5], undefined, undefined, undefined, METAL], [G.box(.12, .9, .3), '#a5752c', [s * 2.54, 2, 4.5], undefined, undefined, undefined, METAL]]),
    [G.box(1.9, .5, 1), '#8a8672', [0, .22, 6.35], undefined, undefined, undefined, STONE], [G.box(1.1, .5, .65), '#6b4a2a', [0, .72, 6.35], undefined, undefined, undefined, BARK], [G.box(1.14, .1, .69), '#d8b04a', [0, .98, 6.35], undefined, undefined, undefined, METAL], [G.box(.2, .26, .72), '#d8b04a', [0, .78, 6.35], undefined, undefined, undefined, METAL], [G.box(1.1, 1.3, .3), '#908c78', [0, 1.9, 6.98], undefined, undefined, undefined, STONE], ...[-.26, .26].map(x => [G.ball(.12, 10, 8), '#c9a04a', [x, 2.1, 6.82], undefined, undefined, true, METAL]), [G.box(.5, .1, .1), '#4c4a3c', [0, 1.65, 6.82]]]); };
GEO.ship = (old => () => mk([...old(), ...[-1, 1].flatMap(s => [[G.box(.1, 1.9, 2.9), '#544836', [s * 1.6, 3.35, 5.9], undefined, undefined, undefined, BARK], [G.box(.95, 1.9, .1), '#5d5140', [s * 1.12, 3.35, 4.45], undefined, undefined, undefined, BARK], [G.box(.12, .4, .5), '#8fb8b4', [s * 1.6, 3.6, 5.8]]]), [G.box(3.3, 1.9, .1), '#4a3f30', [0, 3.35, 7.35], undefined, undefined, undefined, BARK], [G.box(3.6, .12, 3.2), '#5d5140', [0, 4.35, 5.9], [.04, 0, .03], undefined, undefined, BARK], [G.box(3.1, .1, 2.9), '#514636', [0, 2.42, 5.9], undefined, undefined, undefined, BARK], [G.box(1.1, .08, .6), '#6b5236', [-.85, 3.05, 6.85], undefined, undefined, undefined, BARK], [G.box(.08, .6, .5), '#6b5236', [-1.3, 2.74, 6.85], undefined, undefined, undefined, BARK], [G.box(.08, .6, .5), '#6b5236', [-.4, 2.74, 6.85], undefined, undefined, undefined, BARK], [G.box(.7, .5, .5), '#7a5836', [.95, 2.72, 6.8], [0, -.2, 0], undefined, undefined, BARK], [G.box(.74, .07, .54), '#d8b04a', [.95, 2.86, 6.8], [0, -.2, 0], undefined, undefined, METAL]]))(() => SHIP0());
function openMarks(solid) {                      // the walls and doors of each landmark, once they have a place
  { const q = place3(0), L = LIGHT; const h = addHall({ x: q.x, z: q.z, ry: q.a, y: heightAt(q.x, q.z) + .25, round: 1, w: L.R0, d: L.R0, H: L.H, pitch: L.pitch, R1: L.R1, Rg: L.Rg, a0: L.a0 - TAU, t: .24, name: 'light', lid: 2.45, doors: [{ k: 0, u: 0, w: .66, a: Math.PI }] }); h.rAt = y => lerp(L.R0, L.R1, clamp((y - h.y) / L.H, 0, 1)); h.lim = L.Rg + .4; }
  { const q = place3(1), [x, z] = local(q, 0, -.9), h = addHall({ x, z, ry: q.a, y: heightAt(q.x, q.z) + .25, w: 1.62, d: 2.75, iw: 1.3, id: 2.5, fh: 2.6, name: 'plane', lid: 2.2, low0: .25, doors: [{ k: 0, s: 0, u: 0, w: 1.05 }] }); for (const a of [-1.9, -.9, .1]) for (const s of [-1, 1]) h.things.push({ k: 0, x: s * 1, z: a + .9, r: .3 }); solid(1, 0, -4, 1.2); }
  { const q = place3(4), [x, z] = local(q, 0, 4.5), h = addHall({ x, z, ry: q.a, y: heightAt(q.x, q.z) + .05, w: 6.1, d: 5.1, iw: 2.6, id: 2.6, fh: 3.4, name: 'temple', doors: [{ k: 0, s: 1, u: 0, w: .8, shut: () => !S.door }] }); h.things.push({ k: 0, x: 0, z: 1.95, r: .75 }, ...[-1, 1].flatMap(s => [{ k: 0, x: s * 2.15, z: -2.1, r: .32 }, { k: 0, x: s * 2.15, z: 2.1, r: .32 }, { k: 0, x: s * 1.6, z: 1.7, r: .28 }]));
    for (const s of [-1, 1]) { const f = new THREE.Mesh(G.cone(.2, .55, 7), glow('#ffb23e')), [a, b] = local(q, s * 1.6, 6.2); f.position.set(a, h.y + 1.2, b); marksG.add(f); } }
  { const q = place3(5), z = S.lm[9]; let b = null; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, [x, y] = local(q, Math.sin(a) * 4.5, Math.cos(a) * 4.5), s = z ? Math.min(6, Math.hypot(x - z[0], y - z[1])) : 6, v = s - (i === 1 ? 0 : .1) - Math.abs(heightAt(x, y) - heightAt(q.x, q.z)); if (!b || v > b.v) b = { v, x, z: y, a: q.a + a }; }
    const st = { c: '#6f7a68', c2: '#4c534a', floor: '#5d5a4e', floorK: BARK, step: '#666', rail: '#444', kind: METAL, gable: 1, roof: '#4c534a', roofK: METAL }, h = addHall({ x: b.x, z: b.z, ry: b.a + Math.PI, y: heightAt(b.x, b.z) + .16, w: 1.75, d: 1.6, fh: 2.6, name: 'mast', low: 1.4, low0: .16, st, doors: [{ k: 0, s: 0, u: 0, w: .6 }] }); h.fit = [[-.75, -1.02, 0, 0, 'desk', .3], [1.1, -1.1, 0, 0, 'shelf', .4]]; h.things.push({ k: 0, x: -.75, z: -1.05, r: .5 }, { k: 0, x: 1.1, z: -1.2, r: .42 }); showHall(h, marksG); mastHut = h; }
  { const q = place3(2), [x, z] = local(q, .95, 6.7), y = heightAt(q.x, q.z); spots.push({ id: 'shipcab', x, z, y: y + 1.6, kind: 'crate', tier: 1, v: .4, loot: { gold: 1, bandage: 1 }, label: 'Open the sea chest' }); const l = place3(0), [a, b] = local(l, 1.9, .9); spots.push({ id: 'keeper', x: a, z: b, y: heightAt(l.x, l.z) + .25, kind: 'crate', tier: 1, v: .3, loot: { coal: 3, copper: 1, wood: 4 }, label: 'Open the keeper’s locker' }); }
}
let mastHut = null;
const oar = () => lgeo('oar', () => mk([[G.cyl(.03, .035, 2, 6), '#8a6440', [0, 0, 0]], [G.box(.22, .5, .04), '#a17a4e', [0, -1.1, 0]]]));
const part = k => mesh(lgeo(k, GEO[k]), k === 'glider' ? vc2 : ['tower', 'plane', 'temple', 'ship'].includes(k) ? vcIn : vc);

/* finding room for everything, once for each island */
function chooseSpots() {
  const R = rng(S.seed * 13 + 777), out = [], ok = (x, z, gap = 42) => Math.hypot(x - spawn.x, z - spawn.z) > 38 && Math.hypot(x - boat.x, z - boat.z) > 24 && Math.hypot(x - ruin.x, z - ruin.z) > 24 && !ponds.some(q => Math.hypot(q.x - x, q.z - z) < 20) && !caves.some(c => Math.hypot(c.ex - x, c.ez - z) < 19) && !out.some(q => q && Math.hypot(q[0] - x, q[1] - z) < gap) && !(S.builds || []).some(b => Math.hypot(b.x - x, b.z - z) < 17) && !(S.site && Math.hypot(S.site.x - x, S.site.z - z) < 26);
  const find = (score, gap) => { let b = null; for (const g of [gap || 42, 24, 12]) { for (let i = 0; i < 1400; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 203, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z), s = score(x, z, h, a, d); if (s > -50 && (!b || s > b.s) && ok(x, z, g)) b = { x, z, s }; } if (b) break; } return b || { x: Math.cos(spawn.a + 2) * 120, z: Math.sin(spawn.a + 2) * 120 }; };
  const away = (x, z) => Math.hypot(x - spawn.x, z - spawn.z), flat = (x, z, r) => Math.max(...[0, 1, 2, 3, 4, 5].map(k => Math.abs(heightAt(x + Math.cos(k * 1.047) * r, z + Math.sin(k * 1.047) * r) - heightAt(x, z)))), face = (x, z) => Math.atan2(x - spawn.x, z - spawn.z), put = (i, q, a) => out[i] = [+q.x.toFixed(2), +q.z.toFixed(2), +a.toFixed(3)];
  const top = i => { let q = { x: peaks[i].x, z: peaks[i].z }; for (let k = 0; k < 60; k++) { let b = q; for (let j = 0; j < 8; j++) { const x = q.x + Math.cos(j * .785) * 1.5, z = q.z + Math.sin(j * .785) * 1.5; if (heightAt(x, z) > heightAt(b.x, b.z)) b = { x, z }; } if (b === q) break; q = b; } return q; };
  const m = top(2), v = top(1); put(5, m, face(m.x, m.z)); put(7, v, 0);
  const l = find((x, z, h, a, d) => h > 1.8 && h < 5 && heightAt(Math.cos(a) * (d + 16), Math.sin(a) * (d + 16)) < -.8 ? Math.min(away(x, z), 190) * .02 - flat(x, z, 5) : -99); put(0, l, Math.atan2(l.x, l.z));
  const s = find((x, z, h, a, d) => h < -4.6 && h > -7 && d < 201 ? -Math.abs(away(x, z) - 90) * .02 - flat(x, z, 7) * 1.5 : -99); put(2, s, R() * TAU);
  const w = find((x, z, h, a, d) => h > .7 && h < 2 && heightAt(Math.cos(a) * (d + 14), Math.sin(a) * (d + 14)) < -.6 ? -flat(x, z, 8) * 2 - Math.abs(away(x, z) - 140) * .012 : -99); put(6, w, R() * TAU);
  const t = find((x, z, h) => h > 4 && h < 18 ? -flat(x, z, 10) - Math.abs(away(x, z) - 170) * .01 : -99); put(4, t, face(t.x, t.z));
  const p = find((x, z, h) => h > 3 && h < 16 ? -flat(x, z, 6) - Math.abs(away(x, z) - 85) * .025 : -99); put(1, p, R() * TAU);
  const a = find((x, z, h) => h > 2 && h < 12 ? -flat(x, z, 3) - Math.abs(away(x, z) - 55) * .03 : -99, 26); put(3, a, face(a.x, a.z));
  const b = find((x, z, h) => h > 2 && h < 12 ? -flat(x, z, 3) + Math.hypot(x - a.x, z - a.z) * .02 : -99, 26); put(8, b, face(b.x, b.z));
  let z0 = null; const hy = heightAt(m.x, m.z);                      // a zipline off the mast's peak with clear air under it
  for (let k = 0; k < 48; k++) for (let d = 60; d < 150; d += 9) { const g = k * .131, sx = m.x + Math.sin(g) * 5.5, sz = m.z + Math.cos(g) * 5.5, x = m.x + Math.sin(g) * d, z = m.z + Math.cos(g) * d, h = heightAt(x, z); if (h < 1.5 || h > hy - 12 || !ok(x, z, 12)) continue; let low = 99; const y0 = heightAt(sx, sz) + 3, y1 = h + 3; for (let u = .06; u < .95; u += .05) low = Math.min(low, zipY(y0, y1, u) - heightAt(lerp(sx, x, u), lerp(sz, z, u))); const sc = Math.min(low, 6) * 6 + d * .35 - away(x, z) * .05; if (low > 2.2 && (!z0 || sc > z0.sc)) z0 = { sc, v: [sx, sz, x, z].map(q => +q.toFixed(2)) }; }
  out[9] = z0 ? z0.v : null; return out;
}
const zipY = (a, b, u) => lerp(a, b, u) - Math.sin(u * Math.PI) * 1.3;
function addSecrets() {
  S.lm ||= chooseSpots(); clearHalls(); marksG = new THREE.Group(); world.add(marksG); idols = []; bottles = []; beamG = lampG = lavaL = templeDoor = mastLamp = zipLine = null; mapBase = null; watchT = 0;
  const solid = (i, x, z, rad) => { const [a, b] = local(place3(i), x, z); gridAdd({ x: a, z: b, rad, solid: 1 }); }, set = (i, k, dy = 0) => { const q = place3(i), m = part(k); m.position.set(q.x, heightAt(q.x, q.z) + dy, q.z); m.rotation.y = q.a; marksG.add(m); return m; }, room = (i, c, r1, r2) => { const q = place3(i); clearRes(q.x, q.z, c); if (r1) flatten(q.x, q.z, r1, r2); };
  room(0, 10.5, 5, 10); room(1, 11, 5, 10); room(2, 9); room(3, 4.5, 2.5, 6); room(8, 4.5, 2.5, 6); room(5, 7, 5.5, 10); room(6, 11, 6, 13); room(7, 8, 5, 9);
  { const q = place3(4), [x, z] = local(q, 0, 0); clearRes(x, z, 13.5); flatten(x, z, 11, 18); }
  { const t = set(0, 'tower'), g = new THREE.Group(); lampG = part('lampOut'); lampG.position.y = 15; t.add(lampG); const bm = new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: .16, map: beamTex(), depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); for (const s of [0, Math.PI]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.5, 7, 70, 14, 1, true).translate(0, -35, 0).rotateX(-1.52), bm); c.rotation.y = s; c.userData.own = 1; g.add(c); } const core = new THREE.Mesh(G.ball(.75), new THREE.MeshBasicMaterial({ color: '#fff2c8', toneMapped: false })); g.add(core); g.mat = bm; g.position.y = 15; g.visible = !!S.light; t.add(g); beamG = g; }
  set(1, 'plane', -.12).rotation.z = .05; for (const [x, z, r] of [[1.4, 6.4, 1], [1.9, 8, .8], [3.8, -1.5, .7], [-5.6, 2.6, .8]]) solid(1, x, z, r);
  { const m = set(2, 'ship', -.5); m.rotation.set(.05, place3(2).a, .2, 'YXZ'); }
  for (const i of [3, 8]) { set(i, 'hatch'); solid(i, 0, 0, 1.25); }
  { set(4, 'temple'); for (const [x, z] of [[-5, -3], [5, -3], [-5, -7], [5, -7]]) solid(4, x, z, .5);
    templeDoor = part('door'); const q = place3(4), [dx, dz] = local(q, 0, -.62); templeDoor.position.set(dx, heightAt(q.x, q.z) - (S.door ? 2.4 : 0), dz); templeDoor.rotation.y = q.a; marksG.add(templeDoor);
    [-2.8, 0, 2.8].forEach((x, i) => { const g = new THREE.Group(), [ix, iz] = local(q, x, -5.2 + (i === 1 ? -.9 : 0)); g.position.set(ix, heightAt(ix, iz), iz); g.rotation.y = q.a; g.add(part('idol')); const k = [1, 2, 0][i], s = new THREE.Mesh(lgeo('sign' + k, GEO['sign' + k]), new THREE.MeshStandardMaterial({ color: '#4c4a3c', emissive: '#ffb23e', emissiveIntensity: S.door ? 2.2 : 0 })); s.position.set(0, 2, -.33); g.add(s); marksG.add(g); gridAdd({ x: ix, z: iz, rad: .55, solid: 1 }); idols.push({ x: ix, z: iz, k, s, rad: .5, on: !!S.door }); }); }
  openMarks(solid);
  { const t = set(5, 'tower2'); solid(5, 0, 0, 1.3);  mastLamp = new THREE.Mesh(G.ball(.2), new THREE.MeshBasicMaterial({ color: '#ff3a2a', toneMapped: false })); mastLamp.position.y = 18; mastLamp.visible = !!S.radio; t.add(mastLamp); }
  { set(6, 'whale', -.05); for (let i = 0; i < 6; i++) { const z = i * 2 - 3; solid(6, Math.sin(.3) * z * 1.1, Math.cos(.3) * z * 1.1, .55); } }
  { set(7, 'vent'); const q = place3(7), y = heightAt(q.x, q.z), g = new THREE.CircleGeometry(3.1, 30).rotateX(-Math.PI / 2); lavaL = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uT;varying vec2 q;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){float a=n(q*1.3+uT*.15)+.5*n(q*3.1-uT*.22);float c=smoothstep(.95,.62,a);gl_FragColor=vec4(mix(vec3(.09,.03,.025),mix(vec3(1.,.22,.03),vec3(1.,.8,.3),smoothstep(.6,.3,a)),c),1.);}' })); { if (!smokeTex) { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * 24, px = 48 + Math.cos(a) * d, py = 48 + Math.sin(a) * d, gr = x.createRadialGradient(px, py, 0, px, py, 21); gr.addColorStop(0, 'rgba(255,255,255,.26)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 96, 96); } smokeTex = new THREE.CanvasTexture(c); } smoke = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, rotation: i * 1.3 })); marksG.add(m); return { m, o: i / 16, y }; }); } lavaL.userData.own = 1; lavaL.position.set(q.x, y + .42, q.z); marksG.add(lavaL); }
  if (S.lm[9]) { const [x0, z0, x1, z1] = S.lm[9]; for (const [x, z] of [[x0, z0], [x1, z1]]) { clearRes(x, z, 3); const m = part('post'); m.position.set(x, heightAt(x, z), z); m.rotation.y = Math.atan2(x1 - x0, z1 - z0); marksG.add(m); } for (let u = 0; u <= 1; u += .02) { const x = lerp(x0, x1, u), z = lerp(z0, z1, u); if (zipAt(u).y - heightAt(x, z) < 11) clearRes(x, z, 2.3); } drawZip(); }
  addBottles(); if (S.raft) showRaft();
  openSeen(S.seen); if (!S.seen) { look3(P.x, P.z, 40); look3(spawn.x, spawn.z, 40); for (const b of S.builds) look3(b.x, b.z, 26); }
}
let beamT = null; const beamTex = () => { if (beamT) return beamT; const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#fff'); q.addColorStop(.25, '#777'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 4, 128); return beamT = new THREE.CanvasTexture(c); };
function drawZip() { if (!S.zip || !S.lm[9] || zipLine) return; const p = []; for (let i = 0; i < 24; i++) { const a = zipAt(i / 24), b = zipAt((i + 1) / 24), d = b.clone().sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); p.push([G.cyl(.022, .022, d.length(), 5), '#d8c08a', a.add(b).multiplyScalar(.5).toArray(), [e.x, e.y, e.z]]); } zipLine = mesh(mk(p)); zipLine.userData.own = 1; marksG.add(zipLine); }
const zipAt = u => { const [x0, z0, x1, z1] = S.lm[9]; return V(lerp(x0, x1, u), zipY(heightAt(x0, z0) + 3, heightAt(x1, z1) + 3, u), lerp(z0, z1, u)); };
function addBottles() {                          // one more washes in each day
  const R = rng(S.seed * 17 + 99), n = Math.min(6, S.day); for (let i = 0; i < 6; i++) { const a0 = i ? R() * TAU : spawn.a + (R() < .5 ? -1 : 1) * .11, j = R(); if (i >= n || S.notes.includes('b' + i) || bottles.some(b => b.i === i)) continue; let x, z; for (let k = 0; k < 24; k++) { const a = a0 + (k % 2 ? 1 : -1) * k * .012; let d = 206; while (d > 60 && heightAt(Math.cos(a) * d, Math.sin(a) * d) < .3) d -= .5; x = Math.cos(a) * d; z = Math.sin(a) * d; let ok = Math.hypot(x - boat.x, z - boat.z) > 6; near(x, z, 4, o => { if (o.rad && Math.hypot(o.x - x, o.z - z) < o.rad + 2.2) ok = false; }); if (ok) break; } const m = part('bottle'); m.position.set(x, heightAt(x, z), z); m.rotation.y = j * 6; m.scale.setScalar(1.5); marksG.add(m); bottles.push({ i, x, z, m, rad: .3 }); }
}

/* reading, finding and using */
function readNote(id) {
  const first = !S.notes.includes(id), [t, body, hints] = NOTES[id]; if (first) { S.notes.push(id); for (const h of hints) if (!S.rum.includes(h) && !S.found.includes(h)) S.rum.push(h); play('take'); }
  $('noT').textContent = t; $('noB').textContent = body; const h = hints.filter(q => S.rum.includes(q) && !S.found.includes(q)).map(q => PLACES.find(p => p.id === q).name.toLowerCase()); $('noH').textContent = first && h.length ? `Marked on your map: ${h.join(' and ')}.` : ''; $('noH').hidden = !$('noH').textContent;
  noteBack = mode === 'map' ? 'map' : 'play'; stopPlacing(); show('note'); if (first && S.notes.length === NOTE_IDS.length && !S.truth) { S.truth = 1; } if (first) save();
}
function closeNote() { show(noteBack); if (noteBack === 'play') { lock(); if (S.truth === 1) { S.truth = 2; pop('You know his story'); say('You have read everything the island had to tell.'); say('You know what hurts the King. Your blows on him land a quarter harder.'); play('treasure'); save(); } } }
function foundPlace(p) { S.found.push(p.id); S.rum = S.rum.filter(q => q !== p.id); if (S.goTo === p.id) S.goTo = null; pop(p.name); say(`Landmark ${S.found.length} of ${PLACES.length}`); play('treasure', null, .8); if (!calm) P.kick = 0; save(); }
const placeAt = id => { const i = PLACES.findIndex(p => p.id === id), a = place3(i); if (id === 'tunnel') { const b = place3(8); return Math.hypot(b.x - P.x, b.z - P.z) < Math.hypot(a.x - P.x, a.z - P.z) ? b : a; } return a; };
function secretTargets(test) {
  if (P.x > 500) return; const at = (i, x, z) => { const [a, b] = local(place3(i), x, z); return { x: a, z: b }; }, go = (i, o, rad, range, kind = 'place') => { if (Math.abs(o.x - P.x) + Math.abs(o.z - P.z) < 9) test({ i, ...o }, o.x, o.z, rad, range, () => ({ kind, label: PLACES[i % 8]?.act() ?? '' }), -.3); };
  spotTargets(test); if (P.y > halls[0].y + LIGHT.H - 1) go(0, at(0, 0, 0), .7, 1.5); if (!S.notes.includes('plane')) go(1, at(1, 0, -2.5), .4, 1.5); if (!S.notes.includes('ship')) { const o = at(2, .7, 1.2); if (P.y < heightAt(o.x, o.z) + 4.4) go(2, o, .6, 2.6); }
  for (const i of [3, 8]) { const q = place3(i); if (Math.abs(q.x - P.x) + Math.abs(q.z - P.z) < 9) test({ i }, q.x, q.z, 1.25, 1.6, () => ({ kind: 'place', label: PLACES[3].act() }), -.3); }
  for (const d of idols) if (!S.door) test(d, d.x, d.z, .55, 1.5, () => ({ kind: 'idol', label: ['Touch the sun', 'Touch the moon', 'Touch the wave'][d.k] }), -.2); if (S.door && !S.notes.includes('temple')) go(4, at(4, 0, 6.2), .7, 1.4);
  { const [x, z] = outOf(mastHut, -.75, -1); go(5, { x, z }, .5, 1.3); } if (!S.notes.includes('whale')) go(6, at(6, 0, -3), 1, 2.6); if (!S.notes.includes('vent')) go(7, at(7, 0, -5), .8, 2);
  for (const b of bottles) test(b, b.x, b.z, .3, 1.7, () => ({ kind: 'bottle', label: 'Open the bottle' }), -.4);
  if (S.lm[9]) { const [x, z] = S.lm[9]; test({}, x, z, .6, 2, () => ({ kind: 'zip', label: S.zip ? 'Ride the zipline' : 'Mend the zipline (8 fibre, 2 wood)' }), -.3); }
  if (S.raft) test(S.raft, S.raft.x, S.raft.z, 1.3, 2.6, () => ({ kind: 'board', label: 'Board the raft' }), -.2);
}
const missing = c => { if (can(c)) return false; say('You need ' + costText(c)); play('tick', null, 1, .6); return true; };
function useSecret(t) {
  const o = t.o, k = t.kind; if (k === 'bottle') { marksG.remove(o.m); bottles.splice(bottles.indexOf(o), 1); play('lid', o, .8, 1.6); return readNote('b' + o.i); }
  if (k === 'board') return boardRaft(); if (k === 'zip') { if (S.zip) return rideZip(); if (missing({ fibre: 8, wood: 2 })) return; pay({ fibre: 8, wood: 2 }); S.zip = 1; drawZip(); sfx.build(P); say('The line holds. It runs all the way down.'); return save(); }
  if (k === 'idol') return touchIdol(o); const i = o.i, p = PLACES[i === 8 ? 3 : i], gift = (g, r = true) => { give(g); if (r) relic(); };
  if (p.id === 'light') { if (S.light) { look3(P.x, P.z, 130); play('good'); say('From up here you can see for miles'); return; } if (missing(p.cost)) return; pay(p.cost); S.light = S.day; beamG.visible = true; play('ignite', o, 1.6); play('kingHorn', null, .35, 1.6); look3(o.x, o.z, 130); for (const q of PLACES) if (!S.found.includes(q.id) && !S.rum.includes(q.id)) S.rum.push(q.id); pop('The lamp is lit'); say('The dead burn in its light. Every landmark is now on your map.'); return readSoon('light'); }
  if (p.id === 'mast') { if (S.radio) return readNote('mast'); if (missing(p.cost)) return; pay(p.cost); S.radio = S.day; S.call = 1; mastLamp.visible = true; play('metal', o); say('The radio crackles into life. You take the hand set with you.'); return readSoon('mast'); }
  if (p.id === 'tunnel') return crawl(i); play('lid', o); if (p.id === 'plane') { S.has.silk = 1; gift({ bandage: 3, gear: 2 }, false); say('You take the parachute silk. You can craft a glider now.'); }
  if (p.id === 'ship') gift({ gold: 4, bandage: 2 }); if (p.id === 'temple') gift({ gold: 5 }); if (p.id === 'whale') { if (!relicHas(6)) { S.relics.push(6); say(`Treasure found: ${RELICS[6]}`); play('treasure'); } else give({ gold: 2 }); } if (p.id === 'vent') gift({ coal: 8, copper: 4, gold: 2 }, false); hudDirty = true; readSoon(p.id);
}
let soon = null; const readSoon = id => { soon = { id, t: 1.5 }; save(); };
function touchIdol(o) {
  if (o.on) return; const want = [0, 1, 2][idols.filter(d => d.on).length]; o.on = true; o.s.material.emissiveIntensity = 2.2; play('clunk', o, 1, .7 + o.k * .15);
  if (o.k !== want) { stoneT = .8; say('The stone goes cold. Wake first, then pull, then drown.'); return; }
  if (idols.every(d => d.on)) { S.door = 1; stoneT = 0; play('kingBreak', o, .6, .6); if (!calm) shake = .5; say('Stone grinds on stone. The temple is open.'); save(); } else say(['', 'The sun wakes. What pulls the tide?', 'The moon pulls. What drowns the king?'][want + 1]);
}
function crawl(i) {
  if (isNight() && king) return say('Not while a giant walks'); const to = place3(i === 8 ? 3 : 8), first = !S.notes.includes('tunnel'); mode = 'rest'; $('black').style.opacity = 1; stopPlacing(); play('clunk'); setTimeout(() => play('groan', null, .3, .6), 350);
  setTimeout(() => { if (mode !== 'rest') return; for (const m of monsters) { scene.remove(m.rig.g); m.dead = 1; } spawnLeft += monsters.filter(m => !m.sea).length; monsters = []; const [x, z] = local(to, 0, -2.6); P.x = x; P.z = z; P.y = heightAt(x, z); P.vx = P.vz = P.vy = 0; P.ground = true; P.top = P.y; view.yaw = P.face = to.a; camD = 2; cullIn = 0; target = null; $('black').style.opacity = 0; mode = 'play'; S.tun = 1; say('You come up on the far side of the island'); if (first) { give({ gold: 3, arrow: 12 }); readSoon('tunnel'); } save(); }, first ? 1500 : 900);
}
function usePower(k) { if (k === 'legend') return openLegend();
  if (mode !== 'play' || P.x > 500 && k === 'ship') return;
  if (k === 'radio') { if (S.call > 0 && S.call < 6) { const id = 'r' + (S.call - 1); S.callDay = S.day; S.call = -(S.call + 1); readNote(id); } return; }
  if (k === 'watch') { if (!relicHas(5) || S.watchAt > S.day * 600 + S.t * 600) return say('The watch is still winding'); S.watchAt = S.day * 600 + S.t * 600 + 45; watchT = 3; play('mTick', null, 1.5); play('good', null, 1, .5); return pop('Time slows'); }
  if (!relicHas(2) || S.rang === S.day) return say('The bell stays silent until tomorrow'); S.rang = S.day; play('bell', null, 1.8, .7); let n = 0; for (const m of monsters) if (!m.sea && !m.king && !m.dead) { n++; m.dead = 1; puff(m.x, m.y + 1, m.z, ['#d8f4f4', '#7fc4c4', '#fff'], 22, { up: 3, w: .6, lit: 1 }); scene.remove(m.rig.g); } if (!calm) shake = .3; pop('The dead hear it'); say(n ? `${n} of them turn and walk back into the sea` : 'Nothing is near enough to hear it');
}
function saved() {                               // the locket
  if (!relicHas(1) || S.lock === S.day) return false; S.lock = S.day; S.hp = 40; P.air = 100; S.stam = Math.max(S.stam, 40); P.safe = 2.5; P.hurt = 0; S.food = Math.max(S.food, 20); S.water = Math.max(S.water, 20); pop('The locket opens'); say('Not yet, it says. Not today.'); play('heart', null, 1.4); play('good'); puff(P.x, P.y + 1.2, P.z, ['#fff2c8', '#ffd166'], 30, { lit: 1, up: 3, w: .5 }); return true;
}
function look3(x, z, r) { const c = Math.ceil(r / SCELL), i0 = Math.floor((x + half) / SCELL), j0 = Math.floor((z + half) / SCELL); for (let j = j0 - c; j <= j0 + c; j++) for (let i = i0 - c; i <= i0 + c; i++) if (i >= 0 && j >= 0 && i < SEEN && j < SEEN && Math.hypot((i + .5) * SCELL - half - x, (j + .5) * SCELL - half - z) < r) seen[j * SEEN + i] = 1; }
function stepSecrets(dt) {
  if (soon && (soon.t -= dt) < 0 && !king) { const id = soon.id; soon = null; if (mode === 'play') return readNote(id); } if (watchT > 0) watchT -= dt;
  if (P.x < 500 && (seenAt -= dt) < 0) { seenAt = .4; look3(P.x, P.z, (26 + Math.max(0, P.y) * .9) * (relicHas(4) ? 2 : 1) * (S.has.glass ? 1.5 : 1)); for (const p of PLACES) if (!S.found.includes(p.id)) { const q = placeAt(p.id); if (Math.hypot(q.x - P.x, q.z - P.z) < p.r && !P.fly) { foundPlace(p); break; } } if (S.day > (S.btl || 0)) { S.btl = S.day; addBottles(); } if (S.call < 0 && S.day > S.callDay && !redNight()) { S.call = -S.call; if (S.call < 6) { play('mTick', null, 1.6, 2); say('The radio is crackling. Somebody is calling.'); } } }
  if (S.light && isNight() && P.x < 500) { const q = place3(0); for (const m of monsters) if (!m.sea && !m.king && !m.dead && Math.hypot(m.x - q.x, m.z - q.z) < 34) { m.hp -= dt * 9; if (Math.random() < dt * 5) puff(m.x, m.y + 1.2, m.z, ['#fff2c8', '#ffb52e'], 1, { lit: 1, up: 2 }); if (m.hp <= 0) hurtMonster(m, 1, 0, 0, 0); } }
  { const q = place3(7), d = Math.hypot(q.x - P.x, q.z - P.z); if (d < 2.9 && P.x < 500 && P.y < heightAt(q.x, q.z) + 1.2) { S.hp -= dt * 22; P.hurt = Math.max(P.hurt, .7); cause = `${who || 'You'} fell into the volcano`; } }
  if (stoneT > 0 && (stoneT -= dt) <= 0) for (const d of idols) { d.on = false; d.s.material.emissiveIntensity = 0; }
}
function drawSecrets(dt, list) {                 // called while anything is on screen
  if (!marksG || !S.lm) return; for (const p of smoke) { const u = (perf * .055 + p.o) % 1, q = place3(7); p.m.position.set(q.x + u * u * 16 + Math.sin(p.o * 40 + u * 5) * (.6 + u * 2.4), p.y + 1 + u * 34, q.z + u * u * 7 + Math.cos(p.o * 31 + u * 4) * (.6 + u * 2)); p.m.scale.setScalar(2.4 + u * 11); p.m.material.opacity = smooth(0, .08, u) * (1 - u) * .62; p.m.material.color.setScalar(lerp(.16, .62, U.uDay.value) * lerp(.7, 1.15, u)); if (u < .08) p.m.material.color.lerp(PC.set('#ff7a30'), .5); }
  const near2 = (i, r) => { const q = place3(i); return Math.hypot(q.x - camera.position.x, q.z - camera.position.z) < r ? q : null; };
  if (S.light) { beamG.rotation.y += dt * .55; beamG.mat.opacity = lerp(.3, .04, U.uDay.value); const q = near2(0, 60); if (q) list.push([q.x, heightAt(q.x, q.z) + 6, q.z, 30]); }
  if (lavaL) { lavaL.material.uniforms.uT.value = perf; const q = near2(7, 170); if (q) { const y = heightAt(q.x, q.z), d = Math.hypot(q.x - camera.position.x, q.z - camera.position.z); if (d < 60) { list.push([q.x, y + 1.6, q.z, 40]); if (Math.random() < dt * 9) puff(q.x + rand(-2, 2), y + .6, q.z + rand(-2, 2), ['#ffb52e', '#ff6a1f'], 1, { lit: 1, up: 4, g: 1, sp: .6, life: 1.6, s: .07 }); }  } }
  if (templeDoor && S.door) { const b = heightAt(place3(4).x, place3(4).z) - 2.4; if (templeDoor.position.y > b) templeDoor.position.y = Math.max(b, templeDoor.position.y - dt * .9); } if (mastLamp && S.radio) mastLamp.visible = perf % 1.6 < .8;
  for (const b of bottles) if (Math.random() < dt * 1.6 && Math.hypot(b.x - P.x, b.z - P.z) < 40) puff(b.x, b.m.position.y + .3, b.z, '#eafff2', 1, { lit: 1, up: .9, g: 0, sp: .2, s: .05, life: 1 });
  if (raftM && P.fly !== 'raft' && S.raft) { raftM.position.y = .04 + Math.sin(perf * 1.3) * .05; raftM.rotation.z = Math.sin(perf * 1.1) * .03; } if (gliderM) gliderM.visible = P.fly === 'glide';
}

/* glider, zipline and raft */
function openGlider() { P.fly = 'glide'; P.gt = .9; P.jWas = true; P.gv = Math.max(7, Math.hypot(P.vx, P.vz)); P.gy = view.yaw; P.gs = -Math.max(0, P.vy); P.bank = 0; P.charge = 0; P.swing = 0; pending = null; if (!gliderM) { gliderM = part('glider'); scene.add(gliderM); } play('swing', null, 1.4, .5); if (!S.flew) { S.flew = 1; say(touching ? 'Left thumb steers. Push up to dive, pull back to float. Arrow button to let go.' : 'A and D steer, W dives, S floats. Space lets go.'); } }
function soar(dt) {
  const [ix, iz] = input.move(), dive = clamp(-iz, -1, 1); P.bank = lerp(P.bank, clamp(ix, -1, 1), 1 - Math.exp(-dt * 4)); const dr = -P.bank * 1.25 * dt; P.gy += dr; if (!looks.size && !hadLock) view.yaw = turn(view.yaw, P.gy, 1 - Math.exp(-dt * 3)); else view.yaw += dr;
  P.gv = lerp(P.gv, dive > 0 ? 10 + dive * 7 : 10 + dive * 3.5, 1 - Math.exp(-dt * 1.1)); let sink = dive > 0 ? 1.7 + dive * 4 : 1.7 + dive * .55; const q = place3(7), d = Math.hypot(q.x - P.x, q.z - P.z); if (d < 13) sink = -7 * smooth(13, 5, d); if (P.y > 75) sink = Math.max(sink, 1); P.gs = lerp(P.gs, sink, 1 - Math.exp(-dt * 2.2));
  P.vx = -Math.sin(P.gy) * P.gv; P.vz = -Math.cos(P.gy) * P.gv; P.x += P.vx * dt; P.z += P.vz * dt; P.y -= P.gs * dt; const r = Math.hypot(P.x, P.z); if (r > 204) { P.x *= 204 / r; P.z *= 204 / r; P.gy = turn(P.gy, Math.atan2(P.x, P.z), 1 - Math.exp(-dt * 3)); }
  const h = footAt(P.x, P.z, P.y); if (P.y - h < 6 && h > -1 || hallsAt(P.x, P.z).length) { const a = P.x, b = P.z; collide(P, .5); if (Math.hypot(a - P.x, b - P.z) > .02) P.gv *= Math.exp(-dt * 5); }
  P.face = P.gy; P.ground = false; P.swim = P.wasSwim = false; P.moving = 0; P.top = P.y; P.air = 100; S.stam = Math.min(100, S.stam + 9 * dt); if (Math.random() < dt * 1.2) play('swing', null, .22, .45);
  if (P.y <= Math.max(h, h < -1.2 ? FLOAT : -9)) { P.y = Math.max(h, FLOAT); stopFly(); if (h > -1.2) { P.ground = true; P.vy = 0; play('land', null, .7); puff(P.x, P.y + .1, P.z, '#d9c08c', 9, { up: 1.6, sp: 2 }); } return; } const j = input.jump(); if ((P.gt -= dt) < 0 && j && !P.jWas) { stopFly(); P.vy = -1; P.soft = P.y - h < 5 ? 1 : 0; } P.jWas = j;
}
function rideZip() { P.fly = 'zip'; P.zu = 0; P.zv = 3; P.charge = 0; P.swing = 0; pending = null; play('metal', null, .7, 1.4); }
function zipDown(dt) { const [x0, z0, x1, z1] = S.lm[9], L = Math.hypot(x1 - x0, z1 - z0); P.zv = Math.min(17, P.zv + 7 * dt); if (P.zu > .86) P.zv = Math.max(5, P.zv - 22 * dt); P.zu += P.zv * dt / L; const p = zipAt(Math.min(1, P.zu)); P.x = p.x; P.z = p.z; P.y = p.y - 2.25; P.face = Math.atan2(x0 - x1, z0 - z1); if (!looks.size && !hadLock) view.yaw = turn(view.yaw, P.face, 1 - Math.exp(-dt * 3)); P.vx = P.vz = P.vy = 0; P.ground = false; P.swim = P.wasSwim = false; P.moving = 0; P.top = P.y; if ((P.zs = (P.zs || 0) - dt) < 0) { P.zs = .16; play('metal', null, .16, 1.8 + P.zv * .04); } if (P.zu >= .985) { stopFly(); P.soft = 1; P.vy = 0; P.vx = -Math.sin(P.face) * 3; P.vz = -Math.cos(P.face) * 3; } }
function showRaft() { if (!raftM) { raftM = part('raft'); raftM.oar = mesh(oar()); raftM.add(raftM.oar); scene.add(raftM); } raftM.visible = true; raftM.position.set(S.raft.x, .05, S.raft.z); raftM.rotation.set(0, S.raft.ry, 0); raftM.oar.position.set(.95, .5, .4); raftM.oar.rotation.set(1.2, 0, 0); }
const shoreAt = () => { let b = null; if (P.x > 500) return b; for (let d = 1; d < 16; d += 1) for (let k = 0; k < 24; k++) { const x = P.x + Math.cos(k * .262) * d, z = P.z + Math.sin(k * .262) * d; if (heightAt(x, z) < -.85 && Math.hypot(x, z) < 204 && !ponds.some(q => Math.hypot(q.x - x, q.z - z) < 12) && Math.hypot(x, z) > 60) return { x, z }; } return b; };
function launchRaft() { const q = shoreAt(); if (!q) return; S.raft = { x: q.x, z: q.z, ry: Math.atan2(-q.x, -q.z) }; showRaft(); play('splash', q); puff(q.x, .1, q.z, '#e6f6f6', 20, { up: 3, w: 1 }); }
function boardRaft() { P.fly = 'raft'; P.rv = 0; P.steer = 0; P.swim = P.wasSwim = false; P.charge = 0; P.swing = 0; pending = null; view.yaw = S.raft.ry; play('clunk', null, .8); if (!S.rafted) { S.rafted = 1; say('Sharks leave you alone up here. Look for a mast sticking out of the water.'); } }
function paddle(dt) {
  const b = S.raft, [ix, iz] = input.move(), gas = clamp(-iz, -.5, 1); P.rv = lerp(P.rv, gas * (input.sprint() && S.stam > 5 ? 8.6 : 6.4), 1 - Math.exp(-dt * 1.2)); P.steer = lerp(P.steer, -ix, 1 - Math.exp(-dt * 4)); const dr = P.steer * .95 * dt; b.ry += dr; view.yaw += dr; if (P.rv > 1 && !looks.size && !hadLock) view.yaw = turn(view.yaw, b.ry, 1 - Math.exp(-dt * 1.5));
  const x = b.x - Math.sin(b.ry) * P.rv * dt, z = b.z - Math.cos(b.ry) * P.rv * dt; if (heightAt(x, z) < -.4 && Math.hypot(x, z) < 205) { b.x = x; b.z = z; } else { P.rv *= -.2; if (Math.hypot(x, z) >= 205) say('The current is too strong out here'); }
  const y = .05 + Math.sin(perf * 1.6) * .06; P.x = b.x + Math.sin(b.ry) * .3; P.z = b.z + Math.cos(b.ry) * .3; P.y = y + .25; P.face = b.ry; P.vx = P.vz = P.vy = 0; P.ground = true; P.swim = P.wasSwim = false; P.moving = 0; P.top = P.y; P.air = 100; S.stam = Math.min(100, S.stam + (input.sprint() && gas > .5 ? -6 : 10) * dt);
  const w = Math.abs(gas) > .1 || Math.abs(ix) > .2 ? 1 : 0; P.row = (P.row || 0) + dt * 3.4 * w; raftM.position.set(b.x, y, b.z); raftM.rotation.set(-P.rv * .008 + Math.sin(perf * 1.9) * .02, b.ry, Math.sin(perf * 1.3) * .03 + P.steer * .04); raftM.oar.position.set(.95, .75, -.2 + Math.sin(P.row) * .5); raftM.oar.rotation.set(-Math.sin(P.row) * .7, 0, .35 + Math.max(0, Math.cos(P.row)) * .25); if (w && (P.rs = (P.rs || 0) - dt) < 0) { P.rs = 1.85; play('stroke', null, .9); puff(b.x + Math.cos(b.ry), .05, b.z - Math.sin(b.ry), '#dff2f2', 5, { up: 1.4, sp: 1 }); } if (Math.abs(P.rv) > 3 && Math.random() < dt * 12) puff(b.x + Math.sin(b.ry) * 1.7, .02, b.z + Math.cos(b.ry) * 1.7, '#dff2f2', 1, { up: .7, sp: 1 });
}
function stopFly() { const was = P.fly; P.fly = null; P.cool = .4; if (was === 'raft') { let q = null; for (let d = 1.6; d < 6 && !q; d += .7) for (let k = 0; k < 16 && !q; k++) { const x = P.x + Math.cos(k * .393) * d, z = P.z + Math.sin(k * .393) * d; if (heightAt(x, z) > -.9) q = { x, z }; } q ||= { x: P.x + Math.cos(P.face) * 1.8, z: P.z - Math.sin(P.face) * 1.8 }; P.x = q.x; P.z = q.z; P.y = Math.max(heightAt(q.x, q.z), FLOAT); P.top = P.y; P.ground = true; P.wasSwim = true; showRaft(); save(); } }
const flyLabel = () => P.fly === 'raft' ? 'Step off the raft' : P.fly === 'zip' ? '' : 'Let go of the glider';
const fly = dt => P.fly === 'tale' ? 0 : P.fly === 'glide' ? soar(dt) : P.fly === 'zip' ? zipDown(dt) : paddle(dt);
function poseFly() {
  hero.g.rotation.order = 'YXZ'; hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.set(0, P.face, 0); animate(hero, 0, 0, {}); trail.visible = false; const r = P.fly === 'raft', s = Math.sin(P.row || 0); for (const k of HANDS) held[k].visible = false; held.torch.visible = false; held.lantern.visible = !!S.torch && has('lantern'); showGear(true); hero.head.position.z = 0;
  if (r) { hero.legL.rotation.x = .25; hero.legR.rotation.x = -.2; hero.shinL.rotation.x = -.2; hero.shinR.rotation.x = -.1; hero.torso.rotation.x = -.18 - s * .12; hero.armR.rotation.x = .9 + s * .45; hero.armL.rotation.x = 1 + s * .45; hero.armL.rotation.z = .45; hero.foreL.rotation.x = hero.foreR.rotation.x = .45; hero.head.rotation.x = 0; return; }
  hero.armL.rotation.set(2.75, 0, -.12); hero.armR.rotation.set(2.75, 0, .12); hero.foreL.rotation.x = hero.foreR.rotation.x = .25; const w = Math.sin(perf * 3) * .06; if (P.fly === 'zip') { hero.g.rotation.x = -.12; hero.legL.rotation.x = .9 + w; hero.legR.rotation.x = .75 - w; hero.shinL.rotation.x = hero.shinR.rotation.x = -.9; return; }
  hero.g.rotation.x = -.75 - clamp((P.gv - 10) * .03, -.15, .25); hero.g.rotation.z = -P.bank * .45; hero.legL.rotation.x = -.25 + w; hero.legR.rotation.x = -.18 - w; hero.shinL.rotation.x = -.25; hero.shinR.rotation.x = -.35; hero.head.rotation.x = .55; hero.g.position.y += .1; gliderM.position.set(P.x - Math.sin(P.face) * 1.25, P.y + 2.35, P.z - Math.cos(P.face) * 1.25); gliderM.rotation.set(-clamp((P.gv - 10) * .03, -.12, .25), P.face, -P.bank * .45, 'YXZ');
}

/* the map */
function mapPaper() {
  if (mapBase && mapSeed === S.seed) return mapBase; const n = 330, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data, st = SIZE / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * st - half, z = (j + .5) * st - half, h = heightAt(x, z), sl = heightAt(x - 1.3, z - 1.3) - heightAt(x + 1.3, z + 1.3), gr = hash(i, j) * 9; let r, q, b; if (h < 0) { const k = clamp(-h / 7, 0, 1); r = lerp(150, 84, k); q = lerp(184, 136, k); b = lerp(170, 138, k); if (h > -.35) { r = q = 70; b = 62; } } else { const k = clamp(h / 40, 0, 1), w = h < 2.6 ? 1 : 0; r = w ? 222 : lerp(158, 196, k); q = w ? 198 : lerp(168, 178, k); b = w ? 146 : lerp(106, 146, k); const s = clamp(-sl * 20, -44, 40); r += s; q += s; b += s; if (h > 3 && Math.floor(h / 6) !== Math.floor(heightAt(x + st, z) / 6)) { r -= 34; q -= 34; b -= 30; } } const p = (j * n + i) * 4; d[p] = r + gr; d[p + 1] = q + gr; d[p + 2] = b + gr; d[p + 3] = 255; }
  g.putImageData(im, 0, 0); g.fillStyle = 'rgba(54,84,44,.5)'; for (const o of res) if (o.rad && TYPES[o.type].tool === 'axe' && !rocky(o.type) && !(o.gone > 1e8)) { g.beginPath(); g.arc((o.x + half) / st, (o.z + half) / st, 1.5, 0, 7); g.fill(); } mapSeed = S.seed; return mapBase = c;
}
function drawMap() {
  const c = $('mapC'), w = c.clientWidth || 500, r = Math.min(2, devicePixelRatio || 1), W = Math.round(w * r); c.width = c.height = W; const g = c.getContext('2d'), k = W / SIZE, X = v => (v + half) * k, fog = document.createElement('canvas'); fog.width = fog.height = SEEN;
  g.drawImage(mapPaper(), 0, 0, W, W); const fg = fog.getContext('2d'), im = fg.createImageData(SEEN, SEEN); for (let i = 0; i < seen.length; i++) { im.data[i * 4] = 226; im.data[i * 4 + 1] = 209; im.data[i * 4 + 2] = 170; const x = i % SEEN, y = Math.floor(i / SEEN); let n = 0, w2 = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (x + a >= 0 && x + a < SEEN && y + b >= 0 && y + b < SEEN) { const q = (a ? 1 : 2) * (b ? 1 : 2); w2 += q; n += q * seen[i + a + b * SEEN]; } im.data[i * 4 + 3] = 255 * (1 - smooth(.25, .95, n / w2)); } fg.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; { const f2 = document.createElement('canvas'); f2.width = f2.height = SEEN * 4; const q = f2.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(fog, 0, 0, SEEN * 4, SEEN * 4); g.drawImage(f2, 0, 0, W, W); }
  g.strokeStyle = 'rgba(92,66,36,.16)'; g.lineWidth = r; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(i * W / 8, 0); g.lineTo(i * W / 8, W); g.moveTo(0, i * W / 8); g.lineTo(W, i * W / 8); g.stroke(); } const e = g.createRadialGradient(W / 2, W / 2, W * .42, W / 2, W / 2, W * .74); e.addColorStop(0, 'rgba(90,58,24,0)'); e.addColorStop(1, 'rgba(90,58,24,.5)'); g.fillStyle = e; g.fillRect(0, 0, W, W);
  const known = (x, z) => seen[Math.floor((z + half) / SCELL) * SEEN + Math.floor((x + half) / SCELL)], fs = Math.max(12.5, w * .024) * r, used = [], names = [], dot = (ic, x, z, col, s = 1, name) => { const q = 20 * r * s * Math.max(1, w / 620), a = X(x), b = X(z); g.save(); g.fillStyle = '#f7ecd0'; g.strokeStyle = '#3d2a17'; g.lineWidth = 1.6 * r; g.beginPath(); g.arc(a, b, q * .66, 0, 7); g.fill(); g.stroke(); g.translate(a - q * .43, b - q * .43); g.scale(q * .86 / 24, q * .86 / 24); g.fillStyle = col; g.fill(pathCache[ic] ||= new Path2D(ICON[ic]), 'evenodd'); g.restore();
    if (name) names.push(() => { g.font = `700 ${fs}px "Barlow Semi Condensed",sans-serif`; g.textAlign = 'center'; g.lineWidth = 4 * r; g.lineJoin = 'round'; g.strokeStyle = 'rgba(247,236,208,.92)'; const t = g.measureText(name).width / 2, tx = clamp(a, t + 6, W - t - 6); let ty = b + q * .66 + fs; if (used.some(u => Math.abs(u[0] - tx) < u[2] + t && Math.abs(u[1] - ty) < fs)) ty = b - q * .66 - fs * .35; used.push([tx, ty, t]); g.strokeText(name, tx, ty); g.fillStyle = '#3d2a17'; g.fillText(name, tx, ty); }); };
  for (const q of ponds) if (known(q.x, q.z)) dot('drop', q.x, q.z, '#2b7f9e', .72); for (const q of caves) if (known(q.ex, q.ez)) dot('cave', q.ex, q.ez, '#6b4d99', .8); if (S.lm[9] && S.found.includes('mast')) { const [a, b, x, z] = S.lm[9]; g.setLineDash([5 * r, 4 * r]); g.strokeStyle = '#3d2a17'; g.lineWidth = 1.8 * r; g.beginPath(); g.moveTo(X(a), X(b)); g.lineTo(X(x), X(z)); g.stroke(); g.setLineDash([]); }
  if (known(summit.x, summit.z)) dot('chest', summit.x, summit.z, S.looted ? '#8c7a5c' : '#a8641c', .8, 'Summit'); dot('boat', boat.x, boat.z, '#a8641c', .85); if (S.site) dot('camp', S.site.x, S.site.z, '#4a7a2e', .85); if (S.raft) dot('raft', S.raft.x, S.raft.z, '#2b7f9e', .85); { const b = built.find(b => b.k === 'shelter') || built.find(b => b.k === 'bed') || fires.filter(f => !f.theirs).at(-1); if (b) dot('shelter', b.x, b.z, '#b13c26', .95); } for (const f of folk) if (f.met) dot('person', f.x, f.z, '#33586b', .62);
  mapHits = []; for (const p of PLACES) { const got = S.found.includes(p.id), rum = S.rum.includes(p.id); if (!got && !rum) continue; const ends = p.id === 'tunnel' && got ? S.tun ? [3, 8] : [placeAt('tunnel')] : [p.id === 'tunnel' ? 3 : PLACES.indexOf(p)]; for (const i of ends) { const q = typeof i === 'number' ? place3(i) : i; if (S.goTo === p.id) { g.strokeStyle = '#d2571b'; g.lineWidth = 3 * r; g.beginPath(); g.arc(X(q.x), X(q.z), 20 * r, 0, 7); g.stroke(); } dot(got ? p.icon : 'ask', q.x, q.z, got ? '#8a2f1c' : '#d2571b', 1.1, got ? p.name.replace(/^The /, '').replace(/^./, a => a.toUpperCase()) : 'Rumour'); mapHits.push({ id: p.id, x: X(q.x) / r, y: X(q.z) / r }); } }
  for (const f of names) f();
  const at = caveOf(P.x), px = X(at ? at.ex : P.x), pz = X(at ? at.ez : P.z); g.save(); g.translate(px, pz); g.rotate(-view.yaw); g.fillStyle = '#d2571b'; g.strokeStyle = '#fff'; g.lineWidth = 2 * r; g.beginPath(); g.moveTo(0, -11 * r); g.lineTo(7.5 * r, 8 * r); g.lineTo(0, 4 * r); g.lineTo(-7.5 * r, 8 * r); g.closePath(); g.fill(); g.stroke(); g.restore(); g.font = `700 ${fs * 1.25}px "Stardos Stencil",serif`; g.textAlign = 'center'; g.fillStyle = '#3d2a17'; g.fillText('N', W - 20 * r, 30 * r); g.beginPath(); g.moveTo(W - 20 * r, 36 * r); g.lineTo(W - 25 * r, 50 * r); g.lineTo(W - 15 * r, 50 * r); g.fill();
  let land = 0, got = 0; for (let j = 0; j < SEEN; j++) for (let i = 0; i < SEEN; i++) if (heightAt((i + .5) * SCELL - half, (j + .5) * SCELL - half) > 0) { land++; got += seen[j * SEEN + i]; }
  $('mapP').textContent = S.goTo ? `Following ${S.found.includes(S.goTo) ? PLACES.find(p => p.id === S.goTo).name.toLowerCase() : 'a rumour'}. Tap it again to stop.` : S.found.length + S.rum.length ? 'Tap a landmark or a rumour to follow it.' : 'The map draws itself as you walk. Bottles on the beach hold rumours.';
  $('mapN').textContent = `Explored ${Math.round(got / land * 100)}%. Landmarks ${S.found.length} of 8. Story ${S.notes.length} of ${NOTE_IDS.length}. Treasures ${S.relics.length} of 8.`;
  $('mapJ').innerHTML = S.notes.length ? '<h3>Journal</h3>' + S.notes.map(id => `<button data-n="${id}">${icon(id[0] === 'b' && id[1] >= 0 ? 'bottle' : id[0] === 'r' && id[1] >= 0 ? 'mast' : PLACES.find(p => p.id === id).icon)}<span>${NOTES[id][0]}</span></button>`).join('') : '';
}
$('mapC').addEventListener('click', e => { const b = $('mapC').getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, h = mapHits.map(q => ({ ...q, d: Math.hypot(q.x - x, q.y - y) })).sort((a, b) => a.d - b.d)[0]; if (!h || h.d > 34) return; S.goTo = S.goTo === h.id ? null : h.id; sfx.take(); drawMap(); });
$('mapJ').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) readNote(b.dataset.n); });
$('mapX').addEventListener('click', () => close()); $('noX').addEventListener('click', closeNote);
const openMap = () => { if (mode === 'play') { stopPlacing(); play('bag', null, .8, 1.3); show('map'); } };
$('bMap').addEventListener('click', openMap);
let powWas = '';
function drawPowers() {                          // the round buttons for things you can use at any time
  const l = []; if (S.call > 0 && S.call < 6) l.push(['radio', 'mast', 'Answer', 'H', 1]); if (relicHas(5)) l.push(['watch', 'watch', 'Slow time', 'G', !(S.watchAt > S.day * 600 + S.t * 600)]); if (relicHas(2)) l.push(['ship', 'bell', 'Ship’s bell', 'V', S.rang !== S.day]); l.push(['legend', 'star', 'Skills, weapons, companion and trophies', 'K', perksDue().length || partsDue() ? 2 : 1]); const s = JSON.stringify([l, touching]); if (s === powWas) return; powWas = s;
  $('powers').innerHTML = l.map(([id, ic, n, key, on]) => `<button data-p="${id}" class="${on ? 'ok' : ''}${id === 'radio' || on === 2 ? ' ring' : ''}" aria-label="${n}" aria-disabled="${!on}">${icon(ic)}${touching ? '' : `<small>${key}</small>`}</button>`).join('');
}
$('powers').addEventListener('pointerdown', e => { const b = e.target.closest('[data-p]'); if (b) { e.preventDefault(); e.stopPropagation(); usePower(b.dataset.p); } });
function trail3() {                              // the third line of the goal: something out there to go and see
  if (P.x > 500) return ''; const cl = campLine(); if (cl) return cl; const say2 = (q, n) => { const t = Math.atan2(-(q.x - P.x), -(q.z - P.z)) - view.yaw, a = Math.atan2(Math.sin(t), Math.cos(t)); return `${n}: ${Math.round(Math.hypot(q.x - P.x, q.z - P.z))} m, ${Math.abs(a) < .5 ? 'ahead' : Math.abs(a) > 2.4 ? 'behind you' : a > 0 ? 'to your left' : 'to your right'}`; };
  if (S.goTo) return say2(placeAt(S.goTo), S.found.includes(S.goTo) ? PLACES.find(p => p.id === S.goTo).name : 'Rumour'); const b = bottles.map(b => ({ b, d: Math.hypot(b.x - P.x, b.z - P.z) })).sort((a, b) => a.d - b.d)[0]; if (b && b.d < 60) return say2(b.b, 'Something glints on the beach'); if (S.rum.length) return S.rum.length === 1 ? 'A rumour is marked on your map' : `${S.rum.length} rumours are marked on your map`; return '';
}
const nearSecret = () => { const l = [...bottles, ...PLACES.filter(p => !S.found.includes(p.id)).map(p => placeAt(p.id))]; return l.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; };
const relicLines = () => S.relics.map(i => `<li><b>${RELICS[i]}</b> ${POWERS[i]}</li>`).join('');

/* ---------- become a legend: skills, boss weapons, companions, trophies and ideas ---------- */
const SKILLS = {
  fight: { name: 'Fighting', icon: 'gsword', lv: [0, 12, 35, 80, 160], unit: 'by putting down monsters', pas: n => `Your blows are ${n * 4}% harder`, 3: [['Quick hands', 'Light blows come a quarter faster'], ['Heavy hands', 'Heavy blows hit a third harder']], 5: [['Second wind', 'Every monster you put down heals you a little'], ['Finisher', 'Anything nearly dead falls to your next blow']] },
  chop: { name: 'Gathering', icon: 'axe', lv: [0, 8, 24, 55, 100], unit: 'by felling trees and breaking rocks', pas: n => `You chop and mine ${n * 10}% faster`, 3: [['Clean cut', 'One more wood from every tree'], ['Rock breaker', 'One more from every rock and vein']], 5: [['Strong arm', 'Trees and rocks take half the blows'], ['Timber!', 'Trees you fell crush any monster they land on']] },
  swim: { name: 'Swimming', icon: 'drop', lv: [0, 80, 220, 480, 900], unit: 'by swimming', pas: n => `You swim ${n * 5}% faster and tire more slowly`, 3: [['Deep lungs', 'Your air lasts twice as long'], ['Fast stroke', 'You swim a third faster']], 5: [['Tough hide', 'Sea monsters do half the damage'], ['Quiet water', 'Sea monsters find you half as often']] },
  cook: { name: 'Cooking', icon: 'cooked', lv: [0, 4, 11, 24, 42], unit: 'by cooking meat, fish and stew', pas: n => `Hot food heals ${n * 2} more`, 3: [['Big portions', 'Cooked food and stew fill you half as much again'], ['Nothing wasted', 'One time in three you cook a second meal for free']], 5: [['Warrior’s meal', 'After hot food you hit a quarter harder for a while'], ['Healing broth', 'Hot food heals 20 more']] },
  build: { name: 'Building', icon: 'hammer', lv: [0, 10, 28, 60, 110], unit: 'by building and repairing', pas: n => `Repairs mend ${n * 15}% more`, 3: [['Thrifty', 'Everything you build costs a quarter less'], ['Solid work', 'Everything you build is half as strong again']], 5: [['Sharp edges', 'Monsters are hurt when they hit what you built'], ['Good as new', 'Your camp mends itself every dawn']] },
  dig: { name: 'Digging', icon: 'shovel', lv: DIG_LV, unit: 'by digging up mounds', pas: () => 'You notice mounds from further away and dig faster', 3: [['Keen eye', 'You notice mounds from much further away'], ['Strong back', 'Every hole takes one stroke less']], 5: [['Old gold', 'There is gold in every mound'], ['Deep digger', 'Every mound holds twice as much']] }
};
const SKN = Object.keys(SKILLS), points = k => k === 'dig' ? S.dig : S.sk?.[k] || 0, level = k => SKILLS[k].lv.filter(n => points(k) >= n).length, perk = (k, l, i) => S?.pk?.[k + l] === i;
const perksDue = () => SKN.flatMap(k => [3, 5].filter(l => level(k) >= l && S.pk[k + l] === undefined).map(l => [k, l]));
const PARTS = {
  fire: { name: 'Ember of his heart', icon: 'flame', col: '#ff9a3c', text: 'Every blow sets monsters alight. Heavy blows spread the fire' },
  bolt: { name: 'Storm from his crown', icon: 'bolt', col: '#bfe3ff', text: 'Heavy blows and every third hit throw lightning to three more monsters' },
  chain: { name: 'His broken chain', icon: 'link', col: '#d9c39a', text: 'A heavy blow, or an arrow, hooks a monster and drags it to you' }
};
const partsDue = () => Math.max(0, Math.min(3, (S.kings || 0) + (S.pc || 0)) - S.parts.length), partOf = k => S.fit[k], partPow = () => 1 + .2 * Math.max(0, (S.kings || 0) - 3), armName = k => S.wname[k] || NAMES[k];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const TROPHY = {
  zombie: { need: 25, name: 'Drowned skulls', of: 'zombies', wear: 'Bone charms on your belt' }, crawler: { need: 12, name: 'Crawler claws', of: 'crawlers', wear: 'Claw bracers' }, brute: { need: 4, name: 'Brute shell', of: 'brutes', wear: 'Shell shoulder guards' },
  shark: { need: 1, name: 'Shark jaw', of: 'sharks', wear: 'Shark tooth necklace' }, serpent: { need: 1, name: 'Serpent fin', of: 'sea serpents', wear: 'Serpent scale collar' }, king: { need: 1, name: 'Crown of the Drowned King', of: 'Drowned Kings', wear: 'His crown' },
  queen: { need: 1, name: 'Crown of the Rime Queen', of: 'Rime Queens', wear: 'A crown of ice' }, titan: { need: 1, name: 'Heart of the Colossus', of: 'Colossi', wear: 'A burning core on your chest' }, storm: { need: 1, name: 'Fin of the Storm Serpent', of: 'Storm Serpents', wear: 'A storm cape' }
};
const won3 = k => (S.tro?.[k] || 0) >= TROPHY[k].need, wears = k => won3(k) && !S.off.includes(k);
function legacy(d) {                             // older saves keep every recipe they had, and are credited for what they did
  if (d.sk) return; S.all = 1; S.sk.fight = S.kills || 0; S.tro = { zombie: Math.round((S.kills || 0) * .7), crawler: Math.round((S.kills || 0) * .2), brute: Math.round((S.kills || 0) * .06), king: S.kings || 0 };
}
function gain(k, n) { const was = level(k); if (k === 'dig') S.dig += n; else S.sk[k] = (S.sk[k] || 0) + n; const l = level(k); if (l > was) levelUp(k, l); }
function levelUp(k, l) { const K = SKILLS[k]; play('treasure', null, .8, 1.12); pop(`${K.name} level ${l}`); say(l === 3 || l === 5 ? `${K.name} level ${l}. Choose a perk with the star button.` : `${K.name} level ${l}. ${K.pas(l - 1)}.`); }
const edge = h => (1 + .04 * (level('fight') - 1)) * (h && perk('fight', 3, 1) ? 1.33 : 1) * (P.fed > 0 ? 1.25 : 1);
function dropKill(m) {                           // counted for skills, weapons and trophies
  gain('fight', { crawler: 2, brute: 4, shark: 4, serpent: 6 }[m.type] || 1); const w = held.now; if (!palBite && WEAPON[w] && far(m, P) < 20) S.wk[w] = (S.wk[w] || 0) + 1; if (perk('fight', 5, 0)) S.hp = Math.min(100, S.hp + 4); trophy(m.type);
}
function trophy(k) { if (!TROPHY[k]) return; const had = won3(k); S.tro[k] = (S.tro[k] || 0) + 1; if (!had && won3(k)) { pop('Trophy won'); say(`${TROPHY[k].name}. You wear it now, and it hangs on your house.`); play('treasure', null, 1); dress(); hangAll(); } }
const spoils = T => { const o = { ...T.give }; if (T.tool) gain('chop', 1); if (T.tool && !T.pick && o.wood && perk('chop', 3, 0)) o.wood++; if (!o.wood && T.tool && perk('chop', 3, 1)) { const k = Object.keys(o)[0]; o[k]++; } return o; };
function timber(f) { if (!perk('chop', 5, 1)) return; const dx = -f.ax.z, dz = f.ax.x; for (const m of [...monsters]) { const x = m.x - f.o.x, z = m.z - f.o.z, a = x * dx + z * dz; if (!m.sea && !m.king && !m.dead && a > 0 && a < 7.5 && Math.abs(x * dz - z * dx) < 1.7) { hurtMonster(m, 160, dx, dz, 6); pop('Timber!'); } } }
function meal(k) { if (k !== 'cooked' && k !== 'stew') return; if (perk('cook', 3, 0)) S.food = Math.min(100, S.food + FOOD[k].food * .5); S.hp = Math.min(100, S.hp + (level('cook') - 1) * 2 + (perk('cook', 5, 1) ? 20 : 0)); if (perk('cook', 5, 0)) { P.fed = 150; pop('Warrior’s meal'); } }
function cooked(n) { gain('cook', n); if (perk('cook', 3, 1) && Math.random() < .34) { give({ cooked: 1 }); say('Nothing wasted. A second meal.'); } }
const mendK = () => 1 + .15 * (level('build') - 1), solid2 = () => perk('build', 3, 1) ? 1.5 : 1;
function thrift() { for (const r of RECIPES) if (r.build) { const base = r.cost, less = Object.fromEntries(Object.entries(base).map(([k, n]) => [k, Math.max(1, Math.ceil(n * .75))])); Object.defineProperty(r, 'cost', { get: () => perk('build', 3, 0) ? less : base }); } } thrift();
function asNew() { if (!perk('build', 5, 1)) return; let n = 0; for (const b of built) if (b.k !== 'car' && b.max < 1e8) { if (b.hp > 0 && b.hp < b.max) { b.hp = b.max; n++; } if (b.k === 'shelter' && b.frame < frameOf(b)) { b.frame = frameOf(b); lean(b); n++; } } if (n) say('Your camp has been put right overnight'); }
function choose(k, l, i) {
  if (level(k) < l || S.pk[k + l] !== undefined) return; S.pk[k + l] = i; play('treasure', null, .8, 1.2); if (k === 'build' && l === 3 && i === 1) for (const b of built) if (b.max < 1e8) { b.max *= 1.5; b.hp *= 1.5; } drawLegendary(); save();
}

/* boss weapons */
let yanks = [], zaps = [], palBite = 0; const zapGeo = new THREE.BoxGeometry(.032, .032, 1), zapMat = new THREE.MeshBasicMaterial({ color: '#a9d6ff', transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), LINKS = 16;
const linkM = new THREE.InstancedMesh(new THREE.TorusGeometry(.085, .024, 6, 12), new THREE.MeshStandardMaterial({ color: '#b5ab96', emissive: '#4a3d28', metalness: .5, roughness: .45 }), LINKS); linkM.count = 0; linkM.frustumCulled = false; scene.add(linkM);
function zap(a, b) { const g = new THREE.Group(); let p = a; for (let i = 1; i <= 7; i++) { const q = i === 7 ? b : a.clone().lerp(b, i / 7).add(V(rand(-.28, .28), rand(-.28, .28), rand(-.28, .28))), m = new THREE.Mesh(zapGeo, zapMat); m.position.copy(p).lerp(q, .5); m.scale.z = p.distanceTo(q); m.lookAt(q); g.add(m); p = q; } scene.add(g); zaps.push({ g, t: .2 }); }
const chestOf = m => V(m.x, m.y + (m.type === 'crawler' ? .5 : m.type === 'brute' ? 1.6 : 1.1), m.z), landFoe = m => !m.boar && !m.sea && !m.king && !m.dead;
function partHit(m, dmg, h, fin) {               // what a boss part adds to one body struck
  const k = partOf(held.now); if (!k || !landFoe(m) && !m.dead) return; const pw = partPow();
  if (k === 'fire' && !m.boar && !m.sea) { for (const o of h ? [m, ...monsters.filter(o => o !== m && far(o, m) < 3)] : [m]) if (landFoe(o) && !burning.some(f => f.m === o && f.t > 2)) burning.push({ m: o, t: 3.2 * pw, n: .4 }); puff(m.x, m.y + 1, m.z, ['#ffb52e', '#ff6a1f'], h ? 16 : 7, { lit: 1, up: 3, s: .1 }); if (h) play('ignite', m, .8); }
  if (k === 'bolt' && (h || fin)) { let from = chestOf(m); play('tick', m, 1.5, 2.4); play('metal', m, .8, 1.9); for (const o of monsters.filter(o => o !== m && landFoe(o) && far(o, m) < 7).sort((a, b) => far(a, m) - far(b, m)).slice(0, 3)) { const to = chestOf(o); zap(from, to); from = to; hurtMonster(o, dmg * .5 * pw, 0, 0, 0); if (!o.dead) o.stun = Math.max(o.stun, .8); puff(o.x, o.y + 1, o.z, '#d9efff', 6, { lit: 1, sp: 4, s: .05 }); } zap(chestOf(m).add(V(0, 4, 0)), chestOf(m)); }
}
function hook(fx, fz) {                          // the chain flies out and drags something back
  if (partOf(held.now) !== 'chain') return; const l = monsters.filter(m => landFoe(m) && m.rise > .5 && far(m, P) > 2.4 && far(m, P) < 11 && ((m.x - P.x) * fx + (m.z - P.z) * fz) / far(m, P) > .72 && !mobWalled(m)).sort((a, b) => far(a, P) - far(b, P)).slice(0, partPow() > 1 ? 2 : 1);
  play('metal', null, 1.2, .8); for (const m of l) { yanks.push({ m, t: 1.1 }); m.stun = 1.4; m.aim = false; m.bite = 0; cry(m, 'hurt', 1); } if (l.length && !calm) shake = Math.max(shake, .15);
}
const partFar = () => partOf(weapon()) === 'chain' ? 11 : 5;
function stepParts(dt) {
  for (const y of yanks) { const m = y.m, d = far(m, P); y.t -= dt; if (m.dead || y.t < 0 || d < 1.7) { if (!m.dead && d < 2.4) { hurtMonster(m, WEAPON[weapon()]?.dmg * .7 || 20, 0, 0, 0); m.stun = 1; } y.t = -1; continue; } const v = Math.min(d - 1.5, dt * (m.type === 'brute' ? 9 : 20)); m.x += (P.x - m.x) / d * v; m.z += (P.z - m.z) / d * v; m.y = heightAt(m.x, m.z); m.stun = Math.max(m.stun, .3); } yanks = yanks.filter(y => y.t > 0);
  for (const z of zaps) { z.t -= dt; z.g.visible = Math.random() > .25; if (z.t < 0) scene.remove(z.g); } zaps = zaps.filter(z => z.t > 0);
}
function drawLinks() { const y = yanks[0]; linkM.count = y ? LINKS : 0; if (!y) return; const a = V(P.x - Math.sin(P.face) * .5, P.y + 1.2, P.z - Math.cos(P.face) * .5), b = chestOf(y.m), o = new THREE.Object3D(); for (let i = 0; i < LINKS; i++) { o.position.copy(a).lerp(b, (i + .5) / LINKS); o.lookAt(b); o.rotateZ(i % 2 * 1.57); o.rotateY(1.57); o.scale.set(Math.max(1, a.distanceTo(b) / LINKS / .15), 1, 1); o.updateMatrix(); linkM.setMatrixAt(i, o.matrix); } linkM.instanceMatrix.needsUpdate = true; }
const wrapG = (() => { let g; return () => g ||= mk(Array.from({ length: 9 }, (_, i) => [new THREE.TorusGeometry(.036, .009, 5, 10), i % 2 ? '#8c8474' : '#6f685a', [Math.sin(i * 1.3) * .02, -.05 + i * .055, Math.cos(i * 1.3) * .02], [i % 2 ? .5 : 1.4, i * .8, 0], undefined, true, METAL])); })();
const TIP = { gsword: .55, cspear: 1, spear: 1, sharp: .5, axe: .5, pick: .5, shovel: .6, bow: .3 };
function fitParts() { for (const k in WEAPON) { const h = held?.[k]; if (!h) continue; if (h.part) h.remove(h.part); h.part = null; const p = partOf(k); if (!p) continue; const g = h.part = new THREE.Group(); if (p === 'fire') for (const [y, s] of [[.35, .2], [.65, .26], [.95, .2]]) { const f = flame(s); f.position.y = TIP[k] * y; g.add(f); } if (p === 'chain') g.add(mesh(wrapG())); h.add(g); } }
function sparkle(dt) { const k = held.now; if (partOf(k) !== 'bolt' || !held[k]?.visible || Math.random() > dt * 9) return; const a = V(0, TIP[k] * .2, 0), b = V(0, TIP[k], 0); held[k].updateWorldMatrix(true, false); held[k].localToWorld(a); held[k].localToWorld(b); const m = new THREE.Mesh(zapGeo, zapMat), g = new THREE.Group(); a.add(V(rand(-.06, .06), rand(-.06, .06), rand(-.06, .06))); m.position.copy(a).lerp(b, .5); m.scale.set(.35, .35, a.distanceTo(b)); m.lookAt(b); g.add(m); scene.add(g); zaps.push({ g, t: .07 }); }

/* trophies: worn on the body and hung on the house */
const tooth = (p, r, l = .05, c = '#e9e1cc') => [G.cone(.012, l, 6), c, p, r, undefined, true, STONE], skullG = (x, y, z, s) => [blob([x, y, z], [.085 * s, .1 * s, .09 * s], '#cfc3a4', STONE, 14, 10), blob([x, y - .075 * s, z + .03 * s], [.055 * s, .045 * s, .055 * s], '#c2b592', STONE, 10, 8), ...both(q => [blob([x + q * .034 * s, y - .008 * s, z + .076 * s], [.024 * s, .027 * s, .02 * s], '#17100c', STONE, 8, 6)]), blob([x, y - .042 * s, z + .087 * s], [.01 * s, .016 * s, .01 * s], '#17100c', STONE, 6, 5)];
const crownG = (r, k) => [[G.cyl(r, r * .96, .035 * k, 22), '#7a6a35', [0, 0, 0], undefined, undefined, true, METAL], ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU + .35, h = (i % 2 ? .075 : .12) * k; return bone([Math.sin(a) * r * .98, .01, Math.cos(a) * r * .98], [Math.sin(a) * r * 1.12, h, Math.cos(a) * r * 1.12], .013 * k, .003 * k, i % 2 ? '#a08a45' : '#c05a44', METAL, 6); }), ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * TAU + .7; return blob([Math.sin(a) * r * 1.02, 0, Math.cos(a) * r * 1.02], [.016 * k, .016 * k, .012 * k], '#ff7a3c', METAL, 8, 6); })];
const scaleRing = (n, r0, y0, dr, dy, s, w = 1) => Array.from({ length: 2 }, (_, j) => Array.from({ length: n }, (_, i) => { const a = (i + j * .5) / n * TAU, r = r0 + j * dr; return blob([Math.sin(a) * r * 1.35 * w, y0 - j * dy, Math.cos(a) * r], [s, s * .95, s * .4], ['#2f6a62', '#3f8a72', '#245248'][(i + j) % 3], SHELL, 8, 6); })).flat();
const wearG = {
  zombie: w => ['torso', mk([-1, 0, 1].flatMap(i => [bone([-.08 * w + i * .055, .09, -.14], [-.08 * w + i * .055, .035, -.155], .004, .003, '#4a3222', CLOTH, 5), ...skullG(-.08 * w + i * .055, .01, -.16, .3).map(q => q)]))],
  crawler: () => ['fore', mk([[G.cyl(.046, .038, .11, 12), '#4a3222', [0, -.17, 0], undefined, undefined, true, CLOTH], ...[0, 1, 2].map(i => bone([.036 * Math.sin(i * .8 - .8), -.15, .036 * Math.cos(i * .8 - .8)], [.075 * Math.sin(i * .8 - .8), -.075, .075 * Math.cos(i * .8 - .8)], .012, .002, '#2b2422', SHELL, 6))])],
  brute: w => ['torso', mk(both(s => [blob([s * .2 * w, .5, .005], [.1, .075, .105], '#6d6456', SHELL, 14, 10), blob([s * .225 * w, .455, .005], [.09, .05, .1], '#857a68', SHELL, 14, 8), ...barnacles([[s * .2 * w, .565, .02, .02], [s * .235 * w, .55, -.03, .015, 0, -s * .5], [s * .17 * w, .56, -.04, .013]])]))],
  shark: w => ['torso', mk([...chain(Array.from({ length: 9 }, (_, i) => { const t = i / 8 * 2 - 1; return [t * .12 * w, .5 - (1 - t * t) * .17, -.08 - (1 - t * t) * .055]; }), .005, .005, '#3a2a20', CLOTH, 5), ...[-3, -2, -1, 0, 1, 2, 3].map(i => { const t = i / 4; return tooth([t * .12 * w, .47 - (1 - t * t) * .17, -.09 - (1 - t * t) * .06], [3.14, 0, 0], i ? .055 : .085); })])],
  serpent: w => ['torso', mk(scaleRing(13, .092, .54, .024, .03, .034, w * .92))],
  king: () => ['head', (() => { const g = mk(crownG(.128, .85)); g.translate(0, .3, .01); return g; })()],
  queen: () => ['head', mk([[G.cyl(.13, .125, .03, 22), '#9cc9de', [0, .235, .01], undefined, undefined, true, METAL], ...Array.from({ length: 11 }, (_, i) => { const a = (i - 5) / 5 * 1.9, l = .2 - Math.abs(i - 5) * .02; return shard(Math.sin(a) * .135, .24 + l / 2, -Math.cos(a) * .125, l, .02, -Math.cos(a) * .3, -Math.sin(a) * .3, i % 2 ? '#e6f7fd' : '#8fcbe2'); })])],
  titan: w => ['torso', mk([[lumpy(G.ico(.055, 1), .25, 3), '#241a18', [0, .38, -.15], undefined, [1.2, 1.2, .7], 2, STONE], [G.ball(.034, 12, 9), '#ff8a2e', [0, .38, -.178], undefined, [1, 1.1, .6], true, METAL], ...both(s => chain([[s * .04, .4, -.15], [s * .11 * w, .5, -.1], [s * .1 * w, .54, .02]], .008, .008, '#4a4038', METAL, 5))])],
  storm: w => ['torso', mk([sheet(14, 10, (u, v) => { const t = u * 2 - 1; return [t * (.15 + v * .11) * w, .5 - v * .62, .1 + v * .2 + Math.abs(Math.sin(u * 15.7)) * .025 * v + (1 - t * t) * .06]; }, (u, v) => mixC('#12384a', Math.sin(u * 15.7) ** 2 > .8 ? '#8fd8f0' : '#2f7a92', .3 + v * .7), CLOTH), ...Array.from({ length: 6 }, (_, i) => { const t = i / 5 * 2 - 1; return bone([t * .15 * w, .5, .12], [t * .26 * w, -.12, .32], .008, .003, '#a9dcea', STONE, 5); })])]
};
const wallG = {
  zombie: () => mk([[G.box(.62, .3, .05), '#6b4a30', [0, 0, 0]], ...[-1, 0, 1].flatMap(i => skullG(i * .19, .01, .07, .85))]),
  crawler: () => mk([[G.cyl(.2, .2, .045, 18), '#5d4129', [0, 0, 0], [1.57, 0, 0]], ...both(s => chain([[s * .05, -.12, .05], [s * .17, .03, .1], [s * .12, .2, .12], [s * .03, .26, .13]], .034, .006, '#2b2422', SHELL, 8))]),
  brute: () => mk([blob([0, 0, 0], [.27, .33, .07], '#6d6456', SHELL, 18, 12), blob([0, .02, .045], [.18, .23, .06], '#857a68', SHELL, 16, 10), ...barnacles([[.1, .14, .1, .04, 1.4], [-.12, .05, .1, .03, 1.5], [.05, -.15, .1, .035, 1.6], [-.06, .2, .08, .025, 1.3]])]),
  shark: () => mk([...chain(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 3.6 - .23; return [Math.cos(a) * .3, Math.sin(a) * .24, .04]; }), .032, .032, '#d6caa9', STONE, 8), ...Array.from({ length: 15 }, (_, i) => { const a = i / 14 * 3.3 - .08; return [G.cone(.021, .085, 5), '#f1ead8', [Math.cos(a) * .245, Math.sin(a) * .19, .065], [0, 0, a + 1.57], undefined, true, STONE]; })]),
  serpent: () => mk([[G.box(.7, .1, .05), '#5d4129', [0, -.2, 0]], ...Array.from({ length: 7 }, (_, i) => { const t = (i - 3) / 3; return bone([t * .13, -.18, .04], [t * .36, .28 - Math.abs(t) * .16, .05], .013, .004, '#7fb59a', STONE, 6); }), sheet(12, 4, (u, v) => { const t = u * 2 - 1, k = v; return [lerp(t * .13, t * .34, k), lerp(-.18, .24 - Math.abs(t) * .16 - Math.abs(Math.sin(u * 9.42)) * -.02, k), .045]; }, (u, v) => mixC('#1f5a50', '#4fae86', v), HIDE)]),
  king: () => { const g = mk(crownG(.24, 1.7)); return mk([[G.box(.72, .06, .34), '#6b4a30', [0, -.06, .14]], ...crownG(.17, 1.5).map(q => q)].map(q => q)); },
  queen: () => mk([[G.cyl(.2, .2, .045, 18), '#5d4129', [0, 0, 0], [1.57, 0, 0]], ...Array.from({ length: 9 }, (_, i) => { const a = (i - 4) / 4 * 1.5; return shard(Math.sin(a) * .2, Math.cos(a) * .2, .06, .42 - Math.abs(i - 4) * .04, .045, 0, -a, i % 2 ? '#e6f7fd' : '#8fcbe2'); })]),
  titan: () => mk([[lumpy(G.ico(.22, 1), .3, 5), '#241a18', [0, 0, .02], undefined, [1.1, 1.1, .5], 2, STONE], [G.ball(.12, 14, 11), '#ff8a2e', [0, 0, .1], undefined, [1, 1.1, .5], true, METAL], ...[0, 1, 2, 3, 4].map(i => [G.box(.02, .16, .03), '#ffb04a', [Math.sin(i * 1.26) * .17, Math.cos(i * 1.26) * .17, .1], [0, 0, -i * 1.26], undefined, undefined, METAL])]),
  storm: () => mk([[G.box(.66, .08, .05), '#5d4129', [0, -.22, 0]], sheet(14, 6, (u, v) => { const t = u * 2 - 1; return [lerp(t * .12, t * .4, v), lerp(-.2, .4 - t * t * .24 - Math.abs(Math.sin(u * 12.6)) * .05, v), .05]; }, (u, v) => mixC('#12384a', '#5fc0dc', v), HIDE), ...Array.from({ length: 7 }, (_, i) => { const t = (i - 3) / 3; return bone([t * .12, -.2, .055], [t * .4, .4 - t * t * .24, .06], .014, .004, '#d3f0f6', STONE, 6); })])
};
const spotsW = { zombie: [-1.62, 2.02], shark: [1.62, 2.02], crawler: [-1.05, 1.98], brute: [1, 2.08], serpent: [-1.62, .72], king: [0, 2.32], queen: [1.62, .78], titan: [-1.05, 1.1], storm: [1.05, 1.1] }; let wearGeo = {}, wallGeo = {};
function dressTrophies() { const w = [.88, 1, 1.18][look.build]; for (const k in TROPHY) if (wears(k)) { const [at, g] = wearGeo[k + w] ||= wearG[k](w); for (const p of at === 'fore' ? [hero.foreL, hero.foreR] : [hero[at]]) p.add(mesh(g)); } fitParts(); }
function hangOn(b) { if (b.hung) b.hung.parent?.remove(b.hung); const g = b.hung = new THREE.Group(); for (const k in TROPHY) if (won3(k)) { const m = mesh(wallGeo[k] ||= wallG[k]()); m.position.set(spotsW[k][0], spotsW[k][1], SHACK.D + .17); if (k === 'brute') m.scale.setScalar(.7); g.add(m); } (b.walls?.[0] || b.m).add(g); }
const hangAll = () => { for (const b of shacks()) if (!b.theirs) hangOn(b); };

/* companions: a dog that washed ashore, and a macaw from the crashed plane */
BEAST.dog = () => { const q = quad({ l: .215, h: .5, hr: .5, lx: .078, chest: [.1, .135], belly: [.088, .095], rump: [.09, .115], nb: [0, .53, -.27], nk: [0, .69, -.37], mz: [0, .645, -.545], neck: [.08, .062], head: [.07, .066, .078], snout: [.05, .031], leg: [.038, .025, .022], ear: [.052, .765, -.335, .132, .69, -.36, .03, .02], eye: [.051, .715, -.425, .0135], tail: [.02, .72, .45], tr: [.024, .012], foot: .034, cell: .0165, melt: .05, rough: .003, c: { a: '#a8713c', b: '#e9ddc6', f: '#a0683a', m: '#e4d6bd', l: '#e0d2b8', e: '#5e3a20', t: '#a8713c' },
  paint: (x, y, z, c) => { const w = new THREE.Color('#ece1cb'); if (z < -.38 && Math.abs(x) < .017 + (z + .56) * .06) c.lerp(w, .9); if (z < -.2 && z > -.4 && y < .56) c.lerp(w, smooth(.58, .5, y)); if (z > .39 && y > .66) c.lerp(w, .9); if (y > .47 && z > -.12 && z < .14) c.lerp(new THREE.Color('#5a3a22'), smooth(.47, .56, y) * .75); } });
  (q.rigid.head ||= []).push(blob([0, .662, -.575], [.018, .014, .012], '#17100d', METAL, 8, 6)); q.rigid.neck = [[new THREE.TorusGeometry(.082, .012, 7, 20), '#b5452c', [0, .6, -.32], [1.05, 0, 0], [1, 1.1, 1], true, CLOTH], blob([0, .535, -.372], [.014, .014, .008], '#d8b04a', METAL, 8, 6)]; return q; };
const DOGK = { walk: 1.5, run: 6.4, stride: .5, graze: -1.15 }, PALS = { dog: { name: 'Salty', of: 'dog', eats: ['meat', 'fish', 'cooked'], ask: 'meat or fish' }, macaw: { name: 'Captain', of: 'macaw', eats: ['fruit'], ask: 'fruit' } };
let pals = {}, scanT = 0, squawk = 0, peril = null;
const palName = k => S.pals[k]?.name || PALS[k].name, tamed = k => S.pals[k]?.fed >= 3;
function beachSpot() { for (let i = 0; i < 400; i++) { const a = spawn.a + (i % 2 ? 1 : -1) * (.16 + i * .0016), l = Math.hypot(spawn.x, spawn.z); for (let d = l + 12; d > l - 30; d -= 1) { const x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z); if (h > .7 && h < 1.6) { let ok = Math.hypot(x - boat.x, z - boat.z) > 5; near(x, z, 3, c => { if (Math.hypot(c.x - x, c.z - z) < (c.rad || .4) + .9) ok = false; }); if (ok) return { x, z }; break; } } } return { x: spawn.x + 3, z: spawn.z }; }
function addPal(k) {
  const q = S.pals[k], r = k === 'dog' ? beastRig('dog') : rigFrom(birdGeo.macaw ||= BIRDS.macaw()); if (k !== 'dog') { r.g.rotation.order = 'YXZ'; r.wL.rotation.order = r.wR.rotation.order = 'ZYX'; } scene.add(r.g);
  pals[k] = { k, kind: k, rig: r, x: q.x, z: q.z, y: heightAt(q.x, q.z), face: rand(6.28), v: 0, step: 0, t: rand(9), low: 0, size: 1, mood: 'look', scare: 0, cool: 0, eat: 0, down: 0, sit: 0, sniff: 20, gift: 90, fly: 0, beat: 0, warn: 0, stuck: 0 }; return pals[k];
}
function clearPals() { for (const k in pals) { scene.remove(pals[k].rig.g); pals[k].rig.skel?.dispose(); } pals = {}; for (const z of zaps) scene.remove(z.g); zaps = []; yanks = []; linkM.count = 0; peril = null; P.fed = 0; }
function meetPals() {                            // the dog turns up on the second day, the macaw on the third
  if (!S.pals.dog && S.day > 1 && !isNight()) { S.pals.dog = { fed: 0, ...beachSpot() }; addPal('dog'); say('Something is barking on the beach near where you washed ashore.'); play('bark', pals.dog, 2); }
  if (!S.pals.macaw && S.day > 2 && !isNight()) { const q = place3(1), [x, z] = local(q, 6.5, 4); S.pals.macaw = { fed: 0, x, z }; addPal('macaw'); if (S.found.includes('plane')) say('A macaw has come back to the crashed plane.'); }
  for (const k in S.pals) if (!pals[k]) addPal(k);
}
const palFood = k => PALS[k].eats.find(has);
function palTargets(test) {
  for (const k in pals) { const b = pals[k], q = S.pals[k]; if (b.y > P.y + 1.4 || k === 'macaw' && S.pal === k) continue; if (b.eat > 0) continue;
    if (!tamed(k)) test(b, b.x, b.z, .3, 2, () => ({ kind: 'pal', label: palFood(k) ? `Offer ${NAMES[palFood(k)].toLowerCase()} (${q.fed} of 3)` : `Hungry ${PALS[k].of}. Bring ${PALS[k].ask}`, bar: q.fed / 3 }), -.3);
    else if (S.pal !== k) test(b, b.x, b.z, .3, 2, () => ({ kind: 'pal', label: `Take ${palName(k)} with you` }), -.2); else if (b.sit > .5 && !monsters.some(m => !m.sea)) test(b, b.x, b.z, .2, 1.3, () => ({ kind: 'pal', label: `Pat ${palName(k)}` }), 1.4); }
}
function usePal(b) {
  const k = b.k, q = S.pals[k], love = n => { for (let i = 0; i < n; i++) puff(b.x + rand(-.2, .2), b.y + .7, b.z + rand(-.2, .2), ['#ff7d8f', '#ffb0a8'], 1, { up: 1.6, sp: .5, g: -.5, s: .07, life: 1 }); }, voice2 = () => play(k === 'dog' ? 'bark' : 'parrot', b, 1);
  if (tamed(k)) { if (S.pal === k) { love(5); b.happy = 2.5; play(k === 'dog' ? 'whine' : 'parrot', b, .8); return; } if (S.pal && pals[S.pal]) { const o = pals[S.pal]; Object.assign(S.pals[S.pal], { x: P.x + 1, z: P.z + 1 }); o.x = P.x + 1; o.z = P.z + 1; } S.pal = k; voice2(); love(4); say(`${palName(k)} is coming with you`); return save(); }
  const f = palFood(k); if (!f) return say(`It looks hungry. It would like ${PALS[k].ask}.`); pull(S.pack, f, 1); hudDirty = true; q.fed++; b.eat = 3; sfx.eat(); love(q.fed * 2);
  if (q.fed < 3) return say(['', 'It takes the food and backs away', 'It is starting to trust you'][q.fed]); S.pal && Object.assign(S.pals[S.pal], { x: pals[S.pal].x, z: pals[S.pal].z }); S.pal = k; b.happy = 4; voice2(); play('treasure', null, .8, 1.1); pop(`${palName(k)} joins you`); say(k === 'dog' ? 'A loyal dog. It bites monsters, warns you and sniffs out buried things.' : 'It rides on your shoulder, shouts when monsters come and shows them on the compass.'); say('Change the name with the star button.'); save();
}
function warnOf(b) {                             // the closest monster you can't see
  let best = null, bd = 27; for (const m of monsters) if (!m.sea && !m.dead && m.rise > .2) { const d = far(m, P); if (d < bd) { bd = d; best = m; } } if (!best) return null; const t = Math.atan2(-(best.x - P.x), -(best.z - P.z)) - view.yaw, a = Math.atan2(Math.sin(t), Math.cos(t)); return { m: best, d: bd, a };
}
const d0 = h => 1.6 + Math.abs(h);
function stepDog(b, dt) {
  const q = S.pals.dog, on = S.pal === 'dog', R = b.rig; b.t += dt; b.cool -= dt; b.eat -= dt; b.happy = Math.max(0, (b.happy || 0) - dt); let tx = q.x, tz = q.z, gap = .4, want = 0;
  if (b.down > 0) { b.down -= dt; if (b.down <= 0) { say(`${palName('dog')} is back on its feet`); play('bark', b, 1); } }
  if (on) {
    const w = b.down > 0 ? null : monsters.filter(m => !m.sea && !m.dead && !m.king && m.rise > .5 && far(m, P) < 10 && Math.abs(m.y - b.y) < 2.5).sort((a, c) => far(a, b) - far(c, b))[0]; const s = Math.sin(P.face), c = Math.cos(P.face); tx = P.x + s * 1.1 + c * 1.2; tz = P.z + c * 1.1 - s * 1.2; gap = P.moving > .5 ? .5 : 1.3;
    if (w) { tx = w.x; tz = w.z; gap = w.r + .55; b.dig = null; if (far(w, b) < w.r + 1 && b.cool < 0) { b.cool = 1.25; const d = far(w, b) || 1; b.lunge = .3; play('bark', b, .9); palBite = 1; hurtMonster(w, 9 + Math.min(16, S.day * 1.3), (w.x - b.x) / d, (w.z - b.z) / d, 1.5); palBite = 0; if (!w.dead && Math.random() < (w.type === 'brute' ? .16 : .03)) { b.down = 14; play('whine', b, 1.4); say(`${palName('dog')} has been knocked over. It will get up again.`); } } }
    else if (b.dig) { tx = b.dig.x; tz = b.dig.z; gap = 1; b.dig.t -= dt; if (b.dig.t < 0 || !buried(b.dig.m) || far(b.dig, P) > 60) b.dig = null; else if (far(b, b.dig) < 1.4 && Math.random() < dt * .5) play('bark', b, 1.1); }
    else if (!isNight() && has('shovel') && P.x < 500 && (b.sniff -= dt) < 0) { b.sniff = 45; const m = mounds.filter(m => buried(m) && Math.hypot(m.x - P.x, m.z - P.z) < 42 && Math.hypot(m.x - P.x, m.z - P.z) > 4).sort((a, c) => far(a, P) - far(c, P))[0]; if (m) { b.dig = { m, x: m.x, z: m.z, t: 40 }; say(`${palName('dog')} has smelled something. Follow it.`); play('bark', b, 1.3); } }
    const a = warnOf(b); if (a && !w && (b.warn -= dt) < 0) { b.warn = 9; play('growl', b, .8, 1.5); if (Math.abs(a.a) > 1) say(`${palName('dog')} growls at something ${Math.abs(a.a) > 2.4 ? 'behind you' : a.a > 0 ? 'to your left' : 'to your right'}`); }
    if (far(b, P) > 42 || Math.abs(b.y - P.y) > 7 && P.ground && b.stuck > 1 || P.x > 500 !== b.x > 500 || b.stuck > 3) { b.x = P.x + Math.sin(view.yaw) * 5; b.z = P.z + Math.cos(view.yaw) * 5; if (P.x > 500) { b.x = P.x; b.z = P.z; } b.stuck = 0; b.dig = null; }
  }
  const hr = on && !b.dig && hallRoute(b, P, .3), dl = far({ x: tx, z: tz }, b); if (hr) { tx = b.x + hr[0] * Math.max(d0(P.y - b.y), dl); tz = b.z + hr[1] * Math.max(d0(P.y - b.y), dl); } const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz); want = b.down > 0 || b.eat > 0 || d < gap ? 0 : on ? clamp((d - gap) * 2.4, .9, P.car ? 13 : 7.4) : 1.2; b.v = lerp(b.v, want, 1 - Math.exp(-dt * 6)); if (want > 0) b.face = turn(b.face, Math.atan2(-dx, -dz), 1 - Math.exp(-dt * 8)); else if (b.dig || !on || b.eat > 0) b.face = turn(b.face, Math.atan2(-(P.x - b.x), -(P.z - b.z)), 1 - Math.exp(-dt * 2));
  const ox = b.x, oz = b.z; b.x -= Math.sin(b.face) * b.v * dt; b.z -= Math.cos(b.face) * b.v * dt; collide(b, .24); let h = footAt(b.x, b.z, b.y); b.stuck = want > 1 && Math.hypot(b.x - ox, b.z - oz) < want * dt * .25 ? b.stuck + dt : Math.max(0, b.stuck - dt); const wet = b.x < 500 && h < -.42; b.y = lerp(b.y, wet ? -.42 : h, 1 - Math.exp(-dt * 14)); if (Math.abs(b.y - h) > 3 && !wet) b.y = h;
  b.sit = lerp(b.sit, b.v < .15 && !wet && b.down <= 0 && b.eat <= 0 && !b.lunge ? 1 : 0, 1 - Math.exp(-dt * (b.v < .15 ? 2.2 : 9))); b.lunge = Math.max(0, (b.lunge || 0) - dt); b.mood = b.eat > 0 || b.dig && far(b, b.dig) < 1.6 && Math.sin(b.t * .9) > .2 ? 'graze' : 'look'; b.step += Math.max(b.v, wet ? 1.6 : 0) * dt * Math.PI / (DOGK.stride * (b.v > 3.4 ? 1.9 : 1)); if (wet && Math.random() < dt * 5) puff(b.x, 0, b.z, '#dff2f2', 1, { up: 1 });
  R.g.visible = far(b, camera.position) < 90; R.g.position.set(b.x, b.y, b.z); const e = .25, pit = wet ? 0 : clamp(Math.atan2(heightAt(b.x - Math.sin(b.face) * e, b.z - Math.cos(b.face) * e) - heightAt(b.x + Math.sin(b.face) * e, b.z + Math.cos(b.face) * e), e * 2), -.6, .6); b.pitch = lerp(b.pitch || 0, pit * (1 - b.sit), 1 - Math.exp(-dt * 8)); R.g.rotation.set(b.pitch + (b.lunge > 0 ? Math.sin(b.lunge / .3 * 3.14) * .35 : 0), b.face, b.down > 0 ? 1.35 : 0); if (b.down > 0) R.g.position.y += .09;
  poseAnimal(b, DOGK, dt, 0); const k = b.sit; if (k > .01) { R.body.rotation.x += .62 * k; R.body.position.y = R.body.rest.y - .015 * k; for (const s of ['L', 'R']) { R['f' + s].rotation.x -= .62 * k; R['h' + s].rotation.x += .75 * k; R['k' + s].rotation.x += -1.75 * k; R['q' + s].rotation.x += 1.95 * k; } R.neck.rotation.x -= .42 * k; R.head.rotation.x -= .12 * k; }
  const wag = b.happy > 0 ? 1 : tamed('dog') ? .55 : .15; R.tail.rotation.z = 0; R.tail.rotation.y = Math.sin(b.t * (b.happy > 0 ? 19 : 11)) * wag; R.tail.rotation.x = .1 - .5 * k; if (!tamed('dog') && !isNight() && far(b, P) < 60 && far(b, P) > 5 && Math.random() < dt * .16) play('bark', b, 1.4); if (b.happy > 0 && far(b, P) < 3) R.neck.rotation.x += .25;
}
function stepMacaw(b, dt) {
  const q = S.pals.macaw, on = S.pal === 'macaw', R = b.rig; b.t += dt; b.eat -= dt; b.happy = Math.max(0, (b.happy || 0) - dt); squawk -= dt; const a = on ? warnOf(b) : null, up = on && (P.roll > 0 || P.swim || P.fly || P.car || P.ride || a && a.d < 9) ? 1 : 0; peril = on && a ? a : null;
  if (a && a.d < 24 && squawk < 0) { squawk = a.d < 12 ? 5 : 9; play('parrot', b, 1.6); say(`${palName('macaw')}: “${Math.abs(a.a) < .7 ? pick(['Trouble ahead!', 'Look out! Ahead!']) : Math.abs(a.a) > 2.3 ? pick(['Behind you!', 'Awk! Behind!']) : a.a > 0 ? 'Left! Left!' : 'Right! Right!'}”`); }
  if (on && !isNight() && P.x < 500 && !a && (b.gift -= dt) < 0) { b.gift = 150; give(pick([{ fruit: 1 }, { coconut: 1 }, { fruit: 2 }])); play('parrot', b, 1); say(`${palName('macaw')} dropped something in your hands`); }
  b.fly = lerp(b.fly, up, 1 - Math.exp(-dt * 3)); const s = Math.sin(P.face), c = Math.cos(P.face); let x = q.x, z = q.z, y = heightAt(q.x, q.z) + .17, f = b.face;
  if (on) { const sx = P.x - c * .21 - s * -.01, sz = P.z + s * .21, sy = P.y + 1.5 + Math.abs(Math.sin(P.step)) * clamp(P.moving / 5, 0, 1) * .05, o = b.t * 1.7, fx = P.x + Math.cos(o) * 2.4, fz = P.z + Math.sin(o) * 2.4; x = lerp(sx, fx, b.fly); z = lerp(sz, fz, b.fly); y = lerp(sy, Math.max(P.y, P.x < 500 ? 0 : -99) + 3.1 + Math.sin(b.t * 2) * .2, b.fly); f = b.fly > .3 ? Math.atan2(Math.sin(o), -Math.cos(o)) : P.face + Math.sin(b.t * .5) * .25; }
  else if (far(b, P) < 7) f = Math.atan2(-(P.x - b.x), -(P.z - b.z)); if (on && b.fly < .02 || !on) { b.x = x; b.z = z; b.y = y; } else { const k = 1 - Math.exp(-dt * 9); b.x = lerp(b.x, x, k); b.z = lerp(b.z, z, k); b.y = lerp(b.y, y, k); } b.face = turn(b.face, f, 1 - Math.exp(-dt * 7)); if (far(b, P) > 30 && on) { b.x = x; b.z = z; b.y = y; }
  const air = b.fly > .12; R.fold.visible = R.legs.visible = !air; R.wL.visible = R.wR.visible = air; R.g.visible = far(b, camera.position) < 90; if (air) { b.beat += dt * 17; const w = Math.sin(b.beat), o = Math.sin(b.beat - 1.1) * .6 - .12; R.wR.rotation.set(0, 0, .1 + .62 * w); R.wL.rotation.set(0, 0, -.1 - .62 * w); R.oR.rotation.set(0, 0, o); R.oL.rotation.set(0, 0, -o); }
  R.g.position.set(b.x, b.y, b.z); R.g.rotation.set(air ? 0 : .75 + Math.sin(b.t * 1.4) * .05 + (b.happy > 0 || b.eat > 0 ? Math.sin(b.t * 13) * .15 : 0), b.face, air ? .25 : Math.sin(b.t * .8) * .06); if (!tamed('macaw') && far(b, P) < 45 && Math.random() < dt * .14) play('parrot', b, 1.6);
}
const palMarks = mark => { for (const k in pals) if (!tamed(k) && (k === 'dog' || S.found.includes('plane')) || tamed(k) && S.pal !== k) mark(k === 'dog' ? 'paw' : 'bird', tamed(k) ? '#a9c4bd' : '#ff9ab0', pals[k].x, pals[k].z); if (S.pal === 'macaw') for (const m of monsters) if (!m.sea && !m.dead && m.rise > .2 && far(m, P) < 38) mark('skull', '#ff5a48', m.x, m.z); };

/* ideas: a recipe appears once you have held everything it needs */
const knows = r => !!(S.all || S.made[r.id] || (r.up ? shacks().length : !(r.silk && !S.has.silk) && Object.keys(r.cost).every(k => S.met[k])));
function ideas() {
  if (S.all) return; const n0 = Object.keys(S.met).length; for (const s of S.pack) if (s) S.met[s.k] = 1; for (const c of chestsNear()) for (const s of c.items) if (s) S.met[s.k] = 1; const nw = RECIPES.filter(r => r.id && !S.idea.includes(r.id) && knows(r)); if (!nw.length) return; S.idea.push(...nw.map(r => r.id)); hudDirty = true; if (S.t === undefined) return;
  play('good', null, .7, 1.4); say(nw.length > 2 ? `You have ${nw.length} new ideas: ${nw.slice(0, 2).map(r => r.name.toLowerCase()).join(', ')} and more` : `New idea: ${nw.map(r => r.name.toLowerCase()).join(' and ')}`);
}
const HINTS = { coal: 'found in caves', copper: 'found in caves', gold: 'found deep in caves', wool: 'from sheep', hide: 'from animals you hunt', stone: 'from rocks', fibre: 'from bushes', wood: 'from trees', meat: 'from animals', fruit: 'from bushes', coconut: 'from palms' };
function mysteries() {                           // the three you are closest to, as a riddle
  let grp = 'Tools and weapons'; const had = new Set(), l = RECIPES.map(r => { if (r.group) grp = r.group; return r.id && !r.up && !knows(r) ? { r, grp, no: Object.keys(r.cost).filter(k => !S.met[k]) } : null; }).filter(Boolean).sort((a, b) => a.no.length - b.no.length); if (!l.length) return ''; return `<h3>Not worked out yet (${l.length})</h3>` + l.filter(q => { const k = q.no + (q.r.silk || ''); return !had.has(k) && had.add(k); }).slice(0, 3).map(({ r, no, grp }) => `<button aria-disabled="true">${icon('ask')}<span><strong>${{ 'Home and camp': 'Something for your camp', Defence: 'Something to defend yourself', 'Ways to travel': 'A way to travel', Armour: 'Something to wear' }[grp] || 'Something useful'}</strong><small>${r.silk && !S.has.silk ? 'You need a big piece of light, strong cloth' : 'Needs ' + no.map(k => (NAMES[k] || k).toLowerCase() + (HINTS[k] ? ', ' + HINTS[k] : '')).join(' and ')}</small></span><span class="cost"></span></button>`).join('');
}

/* the legend screen */
let tab = 'skills'; const TABS = { skills: 'Skills', arms: 'Weapons', pals: 'Companion', wins: 'Trophies' };
function openLegend(t) { if (mode !== 'play') return; stopPlacing(); tab = t || (perksDue().length ? 'skills' : partsDue() ? 'arms' : tab); play('bag', null, .8, 1.3); show('legend'); }
function drawLegendary() {
  $('lgT').innerHTML = Object.entries(TABS).map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === tab}">${n}${k === 'skills' && perksDue().length || k === 'arms' && partsDue() ? '<i></i>' : ''}</button>`).join(''); let h = '';
  if (tab === 'skills') h = SKN.map(k => ({ k, due: [3, 5].find(l => level(k) >= l && S.pk[k + l] === undefined) })).sort((a, b) => !!b.due - !!a.due).map(({ k, due }) => { const K = SKILLS[k], l = level(k), a = K.lv[l - 1], b = K.lv[l], p = b ? clamp((points(k) - a) / (b - a), 0, 1) : 1, got = [3, 5].filter(q => S.pk[k + q] !== undefined).map(q => K[q][S.pk[k + q]]); return `<div class="sk${due ? ' due' : ''}">${icon(K.icon)}<div><strong>${K.name} <em>level ${l}</em></strong><b class="bar"><i style="width:${Math.round(p * 100)}%"></i></b><small>${l > 1 ? K.pas(l - 1) + '. ' : ''}${b ? `Grows ${K.unit}.` : 'As good as it gets.'}</small>${got.map(g => `<small class="got"><b>${g[0]}</b> ${g[1]}</small>`).join('')}${due ? `<p>Choose one. It is yours for good.</p><div class="two">${K[due].map((g, i) => `<button data-k="${k}" data-l="${due}" data-i="${i}"><strong>${g[0]}</strong><small>${g[1]}</small></button>`).join('')}</div>` : got.length < 2 ? `<small>Next perk at level ${got.length ? 5 : 3}</small>` : ''}</div></div>`; }).join('');
  if (tab === 'arms') { const due = partsDue(), mine = Object.keys(WEAPON).filter(k => has(k) && k !== 'pick' && k !== 'shovel');
    if (due) h += `<h3>Take a piece of ${foe()?.piece || 'the Drowned King'}</h3><div class="two three">${Object.entries(PARTS).filter(([k]) => !S.parts.includes(k)).map(([k, p]) => `<button data-part="${k}">${icon(p.icon)}<strong>${p.name}</strong><small>${p.text}</small></button>`).join('')}</div>`; else if (!S.parts.length) h += '<p>Bring down a giant on a Red Tide night and you can put a piece of it on a weapon: fire, lightning or a chain.</p>';
    h += mine.map(k => `<div class="sk">${icon(k)}<div><label>Name<input data-w="${k}" maxlength="18" autocomplete="off" value="${esc(S.wname[k] || '')}" placeholder="${NAMES[k]}"></label><small>${NAMES[k]}. ${WEAPON[k].dmg} damage. ${S.wk[k] ? `Has put down ${S.wk[k]}.` : 'Has not put anything down yet.'}</small>${S.parts.length ? `<div class="fit">${S.parts.map(p => `<button data-f="${p}" data-w="${k}" aria-pressed="${S.fit[k] === p}">${icon(PARTS[p].icon)}${{ fire: 'Fire', bolt: 'Lightning', chain: 'Chain' }[p]}</button>`).join('')}</div>${S.fit[k] ? `<small class="got">${PARTS[S.fit[k]].text}</small>` : ''}` : ''}</div></div>`).join('') || '<p>You have no weapon with you.</p>'; if (S.parts.length) h += '<p class="hint">Each piece fits one weapon at a time. Move it whenever you like.</p>'; }
  if (tab === 'pals') h = Object.entries(PALS).map(([k, p]) => { const q = S.pals[k], t = tamed(k); return `<div class="sk">${icon(k === 'dog' ? 'paw' : 'bird')}<div>${t ? `<label>Name<input data-n="${k}" maxlength="14" autocomplete="off" value="${esc(q.name || '')}" placeholder="${p.name}"></label><small>${k === 'dog' ? 'Bites monsters, growls when they are near and sniffs out buried things by day.' : 'Rides on your shoulder, shouts where monsters are, marks them on the compass and brings you fruit.'}</small>${S.pal === k ? '<small class="got">With you now</small>' : `<div class="fit"><button data-go="${k}">${icon('paw')}Call ${esc(palName(k))}</button></div>`}` : `<strong>${k === 'dog' ? 'A dog on the beach' : 'A macaw by the crashed plane'}</strong><small>${q ? `Fed ${q.fed} of 3 times. Bring it ${p.ask} to win it over.` : k === 'dog' ? 'Something may wash ashore on your second day.' : 'Someone lost a pet when the plane came down. Look there from your third day.'}</small>`}</div></div>`; }).join('');
  if (tab === 'wins') h = Object.entries(TROPHY).map(([k, t]) => `<div class="sk${won3(k) ? '' : ' no'}">${icon(k === 'king' || k === 'queen' ? 'crown' : k === 'titan' ? 'flame' : k === 'storm' ? 'bolt' : k === 'shark' || k === 'serpent' ? 'fish' : 'skull')}<div><strong>${won3(k) ? t.name : `Put down ${t.need === 1 && t.of[0] !== 'C' ? 'one of the ' : k === 'titan' ? 'one of the ' : t.need + ' '}${t.of}`}</strong><small>${won3(k) ? `${t.of[0].toUpperCase() + t.of.slice(1)} beaten: ${S.tro[k]}. It hangs on your house.` : `${Math.min(S.tro[k] || 0, t.need)} of ${t.need}`}</small>${won3(k) ? `<div class="fit"><button data-v="${k}" aria-pressed="${wears(k)}">${icon('person')}${t.wear}</button></div>` : ''}</div></div>`).join('');
  $('lgB').innerHTML = h;
}
$('lgT').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; sfx.take(); drawLegendary(); } });
$('lgB').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.k) return choose(d.k, +d.l, +d.i);
  if (d.part && partsDue() && !S.parts.includes(d.part)) { S.parts.push(d.part); const w = weapon(); if (w && !S.fit[w]) S.fit[w] = d.part; play('kingHorn', null, .3, 2); play('treasure'); }
  if (d.f) { const on = S.fit[d.w] === d.f; for (const k in S.fit) if (S.fit[k] === d.f) delete S.fit[k]; if (!on) S.fit[d.w] = d.f; sfx.metal(); }
  if (d.go) { const o = pals[d.go]; if (o) { o.x = P.x + Math.sin(view.yaw) * 4; o.z = P.z + Math.cos(view.yaw) * 4; if (S.pal && pals[S.pal]) Object.assign(S.pals[S.pal], { x: P.x + 1, z: P.z + 1 }); S.pal = d.go; play(d.go === 'dog' ? 'bark' : 'parrot'); } }
  if (d.v) { S.off = S.off.includes(d.v) ? S.off.filter(q => q !== d.v) : [...S.off, d.v]; sfx.take(); dress(); }
  fitParts(); drawLegendary(); save();
});
$('lgB').addEventListener('input', e => { const d = e.target.dataset, v = e.target.value.trim(); if (d.w) { if (v) S.wname[d.w] = v; else delete S.wname[d.w]; } if (d.n) S.pals[d.n].name = v; });
$('lgX').addEventListener('click', () => { save(); close(); });
function stepLegend(dt) {
  if (P.fed > 0) P.fed -= dt; if ((scanT -= dt) < 0) { scanT = .5; meetPals(); ideas(); } stepParts(dt); if (pals.dog) stepDog(pals.dog, dt); if (pals.macaw) stepMacaw(pals.macaw, dt); if (P.x < 500 && isNight()) for (const k in S.pals) if (!pals[k]) addPal(k);
}
function drawLegend(dt) { if (!hero || mode === 'title') return; drawLinks(); if (mode === 'play') sparkle(dt); }
function keepLegend(d) {                         // dying costs the day, never what you have learned
  if (!d || !S || S.seed !== d.seed || !d.sk) return d; for (const k of ['sk', 'pk', 'tro', 'met', 'idea', 'wname', 'wk', 'temper']) d[k] = JSON.parse(JSON.stringify(S[k])); d.dig = Math.max(d.dig || 0, S.dig); d.seen = packSeen(); return d;
}

/* ---------- a camp worth saving: talents, quests, calls for help, camp life and a trader ---------- */
STORY.push('I was the ship’s nurse. I got nine people into a boat and then there was no room for me.');
NAMED.push('Hugo', 'Ivy', 'Otis', 'Lola', 'Dan', 'Freya', 'Omar', 'Tess', 'Ravi', 'June', 'Theo', 'Pearl', 'Gus', 'Edie', 'Noah', 'Asha', 'Bill', 'Cleo', 'Enzo', 'Wanda');
const TALENT = {
  cook: { name: 'Cook', icon: 'cooked', does: 'keeps a pot of hot stew at camp', act: () => S.pot > 0 ? `Eat a hot meal (${S.pot} left)` : 'The pot is empty until dawn' },
  smith: { name: 'Smith', icon: 'hammer', does: 'tempers your weapons at an anvil, so they hit harder', act: () => { const k = weapon(), l = S.temper[k] || 0; return !k || k === 'pick' ? 'Hold a weapon to temper it' : l > 2 ? `Your ${armName(k).toLowerCase()} can’t get any better` : `Temper your ${armName(k).toLowerCase()} (${costText(TEMPER[l])})`; } },
  lookout: { name: 'Lookout', icon: 'person', does: 'counts what is coming each night and marks it on your compass', act: () => 'Climb up and look around' },
  medic: { name: 'Medic', icon: 'heart', does: 'patches you up once a day and gets hurt people back on their feet', act: () => S.patched === S.day ? 'Patched up. Come back tomorrow' : 'Get patched up' }
};
const TEMPER = [{ copper: 2, coal: 1 }, { copper: 4, coal: 2 }, { gold: 3, coal: 3 }], TAL = Object.keys(TALENT), TAL_OF = ['cook', 'lookout', 'smith', '', '', '', 'lookout', 'medic'];
const friend = f => f.met && f.job !== 'wary', skilled = t => folk.find(f => friend(f) && f.tal === t && f.trust >= 60), forge = k => 1 + .12 * (S.temper[k] || 0);
function talentFor(story) { const t = TAL_OF[story]; if (t) return t; const free = TAL.filter(t => !folk.some(f => f.tal === t)); return pick(free.length ? free : TAL); }
function storyFor() { const used = folk.map(f => f.story), want = TAL.filter(t => !folk.some(f => f.tal === t)), l = STORY.map((_, i) => i).filter(i => !used.includes(i)), good = l.filter(i => !TAL_OF[i] || want.includes(TAL_OF[i])); return pick(good.length ? good : l.length ? l : [0]); }

/* personal quests, one for each story. go: find something. bring: hand things over. lead: walk there together. */
const QUESTS = [
  { name: 'The galley chest', ask: 'All my recipes were in a tin chest from the galley. It floats. It has to be on a beach somewhere.', steps: [{ go: 'crate', shore: 1, line: 'Find the galley chest on the shore', page: ['The galley chest', 'Salt, pepper, a ladle with a name scratched on it, and a book of recipes in very bad handwriting.\n\nOn the last page: “Feed them well and they will forgive you anything.”'] }, { bring: { meat: 2, fruit: 2, coconut: 1 }, line: 'Bring what the first recipe needs', say: 'You found it! Now bring me two meat, two fruit and a coconut.' }], end: 'Best thing I have cooked in my life. The first bowls are yours.', give: { stew: 3 } },
  { name: 'The sister’s boat', ask: 'My sister was in a blue boat ahead of mine. If it came ashore, I need to know. Will you look?', steps: [{ go: 'skiff', shore: 1, line: 'Look for a blue boat on the shore', page: ['The blue boat', 'It is empty, but it was pulled up the sand by somebody. The oars are stowed. There is a letter tied to the seat, and it isn’t addressed to you.'] }, { lead: 'skiff', line: 'Bring them to the blue boat', say: 'It is hers? And it is empty? Take me there. Please.' }], end: '“Fresh water here but no people. Rowing on to the next light. Come and find me.” She is alive. She is ALIVE!', give: { gold: 4 } },
  { name: 'One good tool', ask: 'My toolbox went over the side. With that box I could make this place hum.', steps: [{ go: 'tools', line: 'Find the toolbox inland', page: ['The toolbox', 'Dropped from a great height by the look of it. Every spanner is still in its place, wrapped in oily cloth.'] }, { bring: { copper: 4, coal: 2 }, line: 'Bring metal to make something', say: 'That is it! Now four copper and two coal, and stand well back.' }], end: 'There. A proper edge on it. That is the best I have made since the war with my landlord.', temper: 1 },
  { name: 'The door', ask: 'That door I held on to. I keep dreaming about it. I think I want to see it again after all.', steps: [{ go: 'door', shore: 1, line: 'Find the door on the shore', page: ['A cabin door', 'Number 12. The paint is worn away in the shape of two arms.'] }, { lead: 'door', line: 'Bring them to the door', say: 'You found it. I will come. Do not let me turn back.' }], end: 'Hello, you ugly thing. Thank you. All right. I am ready to go home now. Our home, I mean.', give: { wood: 12, copper: 3 } },
  { name: 'The register', ask: 'I had the class register with me. Twenty six names. I would like to read them out every morning, so I do not forget.', steps: [{ go: 'crate', line: 'Find the teacher’s satchel inland', page: ['The class register', 'Twenty six names in neat blue ink. Somebody has drawn a very small shark next to one of them.'] }, { tell: 1, line: 'Take the register back' }], end: 'All here. Every one of them. Now, sit down. I will teach you something for a change.', teach: 1 },
  { name: 'The place in the dream', ask: 'While I slept in the water I dreamt of a stone door with a sun, a moon and a wave. Is there a place like that here?', steps: [{ lead: 4, line: 'Bring them to the jungle temple', say: 'I dream about it every night. If you know the way, take me.' }], end: 'This is it. In the dream somebody put this in my hand and said it was for you.', relic: 1 },
  { name: 'The highest branch', ask: 'I have not been up high since I got here. I cannot breathe down in the trees. Climb the mountain with me?', steps: [{ lead: 'top', line: 'Climb to the summit together', say: 'All the way up. No stopping.' }], end: 'Look at it. The whole island in one go. I can see places you have never been. There, and there!', see: 1 },
  { name: 'Nine people', ask: 'Nine people got into that boat because of me. If my bag washed up, the list of names is in it.', steps: [{ go: 'crate', shore: 1, line: 'Find the nurse’s bag on the shore', page: ['The nurse’s bag', 'Bandages, a watch pinned to a cloth, and a list of nine names.\n\nNext to each one, in a different hand, somebody has written: safe.'] }, { bring: { fibre: 6 }, line: 'Bring fibre for bandages', say: 'Somebody found them. They are safe. Bring me six fibre and I will make you enough bandages for a month.' }], end: 'All nine. I can sleep now. Here, take these. You need them more than you think.', give: { bandage: 6 } }
];
const questOf = f => QUESTS[f.story % QUESTS.length], stepOf = f => f.q && !f.q.done ? questOf(f).steps[f.q.s] : null;
let campG = null, props = {}, trader = null, feastT = 0, feastAt = null, songT = 0, songI = 0, sos = null, campIn = 0, rowT = 0, deal = [];
const campRnd = (a, b = 0) => rng(S.seed * 31 + a * 101 + b * 7 + 555);
function wildSpot(R, shore, from) {              // somewhere real to walk to: on the sand, or inland on open ground
  let best = null; for (let i = 0; i < 260; i++) { const a = R() * 6.283; let x, z; if (shore) { let d = 214; while (d > 60 && heightAt(Math.cos(a) * d, Math.sin(a) * d) < .75) d--; x = Math.cos(a) * d; z = Math.sin(a) * d; } else { const d = 45 + R() * 95; x = Math.cos(a) * d; z = Math.sin(a) * d; }
    const h = heightAt(x, z), q = Math.hypot(x - from.x, z - from.z); if (h < .6 || h > 24 || slopeAt(x, z) > .55 || q < 50 || q > 190 || built.some(b => Math.hypot(b.x - x, b.z - z) < 12) || ponds.some(p => Math.hypot(p.x - x, p.z - z) < 10) || caves.some(c => Math.hypot(c.ex - x, c.ez - z) < 7) || S.lm.some((p, i) => p && i < 9 && Math.hypot(p[0] - x, p[1] - z) < 13) || Math.hypot(x - boat.x, z - boat.z) < 8) continue; let ok = true; near(x, z, 4, c => { if (Math.hypot(c.x - x, c.z - z) < (c.rad || .3) + 1.3) ok = false; }); best = { x, z }; if (ok) return best; } return best || { x: spawn.x, z: spawn.z };
}
function goalAt(f) { const s = stepOf(f); if (!s || s.bring) return null; if (s.tell) return f; if (s.lead === 'top') return summit; if (typeof s.lead === 'number') return place3(s.lead); return f.q; }
function startQuest(f) { const s = questOf(f).steps[0]; f.q = { s: 0 }; if (s.go) Object.assign(f.q, wildSpot(campRnd(f.story + 1), s.shore, campAt())); S.quest = f.name; f.words = questOf(f).ask; f.wordsT = 7; play('talk', f, 1.5, voiceOf(f)); sfx.good(); syncProps(); }
function nextStep(f) {
  f.q.s++; const s = stepOf(f); S.quest = f.name; if (s) { syncProps(); save(); return; } const Q = questOf(f); f.q.done = 1; S.quest = null; f.trust = 100; feel(f, 60); f.glad = 60; f.words = Q.end; f.wordsT = 9; play('talk', f, 1.5, voiceOf(f)); play('treasure', null, 1); pop(Q.name); say(`${f.name} will never forget this. Friend for life.`);
  if (Q.give) give(Q.give); if (Q.temper) { const k = weapon(); if (k && k !== 'pick') { S.temper[k] = Math.min(3, (S.temper[k] || 0) + 1); say(`Your ${armName(k).toLowerCase()} hits harder`); } give({ copper: 2 }); }
  if (Q.teach) { const k = SKN.slice().sort((a, b) => level(a) - level(b) || points(a) - points(b))[0], n = SKILLS[k].lv[level(k)]; if (n) gain(k, Math.ceil(n - points(k))); } if (Q.relic && !relic()) give({ gold: 6 }); if (Q.see) { look3(P.x, P.z, 150); for (const p of PLACES) if (!S.found.includes(p.id) && !S.rum.includes(p.id)) S.rum.push(p.id); if (!S.has.silk) { S.has.silk = 1; say('An old silk flag is tied to the rocks. It would make a fine pair of wings.'); } }
  syncProps(); save();
}
function page(t, b, h = '') { $('noT').textContent = t; $('noB').textContent = b; $('noH').textContent = h; $('noH').hidden = !h; noteBack = 'play'; stopPlacing(); show('note'); play('take'); }

/* models */
const beam = (a, b, w, col) => bone(a, b, w, w * .92, col, WOOD, 6), stoneAt = (x, y, z, r, c, s) => [lumpy(G.ico(r, 1), .3, s), c, [x, y, z], [s, s * 2, 0], [1.15, .72, 1], undefined, STONE];
const campM = {
  crate: () => mk([[G.box(.62, .36, .4), '#7a5532', [0, .17, 0], [.12, .4, .06]], [G.box(.65, .1, .43), '#8d6841', [.01, .37, .01], [.12, .4, .06]], ...[-.2, .2].map(x => [G.box(.06, .42, .45), '#8a7a4a', [x * .92, .2, x * -.4], [.12, .4, .06], undefined, undefined, METAL]), ...kelp([[.3, .4, .1, .35, 1], [-.25, .42, .15, .3, 2]])]),
  tools: () => mk([[G.box(.6, .22, .28), '#a83a28', [0, .13, 0], [0, .3, .05], undefined, undefined, METAL], [G.box(.62, .05, .3), '#7d2a1e', [0, .26, 0], [0, .3, .05], undefined, undefined, METAL], beam([-.2, .28, .06], [-.2, .42, .06], .013, '#2e3134'), beam([.2, .28, -.06], [.2, .42, -.06], .013, '#2e3134'), beam([-.2, .42, .06], [.2, .42, -.06], .017, '#2e3134'), bone([.5, .03, .2], [.8, .03, .35], .022, .016, '#8f969b', METAL, 6)]),
  door: () => mk([[G.box(.95, .07, 2), '#4f7a86', [0, .16, 0], [.1, .5, .07]], ...[-.48, .48].map(z => [G.box(.62, .03, .66), '#426a75', [z * .48, .215 - z * .1, z * .88], [.1, .5, .07]]), [G.ball(.05, 8, 6), '#d8a648', [.33, .27, -.1], undefined, undefined, true, METAL], ...barnacles([[-.3, .22, .3, .03], [-.36, .24, .2, .022], [-.1, .2, .7, .026]]), ...kelp([[.4, .22, -.6, .3, 1]])]),
  skiff: () => { const hull = (u, v) => { const t = u * 2 - 1, w = .58 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6)) + .02, a = (v - .5) * 3.0; return [Math.sin(a) * w, .52 - Math.cos(a) * .46 * (.6 + .4 * (1 - t * t)) + Math.abs(t) ** 3 * .16, t * 1.6]; }; return mk([sheet(26, 14, hull, (u, v) => v < .1 || v > .9 ? '#e9e2d0' : Math.abs(((u * 9) % 1) - .5) > .46 ? '#2a5f8a' : '#3576a8', WOOD), ...[-.6, .35].map(z => [G.box(.95, .04, .24), '#b08a5a', [0, .42, z]]), beam([-.25, .47, -1], [-.15, .45, 1], .022, '#a17a4e'), beam([.2, .47, -.9], [.24, .45, 1.1], .022, '#a17a4e'), [G.box(.2, .01, .14), '#efe6cd', [.1, .45, .35], [0, .4, 0]]]); },
  cook: () => mk([...[0, 1, 2].map(i => { const a = i * 2.094; return beam([Math.sin(a) * .62, 0, Math.cos(a) * .62], [0, 1.55, 0], .035, '#7a5836'); }), beam([0, 1.5, 0], [0, .92, 0], .01, '#3a3632'), [G.ball(.3, 18, 12), '#2b2d30', [0, .66, 0], undefined, [1, .85, 1], true, METAL], [G.cyl(.27, .27, .03, 20), '#8a4a22', [0, .84, 0], undefined, undefined, true], ...[[.1, .05], [-.1, .1], [.02, -.13]].map(([x, z]) => blob([x, .86, z], [.05, .03, .05], '#c9772e', HIDE, 8, 6)), ...Array.from({ length: 8 }, (_, i) => { const a = i * .785; return stoneAt(Math.sin(a) * .42, .06, Math.cos(a) * .42, .11, '#7c7872', i + 1); }), [G.box(1.1, .06, .5), '#8d6841', [1.25, .72, 0]], ...[[.8, .2], [1.7, .2], [.8, -.2], [1.7, -.2]].map(([x, z]) => beam([x, 0, z], [x, .72, z], .035, '#6b4a30')), ...[0, 1, 2].map(i => [G.cyl(.09, .06, .07, 12), '#a17a4e', [.95 + i * .26, .79, .1 - i % 2 * .2], undefined, undefined, true, WOOD]), blob([1.62, .8, -.05], [.08, .06, .08], '#e08a2a', HIDE, 8, 6)]),
  smith: () => mk([[G.cyl(.3, .34, .5, 12), '#6b4a30', [0, .25, 0], undefined, undefined, true, BARK], [G.box(.62, .14, .22), '#3c4042', [0, .69, 0], undefined, undefined, undefined, METAL], [G.box(.26, .16, .16), '#33373a', [0, .56, 0], undefined, undefined, undefined, METAL], [G.cone(.09, .3, 10), '#3c4042', [-.44, .7, 0], [0, 0, 1.57], undefined, true, METAL], beam([.12, .78, .06], [.3, .8, -.3], .018, '#8a5f37'), [G.box(.08, .08, .17), '#6f767a', [.12, .8, .07], [0, .5, 0], undefined, undefined, METAL], ...Array.from({ length: 14 }, (_, i) => stoneAt(1.15 + Math.sin(i * 2.4) * .32, .1 + Math.floor(i / 5) * .17, Math.cos(i * 2.4) * .32, .17, i % 2 ? '#6c6862' : '#7c7872', i + 2)), ...Array.from({ length: 9 }, (_, i) => [lumpy(G.ico(.075, 0), .3, i), i % 3 ? '#2a2422' : '#d9541a', [1.15 + Math.sin(i * 2.4) * .024 * i, .53, Math.cos(i * 2.4) * .024 * i], [i, i * 2, 0], undefined, undefined, STONE]), [G.cyl(.18, .15, .4, 12), '#7a5532', [.2, .2, .8], undefined, undefined, true, WOOD]]),
  lookout: () => mk([...both(s => both(t => [beam([s * .95, 0, t * .95], [s * .6, 4.5, t * .6], .075, '#7a5836')])), ...[1.2, 2.6].flatMap(y => { const k = .95 - y * .078; return [[[-k, y, k], [k, y + 1.1, k]], [[k, y, -k], [-k, y + 1.1, -k]], [[k, y, k], [k, y + 1.1, -k]], [[-k, y, -k], [-k, y + 1.1, k]]].map(([a, b]) => beam(a, b, .035, '#8d6841')); }), ...Array.from({ length: 7 }, (_, i) => [G.box(.23, .06, 1.7), i % 2 ? '#a17a4e' : '#8d6841', [-.72 + i * .24, 4.5, 0]]), ...both(s => [beam([s * .8, 4.5, .8], [s * .8, 6.4, .8], .045, '#6b4a30'), beam([s * .8, 4.5, -.8], [s * .8, 6.4, -.8], .045, '#6b4a30'), beam([s * .8, 5.2, -.8], [s * .8, 5.2, .8], .035, '#8d6841')]), beam([-.8, 5.2, -.8], [.8, 5.2, -.8], .035, '#8d6841'), [G.cone(1.5, .8, 4), '#a58b56', [0, 6.7, 0], [0, .785, 0], undefined, undefined, BARK], ...both(s => [beam([s * .24, 0, 1.4], [s * .24, 4.6, .82], .032, '#6b4a30')]), ...Array.from({ length: 11 }, (_, i) => beam([-.24, .4 + i * .39, 1.35 - i * .05], [.24, .4 + i * .39, 1.35 - i * .05], .022, '#a17a4e')), [G.box(.02, .4, .6), '#c0392b', [0, 7.35, .3], undefined, undefined, undefined, CLOTH], beam([0, 6.9, 0], [0, 7.6, 0], .02, '#6b4a30')]),
  medic: () => mk([...both(s => [sheet(10, 8, (u, v) => [s * (.02 + v * 1.25), 2.05 - v * 1.75 - Math.sin(v * 3.14) * .1, -1.2 + u * 2.4], (u, v) => Math.abs(u - .5) < .07 ? '#5f8f6a' : mixC('#e6dcc4', '#cbbfa2', v), CLOTH), beam([s * .02, 2.05, 1.2], [s * .75, 0, 1.25], .035, '#7a5836'), beam([s * .02, 2.05, -1.2], [s * .75, 0, -1.25], .035, '#7a5836')]), beam([0, 2.05, -1.35], [0, 2.05, 1.35], .035, '#7a5836'), [G.box(.68, .1, 1.7), '#efe6d2', [-.3, .42, 0], undefined, undefined, undefined, CLOTH], [G.box(.7, .06, .7), '#5f8f6a', [-.3, .49, .42], undefined, undefined, undefined, CLOTH], [G.box(.5, .11, .3), '#f6f0e2', [-.3, .52, -.62], undefined, undefined, undefined, CLOTH], ...both(s => [beam([-.3 + s * .3, 0, -.8], [-.3 + s * .3, .4, -.8], .03, '#6b4a30'), beam([-.3 + s * .3, 0, .8], [-.3 + s * .3, .4, .8], .03, '#6b4a30')]), [G.box(.4, .5, .4), '#8d6841', [.5, .25, -.6]], ...[0, 1, 2].map(i => [G.cyl(.05, .05, .13, 10), ['#7fb59a', '#c9a05a', '#e9e1cc'][i], [.38 + i * .12, .57, -.6 + i % 2 * .1], undefined, undefined, true, METAL])]),
  cairn: () => mk([...Array.from({ length: 16 }, (_, i) => { const y = Math.floor(i / 5), a = i * 1.35, r = .42 - y * .12; return stoneAt(Math.sin(a) * r, .13 + y * .22, Math.cos(a) * r, .24 - y * .025, ['#8b867e', '#76726b', '#9a958b'][i % 3], i + 1); }), beam([0, .5, 0], [0, 1.75, 0], .045, '#a08b6c'), beam([-.36, 1.38, 0], [.36, 1.42, 0], .038, '#a08b6c'), [new THREE.TorusGeometry(.17, .035, 7, 18), '#5f8f4a', [0, 1.4, .05], undefined, undefined, true, CLOTH], ...[0, 1, 2, 3, 4].map(i => blob([Math.sin(i * 1.26) * .17, 1.4 + Math.cos(i * 1.26) * .17, .09], [.04, .04, .02], i % 2 ? '#e9e2d0' : '#e0a13a', CLOTH, 7, 5))]),
  sail: () => { const hull = (u, v) => { const t = u * 2 - 1, w = .95 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.4)) + .03, a = (v - .5) * 3.0; return [Math.sin(a) * w, .75 - Math.cos(a) * .85 * (.6 + .4 * (1 - t * t)) + Math.abs(t) ** 3 * .35, t * 2.9]; }; return mk([sheet(30, 14, hull, (u, v) => v < .12 || v > .88 ? '#d9a441' : '#7a2f2a', WOOD), [G.box(1.5, .05, 3.6), '#a17a4e', [0, .42, 0]], beam([0, .4, -.5], [0, 5.4, -.5], .07, '#6b4a30'), beam([0, 1.15, -.5], [0, 1.25, 2.4], .045, '#6b4a30'), sheet(10, 12, (u, v) => { const w = (1 - v) * 2.7; return [Math.sin(u * 3.14) * .3 * (1 - v * .6), 1.35 + v * 3.8, -.42 + u * w]; }, (u, v) => (Math.floor(v * 6) % 2 ? '#e9dfc6' : '#c9772e'), CLOTH), ...[[-.4, 1.2], [.35, 1.6], [.3, -1.6]].map(([x, z], i) => [G.box(.5, .42, .5), ['#8d6841', '#7a5532', '#9a7448'][i], [x, .66, z], [0, i, 0]]), blob([-.4, .7, -1.7], [.3, .28, .3], '#cbb98f', CLOTH, 12, 9)]); },
  stall: () => mk([[G.box(1.7, .02, 1.1), '#8a2f3c', [0, .03, 0], undefined, undefined, undefined, CLOTH], [G.box(1.5, .022, .9), '#c9964a', [0, .032, 0], undefined, undefined, undefined, CLOTH], [G.box(.42, .34, .34), '#7a5532', [-.55, .2, -.2], [0, .3, 0]], [G.cyl(.12, .1, .24, 12), '#4f7a86', [.05, .15, -.25], undefined, undefined, true, METAL], ...[0, 1, 2, 3, 4].map(i => [G.cyl(.05, .05, .015, 12), '#ffcf33', [.35 + Math.sin(i * 2) * .1, .06 + i * .012, .15 + Math.cos(i * 2) * .1], undefined, undefined, true, METAL]), beam([-.1, .06, .25], [-.6, .07, .32], .02, '#6f767a'), blob([.6, .12, -.25], [.14, .11, .14], '#cbb98f', CLOTH, 10, 8)])
};
const campGeo = {}, model = k => mesh(campGeo[k] ||= campM[k]());

/* stations: each talent sets something up once that person trusts you and the camp has begun */
function raise(k) {
  const s = S.stations[k]; if (!s || props['st-' + k]) return; const m = model(k); m.position.set(s.x, heightAt(s.x, s.z), s.z); m.rotation.y = s.ry; campG.add(m); props['st-' + k] = m; for (const [dx, dz, r] of { cook: [[0, 0, .55], [1.25, 0, .5]], smith: [[0, 0, .45], [1.15, 0, .5]], lookout: [[0, 0, 1.05]], medic: [[-.3, 0, .6], [.6, -.6, .4]], cairn: [[0, 0, .6]] }[k]) { const c = Math.cos(s.ry), n = Math.sin(s.ry); gridAdd({ x: s.x + dx * c + dz * n, z: s.z - dx * n + dz * c, rad: r, solid: 1 }); }
  if (k === 'smith' || k === 'cook') { const f = flame(k === 'cook' ? .3 : .22); f.position.set(k === 'cook' ? 0 : 1.15, k === 'cook' ? .08 : .6, 0); m.add(f); m.fire = f; }
}
function stationSpot() { const s = S.site; if (!s) return null; for (let i = 0; i < 90; i++) { const a = i * 2.399, d = 2.8 + i * .085, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (openSpot(x, z, 1.5) && !Object.values(S.stations).some(q => Math.hypot(q.x - x, q.z - z) < 3.4) && !folk.some(f => f.hutAt && Math.hypot(f.hutAt.x - x, f.hutAt.z - z) < 3.4) && !built.some(b => Math.hypot(b.x - x, b.z - z) < 2.7)) return { x, z, ry: Math.atan2(s.x - x, s.z - z) }; } return null; }
function setUp(k, t) { if (S.stations[k] || !S.site || S.campLv < 1) return false; const q = stationSpot(); if (!q) return false; clearRes(q.x, q.z, 2); S.stations[k] = q; raise(k); puff(q.x, heightAt(q.x, q.z) + .7, q.z, ['#d8c566', '#c99f68'], 22, { w: 1 }); play('build', q, 1.2); if (t) say(t); return true; }
function useStation(k) {
  const o = S.stations[k];
  if (k === 'cook') { if (!(S.pot > 0)) return say('The pot is empty. There will be more at dawn.'); S.pot--; S.food = Math.min(100, S.food + 60); S.water = Math.min(100, S.water + 15); S.hp = Math.min(100, S.hp + 10); sfx.eat(); meal('stew'); const f = skilled('cook'); if (f && far(f, P) < 12) { f.words = pick(['Eat. You look terrible.', 'Careful, it is hot.', 'Second helping? There is always a second helping.']); f.wordsT = 4; } return; }
  if (k === 'smith') { const w = weapon(), l = S.temper[w] || 0; if (!w || w === 'pick' || l > 2) return; if (missing(TEMPER[l])) return; pay(TEMPER[l]); S.temper[w] = l + 1; sfx.metal(o); play('metal', o, 1.2, .8, .35); play('metal', o, 1.2, .9, .7); puff(o.x, heightAt(o.x, o.z) + .9, o.z, ['#ffe2a8', '#ffb52e'], 26, { lit: 1, sp: 4, up: 4, s: .05 }); pop(`${armName(w)} tempered`); say(`It hits ${(l + 1) * 12}% harder`); return save(); }
  if (k === 'medic') { if (S.patched === S.day) return say('Come back tomorrow'); if (S.hp > 97 && !(S.venom > 0)) return say('You are not hurt'); S.patched = S.day; S.hp = 100; S.venom = 0; play('bag', null, 1.3); sfx.good(); puff(P.x, P.y + 1.2, P.z, '#9be08a', 14, { up: 2, s: .06 }); return say('Good as new'); }
  if (k === 'lookout') { look3(P.x, P.z, 95); play('leaves', o, 1.2, .8); const n = monsters.filter(m => !m.sea && !m.dead).length, q = PLACES.find(p => !S.found.includes(p.id) && !S.rum.includes(p.id)); if (q && S.spied !== S.day) { S.spied = S.day; S.rum.push(q.id); return say('You can see something new from up here. It is marked on your map.'); } return say(n ? `${n} moving out there` : 'All quiet. The map has filled in around you.'); }
  if (k === 'cairn') { page('The memorial', S.lost.map(l => `${l.name}, day ${l.day}. ${l.how}`).join('\n') + '\n\nThe camp keeps their names.', S.mourn === S.day ? '' : 'You leave a flower. The others see you do it.'); if (S.mourn !== S.day) { S.mourn = S.day; for (const f of folk) if (f.met) { feel(f, 12); trustUp(f, 3); } } }
}

/* two calls for help on the same night, and time to reach one */
function dropFolk(f) { const i = folk.indexOf(f); if (i < 0) return; scene.remove(f.rig.g); folk.splice(i, 1); if (S.track === i) S.track = -1; else if (S.track > i) S.track--; tagEls(); }
function callForHelp() {
  let got = []; const names = NAMED.filter(n => !folk.some(f => f.name === n) && !S.lost.some(l => l.name === n)).sort(() => Math.random() - .5); if (names.length < 2) return false;
  for (let t = 0; t < 16 && got.length < 2; t++) { got = []; const a0 = rand(6.28), gap = rand(1.7, 3.14); for (const side of [0, gap]) { let q = null; for (let i = 0; i < 60 && !q; i++) { const a = a0 + side + rand(-.4, .4), d = rand(52, 74), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (heightAt(x, z) > .8 && slopeAt(x, z) < .7 && !ponds.some(p => Math.hypot(p.x - x, p.z - z) < 9) && Math.hypot(x, z) < 200 && !built.some(b => Math.hypot(b.x - x, b.z - z) < 5)) q = { x, z }; } if (!q) break; got.push(q); } }
  if (got.length < 2) return false;
  const tl = TAL.filter(t => !folk.some(f => f.tal === t)); tl.push(...TAL.filter(t => !tl.includes(t)).sort(() => Math.random() - .5)); const l = got.map((q, i) => { const tal = tl[i], st = [0, 1, 2, 6, 7, 3, 4, 5].filter(s => (TAL_OF[s] || tal) === tal && !folk.some(f => f.story === s)); const f = addFolk({ name: names[i], trait: pick(TRAIT), story: st[0] ?? 3, tal, ...q, hp: 45, sos: 1 }); for (const s of [-1, 1]) if (heightAt(q.x + s * 2, q.z + 1) > .3) addMonster('zombie', q.x + s * 2.2, q.z + 1); return f; });
  tagEls(); sos = { l, t: 75, cry: 0 }; S.sosDay = S.day; pop('Two calls for help'); say(`${l[0].name} is a ${TALENT[l[0].tal].name.toLowerCase()}. ${l[1].name} is a ${TALENT[l[1].tal].name.toLowerCase()}. You can only reach one.`); play('kingHorn', null, .25, 2.2); return true;
}
function taken(f, how) { S.lost.push({ name: f.name, day: S.day, how }); dropFolk(f); for (const o of folk) if (o.met) feel(o, -6); }
function rescued(f) {
  const o = sos?.l.find(q => q !== f); sos = null; f.sos = 0; f.met = 1; f.fol = 1; f.job = 'home'; f.trust = 55; f.food = 50; f.water = 45; f.hp = 50; f.glad = 60; f.words = 'You came. You actually came.'; f.wordsT = 6; play('talk', f, 1.5, voiceOf(f)); sfx.good(); pop(`${f.name} is safe`); say(`${f.name} is a ${TALENT[f.tal].name.toLowerCase()} and will follow you home`);
  if (o) { taken(o, 'The sea took them while we were helping somebody else.'); setTimeout(() => { if (mode === 'play') say(`The other voice has stopped. ${o.name} is gone.`); }, 4200); } tagEls(); save();
}
function stepSos(dt) {
  if (!sos) { if (S.day > 3 && !redDay() && S.day - (S.sosDay || 0) > 3 && isNight() && S.t > .84 && S.t < .96 && P.x < 500 && !P.swim && !P.fly && !S.lit && folk.some(friend) && folk.length < 7) { if ((campIn -= dt) < 0) { campIn = 15; callForHelp(); } } return; }
  if (P.x < 500) sos.t -= dt; if ((sos.cry -= dt) < 0) { sos.cry = 3.4; for (const f of sos.l) { const d = Math.max(1, far(f, P)); play('talk', { x: P.x + (f.x - P.x) / d * Math.min(d, 13), y: P.y, z: P.z + (f.z - P.z) / d * Math.min(d, 13) }, 1.5, voiceOf(f) * 1.25); } }
  if (sos.t < 0 || !isNight()) { const l = sos.l; sos = null; for (const f of l) taken(f, 'They called and nobody could reach them.'); say(`The voices have stopped. ${l[0].name} and ${l[1].name} are gone.`); play('dead', null, .4); save(); }
}
const wayWord = q => { const t = Math.atan2(-(q.x - P.x), -(q.z - P.z)) - view.yaw, a = Math.atan2(Math.sin(t), Math.cos(t)); return `${Math.round(far(q, P))} m ${Math.abs(a) < .5 ? 'ahead' : Math.abs(a) > 2.4 ? 'behind' : a > 0 ? 'left' : 'right'}`; };
const sosLines = () => sos && [`Reach one of them: ${Math.max(0, Math.ceil(sos.t))} seconds`, sos.l.map(f => `${f.name}, ${TALENT[f.tal].name.toLowerCase()}, ${wayWord(f)}`).join(' · ')];

/* camp life */
const ROWS = [
  { t: '{a} ate the last of the good fish. {b} was saving it for tonight.', a: 'It was just a fish', b: 'You should have asked', c: 'Share a hot meal', cost: { cooked: 1 } },
  { t: '{a} wants to sing at night. {b} says it draws the dead.', a: 'We need the songs', b: 'We need the quiet', c: 'Build a wind break', cost: { wood: 4 } },
  { t: '{b} says {a} never does their share of the carrying.', a: '{a} does plenty', b: '{b} has a point', c: 'Weave them both a basket', cost: { fibre: 4 } },
  { t: '{a} wants to leave the moment the boat is ready. {b} wants to stay for good.', a: 'We all go home', b: 'This is home now', c: 'Drink to both', cost: { coconut: 2 } },
  { t: '{a} moved {b}’s hut marker by exactly one step.', a: 'Nobody would notice', b: 'Move it back', c: 'Give them both new posts', cost: { wood: 6 } }
];
const rowText = (t, r) => t.replaceAll('{a}', r.a).replaceAll('{b}', r.b), inRow = f => S.row && (S.row.a === f.name || S.row.b === f.name), byName = n => folk.find(f => f.name === n);
function startRow() { const l = folk.filter(f => friend(f) && !f.down && !f.fol && !f.q?.lead); if (l.length < 2 || !S.site) return; const [a, b] = l.sort(() => Math.random() - .5); S.row = { a: a.name, b: b.name, k: Math.floor(rand(ROWS.length)) }; S.rowDay = S.day; say(`${a.name} and ${b.name} are arguing at the camp`); }
function settle(how) {
  const r = S.row, R = ROWS[r.k], a = byName(r.a), b = byName(r.b); if (!a || !b) { S.row = null; return; } if (how === 'c') { if (missing(R.cost)) return; pay(R.cost); for (const f of [a, b]) { trustUp(f, 9); feel(f, 15); } talkF.words = 'Fine. Good. Thank you, actually.'; say('That is settled, and nobody lost'); }
  else { const w = how === 'a' ? a : b, l = how === 'a' ? b : a; trustUp(w, 12); feel(w, 12); trustUp(l, -7); feel(l, -10); talkF.words = talkF === w ? 'Thank you. That is all I wanted to hear.' : 'I see how it is.'; say(`${w.name} will remember that. So will ${l.name}.`); } S.row = null; talkF.wordsT = 5; sfx.good(); save();
}
const campFire = () => fires.find(f => f.fuel > 0 && S.site && far(f, S.site) < 3) || fires.find(f => f.fuel > 0 && far(f, campAt()) < 16);
const TUNES = [[0, 4, 7, 9, 7, 4, 2, 0, -3, 0, 2, 4, 2, 0, 0, null], [7, 7, 9, 7, 4, 4, 2, null, 0, 2, 4, 7, 4, 2, 0, null], [0, 0, 2, 4, 7, null, 9, 7, 4, 2, 4, null, 2, 0, -3, 0]];
function sing(dt, fr, l) { if (!l.length || (songT -= dt) > 0) return; const n = TUNES[(S.day + S.seed) % 3][songI % 16], b = Math.floor(songI / 16); songT = songI % 4 === 3 ? .56 : .42; songI++; if (n === null) return; const r = 2 ** (n / 12); play('sing', l[b % l.length], 1.3, r * (voiceOf(l[b % l.length]) > 1.2 ? 2 : 1)); if (l.length > 1 && (b % 4 > 1 || feastT > 0)) play('sing', l[(b + 1) % l.length], .8, r * 1.5 * (n === 4 ? .891 : 1)); if (Math.random() < .3) for (const f of l) if (Math.random() < .3) puff(f.x, f.y + 1.5, f.z, '#ffd98a', 1, { up: 1, g: -.4, sp: .3, s: .06, life: 1.4 }); }
let sung = 0;
function campLife(f, dt) {                       // what someone does with themselves when they are not working; true when it has taken over
  f.sit = 0; const fr = feastT > 0 ? feastAt : S.t > .69 && S.t < .765 && f.job !== 'guard' ? campFire() : null;
  if (fr && f.job !== 'wary' && !(f.fol && far(P, fr) > 14) && !P.car) { const l = folk.filter(q => friend(q) && !q.down), i = l.indexOf(f), a = i / Math.max(3, l.length) * TAU + 1, x = fr.x + Math.cos(a) * 1.9, z = fr.z + Math.sin(a) * 1.9; if (far(f, { x, z }) < .45 || walk(f, x, z, dt, feastT > 0 ? 4.5 : 2.6, .4)) { f.v = 0; f.sit = 1; f.face = turn(f.face, Math.atan2(f.x - fr.x, f.z - fr.z), 1 - Math.exp(-dt * 5)); } return true; }
  if (inRow(f) && !isNight() && S.t < .69) { const s = S.site, i = S.row.a === f.name ? -1 : 1, x = s.x + i * .8 + 1.6, z = s.z + 2.1; if (walk(f, x, z, dt, 2.8, .35) || far(f, { x, z }) < .5) { f.v = 0; f.face = turn(f.face, i < 0 ? -1.57 : 1.57, 1 - Math.exp(-dt * 6)); if ((f.rowT = (f.rowT ?? rand(3)) - dt) < 0) { f.rowT = rand(3.5, 5); f.words = pick(['You always do this!', 'That is not what happened.', 'Ask anyone! Go on, ask!', 'Unbelievable.', 'I am not even angry.', 'Do not walk away from me.']); f.wordsT = 2.8; play('talk', f, 1.5, voiceOf(f) * 1.12); } } return true; } return false;
}
function startFeast(fr) { const n = skilled('cook') ? 2 : 4, have = count('cooked') + count('stew'); if (have < n) return say(`Bring ${n} hot meals to the fire`); const c = Math.min(n, count('cooked')); pay({ cooked: c, stew: n - c }); S.feast = 0; feastT = 26; feastAt = fr; songI = 0; for (const f of folk) if (friend(f)) { f.inn = null; f.seg = f.goalR = null; } pop('The feast begins'); play('ignite', fr, 1.4); }
function stepFeast(dt) {
  feastT -= dt; if (Math.random() < dt * 14) puff(feastAt.x + rand(-.4, .4), feastAt.y + 1, feastAt.z + rand(-.4, .4), ['#ffb52e', '#ff6a1f', '#ffe2a8'], 1, { lit: 1, up: 4, g: -1, s: .05, life: 1.8 }); feastAt.fuel = Math.max(feastAt.fuel, 60);
  if (feastT <= 0) { for (const f of folk) if (friend(f)) { trustUp(f, 18); feel(f, 40); f.food = 100; f.water = Math.max(f.water, 80); f.hp = 100; f.words = pick(['To us!', 'Best night of my life. On THIS island!', 'Nobody back home will believe it.']); f.wordsT = 5; } S.hp = 100; S.food = 100; S.water = Math.max(S.water, 80); P.fed = 420; pop('A night to remember'); say('Everyone is fed and rested, and you hit a quarter harder for a while'); if (S.lost.length) say(`Somebody raises a cup to ${S.lost.at(-1).name}`); play('treasure', null, .8); save(); }
}

/* the trader */
const RARE = { boots: ['Sea boots', 'You run a tenth faster'], glass: ['Spyglass', 'The map fills in half as far again'], coin: ['Lucky coin', 'Brutes and sea monsters drop gold'], cloak: ['Oilskin cloak', 'Everything hits you a little softer'] };
const DEALS = [
  { get: { farrow: 12 }, cost: { gold: 1 } }, { get: { copper: 4 }, cost: { hide: 3 } }, { get: { coal: 8 }, cost: { fish: 2 } }, { get: { gold: 2 }, cost: { copper: 6 } }, { get: { bandage: 4 }, cost: { fruit: 5 } }, { get: { stew: 3 }, cost: { copper: 2 } }, { get: { wool: 4 }, cost: { coconut: 4 } }, { get: { hide: 5 }, cost: { coal: 4 } }, { get: { gold: 3 }, cost: { wool: 5 } }, { get: { arrow: 18 }, cost: { wood: 8 } }
];
const inPort = () => S.day > 1 && S.day % 3 === 2 && S.t > .27 && S.t < .72 && !S.lit;
function stock() { const R = campRnd(900, S.day), l = DEALS.slice(), out = []; for (let i = 0; i < 4; i++) out.push(l.splice(Math.floor(R() * l.length), 1)[0]); const rare = Object.keys(RARE).filter(k => !S.has[k]); if (rare.length) out.unshift({ rare: rare[Math.floor(R() * rare.length)], cost: R() < .5 ? { gold: 4 } : { copper: 8, hide: 2 } }); if (S.relics.length < RELICS.length && !S.xmark) out.splice(1, 0, { map: 1, cost: { gold: 2 } }); return out; }
function traderSpot() { if (S.port) return S.port; const l = Math.hypot(spawn.x, spawn.z); for (let i = 0; i < 300; i++) { const a = spawn.a + (i % 2 ? -1 : 1) * (.1 + i * .003); let d = l + 25; while (d > l - 40 && heightAt(Math.cos(a) * d, Math.sin(a) * d) < .55) d -= .5; const x = Math.cos(a) * d, z = Math.sin(a) * d; let o = d; while (o < d + 26 && heightAt(Math.cos(a) * o, Math.sin(a) * o) > -1.1) o += .5; if (o - d > 22 || Math.hypot(x - boat.x, z - boat.z) < 9) continue; let ok = heightAt(x, z) < 1.6; near(x, z, 3, c => { if (Math.hypot(c.x - x, c.z - z) < (c.rad || .3) + 1.1) ok = false; }); if (ok) return S.port = { x, z, bx: Math.cos(a) * (o + 2), bz: Math.sin(a) * (o + 2), a }; } return S.port = { x: spawn.x + 4, z: spawn.z, bx: spawn.x * 1.12, bz: spawn.z * 1.12, a: spawn.a }; }
function dock() {
  const q = traderSpot(), g = new THREE.Group(), b = model('sail'), s = model('stall'), r = rigFrom(human({ build: 2, hair: 1, beard: 2, hat: 1, vest: 0, skin: '#9a6a48', hairC: '#c9c2b4', shirt: '#3d5a66', legs: '#5b4a38' })); const face = Math.atan2(q.x - q.bx, q.z - q.bz) + 3.14; b.position.set(q.bx, 0, q.bz); b.rotation.y = -q.a; const c = Math.cos(q.a), n = Math.sin(q.a); s.position.set(q.x - c * .4, heightAt(q.x - c * .4, q.z - n * .4), q.z - n * .4); s.rotation.y = face; r.g.position.set(q.x + c * .75, heightAt(q.x + c * .75, q.z + n * .75), q.z + n * .75); r.g.rotation.y = face; g.add(b, s, r.g); campG.add(g); trader = { g, b, r, x: q.x, z: q.z, t: 0 }; deal = stock(); say(S.metT ? 'Marlow’s sail is off the beach. He is trading until late afternoon.' : 'A striped sail! Somebody has landed near where you washed ashore.'); play('kingHorn', { x: q.bx, y: 2, z: q.bz }, .5, 2.6);
}
function undock() { if (trader) campG?.remove(trader.g); trader = null; if (mode === 'trade') close(); }
const MARLOW = ['Everything has a price and most of it is fair.', 'Never seen your king. Seen his teeth marks.', 'There is a girl on Ash Key who pays me in shells. I take them.', 'You have built that? With your hands? Hm.', 'I do not stay after dark. You should not either.', 'Six islands, six dark lighthouses. Bad for business.'];
function openTrade() { S.metT = 1; $('trS').textContent = `“${MARLOW[S.day % MARLOW.length]}”`; show('trade'); }
function drawTrade() { $('trG').innerHTML = deal.map((d, i) => { const n = d.rare ? RARE[d.rare][0] : d.map ? 'A map with an X on it' : Object.entries(d.get).map(([k, v]) => `${v} ${NAMES[k].toLowerCase()}${v > 1 && (k === 'bandage' || k === 'hide') ? 's' : ''}`).join(', '), t = d.sold ? 'Sold' : d.rare ? RARE[d.rare][1] : d.map ? 'One of the island’s treasures is buried there' : 'As many as you can pay for'; return `<button data-d="${i}" aria-disabled="${!!d.sold || !can(d.cost)}">${icon(d.rare ? { boots: 'jump', glass: 'star', coin: 'gold', cloak: 'vest' }[d.rare] : d.map ? 'x' : Object.keys(d.get)[0])}<span><strong>${n}</strong><small>${t}</small></span><span class="cost">${d.sold ? '' : Object.entries(d.cost).map(([k, v]) => `<span class="${count(k) < v ? 'no' : ''}" aria-label="${count(k)} of ${v} ${NAMES[k]}">${icon(k)}${Math.min(count(k), v)}/${v}</span>`).join('')}</span></button>`; }).join(''); }
function buy(i) {
  const d = deal[i]; if (!d || d.sold) return; if (!can(d.cost)) return say(`You need ${costText(d.cost)}`); pay(d.cost); sfx.take(); play('metal', null, .6, 1.8);
  if (d.rare) { S.has[d.rare] = 1; d.sold = 1; pop(RARE[d.rare][0]); say(RARE[d.rare][1]); } else if (d.map) { d.sold = 1; S.xmark = wildSpot(campRnd(700, S.day), 0, P); syncProps(); pop('X marks the spot'); say('It is marked on your compass'); } else give(d.get); drawTrade(); save();
}

/* keeping it all in the world */
function syncProps() {                           // things to find appear only while someone is looking for them
  const want = {}; for (const f of folk) { const s = f.q && (stepOf(f) || questOf(f).steps.at(-1)); if (s && f.q.x !== undefined && (s.go && !f.q.done || typeof s.lead === 'string' && s.lead !== 'top')) want['q-' + f.name] = { k: s.go || s.lead, ...f.q }; } if (S.xmark) want.xmark = { k: 'crate', ...S.xmark };
  for (const k in props) if (!k.startsWith('st-') && !want[k]) { campG.remove(props[k]); delete props[k]; } for (const k in want) if (!props[k]) { const q = want[k], m = model(q.k); m.position.set(q.x, heightAt(q.x, q.z) - .03, q.z); m.rotation.y = q.x * 3; campG.add(m); props[k] = m; }
}
function loadCamp() { campG = new THREE.Group(); scene.add(campG); for (const f of folk) f.tal ||= talentFor(f.story); for (const k in S.stations) raise(k); syncProps(); campIn = 5; }
function clearCamp() { if (campG) scene.remove(campG); campG = null; props = {}; trader = null; sos = null; feastT = 0; feastAt = null; songT = songI = 0; deal = []; }
function campDawn() { S.pot = skilled('cook') && S.stations.cook ? 3 + folk.filter(friend).length : 0; if (S.pot) for (const f of folk) if (friend(f)) { f.food = Math.min(100, f.food + 30); feel(f, 3); } if (S.row) { for (const n of [S.row.a, S.row.b]) { const f = byName(n); if (f) feel(f, -8); } S.row = null; } }
function stepCamp(dt) {
  if (!campG) return; stepSos(dt); if (feastT > 0) stepFeast(dt); const fr = feastT > 0 ? feastAt : S.t > .69 && S.t < .765 ? campFire() : null;
  if (fr && P.x < 500 && far(fr, P) < 40) { const l = folk.filter(f => f.sit && far(f, fr) < 3); if (l.length > 1 || feastT > 0) sing(dt, fr, l); if (l.length > 1 && far(fr, P) < 4.5) { S.stam = Math.min(100, S.stam + dt * 10); S.hp = Math.min(100, S.hp + dt * .8); if ((sung += dt) > 8 && S.sungDay !== S.day) { S.sungDay = S.day; for (const f of l) { trustUp(f, 5); feel(f, 8); } say('You sing along. Everyone feels closer.'); } } }
  if ((rowT -= dt) > 0) return; rowT = .5; if (P.x > 500) return;
  for (const t of TAL) { const f = skilled(t); if (f && !S.stations[t]) setUp(t, `${f.name} the ${TALENT[t].name.toLowerCase()} ${{ cook: 'has a pot on. There will be hot stew every morning.', smith: 'has set up an anvil. Bring metal to make your weapons better.', lookout: 'has built a crow’s nest.', medic: 'has put up a tent. Go there when you are hurt.' }[t]}`) && t === 'cook' && (S.pot = 3); }
  if (S.lost.length && !S.stations.cairn) setUp('cairn', 'The camp has raised a memorial');
  if (inPort() && !trader && P.x < 500) dock(); else if (!inPort() && trader) { undock(); say('Marlow has put to sea again'); }
  for (const f of folk) { const s = stepOf(f), q = s && s.lead !== undefined && goalAt(f); if (q && f.fol && far(f, q) < 7 && far(P, q) < 11) { f.fol = 1; nextStep(f); } }
  if (S.stations.medic && skilled('medic')) for (const f of folk) if (f.down && (f.mend = (f.mend || 0) + .5) > 30) { f.down = 0; f.mend = 0; f.hp = 55; say(`${skilled('medic').name} has got ${f.name} back on their feet`); }
  if (!S.row && !isNight() && S.t > .34 && S.t < .55 && S.day - (S.rowDay || 0) > 2 && Math.random() < .012) startRow(); if (S.row && (!byName(S.row.a) || !byName(S.row.b))) S.row = null;
  const lk = skilled('lookout'); if (lk && isNight() && S.count !== S.day && S.t > .78 && !redDay()) { S.count = S.day; say(`${lk.name} counts ${spawnLeft + monsters.filter(m => !m.sea).length} of them tonight`); lk.words = 'Here they come!'; lk.wordsT = 4; }
}
function campTargets(test) {
  if (P.x > 500 || !campG) return; for (const k in S.stations) { const s = S.stations[k]; test({ st: k }, s.x, s.z, k === 'lookout' ? 1.1 : .7, 1.6, () => ({ kind: 'station', label: k === 'cairn' ? 'Remember the lost' : TALENT[k].act() }), -.2); }
  for (const f of folk) { const s = stepOf(f); if (s?.go && f.q.x !== undefined) test({ f }, f.q.x, f.q.z, .7, 1.9, () => ({ kind: 'quest', label: { crate: 'Open the chest', tools: 'Pick up the toolbox', door: 'Look at the door', skiff: 'Search the boat' }[s.go] }), -.3); }
  if (S.xmark) test({ x: 1 }, S.xmark.x, S.xmark.z, .5, 1.8, () => ({ kind: 'quest', label: 'Open the buried chest' }), -.3); if (trader) test(trader, trader.x, trader.z, .9, 2.2, () => ({ kind: 'trader', label: S.metT ? 'Trade with Marlow' : 'Talk to the trader' }), -.3);
  if (S.feast && !isNight() && feastT <= 0 && S.t < .72 && folk.some(friend) && count('cooked') + count('stew') >= (skilled('cook') ? 2 : 4)) { const fr = campFire(); if (fr) test(fr, fr.x, fr.z, .5, 2.5, () => ({ kind: 'feast', label: `Start the feast (${skilled('cook') ? 2 : 4} hot meals)` }), -1.5); }
}
function useCamp(t) {
  if (t.kind === 'station') return useStation(t.o.st); if (t.kind === 'trader') return openTrade(); if (t.kind === 'feast') return startFeast(t.o);
  if (t.o.x) { S.xmark = null; syncProps(); if (!relic()) give({ gold: 8 }); give({ gold: 2, copper: 3 }); return save(); } const f = t.o.f, s = stepOf(f); nextStep(f); play('lid'); if (!f.q.done) say(`Go back and tell ${f.name}`); page(...s.page, f.q.done ? '' : `Tell ${f.name} what you found.`);
}
function talkMind(f) {                           // the part of the talk screen about their own life
  if (f.down || !f.met) return ''; let h = ''; const r = S.row, btn = (a, t, off) => `<button data-a="${a}"${off ? ' disabled' : ''}>${t}</button>`;
  if (inRow(f)) { const R = ROWS[r.k]; h += `<div class="mind"><h3>An argument</h3><p>${rowText(R.t, r)}</p><div class="opts">${btn('row-a', 'Tell them: ' + rowText(R.a, r))}${btn('row-b', 'Tell them: ' + rowText(R.b, r))}${btn('row-c', `${R.c} (${costText(R.cost)})`, !can(R.cost))}</div></div>`; }
  if (f.tal) h += `<p class="tal">${icon(TALENT[f.tal].icon)}<span><b>${TALENT[f.tal].name}.</b> ${f.trust >= 60 ? `${f.name} ${TALENT[f.tal].does}.${S.stations[f.tal] ? '' : ' That starts once the camp has its first hut.'}` : `With more trust, ${f.name} ${TALENT[f.tal].does}.`}</span></p>`;
  if (friend(f)) { const Q = questOf(f), s = stepOf(f); if (!f.q) h += `<div class="opts">${btn('q-ask', 'Ask what is on their mind')}</div>`; else if (s) h += `<div class="mind"><h3>${Q.name}</h3><p>${s.say || Q.ask}</p>${s.bring ? `<div class="opts">${btn('q-give', `Hand over ${costText(s.bring)}`, !can(s.bring))}</div>` : `<p class="hint">${s.lead !== undefined ? (f.fol ? `${s.line}. They are following you.` : `${s.line}. Ask them to follow you first.`) : `${s.line}. It is on your compass.`}</p>`}</div>`; else h += `<p class="tal">${icon('star')}<span><b>Friend for life.</b> ${Q.name}: done.</span></p>`; } return h;
}
function mindTap(a) { const f = talkF; if (a === 'q-ask' && !f.q) startQuest(f); if (a === 'q-give') { const s = stepOf(f); if (s?.bring && can(s.bring)) { pay(s.bring); nextStep(f); } } if (a.startsWith('row-') && S.row) settle(a[4]); f.wordsT = Math.max(f.wordsT, 5); save(); }
const questNow = () => { const f = byName(S.quest); return f && stepOf(f) ? f : folk.find(f => stepOf(f)); };
function campLine() { if (P.x > 500 || sos) return ''; if (S.row) return `${S.row.a} and ${S.row.b} are arguing at camp`; if (S.feast && folk.some(friend)) return `Hold a feast: bring ${skilled('cook') ? 2 : 4} hot meals to the camp fire`; const f = questNow(); if (f && !S.goTo) { const s = stepOf(f), q = goalAt(f); return s.bring ? `${f.name}: ${s.line.toLowerCase()}` : `${s.line}: ${wayWord(q)}`; } return S.xmark ? `X marks the spot: ${wayWord(S.xmark)}` : ''; }
function campMarks(mark) { for (const f of folk) { const q = goalAt(f); if (q) mark('star', '#ffd166', q.x, q.z); } if (S.xmark) mark('x', '#ff5a48', S.xmark.x, S.xmark.z); if (trader) mark('boat', '#e07a3a', trader.x, trader.z); if (sos) for (const f of sos.l) mark('heart', '#ff5a78', f.x, f.z); if (skilled('lookout') && S.stations.lookout && S.pal !== 'macaw') for (const m of monsters) if (!m.sea && !m.dead && m.rise > .2 && far(m, P) < 60) mark('skull', '#ff5a48', m.x, m.z); }
function drawCamp(dt) {
  if (trader) { trader.t += dt; const b = trader.b; b.position.y = Math.sin(trader.t * .9) * .07 - .18; b.rotation.z = Math.sin(trader.t * .7) * .04; animate(trader.r, 0, 0, { armR: Math.sin(trader.t * .5) > .8 ? 2.4 + Math.sin(trader.t * 7) * .3 : .5, foreR: .6, armL: .3, foreL: .8 }); trader.g.visible = P.x < 500; const near2 = far(trader, P) < 6 ? clamp(Math.atan2(Math.sin(Math.atan2(trader.r.g.position.x - P.x, trader.r.g.position.z - P.z) - trader.r.g.rotation.y), Math.cos(Math.atan2(trader.r.g.position.x - P.x, trader.r.g.position.z - P.z) - trader.r.g.rotation.y)), -1, 1) : 0; trader.r.head.rotation.y = lerp(trader.r.head.rotation.y, near2, .1); }
  for (const k of ['st-cook', 'st-smith']) if (props[k]?.fire) flicker(props[k].fire, k === 'st-cook' ? .3 : .22); if (props['st-cook'] && S.pot > 0 && Math.random() < dt * 3) { const s = S.stations.cook; if (far(s, P) < 30) puff(s.x, heightAt(s.x, s.z) + 1, s.z, '#e9e4da', 1, { up: .9, g: -.5, sp: .2, s: .09, life: 1.6 }); }
}
function sitPose(f) { const R = f.rig, k = f.sitK = lerp(f.sitK || 0, f.sit ? 1 : 0, .12); if (k < .02) return; const c = feastT > 0 || songI > 0 && f.sit; R.g.position.y -= .6 * k; R.legL.rotation.x = lerp(R.legL.rotation.x, 1.42, k); R.legR.rotation.x = lerp(R.legR.rotation.x, 1.3, k); R.shinL.rotation.x = lerp(R.shinL.rotation.x, -.75, k); R.shinR.rotation.x = lerp(R.shinR.rotation.x, -.95, k); R.torso.rotation.x = lerp(R.torso.rotation.x, .1, k); if (c) { const w = Math.sin(perf * 7.4 + f.look2 * 2); R.torso.rotation.z = Math.sin(perf * 3.7 + f.look2) * .07 * k; R.head.rotation.z = Math.sin(perf * 3.7) * .1 * k; if (feastT > 0) { R.armL.rotation.x = 1.5 + w * .2; R.armR.rotation.x = 1.5 - w * .2; R.foreL.rotation.x = R.foreR.rotation.x = .7; R.armL.rotation.z = .28 + w * .1; R.armR.rotation.z = -.28 - w * .1; } } else { R.torso.rotation.z = 0; R.head.rotation.z = 0; } }
$('trG').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) buy(+b.dataset.d); }); $('trX').addEventListener('click', () => close());

/* ---------- beyond the horizon: the other islands ---------- */
const plumeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = Math.sqrt(i / 26) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, 30); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } return new THREE.CanvasTexture(c); })();
// S.isle says where you are. An island changes the shape of the land, its colours, plants, sky, water and weather, who walks at night
// and which giant wades ashore on a Red Tide. Everything else, from chopping to the boat, works the same everywhere.
const ISLES = {
  green: {
    name: 'Marsh Key', kind: 'The first island', line: 'Palms, jungle and the Drowned King.', boss: null, flake: 0, water: [1, 1, 1], ember: 0, street: 0, aurora: 0, thirst: 1, seas: 1,
    ground: [[.40, .31, .19], [.68, .56, .375], [.055, .075, .02], [.30, .35, .105], [.045, .032, .018], [.27, .19, .095], [.10, .095, .09], [.47, .44, .40]], sky: {}, hello: 'The sun is up. Gather what you can.', art: ['#3f7fbe', '#c9dde6', '#4e6f35', '#d8c08a']
  },
  ice: {
    name: 'Frost Key', kind: 'The frozen island', line: 'Snow, northern lights and a cold that kills. Stay near a fire.', boss: 'queen', flake: 1, water: [.75, .82, 1.05], ember: 0, street: 0, aurora: 1, thirst: .8, seas: 1,
    ground: [[.30, .34, .38], [.56, .61, .66], [.46, .53, .61], [.72, .77, .82], [.34, .40, .46], [.66, .72, .78], [.13, .17, .22], [.38, .46, .54]], dust: ['#e8f3f8', '#c6dbe6', '#f6fbff'], skip: ['snake', 'lizard'], seaTone: 1,
    sky: { night: { top: '#07182c', hor: '#2b5366', sun: '#a8d8ee', hs: '#6f9fc0', hg: '#5b6f80', far: 135 }, dusk: { top: '#51608f', hor: '#e6b9b0', sun: '#ffb48a', hs: '#b7b3cc', hg: '#8f97a8' }, day: { top: '#5f97c4', hor: '#dbe8ee', sun: '#fff4e4', hs: '#c3d8ea', hg: '#a9bac6', si: 3.1, hi: 1.9, far: 320 } },
    hello: 'The cold here can kill you. Light a fire before dark.', art: ['#5f97c4', '#e4eef3', '#f2f7fa', '#9fb9c8'],
    sayWx: { clear: 'The sky is clearing', cloudy: 'Heavy cloud is rolling in', rain: 'It has started to snow', storm: 'A blizzard! Get warm, and stay warm', fog: 'A white mist is closing in' }
  },
  fire: {
    name: 'Ash Key', kind: 'The burning island', line: 'Rivers of lava, falling ash and a mountain that throws rocks.', boss: 'titan', flake: 2, water: [1.15, .72, .6], ember: 1, street: 0, aurora: 0, thirst: 1.45, seas: 1,
    ground: [[.030, .027, .028], [.125, .115, .112], [.055, .049, .044], [.20, .18, .16], [.030, .022, .018], [.14, .095, .07], [.026, .024, .026], [.145, .13, .125]], dust: ['#5a5350', '#3a3534', '#77706c'], skip: ['sheep', 'deer'],
    sky: { night: { top: '#160b10', hor: '#5a2418', sun: '#ff9a6a', hs: '#8a5a50', hg: '#5a3226', far: 120, si: 1.5 }, dusk: { top: '#4a2f38', hor: '#e8703a', sun: '#ff7a3a', hs: '#b08078', hg: '#7a4a38' }, day: { top: '#6f6a70', hor: '#cfa78c', sun: '#ffd3a0', hs: '#c0aca4', hg: '#80685a', si: 3.6, hi: 2.4, far: 290 } },
    hello: 'The ground is hot. Keep off the lava, and carry water.', art: ['#4a2f38', '#e8703a', '#2c2628', '#ff6a1e'],
    sayWx: { clear: 'The ash is thinning', cloudy: 'Smoke is covering the sun', rain: 'Ash is falling', storm: 'An ash storm, with lightning inside it', fog: 'Smoke is rolling down from the mountain' }
  },
  city: {
    name: 'Salt Key', kind: 'The drowned city', line: 'Broken towers, flooded streets and something long moving between them.', boss: 'storm', flake: 0, water: [.95, .92, .62], ember: 0, street: 1, aurora: 0, thirst: 1, seas: 1.8,
    ground: [[.15, .145, .115], [.38, .36, .29], [.050, .062, .034], [.21, .235, .12], [.075, .078, .062], [.25, .25, .19], [.10, .10, .098], [.37, .36, .33]], dust: ['#a9a591', '#7d7a6a', '#c4bfa8'], skip: ['deer', 'boar'],
    sky: { night: { top: '#0a1a1e', hor: '#29463f', sun: '#a6d8c4', hs: '#6a9488', hg: '#38463c', far: 110 }, dusk: { top: '#4c5b62', hor: '#d9b27a', sun: '#ffb060', hs: '#a9a898', hg: '#6f6a50' }, day: { top: '#6f8f96', hor: '#cdd6c4', sun: '#fff0cc', hs: '#b4c8bc', hg: '#857f62', si: 3.4, far: 270 } },
    hello: 'A whole city, and nobody in it. Not by day.', art: ['#6f8f96', '#cdd6c4', '#5d6a55', '#8d8a7c'],
    sayWx: { clear: 'The sky is clearing', cloudy: 'Clouds are rolling in', rain: 'It has started to rain', storm: 'Thunder is rolling between the towers', fog: 'Fog is filling the streets' }
  }
};
const ISLE_IDS = ['green', 'ice', 'fire', 'city'], RULES = {
  story: { name: 'Story', text: 'Gentle nights. Fewer, weaker monsters', n: .5, dmg: .5, hp: .75, boss: .6, need: .7 },
  survivor: { name: 'Survivor', text: 'The game as it was made to be played', n: 1, dmg: 1, hp: 1, boss: 1, need: 1 },
  nightmare: { name: 'Nightmare', text: 'Half as many again, and they hit much harder', n: 1.5, dmg: 1.45, hp: 1.3, boss: 1.35, need: 1.15 }
};
let isle = 'green', skins = {}; const here = () => ISLES[isle], rules = () => RULES[S.mode] || RULES.survivor;
const KEY0 = JSON.parse(JSON.stringify(KEY)), geo0 = { ...geo }, GIVE0 = Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, { give: t.give, label: t.label }])), NAME0 = PLACES.map(p => p.name), NOTES0 = { ...NOTES };
const WARES = {                                  // what the plants are called and give elsewhere
  ice: { palm: ['Chop pine', { wood: 3, fibre: 1 }], palmB: ['Chop pine', { wood: 3, coconut: 1 }], bush: ['Pick frostberries', { fruit: 3 }] },
  fire: { palm: ['Chop charred palm', { wood: 3, coal: 1 }], palmB: ['Chop charred palm', { wood: 3, coconut: 1 }], tree: ['Chop burnt tree', { wood: 3 }], tall: ['Chop burnt tree', { wood: 3 }], bush: ['Pick emberfruit', { fruit: 3 }] },
  city: { rock: ['Break rubble', { stone: 4 }], basalt: ['Break rubble', { stone: 6 }] }
};
const PLACE_NAMES = {
  ice: ['The frozen lighthouse', 'The plane in the snow', 'The icebound ship', 'The ice tunnel', 'The temple under snow', 'The weather station', 'The whale in the ice', 'The warm spring'],
  fire: ['The ash lighthouse', 'The burnt-out plane', 'The scorched wreck', 'The lava tube', 'The fire temple', 'Wren’s radio mast', 'The boiled whale', 'The mountain’s mouth'],
  city: ['The harbour light', 'The plane in the park', 'The company ship', 'The metro tunnel', 'The cathedral', 'The broadcast tower', 'The museum whale', 'The boiler house']
};
const ISLE_NOTES = {
  ice: {
    b0: ['A bottle, frozen shut', 'If the lamp on Marsh Key is burning again, then somebody has started it, and somebody will come here next.\n\nBring wood. Bring more than you think. The cold on Frost Key is not weather. It belongs to her.\n\nT. Halloran, second keeper', ['light']],
    b1: ['A page from a ration book', 'Nine men, one stove. When the stove goes out we can hear her walking on the ice over our heads.\n\nShe only charges in straight lines. Oskar found that out by standing behind a rock.', ['mast', 'ship']],
    b2: ['A child’s letter', 'Dear Mama, the whale in the ice has its eyes open. I think it is still looking at what it was running from.\n\nI am not cold any more.', ['whale']],
    light: ['The second keeper’s log', 'The company sent the same order here. Put out the lamp. We did, and that night the sea froze from the bottom up.\n\nShe came up through it with her eggs behind her, glowing like lanterns.', []],
    plane: ['Cargo manifest', 'Fur coats, forty. Lamp oil, sixty drums. Bound for seven lighthouses.\n\nSo somebody at home did try to put it right. They got this far.', []],
    ship: ['Carved in the ice', 'WE WERE NOT SUNK. WE WERE KEPT.', []],
    tunnel: ['Marks on the ice wall', 'Eggs, all the way down. Thousands. Each one has a hand in it, curled up like a sleeping child.\n\nThe drowned are not her soldiers. They are her young.', []],
    temple: ['The snow carving', 'A queen with a crown of ice kneels to a king in chains. He gives her the winter to look after.\n\nOn her back, where no armour grows, the carver has cut a small bright star.', []],
    mast: ['Weather log', 'It has been minus nineteen for one hundred and eleven years, in one place, in a circle two hundred metres wide.\n\nWe measured the middle of the circle. It moves.', []],
    whale: ['A tag on the whale', 'Property of the Salt Company Museum. To be collected.\n\nUnder it, in another hand: it was never yours.', []],
    vent: ['Scratched by the spring', 'Warm water, even here. Something burns under all these islands, and it is all one fire.\n\nEast of here you can see the mountain it comes out of.', []]
  },
  fire: {
    b0: ['A bottle, too hot to hold', 'You found my island! It is not a nice one. I have marked the lighthouse for you. The lava moves, so watch your feet.\n\nI will be the one waving.\n\nWren', ['light', 'mast']],
    b1: ['Wren’s notes on giants', 'He is made of the mountain. When he brings his fists down they stick for a bit, like a boot in mud. That is when you hit the hot part.\n\nI have never been brave enough. I just know it.', ['temple']],
    b2: ['A foreman’s last pay slip', 'Paid in full, to the men of the Ash Key works, for the cutting of one chain.\n\nNobody ever came to collect it.', ['vent', 'plane']],
    light: ['The third keeper’s log', 'They tell us the lamps are too dear to run. They tell us there is nothing out there to light.\n\nI asked who was asking. The man from the company was wet through, and it had not rained in a month.', []],
    plane: ['Burnt flight plan', 'Seven lights in a ring. From above it looks like a crown.\n\nOr a lock.', []],
    ship: ['Ship’s orders', 'Take the cut chain to the bottom, in seven pieces, and drop one by each light.\n\nSomebody has written underneath: that is not a burial. That is a seed.', []],
    tunnel: ['Soot on the wall', 'The rock here is still moving. If you put your ear to it you can hear hammering, slow, a long way down.\n\nHe is not angry. He is working.', []],
    temple: ['The fire carving', 'A smith the size of a mountain, making a chain. Each link takes him a hundred years.\n\nHe is crying. The carver has made every tear a little river.', []],
    mast: ['Wren’s logbook', 'Day 1. Everybody is gone. Day 40. I fixed the radio. Day 212. Somebody answered.\n\nThe rest of the page is just your name, over and over, with a small drawing of a boat.', []],
    whale: ['A company ledger', 'Item: one whale, for oil. The oil will not burn.\n\nItem: one lamp, put out. The dark will not stop.', []],
    vent: ['On the rim', 'He made the chain. She keeps the cold. The long one keeps the storm. And the king only wanted to sleep.\n\nWe woke all of them, to save on oil.', []]
  },
  city: {
    b0: ['A bottle with a company seal', 'To shareholders: following the closure of the seven lights, dividends will rise.\n\nSo, unfortunately, will the harbour.', ['light', 'ship']],
    b1: ['A tram ticket', 'It swims through the streets now. It goes under Market Street and comes up in the square.\n\nWhen it rears up, run at the last second. It bites the road and gets its teeth stuck. My brother lived that way, twice.', ['mast', 'tunnel']],
    b2: ['A wedding invitation', 'At the cathedral, at noon, whatever the water is doing.\n\nOn the back: we did it. Everyone came. We could hear it going round and round outside.', ['temple']],
    light: ['The harbour master’s log', 'This was the first lamp they put out and the last one that mattered.\n\nI kept the key. If you are standing here, you are the keeper now.', []],
    plane: ['An evacuation list', 'Four hundred names and one aeroplane. Every name is crossed out but one: CALDER, R., PILOT.\n\nShe took nobody. She said nobody would get in.', []],
    ship: ['The chairman’s cabin', 'I met him once. He came up the steps in a wet coat and asked, very politely, what it would cost to have the lights off.\n\nI named a price as a joke. He paid it in pearls.', []],
    tunnel: ['Painted in the metro', 'THE WATER REMEMBERS WHAT WAS SAID TO IT\n\nand under that, smaller: say sorry', []],
    temple: ['The cathedral window', 'Seven lamps, and under each one something asleep. A king, a queen, a smith, a serpent, and three more that the light does not reach.\n\nThey all look peaceful.', []],
    mast: ['The last broadcast', '“This is Salt Key. The storm is not weather. It has a face. If you can hear this, light something. Light anything.”', []],
    whale: ['A museum card', 'The whales knew first. They always do.\n\nPlease do not touch the exhibit. It has started breathing again.', []],
    vent: ['The boiler man’s chalk', 'Four lamps lit is enough to hold the door. I worked it out. Four, and somebody to mind them.\n\nIt was never seven kings against us. It was seven doors, and we took out the hinges.', []]
  }
};
/* plants and rocks for each island, made the first time they are needed */
const repaint = (g, f) => { const o = g.clone(), a = o.attributes.color.array.slice(), c = new THREE.Color(), p = o.attributes.position; for (let i = 0; i < a.length; i += 3) { c.setRGB(a[i], a[i + 1], a[i + 2]); f(c, p.getY(i / 3), i / 3); a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } o.setAttribute('color', new THREE.BufferAttribute(a, 3)); return o; };
const lumOf = c => c.r * .3 + c.g * .59 + c.b * .11;
function spruce(h, w, tiers, lo) {
  const list = []; for (let t = 0; t < tiers; t++) { const u = t / (tiers - 1), n = lo ? 6 : 8 - Math.round(u * 3), y = lerp(h * .16, h * .93, u), l = w * (1.06 - u * .82); for (let i = 0; i < n; i++) list.push([0, y, 0, i / n * TAU + t * .7, l, .2 - .2 * (1 - u), .16, l * (lo ? .62 : .34), (lo ? ['#8fa5a0', '#d5e2ea', '#7e968f', '#dfeaf0'] : ['#4d6a5c', '#dfeaf0', '#3f5a50', '#cfdfe8'])[(i + t) % 4]], ...(lo ? [] : [[0, y + .16, 0, i / n * TAU + t * .7 + .3, l * .82, .22, .17, l * .3, '#eef5f9']])); } return repaint(fronds(list, lo ? 1 : 2), c => c.setRGB(c.r * .95, c.g * .97, c.b * 1.6));
}
const burnt = (h, r, n, lean) => mk([[G.cyl(r * .3, r, h, n), '#1d1917', [lean * h * .3, h / 2 - .1, 0], [0, 0, -lean], undefined, true, BARK], ...(n < 5 ? [] : [[.45, 1.7, .9], [.6, 1.5, -1], [.72, 1.2, .8], [.84, .9, -.9]].map(([k, l, a], i) => branch(lean * h * k * 1.02 + Math.sin(a) * l * .42, h * k + l * .3, (i % 2 - .5) * l * .7, l * .9, -a, (i % 2 - .5) * 1.4, r * .42)))]);
const cinders = (h, r, seed, lo) => canopy([[0, h, 0, r, r * .55, r, '#3b2b26'], [r * .6, h * .86, .2, r * .6, r * .35, r * .6, '#7a3016'], [-r * .5, h * .8, -.3, r * .55, r * .3, r * .55, '#2a2120']], lo ? 4 : 9, lo ? .8 : .42, 'leaf', seed);
const rubble = (s, col) => mk([[G.box(1.7, .75, 1.2), col, [0, .3, 0], [.12, s, .2], undefined, undefined, STONE], [G.box(1.1, .5, .8), '#77746a', [.6, .75, .2], [.5, s + 1, -.3], undefined, undefined, STONE], [G.box(.7, .5, .6), '#8d3f2c', [-.7, .2, .7], [.2, s, .1], undefined, undefined, STONE], [G.box(.8, .3, .7), col, [-.4, .85, -.3], [-.3, s, .4], undefined, undefined, STONE], ...[0, 1, 2].map(i => [G.cyl(.022, .022, 1.1, 5), '#6b3a24', [.2 + i * .22, 1.1, -.2 + i * .1], [.5 - i * .3, 0, .5 - i * .25], undefined, true, METAL])]);
const SKIN = {
  ice: () => {
    const cold = (c, y) => { const l = lumOf(c); c.setRGB(.40 + l * .7, .50 + l * .7, .82 + l * 1.1); }, snowy = c => { const l = lumOf(c); c.setRGB(.10 + l * .75, .15 + l * .8, .20 + l * .9); }, t = (h, r, n) => mk([[G.cyl(r * .35, r, h, n), '#5b4a40', [0, h / 2 - .1, 0], undefined, undefined, true, BARK]]), o = {};
    for (const [a, h, w, n] of [['palm%1', 5.4, 1.9, 6], ['palm%2', 6.6, 2.1, 7], ['tree%', 6.2, 2.3, 7], ['tall%', 9, 2.7, 9]]) { const N = (x, l) => a.includes('palm') ? `palm${l}${x}${a.slice(-1)}` : a.replace('%', l + x); o[N('T', '')] = t(h, .24, 8); o[N('C', '')] = spruce(h, w, n); o[N('T', 'L')] = t(h, .24, 4); o[N('C', 'L')] = spruce(h, w * 1.04, 4, 1); }
    for (const k of ['bush', 'fibre', 'tuft', 'fern']) o[k] = repaint(geo0[k], cold); o.fruit = repaint(geo0.fruit, c => c.set('#4a78c9')); for (const k of ['rock', 'basalt', 'rockLo', 'basaltLo']) o[k] = repaint(geo0[k], (c, y) => { snowy(c); if (y > .62) c.lerp(PC.set('#eaf3f8'), .85); }); o.drift = repaint(geo0.drift, (c, y) => { if (y > .16) c.lerp(PC.set('#eef5f9'), .7); }); return o;
  },
  fire: () => {
    const char = c => { const l = lumOf(c); c.setRGB(.012 + l * .26, .010 + l * .22, .010 + l * .21); }, ash = c => { const l = lumOf(c); c.setRGB(.05 + l * .5, .045 + l * .44, .04 + l * .4); };
    const o = { palmT1: burnt(4.6, .24, 8, .16), palmC1: cinders(4.5, .8, 21), palmT2: burnt(5.6, .24, 8, .28), palmC2: cinders(5.3, .7, 22), treeT: burnt(5, .32, 9, .05), treeC: cinders(4.6, 1.2, 23), tallT: burnt(7.6, .4, 9, -.06), tallC: cinders(7, 1.4, 24), palmLT1: burnt(4.6, .24, 4, .16), palmLC1: cinders(4.5, .8, 21, 1), palmLT2: burnt(5.6, .24, 4, .28), palmLC2: cinders(5.3, .7, 22, 1), treeLT: burnt(5, .32, 4, .05), treeLC: cinders(4.6, 1.2, 23, 1), tallLT: burnt(7.6, .4, 4, -.06), tallLC: cinders(7, 1.4, 24, 1) };
    for (const k of ['rock', 'basalt', 'rockLo', 'basaltLo', 'drift']) o[k] = repaint(geo0[k], char); for (const k of ['fibre', 'tuft', 'fern']) o[k] = repaint(geo0[k], ash); o.bush = repaint(geo0.bush, c => { const l = lumOf(c); c.setRGB(.10 + l * .8, .03 + l * .25, .02 + l * .12); }); o.fruit = repaint(geo0.fruit, c => c.set('#ffb22e')); return o;
  },
  city: () => { const o = {}, moss = c => { const l = lumOf(c); c.setRGB(l * .62, l * .88, l * .5); }; for (const k of ['treeC', 'treeLC', 'tallC', 'tallLC', 'bush', 'fern', 'tuft']) o[k] = repaint(geo0[k], moss); o.rock = rubble(1, '#8d897c'); o.basalt = rubble(3, '#6f6c66'); o.rockLo = mk([[G.box(1.8, 1, 1.4), '#87837a', [0, .3, 0], [.1, 1, .1], undefined, undefined, STONE]]); o.basaltLo = mk([[G.box(1.8, 1, 1.4), '#6c6963', [0, .3, 0], [.1, 3, .1], undefined, undefined, STONE]]); return o; }
};
function setIsle(k) {
  isle = ISLES[k] ? k : 'green'; const I = here(); Object.assign(geo, geo0, isle === 'green' ? {} : skins[isle] ||= SKIN[isle]());
  for (const t in KEY) { Object.assign(KEY[t], KEY0[t]); for (const [n, v] of Object.entries(I.sky[t] || {})) KEY[t][n] = typeof v === 'string' ? sRGB(v) : v; }
  for (const t in GIVE0) Object.assign(TYPES[t], GIVE0[t]); for (const [t, [label, g]] of Object.entries(WARES[isle] || {})) Object.assign(TYPES[t], { label, give: g });
  I.ground.forEach((c, i) => groundU.uGc.value[i].set(...c)); groundU.uEmb.value = I.ember; groundU.uStreet.value = I.street; U.uWat.value.set(...I.water); U.uAur.value = I.aurora; seabed.material.color.set({ green: '#1d5a66', ice: '#1c4a63', fire: '#2a1f1f', city: '#2f4a38' }[isle]);
  PLACES.forEach((p, i) => p.name = PLACE_NAMES[isle]?.[i] || NAME0[i]); for (const n in NOTES) delete NOTES[n]; Object.assign(NOTES, ISLE_NOTES[isle] || NOTES0); NOTE_IDS.splice(0, 99, ...Object.keys(NOTES)); document.querySelector('#map h2').textContent = I.name; clearIsle();
}
// The land itself. h is the height the first island would have here.
function reshape(x, z, h, r) {
  if (isle === 'ice') { const f0 = peaks[0], out = -(x * f0.x + z * f0.z) / (Math.hypot(x, z) * 52 || 1); h = h > 6 ? 6 + (h - 6) * 1.16 : h; const f = noise(x * .055 + 210, z * .055), n = smooth(.60, .66, f) * smooth(-1.4, -2.6, h) * smooth(1.42, 1.3, r) * smooth(.93, .8, out); return n > 0 ? lerp(h, .5 + noise(x * .2, z * .2) * .35, n) : h; }        // flat floes of ice you can climb onto
  if (isle === 'fire') return h > 8 ? 8 + (h - 8) * 1.1 : h;
  if (isle === 'city') { h = h > 3 ? 3 + (h - 3) * .52 : h; return Math.max(h, -2.5 - smooth(1.06, 1.24, r) * 8); }                                          // low ground, and a wide drowned shelf
  return h;
}
const streetAt = (x, z) => { const q = v => Math.abs(((v / BLOCK) % 1 + 1.5) % 1 - .5) * BLOCK; return Math.min(q(x), q(z)); }, BLOCK = 27;

/* things that belong to one island: lava, towers, smoke */
let isleG = null, lavaCells = new Map(), lavaPts = [], blocks = [], smog = [], lavaMat = null, winMat = null, stirIn = 50, burnT = 0;
function clearIsle() { isleG = null; lavaCells = new Map(); lavaPts = []; blocks = []; smog = []; stirIn = rand(45, 80); for (const l of lobs) scene.remove(l.m); lobs = []; for (const p of patches) scene.remove(p.m); patches = []; }
const lavaKey = (x, z) => Math.round(x) * 1000 + Math.round(z), onLava = (x, z) => x < 500 && lavaCells.has(lavaKey(x, z));
const LAVA = `float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}`;
const lavaM = () => lavaMat ||= new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uHor: U.uHor, uNear: U.uNear, uFar: U.uFar, uT: { value: 0 } }, vertexShader: 'attribute vec3 lv;varying vec3 q;varying vec3 w;void main(){q=lv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uT,uNear,uFar;uniform vec3 uHor;varying vec3 q,w;${LAVA}void main(){vec2 p=vec2(q.x*1.3,q.y*.75-uT*.55);float a=n(p*1.2)+.5*n(p*2.9+3.)+.25*n(p*6.1);float e=abs(q.x)/max(q.z,.01);float c=smoothstep(1.16,.72,a+smoothstep(.55,1.,e)*.75);vec3 col=mix(vec3(.075,.03,.028),mix(vec3(.95,.18,.02),vec3(1.,.86,.36),smoothstep(.78,.36,a+e*.25)),c);gl_FragColor=vec4(mix(col,uHor,smoothstep(uNear,uFar,distance(cameraPosition,w))*.5),1.);}` });
function addIsle() {                             // after the landmarks have found their places
  if (isle === 'green') return; isleG = new THREE.Group(); world.add(isleG); const own = (g, m, sh = false) => { const o = mesh(g, m, sh); o.userData.own = 1; o.frustumCulled = false; isleG.add(o); return o; }, R = rng(S.seed * 23 + 311);
  const busy = (x, z, pad) => Math.hypot(x - spawn.x, z - spawn.z) < 22 + pad || Math.hypot(x - boat.x, z - boat.z) < 13 + pad || ponds.some(q => Math.hypot(q.x - x, q.z - z) < 11 + pad) || caves.some(c => Math.hypot(c.ex + Math.cos(c.ea) * 4 - x, c.ez + Math.sin(c.ea) * 4 - z) < 9 + pad) || S.lm.slice(0, 9).some(q => q && Math.hypot(q[0] - x, q[1] - z) < 12 + pad);
  if (isle === 'fire') {
    const P0 = [], L0 = [], mark2 = (x, z, r) => { for (let a = -Math.ceil(r); a <= r; a++) for (let b = -Math.ceil(r); b <= r; b++) if (Math.hypot(a, b) <= r) lavaCells.set(lavaKey(x + a, z + b), 1); };
    for (let s = 0, made = 0; s < 40 && made < 6; s++) {        // rivers run downhill from the summit to the sea
      const a0 = R() * TAU; let x = summit.x + Math.cos(a0) * 15, z = summit.z + Math.sin(a0) * 15, dx = Math.cos(a0), dz = Math.sin(a0); const pts = []; let ok = !lavaPts.some(p => Math.hypot(p.x - x, p.z - z) < 13);
      for (let i = 0; i < 260 && ok; i++) { const h = heightAt(x, z); pts.push([x, z, h]); if (h < -.4) break; const gx = heightAt(x - 1.5, z) - heightAt(x + 1.5, z), gz = heightAt(x, z - 1.5) - heightAt(x, z + 1.5), l = Math.hypot(gx, gz) || 1, out = Math.hypot(x, z) || 1; dx = lerp(dx, gx / l + x / out * .5, .22); dz = lerp(dz, gz / l + z / out * .5, .22); const m = Math.hypot(dx, dz) || 1; x += dx / m * 1.1; z += dz / m * 1.1; if (busy(x, z, 1)) ok = pts.length > 45 ? (pts.cut = 1, false) : false; if (lavaPts.some(p => Math.hypot(p.x - x, p.z - z) < 5)) { ok = false; pts.cut = pts.length > 30; } }
      if (pts.length < 30 || !ok && !pts.cut) continue; made++; for (let n = 0; n < 4; n++) for (let i = 1; i < pts.length - 1; i++) for (const k of [0, 1]) pts[i][k] = (pts[i - 1][k] + pts[i][k] * 2 + pts[i + 1][k]) / 4; const W = i => (1.15 + noise(i * .11, s) * 1.1) * Math.min(1, .35 + i / 8) * (pts.cut ? Math.min(1, (pts.length - i) / 12) : 1);
      const row = i => { const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, w = W(i); return [-1, -.33, .33, 1].map(k => { const X = x + nx * w * k, Z = z + nz * w * k; return [X, heightAt(X, Z) + (Math.abs(k) > .9 ? .03 : .17), Z, k * w, i * 1.1, w]; }); };
      let a = row(0); for (let i = 1; i < pts.length; i++) { const b = row(i); for (let k = 0; k < 3; k++) for (const q of [a[k], b[k], a[k + 1], a[k + 1], b[k], b[k + 1]]) { P0.push(q[0], q[1], q[2]); L0.push(q[3], q[4], q[5]); } a = b; const [x, z, h] = pts[i]; if (W(i) > .5) mark2(x, z, W(i) * .72); if (i % 5 === 0) { lavaPts.push({ x, z, y: h, w: W(i) }); clearRes(x, z, W(i) + 1.3); } }
    }
    for (let i = 0, k = 0; i < 300 && k < 7; i++) { const a = R() * TAU, d = 50 + R() * 135, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z), r = 2.4 + R() * 2.2; if (h < 1.8 || h > 20 || slopeAt(x, z) > .3 || busy(x, z, r) || lavaPts.some(p => Math.hypot(p.x - x, p.z - z) < 16)) continue; k++; clearRes(x, z, r + 1.5); flatten(x, z, r + .6, r + 5); const y = heightAt(x, z) + .1; for (let j = 0; j < 26; j++) { const p = (t, q) => { const b = t / 26 * TAU, w = r * q * (.86 + noise(Math.cos(b) * 2 + k * 9, Math.sin(b) * 2) * .3); return [x + Math.cos(b) * w, y, z + Math.sin(b) * w, q * r, b * 2, r]; }; for (const q of [[x, y, z, 0, 0, r], p(j + 1, .96), p(j, .96)]) { P0.push(q[0], q[1], q[2]); L0.push(q[3], q[4], q[5]); } } mark2(x, z, r * .85); lavaPts.push({ x, z, y, w: r }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setAttribute('lv', new THREE.Float32BufferAttribute(L0, 3)); own(g, lavaM());
    for (let i = 0; i < 11; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: plumeTex, color: i % 3 ? '#3a3130' : '#a8522a', transparent: true, depthWrite: false, opacity: .5, fog: false })); isleG.add(s); smog.push({ s, u: i / 11, a: R() * 6 }); }
  }
  if (isle === 'city') addCity(R, busy, own);
  if (isle === 'ice') { const p = []; for (let i = 0, k = 0; i < 1500 && k < 60; i++) { const a = R() * TAU, d = 95 + R() * 105, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z); if (h > 1.2 || h < -5 || busy(x, z, 1)) continue; k++; const s = .7 + R() * 1.7; for (let j = 0; j < 3; j++) p.push([G.cone(.42 * s, (1.6 + j * .5) * s, 6), ['#9cc9de', '#c4e2ee', '#7fb2cc'][j], [x + Math.cos(j * 2.1 + a) * .5 * s, h + .5 * s, z + Math.sin(j * 2.1 + a) * .5 * s], [Math.sin(j * 2 + a) * .4, j, Math.cos(j * 2 + a) * .4], undefined, undefined, METAL]); gridAdd({ x, z, rad: .75 * s, solid: 1 }); clearRes(x, z, 1.2 * s); } own(mk(p), vc, true).castShadow = false; }
}
function addCity(R, busy, own) {
  const wall = ['#9a9688', '#857f72', '#a39a86', '#76786f', '#8f7f6e'], P1 = [], WN = [], free = (x, z, r) => !(S.lm[9] && (() => { const [a, b, c, d] = S.lm[9], ex = c - a, ez = d - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez), 0, 1); return Math.hypot(a + ex * t - x, b + ez * t - z) < r; })()), R2 = rng(S.seed * 41 + 77);
  for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) {
    const x = (i + .5) * BLOCK + (R() - .5) * 3, z = (j + .5) * BLOCK + (R() - .5) * 3, w = 7 + R() * 4, d = 7 + R() * 4, tall = R(), tilt = (R() - .5) * .07, skip = R(), hs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => heightAt(x + a * w / 2, z + b * d / 2)), lo = Math.min(...hs), hi = Math.max(...hs);
    if (skip > .8 || Math.hypot(x, z) > 208 || lo < -6 || hi > 7 || hi - lo > 2.6 || busy(x, z, 6) || Math.hypot(x - summit.x, z - summit.z) < 30 || !free(x, z, 11)) continue;
    const f = hi < -.5 ? 4 + Math.floor(tall * 7) : 2 + Math.floor(tall * tall * 8), H1 = f * 3.1 + 1.2, y0 = lo - .6, c = wall[Math.floor(R() * 5)], c2 = mixC(c, '#3b3d36', .45), top = y0 + H1, lean = Math.abs(tilt) > .026, X = [];     // a few lean too far to go into
    const wet = hi < -.72, fy = lean ? y0 : wet ? -.72 : hi + .1, n = lean ? 1 : Math.max(2, Math.round((y0 + f * 3.1 - fy) / 3.1)), T = lean ? top : fy + n * 3.1, by = lean ? 0 : fy, bx = lean ? [0, 0] : [x, z];
    for (let k = 0; k < 4; k++) { const a = k % 2 ? 1 : -1, b = k > 1 ? 1 : -1, q = R() * 3.2 + .4, tw = (R() - .5) * .16; X.push(lean ? [G.box(w * .34, q, d * .34), c, [x + a * w * .33, T + q / 2 - .2, z + b * d * .33], [tilt + tw, 0, tilt], undefined, undefined, STONE] : [G.box(k ? .3 : w * .3, q * .7, k ? d * .3 : .3), c, [a * (w / 2 - (k ? .15 : w * .15)), T - by + q * .35, b * (d / 2 - (k ? d * .15 : .15))], [tw * .4, 0, 0], undefined, undefined, STONE]); }           // the broken crown
    for (let k = 0; k < 3; k++) { const l = 2 + R() * 2, u = (R() - .5) * .7, v = (R() - .5) * .7, p = (R() - .5) * .9, q = (R() - .5) * .9; X.push([G.cyl(.05, .05, l, 5), '#5b3524', lean ? [x + u * w, T + 1.4, z + v * d] : [(u < 0 ? -1 : 1) * (w / 2 - .12), T - by + l * .35, v * d], [p, 0, q], undefined, true, METAL]); }
    for (let k = 0; k < f; k++) for (const [sx, sz, L] of [[0, 1, w], [0, -1, w], [1, 0, d], [-1, 0, d]]) { const m = Math.floor(L / 2.5); for (let q = 0; q < m; q++) { const r = R(); if (!lean) { if (r < .035 && k < n) { const u = (q + .5) / m * L - L / 2; WN.push([G.box(sx ? .05 : .55, .7, sz ? .05 : .55), '#ffffff', [x + (sx ? sx * (w / 2 - .5) : u), fy + 1.5 + k * 3.1, z + (sz ? sz * (d / 2 - .5) : u)]]); } continue; }
      const u = (q + .5) / m * L - L / 2, X1 = x + (sx ? sx * (w / 2 + .03) : u), Z = z + (sz ? sz * (d / 2 + .03) : u), Y = y0 + 2.2 + k * 3.1; X.push([G.box(sx ? .07 : 1.25, r > .8 ? 1 : 1.75, sz ? .07 : 1.25), r > .6 ? '#20292a' : '#131a1b', [X1 + tilt * -.6 * (Y - y0 - H1 / 2), Y, Z + tilt * (Y - y0 - H1 / 2)], undefined, undefined, undefined, METAL]); } }
    if (R() < .7) for (let k = 0; k < 5; k++) { const u = (R() - .5) * w, l = 2 + R() * Math.min(9, H1 - 2), wd = .9 + R() * 1.4, L = lean ? l : Math.min(l, T - by - .5); X.push([G.box(wd, L, .1), ['#4a6335', '#3d552e', '#5d7440'][k % 3], [bx[0] * (lean ? 1 : 0) + u * (lean ? 1 : .86), T - by - L / 2 - (lean ? .3 : 0), (lean ? z : 0) + (k % 2 ? 1 : -1) * (d / 2 + .08)], [lean ? tilt : 0, 0, 0], undefined, undefined, CLOTH]); }                // creepers
    clearRes(x, z, Math.hypot(w, d) / 2 + .9); const h = addHall({ x, z, w: w / 2, d: d / 2, y: fy, n, fh: lean ? H1 : 3.1, solid: lean ? 1 : 0, block: 1, name: `c${i + 8}.${j + 8}`, stairs: !lean, flat: !lean, st: { c, c2, floor: mixC(c, '#5b5346', .5), floorK: STONE, step: mixC(c2, '#8a8474', .3), rail: '#4a3a30', kind: STONE } }); blocks.push({ x, z, w: w / 2, d: d / 2, y: y0, top: T });
    if (lean) { X.push([G.box(w, H1, d), c, [x, y0 + H1 / 2, z], [tilt, 0, tilt * .6], undefined, undefined, STONE]); for (let k = 1; k < f; k++) X.push([G.box(w + .5, .28, d + .5), c2, [x, y0 + k * 3.1 + .7, z], [tilt, 0, tilt * .6], undefined, undefined, STONE]); const m = own(mk(X), vc, true); m.frustumCulled = true; m.receiveShadow = true; continue; }
    h.low = fy - y0 + .3; h.extra = X; for (let k = 1; k < n; k++) for (const [sx, sz, a, b, e, g] of [[w + .4, .2, 0, 1, 0, d / 2 + .1], [w + .4, .2, 0, -1, 0, d / 2 + .1], [.2, d, 1, 0, w / 2 + .1, 0], [.2, d, -1, 0, w / 2 + .1, 0]]) X.push([G.box(sx, .24, sz), c2, [a * e, k * 3.1 - .12, b * g], undefined, undefined, undefined, STONE]);
    const side = [0, 1, 2, 3].map(s => { const [a, b] = atSide(h, { s }, 0, 1.6); return { s, g: heightAt(x + a, z + b) }; }).sort((a, b) => b.g - a.g), s0 = wet ? Math.floor(R2() * 2) * 2 : side[0].s, B0 = bays(h, s0); h.doors.push({ k: 0, s: s0, u: B0[Math.floor(R2() * B0.length)], w: .7 }); if (wet) { const s1 = s0 ^ 1, B1 = bays(h, s1); h.doors.push({ k: 0, s: s1, u: B1[Math.floor(R2() * B1.length)], w: .7 }); }
    const dr = h.doors[0], [da, db] = atSide(h, dr, dr.u, .8); h.low0 = wet ? 0 : Math.max(0, fy - heightAt(x + da, z + db)); furnish(h, R2, TOWN); showHall(h, isleG);
  }
  for (const o of res) if (o.x < 500 && streetAt(o.x, o.z) < 3.3 && o.y < 7.2 && slopeAt(o.x, o.z) < .4 && o.type !== 'drift') { o.gone = 1e9; place(o); gridDel(o); }
  for (let t = 0, k = 0; t < 900 && k < 46; t++) {             // what was left in the streets
    const along = (R() - .5) * 380, line2 = Math.round((R() - .5) * 13) * BLOCK, side = R() < .5, o = (R() < .5 ? -1 : 1) * 2.5, x = side ? along : line2 + o, z = side ? line2 + o : along, h = heightAt(x, z), a = (side ? 1.57 : 0) + (R() - .5) * .5; if (h < -3.5 || h > 8 || slopeAt(x, z) > .35 || busy(x, z, 2) || blocks.some(b => Math.abs(b.x - x) < b.w + 2 && Math.abs(b.z - z) < b.d + 2)) continue; k++; const kind = k % 5, c = Math.cos(a), s = Math.sin(a), at = (u, v, w) => [x + u * c + w * s, h + v, z - u * s + w * c], rot = [0, a, 0];
    if (kind < 2) { const col = ['#8a3b2a', '#4d6a72', '#a08a4a', '#5b5e58'][k % 4]; P1.push([G.box(1.75, .62, 4), col, at(0, .62, 0), rot, undefined, undefined, METAL], [G.box(1.5, .6, 2), '#1b2224', at(0, 1.15, .2), rot, undefined, undefined, METAL], [G.box(1.54, .08, 1.8), col, at(0, 1.48, .2), rot, undefined, undefined, METAL], ...[-1, 1].flatMap(q => [-1.25, 1.25].map(w => [G.cyl(.36, .36, .22, 12), '#191817', at(q * .84, .34, w), [1.57, a + 1.57, 0], undefined, undefined, CLOTH]))); gridAdd({ ...{ x: at(0, 0, .95)[0], z: at(0, 0, .95)[2] }, rad: 1, solid: 1 }); gridAdd({ x: at(0, 0, -.95)[0], z: at(0, 0, -.95)[2], rad: 1, solid: 1 }); }
    else if (kind === 2) { P1.push([G.box(2.5, 2.1, 9), '#a8432e', at(0, 1.6, 0), [.03, a, .06], undefined, undefined, METAL], [G.box(2.56, .8, 8.2), '#161d1f', at(0, 2.05, 0), [.03, a, .06], undefined, undefined, METAL], [G.box(2.5, .16, 9), '#d8cfae', at(0, 2.72, 0), [.03, a, .06], undefined, undefined, METAL]); for (const w of [-3.4, -1.7, 0, 1.7, 3.4]) gridAdd({ x: at(0, 0, w)[0], z: at(0, 0, w)[2], rad: 1.4, solid: 1 }); clearRes(x, z, 4.5); }   // a tram
    else { const b = (R() - .5) * .5; P1.push([G.cyl(.07, .11, 5.4, 7), '#3e4a44', at(0, 2.6, 0), [b, a, b], undefined, true, METAL], [G.cyl(.05, .05, 1.5, 6), '#3e4a44', at(.7, 5.2, 0), [0, a, 1.45], undefined, true, METAL], [G.box(.55, .16, .24), '#2c3431', at(1.4, 5.15, 0), rot, undefined, undefined, METAL]); gridAdd({ x, z, rad: .3, solid: 1 }); } clearRes(x, z, 2.2);
  }
  const m = own(mk(P1), vc, true); m.receiveShadow = true; if (WN.length) own(mk(WN), winMat ||= new THREE.MeshBasicMaterial({ color: '#9fe8d0', fog: true }));
}
const blockAt = (x, y, z, pad = 0) => blocks.some(b => Math.abs(x - b.x) < b.w + pad && Math.abs(z - b.z) < b.d + pad && y < b.top + 1.5) || halls.some(h => !h.block && Math.abs(x - h.x) + Math.abs(z - h.z) < h.lim + pad + 4 && y < h.top + 1.5 && inside(h, x, z, pad));

/* things that fly and land: ice, lava bombs and lightning. Each marks the ground first. */
let lobs = [], patches = []; const lobGeo = {}, circG = [new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.RingGeometry(.92, 1, 32).rotateX(-Math.PI / 2)], circM = [tell('#ee3a22'), tell('#ffb09a')]; circM[0].opacity = .36;
const lobMesh = k => mesh(lobGeo[k] ||= k === 'ice' ? mk([[G.cone(.34, 2.1, 6), '#bfe6f4', [0, 0, 0], [3.14, 0, 0], undefined, undefined, METAL], [G.cone(.2, 1.3, 5), '#8cc6de', [.3, .3, .1], [3.3, 0, .3], undefined, undefined, METAL]]) : mk([[lumpy(G.ico(.8, 1), .35, 3), '#2c2220', [0, 0, 0], undefined, undefined, 2, STONE]]), vc, false);
function lob(o) {                                // o: from x0 y0 z0 to x z in L seconds, r wide, dmg, kind, what it is called
  const g = new THREE.Group(), y = Math.max(0, heightAt(o.x, o.z)), c = new THREE.Group(); c.add(new THREE.Mesh(circG[0], circM[0]), new THREE.Mesh(circG[1], circM[1])); for (const q of c.children) q.renderOrder = 6; c.position.set(o.x, y + .15, o.z); c.scale.set(o.r, 1, o.r); g.add(c); const l = { up: 7, ...o, y, t: 0, m: g, c }; if (o.kind !== 'bolt' && o.kind !== 'pop') { l.b = lobMesh(o.kind); if (o.kind === 'lava') { const h = new THREE.Mesh(G.ball(.62, 10, 8), glow('#ff6a1e')); h.scale.setScalar(1.12); l.b.add(h); } l.b.scale.setScalar(o.size || 1); g.add(l.b); } scene.add(g); lobs.push(l); return l;
}
function land(l) {
  scene.remove(l.m); const { x, z, r, kind } = l, d = Math.hypot(P.x - x, P.z - z); if (P.x < 500 && d < r && Math.abs(P.y - l.y) < 3.5 && !P.ride) { if (P.safe > 0) perfect(); else { hurtPlayer(l.dmg, { name: l.what, x, z }); if (kind === 'ice') chill(14); if (kind === 'bolt') S.stam = Math.max(0, S.stam - 25); } }
  for (const f of folk) if (f.met && !f.down && !f.inn && Math.hypot(f.x - x, f.z - z) < r) hurtFolk(f, l.dmg * .5, { x, z });
  if (kind === 'ice') { puff(x, l.y + .4, z, ['#e8f6fb', '#a9d8ea', '#ffffff'], 18, { up: 5, sp: 5, s: .13 }); play('metal', { x, z }, .9, 2.1); } else if (kind === 'bolt') { boltAt(x, z); puff(x, l.y + .3, z, ['#d9efff', '#ffffff'], 16, { lit: 1, up: 5, sp: 6, s: .09 }); } else { puff(x, l.y + .4, z, ['#ffb52e', '#ff5a1a', '#3a2c28'], 22, { lit: 1, up: 6, sp: 5, s: .15 }); play('stomp', { x, z }, 1.2, .9); play('ignite', { x, z }, 1); if (l.stay) patch(x, z, r * .75, l.stay); } if (!calm && d < 22) shake = Math.max(shake, .22);
}
function patch(x, z, r, t) {                     // ground that keeps burning
  if (x > 500 || heightAt(x, z) < -.1) return; if (patches.length > 9) { scene.remove(patches[0].m); patches.shift(); } const n = 22, P0 = [], L0 = [], v = (i, q) => { const a = i / n * TAU, w = r * q * (.8 + Math.sin(a * 3 + x) * .14), X = x + Math.cos(a) * w, Z = z + Math.sin(a) * w; return [X, heightAt(X, Z) + .09, Z, q * r, a * 2 + x, r]; }; for (let i = 0; i < n; i++) for (const q of [[x, heightAt(x, z) + .16, z, 0, x, r], v(i + 1, 1), v(i, 1)]) { P0.push(q[0], q[1], q[2]); L0.push(q[3], q[4], q[5]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setAttribute('lv', new THREE.Float32BufferAttribute(L0, 3)); const m = new THREE.Mesh(g, lavaM()); m.frustumCulled = false; scene.add(m); patches.push({ x, z, r, t, m });
}
function boltAt(x, z) {                          // one stroke of lightning, exactly here
  const y0 = Math.max(0, heightAt(x, z)), a = view.yaw, rx = Math.cos(a), rz = -Math.sin(a), o = [], w = .28; let px = rand(-7, 7), py = 60; for (let i = 1; i <= 14; i++) { const q = i === 14 ? 0 : px * .8 + rand(-3, 3), y = lerp(60, y0, i / 14), v = (u, h) => [x + rx * u, h, z + rz * u]; o.push(...v(px - w, py), ...v(px + w, py), ...v(q + w, y), ...v(px - w, py), ...v(q + w, y), ...v(q - w, y)); px = q; py = y; } boltG.attributes.position.array.set(o); boltG.attributes.position.needsUpdate = true; wx.flash = 1; play('clap1', { x, z }, 1.1, 1.1);
}
const chill = n => { if (isle === 'ice') S.heat = Math.max(0, S.heat - n * (S.has.furs ? .4 : 1)); };
function scorch(d, why) { S.hp -= d; P.hurt = Math.max(P.hurt, .7); cause = why; if ((burnT -= .016) < 0) { burnT = .5; sfx.hurt(); play('sizzle', null, .9); } }
function stepIsle(dt) {
  for (const l of lobs) if ((l.t += dt / l.L) >= 1) { l.done = 1; land(l); if (mode !== 'play') return; } if (lobs.some(l => l.done)) lobs = lobs.filter(l => !l.done);
  for (const p of patches) { p.t -= dt; if (P.x < 500 && P.ground && !(P.safe > 0) && Math.hypot(P.x - p.x, P.z - p.z) < p.r * .8) scorch(dt * 14, `${who || 'You'} burned`); if (p.t <= 0) scene.remove(p.m); } if (patches.some(p => p.t <= 0)) patches = patches.filter(p => p.t > 0);
  if (P.x > 500) return;
  if (isle === 'fire') {
    if (!P.car && !P.fly && !P.ride && P.y - heightAt(P.x, P.z) < .3 && onLava(P.x, P.z)) { scorch(dt * 26, `${who || 'You'} walked into the lava`); if (Math.random() < dt * 30) puff(P.x, P.y + .2, P.z, ['#ffb52e', '#ff5a1a'], 2, { lit: 1, up: 3, s: .08 }); if (!S.burned) { S.burned = 1; say('Lava! Jump over it, or go round'); } }
    if (!king && !S.lit && (stirIn -= dt) < 0) { stirIn = rand(70, 130); stirs = 6; say('The mountain is throwing rocks. Watch the ground'); play('kingUp', null, .7, 1.3); if (!calm) shake = .7; } if (stirs > 0 && (stirT -= dt) < 0) { stirT = rand(.5, 1.1); stirs--; const a = rand(TAU), d = rand(1, 13); lob({ x0: summit.x, y0: summit.y + 6, z0: summit.z, x: P.x + Math.cos(a) * d, z: P.z + Math.sin(a) * d, L: 2.3, r: 2.4, dmg: 16, up: 30, kind: 'lava', what: 'falling rock', stay: 5, size: 1.1 }); }
  }
  if (isle === 'ice') {
    const home = shackAt(P.x, P.z), fire = fires.some(f => f.fuel > 0 && Math.hypot(f.x - P.x, f.z - P.z) < 6.5), spring = S.lm && Math.hypot(P.x - S.lm[7][0], P.z - S.lm[7][1]) < 8, warm = fire || spring || P.fed > 0, day = !isNight(); let v = warm ? 11 : P.swim ? -6.5 : home && !home.open || inHall ? 2.2 : (day ? S.heat < 65 ? .45 : -.1 : -.95) - wx.r * (S.wx === 'storm' ? 1.5 : .45); if (v < 0) v *= (S.has.furs ? .35 : 1) * (S.torch ? .6 : 1) * rules().need; const was = S.heat; S.heat = clamp(S.heat + v * dt, 0, 100);
    if (was >= 30 && S.heat < 30) say(S.has.furs ? 'The cold is getting through. Find a fire' : 'You are freezing. Get to a fire, or make a fur coat'); if (S.heat <= 0) { S.hp -= dt * 1.9; P.hurt = Math.max(P.hurt, .35); cause = `${who || 'You'} froze`; } if (Math.random() < dt * .9 && !P.swim) puff(P.x - Math.sin(P.face) * .25, P.y + 1.55, P.z - Math.cos(P.face) * .25, '#eef6fa', 2, { up: .5, g: -.4, sp: .4, s: .045, w: .03, life: 1 });
  }
}
let stirs = 0, stirT = 0;
function drawIsle(dt, list) {                    // moves whether or not the game is paused
  for (const l of lobs) { const u = Math.min(1, l.t); l.c.children[0].scale.setScalar(Math.max(.05, u)); if (l.b) { l.b.position.set(lerp(l.x0, l.x, u), lerp(l.y0, l.y, u) + Math.sin(u * 3.14) * l.up, lerp(l.z0, l.z, u)); l.kind === 'ice' ? l.b.rotation.set(0, perf * 6, (1 - u) * 1.6) : l.b.rotation.set(perf * 5, perf * 4, 0); if (l.kind === 'lava' && Math.random() < dt * 25) puff(l.b.position.x, l.b.position.y, l.b.position.z, ['#ffb52e', '#6a4a40'], 1, { lit: 1, up: 1, g: -1, s: .16 }); } }
  if (lavaMat) lavaMat.uniforms.uT.value = perf; if (winMat) winMat.color.set('#0f1716').lerp(PC.set(Math.sin(perf * 1.7) > -.9 ? '#a4f0d4' : '#5fa890'), 1 - U.uDay.value); if (isle === 'green') return;
  if (lavaPts.length && P.x < 500) { let b = null, bd = 26; for (const p of lavaPts) { const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < bd) { bd = d; b = p; } } if (b) { list.push([b.x, b.y + 1.4, b.z, 34]); if (Math.random() < dt * 7) puff(b.x + rand(-1, 1), b.y + .3, b.z + rand(-1, 1), ['#ffb52e', '#ff6a1f'], 1, { lit: 1, up: 2.2, g: -.6, sp: .6, s: .045, life: 1.8 }); } }
  for (const p of smog) { p.u = (p.u + dt * .035) % 1; const u = p.u, s = 9 + u * 46; p.s.position.set(summit.x + Math.cos(p.a) * u * 9 + u * u * 40, summit.y + 4 + u * 62, summit.z + Math.sin(p.a) * u * 9); p.s.scale.set(s, s, 1); p.s.material.opacity = .62 * smooth(0, .1, u) * (1 - smooth(.5, 1, u)); p.s.visible = P.x < 500; }
}
const DUST = new Set(['#cdb583', '#8f7a55', '#6f5a40', '#f1d9a2', '#c9a86c', '#e6cc92', '#cdb88c', '#d9c08c', '#7d8a55']), dusty = c => { const d = here().dust; if (!d) return c; return Array.isArray(c) ? c.some(q => DUST.has(q)) ? d : c : DUST.has(c) ? d[0] : c; };

/* ---------- what walks at night on the other islands ---------- */
const NIGHT = {                                  // [name, health, speed, damage] for each of the three kinds, on each island
  ice: { zombie: ['frozen sailor', 1.1, .92, 1], crawler: ['ice crawler', 1, 1.08, 1], brute: ['frost troll', 1.15, .95, 1.1] },
  fire: { zombie: ['cinder', .85, 1.15, 1], crawler: ['magma crawler', .9, 1, .9], brute: ['slag brute', 1.2, .9, 1.1] },
  city: { zombie: ['drowned diver', 1.3, .9, 1.1], crawler: ['lantern crab', 1.1, 1, .9], brute: ['barnacle hulk', 1.4, .85, 1.15] }
};
const FOES = {
  ice: { king: 'The Rime Queen', it: 'her', piece: 'the Rime Queen', waves: ['The frozen walk in from the ice', 'Her crawlers, over the walls', 'The Rime Queen'], trophy: 'queen', rate: 1.45, back: 'The Queen goes back under the ice. She will return.', call: 'The Queen comes with the third wave', how: 'Dodge her charge, then hit her glowing back', win: 'The Queen falls' },
  fire: { king: 'The Cinder Colossus', it: 'him', piece: 'the Colossus', waves: ['The burnt walk down from the mountain', 'Magma crawlers, over the walls', 'The Cinder Colossus'], trophy: 'titan', rate: .8, back: 'The Colossus sinks into the rock. He will return.', call: 'The Colossus comes with the third wave', how: 'When his fists stick, hit his burning chest', win: 'The Colossus falls' },
  city: { king: 'The Storm Serpent', it: 'it', piece: 'the Serpent', waves: ['Divers are climbing out of the harbour', 'Lantern crabs, over the walls', 'The Storm Serpent'], trophy: 'storm', rate: 1.15, back: 'The Serpent slides back under the streets. It will return.', call: 'The Serpent comes with the third wave', how: 'Make it bite the road, then hit its head', win: 'The Serpent falls' }
};
const foe = () => FOES[isle], waveText = w => foe()?.waves[w] || WAVES[w];
const beastG = {}, dye = (a, b, lo = 0, k = 1) => c => { const l = clamp((lumOf(c) - lo) * k, 0, 1); c.set(a).lerp(PC.set(b), l); };
function reskin(src, f, add = {}, eye) { const o = {}; for (const [n, [g, p, m, up]] of Object.entries(src)) o[n] = n === 'eyes' ? [g, p, eye ? glow(eye) : m, up] : [add[n] ? joinG([repaint(g, f), mk(add[n])]) : repaint(g, f), p, m, up]; return o; }
const shard = (x, y, z, l, r, rx, rz, c = '#bfe4f2') => [G.cone(r, l, 5), c, [x, y, z], [rx, 0, rz], undefined, undefined, METAL];
const helmet = [[G.ball(.185, 18, 14), '#a8763a', [0, .12, -.01], undefined, undefined, true, METAL], [G.cyl(.17, .21, .07, 18), '#8a5f2e', [0, -.045, 0], undefined, undefined, true, METAL], ...[[0, .13, -.175, 0], [.17, .13, -.03, 1.4], [-.17, .13, -.03, -1.4]].flatMap(([x, y, z, a]) => [[new THREE.TorusGeometry(.068, .015, 7, 18), '#c08f4c', [x, y, z], [0, a, 0], undefined, true, METAL], [G.cyl(.062, .062, .02, 16), '#122a26', [x * .98, y, z * .98], [1.57, 0, a], undefined, true, METAL]]), [G.cyl(.03, .03, .06, 10), '#c08f4c', [0, .31, 0], undefined, undefined, true, METAL], ...[0, 1, 2, 3, 4, 5].map(i => blob([Math.sin(i * 1.05) * .2, -.05, Math.cos(i * 1.05) * .2], [.016, .016, .016], '#d8b070', METAL, 6, 5))];
const BEASTS = {
  ice: () => {
    const f = dye('#4d7490', '#eef8fc', .01, 2.2), z = zombieGeos.map((g, i) => reskin(g, dye('#55758c', '#eaf6fb', .01, 2.4), { torso: [shard(-.17, .5, .04, .3, .05, -.3, .7), shard(.18, .47, .06, .24, .045, -.4, -.8), shard(.02, .32, .17, .34, .05, -1.2, .1), ...[-1, 0, 1].map(k => shard(k * .1, .04, -.13, .2, .02, 3.14, 0, '#dff2fa'))], head: [...[-.08, 0, .07].map((x, k) => shard(x, -.1 - k * .01, -.1, .12, .014, 3.14, 0, '#e4f5fc')), shard(.05, .27, .04, .14, .04, -.4, -.3)] }, '#8fe8ff'));
    return { zombie: z, crawler: reskin(crawlerG, f, { torso: [-.36, -.18, 0, .18, .36].flatMap((x, i) => [shard(x, .42 - Math.abs(x) * .4, .16 + Math.abs(x) * .3, .42 - Math.abs(x) * .3, .07, .5, -x * 1.5), shard(x * .8, .4 - Math.abs(x) * .4, .42, .3, .055, .9, -x * 1.6, '#8fcbe2')]) }, '#a8f2ff'), brute: reskin(bruteG, f, { torso: [...[-1, 1].flatMap(s => [shard(s * .62, 1.4, .05, .62, .12, .2, -s * .5), shard(s * .42, 1.48, .2, .5, .1, .6, -s * .2, '#9cd3e8'), shard(s * .78, 1.24, .1, .4, .09, .2, -s * 1)]), ...Array.from({ length: 9 }, (_, i) => blob([Math.sin(i * .7) * .5, 1.12 - Math.abs(i - 4) * .03, -.12 - Math.cos(i * .7) * .3], [.17, .14, .15], '#eef6fa', CLOTH, 9, 7))], head: [...[-2, -1, 0, 1, 2].map(i => shard(i * .055, -.34 + Math.abs(i) * .03, -.32, .26 - Math.abs(i) * .04, .035, 3.14, 0, '#e4f5fc'))] }, '#8fe8ff') };
  },
  fire: () => {
    const f = dye('#2b2220', '#93807a', .02, 1.9), lit = '#ff7a26';
    return { zombie: zombieGeos.map(g => { const o = reskin(g, f, {}, '#ffd070'); o.gl = [mk([...[[-.1, .3, -.115, .15, .4], [.07, .22, -.125, .18, -.5], [0, .12, -.12, .12, 1.2], [.09, .4, -.1, .1, .9], [-.06, .42, -.105, .1, -.6]].map(([x, y, z, l, a]) => [G.box(.016, l, .02), '#ffffff', [x, y, z], [0, 0, a]]), [G.box(.02, .3, .03), '#ffffff', [0, .3, .13], [0, 0, .3]], [G.box(.02, .22, .03), '#ffffff', [.08, .2, .12], [0, 0, -.7]]]), [0, 0, 0], glow(lit), 'torso']; return o; }),
      crawler: (() => { const o = reskin(crawlerG, f, {}, '#ffe08a'); o.gl = [mk([...[-.02, .2, .42].map(z => [G.box(1.02, .05, .035), '#fff', [0, .27, z]]), ...[[-.25, .1], [.25, .1], [-.2, .32], [.2, .32], [0, .52]].map(([x, z]) => [G.ball(.1, 9, 7), '#fff', [x, .25, z], undefined, [1, .7, 1]])]), [0, 0, 0], glow(lit), 'torso']; return o; })(),
      brute: (() => { const o = reskin(bruteG, f, { torso: [...[-1, 1].flatMap(s => [[lumpy(G.ico(.3, 1), .3, 4), '#1d1615', [s * .68, 1.25, .02], undefined, [1, .8, 1], 2, STONE], [lumpy(G.ico(.22, 1), .3, 7), '#2a201d', [s * .4, 1.38, .22], undefined, undefined, 2, STONE]])] }, '#ffe08a'); o.gl = [mk([[G.ball(.2, 12, 10), '#fff', [0, .72, -.36], undefined, [1, 1.1, .5]], ...[[-.24, .9, .3, .6], [.24, .9, .3, -.6], [-.2, .5, .26, -.7], [.2, .5, .26, .7], [0, 1.02, .26, 0], [0, .42, .24, 0]].map(([x, y, l, a]) => [G.box(.035, l, .06), '#fff', [x, y, -.43], [0, 0, a]]), ...[-1, 1].map(s => [G.box(.03, .4, .05), '#fff', [s * .3, .9, .38], [0, 0, s * .5]])]), [0, 0, 0], glow(lit), 'torso']; return o; })() };
  },
  city: () => {
    const f = dye('#2a3a30', '#a3b38c', .02, 1.8), kel = kelp([[-.14, .5, -.12, .4, 1], [.15, .48, -.1, .5, 2], [0, .5, .13, .5, 3]]);
    return { zombie: zombieGeos.map((g, i) => reskin(g, i % 3 === 2 ? dye('#1c2a26', '#8a9a80', .03, 1.3) : dye('#4a3f28', '#c29a5c', .03, 1.7), i % 3 === 2 ? { torso: kel } : { head: helmet, torso: [[G.box(.26, .34, .13), '#7d5a2e', [0, .3, .19], undefined, undefined, undefined, METAL], ...[-1, 1].map(s => [G.cyl(.05, .05, .36, 10), '#a8763a', [s * .08, .3, .27], undefined, undefined, true, METAL]), ...chain([[.05, .5, .24], [.2, .62, .16], [.17, .62, -.02]], .022, .022, '#3a3128', CLOTH, 7), ...kel] }, i % 3 === 2 ? '#a6ffc8' : '#7dffd0')),
      crawler: (() => { const o = reskin(crawlerG, dye('#2a1f22', '#a8584a', .03, 1.4), { torso: chain([[0, .2, -.2], [0, .75, -.35], [0, .95, -.75], [0, .82, -1.0]], .035, .014, '#5d3a34', SHELL, 7) }, '#a6ffe0'); o.gl = [mk([[G.ball(.1, 12, 10), '#fff', [0, .74, -1.02]]]), [0, 0, 0], glow('#8affea'), 'torso']; return o; })(),
      brute: reskin(bruteG, f, { torso: [...barnacles(Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, y = .3 + (i / 34) * 1.05; return [Math.sin(a) * (.42 + .2 * Math.sin(y * 2)), y, .1 + Math.cos(a) * .4, .05 + (i % 4) * .025, Math.cos(a) * 1.2, -Math.sin(a) * 1.2]; }), '#b3ac98'), [new THREE.TorusGeometry(.62, .05, 7, 22), '#6b3a24', [0, .62, .02], [1.45, .1, 0], [1, .85, 1], true, METAL], ...chain([[.5, 1.2, -.3], [.1, .9, -.52], [-.4, .5, -.44]], .045, .045, '#5b3524', METAL, 6), ...kelp([[-.4, 1.2, -.4, 1, 1], [.4, 1.2, -.38, 1.1, 2], [0, 1.1, -.5, .8, 3]])] }, '#a6ffc8') };
  }
};
const isleBeasts = () => beastG[isle] ||= BEASTS[isle]();
function suit(type) { if (isle === 'green') return null; const g = isleBeasts()[type]; return Array.isArray(g) ? pick(g) : g; }
function toughen(m) { const n = NIGHT[isle]?.[m.type]; if (n) { m.name = n[0]; m.hp *= n[1]; m.sp *= n[2]; m.dmg *= n[3]; } m.hp *= rules().hp; m.max = m.hp; m.from = isle; }
function touched(m) {                            // what a blow from one of them adds
  if (!NIGHT[isle] || m.sea || !m.type) return; if (isle === 'ice') chill(m.type === 'brute' ? 26 : 13); if (isle === 'city' && m.type === 'crawler') { S.stam = Math.max(0, S.stam - 40); zap(chestOf(m), V(P.x, P.y + 1.2, P.z)); play('metal', m, .8, 2.2); say('A shock! Your legs have gone'); } if (isle === 'fire' && m.type === 'zombie') scorch(3, `${who || 'You'} burned`);
}
function fallen(m) {                             // and what happens where one falls
  if (isle !== 'fire' || m.sea || m.boar) return; if (m.type === 'zombie' && Math.random() < .55) patch(m.x, m.z, 1.15, 4); if (m.type === 'crawler') { lob({ x: m.x, z: m.z, x0: m.x, y0: m.y, z0: m.z, L: 1.05, r: 2.7, dmg: 20, kind: 'pop', what: 'magma crawler', stay: 3 }); play('tick', m, 1.6, .7); }
}
function slammed(m) {                            // a brute's fists hitting the ground
  const x = m.x - Math.sin(m.face) * 2.2, z = m.z - Math.cos(m.face) * 2.2; if (isle === 'fire') patch(x, z, 1.6, 4.5);
  if (isle === 'ice') for (let i = 1; i < 4; i++) { const a = m.face + (i - 2) * .55; lob({ x0: m.x, y0: m.y + 3, z0: m.z, x: m.x - Math.sin(a) * 5.4, z: m.z - Math.cos(a) * 5.4, L: .95, r: 1.5, dmg: 13, up: 3, kind: 'ice', size: .7, what: 'falling ice' }); }
}

/* ---------- three more giants for the Red Tide ---------- */
// They share the King's place in the code (king, its heart, the health bar), but each moves and opens up in its own way.
const LANE = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -.5), tell('#ee3a22')); LANE.material.opacity = .42; LANE.visible = false; LANE.renderOrder = 6; scene.add(LANE);
const bossG = {}, BOSS = {
  queen: { size: 3.9, r: 3.1, hp: .92, name: 'rime queen', sp: 5.2 }, titan: { size: 4.1, r: 2.9, hp: 1.1, name: 'cinder colossus', sp: 4.4 }, storm: { size: 2.7, r: 2.2, hp: 1, name: 'storm serpent', sp: 11 }
};
function bossRig(kind) {
  if (kind === 'queen') {
    const g = bossG.queen ||= (() => { const o = reskin(crawlerG, dye('#3f668f', '#e6f5fc', .01, 2.4), { torso: [...Array.from({ length: 11 }, (_, i) => { const a = (i - 5) / 5 * 1.25; return shard(Math.sin(a) * .34, .46 + Math.cos(a) * .16, -.36 + Math.abs(a) * .1, i % 2 ? .62 : .42, .05, .25, -a * .8, i % 2 ? '#e6f7fd' : '#94cfe6'); }), ...[-.4, -.2, .2, .4].flatMap(x => [shard(x, .34, .3, .5, .07, .6, -x * 1.8), shard(x * 1.1, .26, .05, .36, .06, .2, -x * 2.6, '#8fcbe2')])] }, '#7af0ff');
      o.ab = [mk([[lumpy(G.ball(.5, 24, 18), .06, 3), '#5f8fae', [0, 0, .42], undefined, [1.05, .85, 1.3], true, SHELL], ...[0, 1, 2, 3].map(i => [new THREE.TorusGeometry(.47 - Math.abs(i - 1.3) * .055, .05, 7, 22), '#c6e4f1', [0, 0, .08 + i * .24], undefined, [1.05, .85, 1], true, SHELL]), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return shard(Math.sin(a) * .46, Math.cos(a) * .38, .5, .3, .05, 1.57 * Math.cos(a) * .4 + .5, -a, '#dff2fa'); })]), [0, .12, .5], undefined, 'torso'];
      o.gl = [mk(Array.from({ length: 22 }, (_, i) => { const y = 1 - i / 21 * 1.6, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4; return [G.ball(.105, 10, 8), '#fff', [Math.cos(a) * r * .46, y * .37 + .03, .46 + Math.sin(a) * r * .56]]; })), [0, 0, 0], new THREE.MeshBasicMaterial({ color: '#58d8ff', fog: false }), 'ab']; return o; })(); return rigFrom(g);
  }
  if (kind === 'titan') {
    const g = bossG.titan ||= (() => { const f = dye('#2a2223', '#84727a', .02, 1.8), rk = (x, y, z, r, s) => [lumpy(G.ico(r, 1), .34, s), s % 2 ? '#352b2c' : '#4a3e40', [x, y, z], [s, s * .7, 0], undefined, 2, STONE], o = reskin(bruteG, f, { torso: [...[-1, 1].flatMap(s => [rk(s * .74, 1.26, .02, .34, 3 + s), rk(s * .5, 1.44, .18, .28, 6 + s), rk(s * .56, .82, .14, .22, 9 + s), rk(s * .3, 1.36, -.26, .16, 12 + s)]), rk(0, 1.42, .34, .3, 15), ...[0, 1, 2, 3, 4].map(i => shard((i - 2) * .22, 1.62 - Math.abs(i - 2) * .05, .32, .62 - Math.abs(i - 2) * .1, .1, .35, -(i - 2) * .25, '#3a2f33'))], armL: [rk(-.05, -.95, .02, .26, 21), rk(0, -1.42, -.05, .25, 22)], armR: [rk(.05, -.95, .02, .26, 23), rk(0, -1.42, -.05, .25, 24)], legL: [rk(0, -.45, -.02, .2, 25)], legR: [rk(0, -.45, -.02, .2, 26)] }, '#ffe6a0');
      const crack = (x, y, z, l, a, w = .05) => [G.cone(w, l, 4), '#fff', [x, y, z], [0, 0, a + (x > 0 ? 3.14 : 0)], [1, 1, .6]]; o.gl = [mk([[G.ball(.27, 18, 14), '#fff', [0, .74, -.36], undefined, [1, 1.05, .55]], crack(-.3, .98, -.4, .42, .7), crack(.3, .98, -.4, .42, -.7), crack(-.28, .46, -.36, .4, -.8), crack(.28, .46, -.36, .4, .8), crack(0, 1.14, -.4, .34, .1), crack(0, .34, -.36, .3, -.1), crack(-.46, .78, -.33, .3, 1.5), crack(.46, .78, -.33, .3, 1.6), crack(-.25, 1, .46, .5, .5), crack(.25, 1, .46, .5, -.5), crack(0, .6, .44, .6, .1)]), [0, 0, 0], new THREE.MeshBasicMaterial({ color: '#ff7a26', fog: false }), 'torso'];
      for (const s of ['L', 'R']) o['g' + s] = [mk([crack(.0, -.5, -.2, .4, .3), crack(.03, -.8, -.17, .3, -.4), crack(0, -1.2, -.22, .3, .2), crack(-.05, -1.5, -.24, .24, 1)]), [0, 0, 0], glow('#ff7a26'), 'arm' + s]; return o; })(); return rigFrom(g);
  }
  const R = seaRig('serpent'), g = bossG.storm ||= (() => { const o = repaint(serpGeo, (c, y) => { const l = lumOf(c); c.setRGB(.03 + l * .5, .06 + l * .85, .10 + l * 1.1); }); return o; })(); R.g.children[0].geometry = g; return R;
}
function raiseBoss(kind) {
  const B = BOSS[kind], G0 = kingGoal(), a0 = Math.atan2(G0.z, G0.x); let x = G0.x + Math.cos(a0) * 30, z = G0.z + Math.sin(a0) * 30; for (let i = 0; i < 60; i++) { const a = a0 + (i % 2 ? 1 : -1) * i * .055, d = 30 - (i % 5) * 1.5, X = G0.x + Math.cos(a) * d, Z = G0.z + Math.sin(a) * d, h = heightAt(X, Z); if (h > (kind === 'storm' ? -3 : -.5) && slopeAt(X, Z) < .8 && Math.hypot(X, Z) < 205 && !blockAt(X, h, Z, 3) && !built.some(b => Math.hypot(b.x - X, b.z - Z) < 9)) { x = X; z = Z; break; } }
  const rig = bossRig(kind), max = kingMax() * B.hp; rig.g.scale.setScalar(B.size); rig.g.rotation.order = 'YXZ'; const face = Math.atan2(x - G0.x, z - G0.z);
  king = { kind, nm: B.name, x, z, y: heightAt(x, z), face, rig, st: 'rise', t: 0, n: 0, max, hp: Math.max(max * .08, max * (S.kHp ?? 1)), chain: 0, side: 1, step: 0, foot: 0, hot: 0, open: 0, phase: 0, next: '', up: 0, tx: x, tz: z, hand: [V(), V()] };
  king.part = { chain: { king: 1, part: 'chain', dead: true, x: 1e6, z: 1e6, y: 0, r: 0 }, heart: { king: 1, part: 'heart', type: 'king', name: B.name, r: B.r, x, z, y: 2, get hp() { return king?.hp; }, get max() { return king?.max; } } };
  if (kind === 'storm') king.pts = Array.from({ length: SPN }, (_, i) => V(x + Math.sin(face) * i * 2, king.y - 6, z + Math.cos(face) * i * 2));
  scene.add(rig.g); if (P.x < 500 && mode === 'play') cine = 4; play('kingUp', null, 1.1, foe().rate); play('stomp', king, 2.4, .6); pop(foe().king); if (!calm) shake = 1; for (const m of monsters) if (!m.sea) m.stun = Math.max(m.stun, 1.5); stepBoss(0);
}
function trample(x, z, r) { let n = 0; near(x, z, 4, o => { if (n < 3 && o.type && !o.gone && !o.fall && o.rad && !TYPES[o.type].pick && Math.hypot(o.x - x, o.z - z) < r) { n++; fell(o, king.x, king.z); } }); }
const roarB = (v = 1) => { play('kingRoar', king, v * 1.1, foe().rate); if (!calm) shake = Math.max(shake, .5); }, openUp = t => { king.open = t; };
function hurtBoss(o, d, far0) {
  const k = king; if (!k || o.dead || ['rise', 'die', 'leave'].includes(k.st)) return; if (S.truth) d *= 1.25; const open = k.open > 0; if (!open) d *= .25; if (far0 && d < 100) d *= .6; k.hot = 1; k.hp -= d; const x = lerp(P.x, o.x, .75), z = lerp(P.z, o.z, .75), y = far0 ? o.y + 1 : P.y + 1.3;
  play(open ? 'hit' : 'metal', { x, z }, open ? 1.3 : 1, open ? .6 : .8); puff(x, y, z, open ? { queen: ['#a8f0ff', '#ffffff', '#3aa0c8'], titan: ['#ffe08a', '#ff7a26', '#3a2420'], storm: ['#bfe3ff', '#ffffff', '#3a6a8a'] }[k.kind] : ['#d8d4c8', '#8a8a88'], open ? 16 : 6, { lit: open ? 1 : 0, sp: 5, up: 4, s: .12, life: .8 }); if (!open && !k.told && !far0) { k.told = 1; say(foe().how); } S.kHp = Math.max(.01, k.hp / k.max);
  if (open && Math.random() < .3) play('kingHurt', king, .7, foe().rate); if (k.hp <= 0) { k.hp = 0; setKing('die'); k.open = 0; roarB(1.1); pop(foe().win); slowT = calm ? 0 : 1.1; wave = null; for (const l of lobs) scene.remove(l.m); lobs = []; kRing.visible = kCirc.visible = LANE.visible = false; k.circ = 0; } else if (k.hp < k.max * .5 && !k.mad) { k.mad = 1; say({ queen: 'She is furious now', titan: 'The mountain is waking up with him', storm: 'The sky is coming down' }[k.kind]); }
}
function stepBoss(dt) {
  const k = king, B = BOSS[k.kind], T = kingGoal(), dx = T.x - k.x, dz = T.z - k.z, d = Math.hypot(dx, dz) || .01, inC = P.x > 500, was = k.t; k.t += dt; k.hot = Math.max(0, k.hot - dt * 4); k.open = Math.max(0, k.open - dt); const on = t => was < t && k.t >= t;
  if (k.kind !== 'storm') { k.y = lerp(k.y, Math.max(-1.6, heightAt(k.x, k.z)), 1 - Math.exp(-dt * 7)); if (!inC && !P.ride && k.st !== 'die' && k.st !== 'leave') { const r = B.r * .8 + PLAYER_R, q = Math.hypot(P.x - k.x, P.z - k.z); if (q < r && q > .01 && P.y < k.y + 5) { P.x = k.x + (P.x - k.x) / q * r; P.z = k.z + (P.z - k.z) / q * r; } } }
  if (k.st === 'rise' && Math.random() < dt * 30) puff(k.x + rand(-4, 4), k.y + .2, k.z + rand(-4, 4), k.kind === 'titan' ? ['#ffb52e', '#ff5a1a', '#3a2c28'] : k.kind === 'queen' ? ['#ffffff', '#cfe6f0'] : ['#a9a591', '#7d8a55'], 4, { up: 9, sp: 4, s: .22, lit: k.kind === 'titan' });
  ({ queen: stepQueen, titan: stepTitan, storm: stepStorm })[k.kind](dt, { d, dx, dz, on, inC, B });
  if (!king) return; if (k.st !== 'die' && k.st !== 'leave') S.kHp = Math.max(.01, k.hp / k.max);
}
const toward = (k, dx, dz, rate, dt) => { k.face = turn(k.face, Math.atan2(-dx, -dz), 1 - Math.exp(-dt * rate)); }, tread = (k, v, dt) => { const ox = k.x, oz = k.z; k.x -= Math.sin(k.face) * v * dt; k.z -= Math.cos(k.face) * v * dt; if (heightAt(k.x, k.z) < -2.6 || blockAt(k.x, k.y, k.z, 1.5)) { k.x = ox; k.z = oz; return false; } return true; };
function stepQueen(dt, { d, dx, dz, on, inC, B }) {
  const k = king, R = k.rig; let sink = 0, tail = 0, spread = 0, claw = .2, v = 0;
  if (k.st === 'rise') { sink = 6 * (1 - smooth(0, 1.6, k.t)); claw = 1.4 * smooth(1, 1.6, k.t); if (on(1.7)) roarB(); if (k.t > 3.4) setKing('walk'); }
  else if (k.st === 'walk') { toward(k, dx, dz, 2.4, dt); if (d > 9) { v = d > 40 ? 11 : B.sp; tread(k, v, dt); } if (!inC && k.t > (k.mad ? .7 : 1.2) && d < 24) { const n = k.n++ % 5; setKing(n === 2 ? 'spit' : n === 4 ? 'brood' : 'aim'); } }
  else if (k.st === 'aim') { if (k.t < .85) toward(k, dx, dz, 6, dt); claw = 1.6; tail = -.15; k.x += Math.sin(perf * 60) * .03; LANE.visible = true; LANE.position.set(k.x, Math.max(k.y, P.y - 1, 0) + .2, k.z); LANE.rotation.y = k.face; LANE.scale.set(5.2, 1, 27 * smooth(0, .8, k.t)); if (on(.5)) play('lurk', k, 1.4, 1.5); if (k.t > (k.mad ? 1.05 : 1.3)) { LANE.visible = false; k.gone = 0; setKing('charge'); play('kingHorn', k, .8, 1.8); } }
  else if (k.st === 'charge') { v = 25; claw = .3; k.gone += v * dt; const ok = tread(k, v, dt); trample(k.x, k.z, 3.4); if (Math.random() < dt * 40) puff(k.x + rand(-2, 2), k.y + .2, k.z + rand(-2, 2), ['#ffffff', '#cfe6f0'], 3, { up: 4, sp: 3, s: .2 }); if (!k.hit && !inC && Math.hypot(P.x - k.x, P.z - k.z) < 3.5 && P.y < k.y + 2.6) { k.hit = 1; if (P.safe > 0) perfect(k); else { hurtPlayer(36, { name: B.name, x: k.x, z: k.z }); chill(20); P.vx *= 2.4; P.vz *= 2.4; } } for (const b of [...built]) if (Math.hypot(b.x - k.x, b.z - k.z) < 3.2 && !b.rammed) { b.rammed = perf; b.k === 'shelter' ? smash(b, 80) : BUILD[b.k].hp < 1e8 && hurtBuild(b, 90); } for (const b of built) if (b.rammed && perf - b.rammed > 2) b.rammed = 0;
    if (k.gone > 25 || !ok) { setKing('stuck'); openUp(k.mad ? 3.8 : 4.6); play('stomp', k, 2, .8); play('crack', k, 1.6, .6); if (!calm) shake = .5; } }
  else if (k.st === 'stuck') { tail = .5 * smooth(0, .4, k.t) * (1 - smooth(4, 4.6, k.t)); spread = 1; claw = -.4 + Math.sin(perf * 16) * .2; if (k.open <= 0) setKing('walk'); }
  else if (k.st === 'spit') { toward(k, dx, dz, 4, dt); claw = 1.2; tail = .2; for (let i = 0; i < (k.mad ? 7 : 5); i++) if (on(.6 + i * .22)) { const a = rand(TAU), q = i ? rand(1.5, 5) : 0; lob({ x0: k.x, y0: k.y + 4, z0: k.z, x: P.x + P.vx * .7 + Math.cos(a) * q, z: P.z + P.vz * .7 + Math.sin(a) * q, L: 1.35, r: 2.1, dmg: 17, up: 8, kind: 'ice', size: 1.3, what: 'shard of ice' }); play('swing', k, 1.6, .7); } if (k.t > 2.8) setKing('walk'); }
  else if (k.st === 'brood') { tail = .35; spread = .6; if (on(.3)) { say('She is laying eggs'); openUp(2.6); } if (on(1.1)) { for (let i = 0; i < (k.mad ? 4 : 3); i++) { const m = addMonster('crawler', k.x + Math.sin(k.face + i - 1) * 6, k.z + Math.cos(k.face + i - 1) * 6); m.brave = 0; } play('splat', k, 1.6, .6); } if (k.t > 2.6) setKing('walk'); }
  else if (k.st === 'die') { sink = 3.2 * smooth(2.6, 4.6, k.t); spread = 1.4 * smooth(0, .8, k.t); tail = -.2; claw = -.6; if (Math.random() < dt * 34) puff(k.x + rand(-3, 3), k.y + rand(0, 3), k.z + rand(-3, 3), ['#a8f0ff', '#ffffff'], 3, { lit: 1, up: 6, sp: 3, s: .18, life: 1.3 }); if (on(1)) play('collapse', k, 1.6, .9); if (k.t > 4.7) return wonNight(); }
  else if (k.st === 'leave') { sink = 6 * smooth(.5, 3, k.t); if (k.t > 3) return dropKing(); }
  LANE.visible = LANE.visible && k.st === 'aim'; k.step += dt * (v ? Math.min(3.4, v * .38) : .5); k.tail = lerp(k.tail || 0, tail, 1 - Math.exp(-dt * 8)); k.sp = lerp(k.sp || 0, spread, 1 - Math.exp(-dt * 8)); k.claw = lerp(k.claw || 0, claw, 1 - Math.exp(-dt * 9)); R.g.position.set(k.x, k.y - sink - k.sp * .7, k.z); R.g.rotation.y = k.face;
  for (let i = 0; i < 6; i++) { const a = Math.sin(k.step * 2.2 + (i % 2 ? 3.14 : 0) + Math.floor(i / 2) * 2), s = i % 2 ? 1 : -1; R['l' + i].rotation.y = a * .35; R['l' + i].rotation.z = Math.max(0, a) * .22 * s + k.sp * .2 * s; } R.c0.rotation.x = R.c1.rotation.x = .3 + k.claw * .7; const by = .55 + Math.sin(k.step * 3) * .02; R.torso.position.y = R.eyes.position.y = by; R.ab.rotation.x = -k.tail - .12 + Math.sin(perf * 2) * .03; const o = k.open > 0 ? 1 : 0; R.gl.children[0].material.color.set(o ? '#aef6ff' : '#2f7fa8').lerp(PC.set('#ffffff'), k.hot * .7 + o * .3 * Math.max(0, Math.sin(perf * 9))); R.ab.scale.setScalar(1 + o * .08 * Math.sin(perf * 9));
  const h = k.part.heart, b = k.st === 'stuck' || k.st === 'brood' ? 2.7 : 1; h.x = k.x + Math.sin(k.face) * b; h.z = k.z + Math.cos(k.face) * b; h.y = k.y + 1.6;
}
function stepTitan(dt, { d, dx, dz, on, inC, B }) {
  const k = king, R = k.rig; let sink = 0, up = 0, down = 0, one = 0, kneel = 0, v = 0; k.circ = 0;
  if (k.st === 'rise') { sink = 13 * (1 - smooth(0, 2.6, k.t)); up = smooth(2, 2.7, k.t); if (on(2.6)) roarB(); if (k.t > 4) setKing('walk'); }
  else if (k.st === 'walk') { toward(k, dx, dz, 1.9, dt); if (d > 6.5) { v = d > 40 ? 9 : B.sp; tread(k, v, dt); } if (!inC && k.t > (k.mad ? .8 : 1.3) && d < 26) { const n = k.n++ % 4; setKing(d > 15 ? 'hurl' : n === 1 ? 'stomp' : n === 3 ? 'hurl' : 'fists'); } }
  else if (k.st === 'fists') { const U0 = k.mad ? 1.35 : 1.6; if (k.t < U0 - .45) { toward(k, dx, dz, 4, dt); const m = Math.min(d, 8.5); k.tx = k.x + dx / d * m; k.tz = k.z + dz / d * m; } up = smooth(0, U0 - .5, k.t); down = smooth(U0 - .12, U0, k.t); up *= 1 - down; if (k.t < U0) { k.circ = 1; kCirc.visible = true; kCirc.position.set(k.tx, Math.max(0, heightAt(k.tx, k.tz)) + .15, k.tz); kCirc.scale.set(4.4, 1, 4.4); kCirc.children[0].scale.setScalar(Math.max(.05, k.t / U0)); } if (on(U0)) { hitAround(k.tx, k.tz, 4.4, 40, B.name); patch(k.tx + rand(-3, 3), k.tz + rand(-3, 3), 2, 6); setKing('kneel'); openUp(k.mad ? 4.2 : 5); } }
  else if (k.st === 'kneel') { down = 1 - smooth(4.6, 5.2, k.t); kneel = down; if (k.open <= 0) { setKing('walk'); if (k.mad) shock(k.x, k.z, 15, 14); } }
  else if (k.st === 'stomp') { up = smooth(0, .9, k.t) * (1 - smooth(1.05, 1.2, k.t)); one = smooth(.3, 1, k.t) * (1 - smooth(1.08, 1.2, k.t)); if (on(1.2) || k.mad && on(2)) { shock(k.x, k.z, 20, 16); play('stomp', k, 2.4, .5); if (!calm) shake = .6; puff(k.x, k.y + .2, k.z, ['#ffb52e', '#ff5a1a', '#3a2c28'], 30, { up: 6, sp: 7, s: .2, lit: 1 }); } if (k.t > 2.6) setKing('walk'); }
  else if (k.st === 'hurl') { toward(k, dx, dz, 3, dt); up = smooth(0, .7, k.t) * (1 - smooth(.8, 1, k.t)); down = .4 * smooth(.85, 1.05, k.t) * (1 - smooth(1.6, 2.2, k.t)); if (on(.95)) { play('swing', k, 3, .4); for (let i = 0; i < (k.mad ? 7 : 4); i++) { const a = rand(TAU), q = i ? rand(3, 8) : 0; lob({ x0: k.x, y0: k.y + 11, z0: k.z, x: P.x + P.vx * .9 + Math.cos(a) * q, z: P.z + P.vz * .9 + Math.sin(a) * q, L: 1.6 + i * .12, r: 2.5, dmg: 20, up: 9, kind: 'lava', size: 1.2, what: 'molten rock', stay: 6 }); } } if (k.t > 2.4) setKing('walk'); }
  else if (k.st === 'die') { kneel = smooth(0, .8, k.t); down = kneel * .7; sink = 9 * smooth(2.4, 5, k.t); if (Math.random() < dt * 40) puff(k.x + rand(-2, 2), k.y + rand(1, 8), k.z + rand(-2, 2), ['#ffe08a', '#ff7a26', '#241a18'], 4, { lit: 1, up: 6, sp: 5, s: .24, life: 1.3 }); if (on(1.2)) play('collapse', k, 1.8, .6); if (k.t > 5) return wonNight(); }
  else if (k.st === 'leave') { sink = 13 * smooth(.5, 3.4, k.t); if (k.t > 3.4) return dropKing(); }
  if (v) { k.step += v * dt * .42; const f = Math.floor(k.step / Math.PI); if (f !== k.foot) { k.foot = f; play('stomp', k, 1.8, .5); if (!calm) shake = Math.max(shake, clamp(.35 - d / 120, 0, .3)); trample(k.x, k.z, 3); puff(k.x, k.y + .1, k.z, ['#5a5350', '#3a3534'], 12, { up: 4, sp: 5, s: .2, w: 1.2 }); } }
  const e = 1 - Math.exp(-dt * 14); k.up = lerp(k.up, up, e); k.dn = lerp(k.dn || 0, down, 1 - Math.exp(-dt * 26)); k.kn = lerp(k.kn || 0, kneel, 1 - Math.exp(-dt * 7)); k.one = lerp(k.one || 0, one, e); const w = Math.sin(k.step); animate(R, v ? .5 : 0, k.step); R.g.position.set(k.x, k.y - sink - k.kn * 1.5, k.z); R.g.rotation.set(0, k.face, 0);
  for (const n of ['armL', 'armR']) { const s = n === 'armL' ? -1 : 1; R[n].rotation.x = -w * .35 * s * (v ? 1 : 0) + k.up * 2.9 + k.dn * 1.25; R[n].rotation.z = -s * (.12 - k.up * .1); } R.torso.rotation.x = k.up * .22 - k.dn * .62; R.head.rotation.x = R.eyes.rotation.x = k.up * .25 - k.dn * .1; const lean2 = R.torso.rotation.x; R.head.position.set(0, 1.95 - Math.max(0, -lean2) * .75, -.62 - Math.sin(-lean2) * .95); R.eyes.position.copy(R.head.position); for (const n of ['armL', 'armR']) { R[n].position.y = 1.95 - Math.max(0, -lean2) * .55; R[n].position.z = -.1 - Math.sin(-lean2) * .95; }
  R.legL.rotation.x += k.kn * 1.1; R.legR.rotation.x += k.kn * -.5 + k.one * .9; const o = k.open > 0 ? 1 : 0; R.gl.children[0].material.color.set(o ? '#ffb040' : '#c8400c').lerp(PC.set('#ffe9b0'), k.hot * .7 + o * .35 * Math.max(0, Math.sin(perf * 9))); R.gl.scale.setScalar(1 + o * .05 * Math.sin(perf * 9)); if (Math.random() < dt * 8) puff(k.x + rand(-2, 2), k.y + rand(2, 9), k.z + rand(-2, 2), ['#ffb52e', '#ff6a1f'], 1, { lit: 1, up: 2, g: -1, s: .1, life: 1.4 });
  const h = k.part.heart, b = o ? 2.4 : .6; h.x = k.x - Math.sin(k.face) * b; h.z = k.z - Math.cos(k.face) * b; h.y = k.y + (o ? 2.4 : 5) - sink;
}
function stepStorm(dt, { on, inC, B }) {         // it swims through the ground as if the streets were water
  const k = king, R = k.rig, p = k.pts, seg = R.seg * B.size, T = kingGoal(), hd = p[0], gnd = (x, z) => Math.max(-.6, heightAt(x, z)), dx = T.x - hd.x, dz = T.z - hd.z, d = Math.hypot(dx, dz) || .01, amp = k.st === 'die' || k.st === 'leave' ? .6 : 2.7; let v = 0, jaw = .1; k.circ = 0; k.x = hd.x; k.z = hd.z; k.y = gnd(k.x, k.z);
  const pose = (tx, ty, tz, arch, rate) => {     // the front third lifts out of the ground from a fixed base, the head at (tx, ty, tz)
    const b = k.base, by = gnd(b.x, b.z) - 1.2, e = 1 - Math.exp(-dt * rate); for (let i = 0; i < 8; i++) { const u = i / 7, w = Math.sin(u * Math.PI); kv[7] ||= V(); kv[7].set(lerp(tx, b.x, u ** 1.3) + w * (b.x - tx) * .1, lerp(ty, by, u ** 1.5) + w * arch, lerp(tz, b.z, u ** 1.3) + w * (b.z - tz) * .1); p[i].lerp(kv[7], e); }
    for (let i = 8; i < SPN; i++) { const q = p[i - 1], s = p[i], X = s.x - q.x, Z = s.z - q.z, l = Math.hypot(X, Z) || 1; s.x = q.x + X / l * seg; s.z = q.z + Z / l * seg; s.y = lerp(s.y, gnd(s.x, s.z) - .6 + Math.sin(perf * 1.5 - i * .9) * 2, 1 - Math.exp(-dt * 4)); } k.face = turn(k.face, Math.atan2(b.x - tx, b.z - tz), 1 - Math.exp(-dt * 6)); };
  if (k.st === 'rise') { k.base ||= { x: k.x, z: k.z }; const u = smooth(0, 1.8, k.t); pose(k.base.x + dx / d * 2, gnd(k.base.x, k.base.z) - 5 + u * 14, k.base.z + dz / d * 2, 1, 6); jaw = .65 * smooth(1.6, 2, k.t); if (on(1.9)) { roarB(); boltAt(k.x + 6, k.z + 6); } if (k.t > 3.8) setKing('swim'); }
  else if (k.st === 'swim') {
    v = d > 40 ? 17 : 11.5; const R0 = 13, c = clamp((d - R0) * .16, -1, 1), gx = -dz / d * k.side + dx / d * c, gz = dx / d * k.side + dz / d * c, want = Math.atan2(-gx, -gz); k.face = turn(k.face, want, 1 - Math.exp(-dt * 2.6)); hd.x -= Math.sin(k.face) * v * dt; hd.z -= Math.cos(k.face) * v * dt; k.step += dt * v * .42; hd.y = lerp(hd.y, gnd(hd.x, hd.z) + 1.1 + Math.sin(k.step) * 1.1, 1 - Math.exp(-dt * 8)); trample(hd.x, hd.z, 2.4);
    for (let i = 1; i < SPN; i++) { const q = p[i - 1], s = p[i], X = s.x - q.x, Z = s.z - q.z, l = Math.hypot(X, Z) || 1; s.x = q.x + X / l * seg * .93; s.z = q.z + Z / l * seg * .93; s.y = lerp(s.y, gnd(s.x, s.z) + .1 + Math.sin(k.step - i * .82) * amp * clamp(i / 3, 0, 1), 1 - Math.exp(-dt * 9)); if (i % 3 === 1 && Math.random() < dt * 5) puff(s.x, gnd(s.x, s.z) + .1, s.z, ['#a9a591', '#7d7a6a'], 2, { up: 3, s: .15 }); }
    if (!inC && k.t > (k.mad ? 1.6 : 2.4) && d < 19) { k.n++; k.base = { x: hd.x, z: hd.z }; setKing(k.n % 3 === 0 ? 'call' : 'rear'); play('lurk', k, 1.6, 1.2); }
  } else if (k.st === 'rear') { const U0 = k.mad ? 1.25 : 1.55; if (k.t < U0 - .4) { const bx = P.x - k.base.x, bz = P.z - k.base.z, l = Math.hypot(bx, bz) || .1, m = Math.min(l, 12); k.tx = k.base.x + bx / l * m; k.tz = k.base.z + bz / l * m; } const l = Math.hypot(k.tx - k.base.x, k.tz - k.base.z) || 1, cx = (k.tx - k.base.x) / l, cz = (k.tz - k.base.z) / l; pose(k.base.x + cx * 2.4, gnd(k.base.x, k.base.z) + 8.6, k.base.z + cz * 2.4, 1.2, 6); jaw = .6 * smooth(.5, 1, k.t); k.circ = 1; kCirc.visible = true; kCirc.position.set(k.tx, gnd(k.tx, k.tz) + .2, k.tz); kCirc.scale.set(3.3, 1, 3.3); kCirc.children[0].scale.setScalar(Math.max(.05, k.t / U0)); if (k.t > U0) { setKing('bite'); play('swing', k, 3, .5); } }
  else if (k.st === 'bite') { pose(k.tx, gnd(k.tx, k.tz) + .75, k.tz, 5, 24); jaw = .5; if (on(.17)) { hitAround(k.tx, k.tz, 3.3, 38, B.name); play('chomp', k, 1.6, .6); } if (k.t > .3) { setKing('stuck'); openUp(k.mad ? 3.6 : 4.5); } }
  else if (k.st === 'stuck') { pose(k.tx + Math.sin(perf * 14) * .2, gnd(k.tx, k.tz) + .7, k.tz + Math.cos(perf * 17) * .2, 4.6, 14); jaw = .25; if (k.open <= 0) { k.side *= -1; if (k.mad && k.n % 2) { setKing('rear'); } else setKing('swim'); } }
  else if (k.st === 'call') { pose(k.base.x, gnd(k.base.x, k.base.z) + 10, k.base.z, .6, 5); jaw = .7; if (on(.4)) { roarB(); say('Lightning! Keep moving'); } for (let i = 0; i < (k.mad ? 12 : 8); i++) if (on(.7 + i * .28)) { const a = rand(TAU), q = i % 3 ? rand(1, 7) : 0, x = P.x + P.vx * .5 + Math.cos(a) * q, z = P.z + P.vz * .5 + Math.sin(a) * q; lob({ x0: x, y0: 40, z0: z, x, z, L: 1.05, r: 2.2, dmg: 20, kind: 'bolt', what: 'bolt of lightning' }); } if (k.t > (k.mad ? 4.4 : 3.6)) setKing('swim'); }
  else if (k.st === 'die') { k.base ||= { x: k.x, z: k.z }; const u = smooth(0, .8, k.t), w = smooth(1, 1.6, k.t); pose(k.base.x + Math.sin(k.face + 1) * 5 * w, gnd(k.base.x, k.base.z) + 9 * u * (1 - w) + .5 - 5 * smooth(2.8, 4.8, k.t), k.base.z + Math.cos(k.face + 1) * 5 * w, 2 * (1 - w), 7); jaw = .5; if (Math.random() < dt * 36) { const q = pick(p); puff(q.x, Math.max(q.y, gnd(q.x, q.z)), q.z, ['#bfe3ff', '#ffffff', '#3a6a8a'], 3, { lit: 1, up: 6, sp: 4, s: .18, life: 1.2 }); } if (on(1.6)) { play('collapse', k, 1.8, .8); if (!calm) shake = .7; } if (k.t > 4.9) return wonNight(); }
  else if (k.st === 'leave') { k.base ||= { x: k.x, z: k.z }; pose(k.base.x, gnd(k.base.x, k.base.z) - 8 * smooth(0, 2.6, k.t), k.base.z, 0, 4); if (k.t > 2.8) return dropKing(); }
  const u = R.u, S0 = B.size; for (let i = 0; i < SPN; i++) u.uS.value[i].set((p[i].x - hd.x) / S0, (p[i].y - hd.y) / S0, (p[i].z - hd.z) / S0); k.jaw = lerp(k.jaw || 0, jaw, 1 - Math.exp(-dt * 12)); u.uJaw.value = k.jaw; u.uRoll.value = 0; R.g.position.copy(hd); const o = k.open > 0; R.mat.color.setScalar(1 + k.hot * 2.5 + (o ? .5 + .4 * Math.sin(perf * 9) : 0));
  if (Math.random() < dt * (k.st === 'call' || k.st === 'rear' ? 16 : 5)) { const i = Math.floor(rand(1, 7)), a = p[i], b = p[i + 1]; if (a.y > gnd(a.x, a.z)) zap(a.clone().add(V(rand(-.8, .8), 1.2, rand(-.8, .8))), b.clone().add(V(0, 1.3, 0))); }
  const h = k.part.heart; h.x = hd.x; h.z = hd.z; h.y = hd.y - .6;
}
function bossTip() { const k = king; return k.st === 'rise' ? `${foe().king.split(' ').at(-1)} rises` : k.open > 0 ? { queen: 'Hit the glowing eggs!', titan: 'Hit the burning core!', storm: 'Hit the head!' }[k.kind] : { aim: 'Get out of the way!', charge: 'Get out of the way!', fists: 'Roll clear!', rear: 'Roll clear!', stomp: 'Jump the ring!', call: 'Keep moving!' }[k.st] || ''; }
const bossAim = reach => { const k = king; if (!k?.kind || ['rise', 'die', 'leave'].includes(k.st)) return null; const h = k.part.heart, d = far(h, P) - h.r, l = far(h, P) || 1, f = Math.max(((h.x - P.x) * -Math.sin(view.yaw) + (h.z - P.z) * -Math.cos(view.yaw)) / l, ((h.x - P.x) * -Math.sin(P.face) + (h.z - P.z) * -Math.cos(P.face)) / l); return d < reach + .9 && f > .1 ? { o: h, x: h.x, z: h.z, kind: 'mob', label: k.open > 0 ? 'Strike now' : `Hit the ${BOSS[k.kind].name}`, bar: k.hp / k.max, noRing: 1 } : null; };

/* ---------- breaking things: cuts, stumps, fallen trees, cracked rock and what lies about afterwards ---------- */
// Heights are in the tree's own size. A cut is a V in the trunk: nearly flat below, sloping above.
const CUT = { palm: { y: .7, up: 5.7, soft: .4 }, palmB: { y: .7, up: 6.6, soft: .4 }, tree: { y: .74, up: 4.2, soft: .6, core: .36 }, tall: { y: .82, up: 6.6, soft: .8, core: .5 } }, CUT_LO = .13, CUT_HI = .3, FELLED = .8;
const isTree = o => !!CUT[o.type];
let cutKit = {}, stumps = new Map(), stumpAt = null, logs = [], hurtList = [];
const hash1 = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function slice(g, y, above) {                    // the part of a shape above or below a height, and the outline where it was cut
  const names = ['position', 'normal', 'color', 'tx'], src = names.map(n => g.attributes[n].array), out = names.map(() => []), rim = [], n = src[0].length / 9, at = (t, k) => src.map(a => [a[t * 9 + k * 3], a[t * 9 + k * 3 + 1], a[t * 9 + k * 3 + 2]]), side = v => above ? v[0][1] - y : y - v[0][1];
  for (let t = 0; t < n; t++) {
    const tri = [at(t, 0), at(t, 1), at(t, 2)], d = tri.map(side), poly = [], cutP = []; if (d.every(v => v < 0)) continue;
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (d[i] >= 0) poly.push(tri[i]); if (d[i] >= 0 !== d[j] >= 0) { const k = d[i] / (d[i] - d[j]), p = tri[i].map((a, q) => a.map((v, w) => q === 3 && w === 2 ? v : lerp(v, tri[j][q][w], k))); poly.push(p); cutP.push(p); } }
    if (cutP.length === 2) rim.push(cutP); for (let i = 1; i + 1 < poly.length; i++) for (const p of [poly[0], poly[i], poly[i + 1]]) p.forEach((a, q) => { out[q].push(a[0], a[1], a[2]); });
  }
  return { out, rim };
}
const shapeOf = out => { const g = new THREE.BufferGeometry(); ['position', 'normal', 'color', 'tx'].forEach((n, i) => g.setAttribute(n, new THREE.Float32BufferAttribute(out[i], 3))); return g; };
const SIDES = 32;
function outline(rim) {                          // how thick the trunk is in each direction at a cut
  let x = 0, z = 0, n = 0; const c = [0, 0, 0]; for (const s of rim) for (const p of s) { x += p[0][0]; z += p[0][2]; n++; for (let i = 0; i < 3; i++) c[i] += p[2][i]; } x /= n; z /= n;
  const r = Array.from({ length: SIDES }, (_, i) => { const a = i / SIDES * TAU, ux = Math.cos(a), uz = Math.sin(a); let b = .05; for (const [p, q] of rim) { const px = p[0][0] - x, pz = p[0][2] - z, ex = q[0][0] - p[0][0], ez = q[0][2] - p[0][2], D = ux * ez - uz * ex; if (Math.abs(D) < 1e-9) continue; const t = (px * ez - pz * ex) / D, k = (px * uz - pz * ux) / D; if (k >= -.001 && k <= 1.001 && t > b) b = t; } return b; });
  return { x, z, r, c: c.map(v => v / n) };
}
function kitOf(type) {
  if (cutKit[type]) return cutKit[type]; const T = CUT[type], g = geo[TYPES[type].meshes[0]], lo = slice(g, T.y - CUT_LO, false), hi = slice(g, T.y + CUT_HI, true);
  return cutKit[type] = { T, lo, hi, a: outline(lo.rim), b: outline(hi.rim), loG: null, hiG: null };
}
// The piece of trunk that carries the cuts. part 0 is the whole piece, -1 the half on the stump, 1 the half on the tree that fell.
const CCb = new THREE.Color(), PALE = ['#dab47e', '#d2aa70', '#dfbd89', '#cba268'];
function notched(type, cuts, part = 0) {
  const k = kitOf(type), { T, a, b } = k, P1 = [], N = [], C = [], X = [], y0 = T.y - CUT_LO, y1 = T.y + CUT_HI, hs = [y0, y0 + .04, T.y - .06, T.y - .03, T.y, T.y + .035, T.y + .08, T.y + .13, T.y + .18, T.y + .23, T.y + .27, y1].filter(y => part < 0 ? y <= T.y : part > 0 ? y >= T.y : true);
  const row = y => { const t = (y - y0) / (y1 - y0), cx = lerp(a.x, b.x, t), cz = lerp(a.z, b.z, t); return Array.from({ length: SIDES }, (_, i) => {
    const an = i / SIDES * TAU, R = lerp(a.r[i], b.r[i], t); let x = Math.cos(an) * R, z = Math.sin(an) * R, cut = 0;
    cuts.forEach(({ q, d }, w) => { const c = q / 8 * TAU, ux = Math.cos(c), uz = Math.sin(c), face = lerp(a.r[q * SIDES / 8], b.r[q * SIDES / 8], t), dy = y - T.y, prof = dy < 0 ? 1 + dy / (CUT_LO * .62) : 1 - dy / (CUT_HI * .95 * Math.min(1, .45 + d * 1.4)); if (prof <= 0) return; const lim = face - d * prof + (hash1(i + w * 7, Math.round(y * 97)) - .5) * .035 * Math.min(1, d * 6), u = x * ux + z * uz; if (u > lim) { x -= ux * (u - lim); z -= uz * (u - lim); cut = 1; } });
    return { p: [cx + x, y, cz + z], n: [Math.cos(an), 0, Math.sin(an)], cut }; }); };
  const rows = hs.map(row), e1 = V(), e2 = V(), bark = lerp3(a.c, b.c), tri = (A, B, D, wood, shade) => {
    const flat = wood != null; if (flat) { e1.set(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]); e2.set(D.p[0] - A.p[0], D.p[1] - A.p[1], D.p[2] - A.p[2]); e1.cross(e2).normalize(); CCb.set(PALE[wood % 4]).multiplyScalar(shade); }
    for (const v of [A, B, D]) { P1.push(v.p[0], v.p[1], v.p[2]); if (flat) { N.push(e1.x, e1.y, e1.z); C.push(CCb.r, CCb.g, CCb.b); X.push((v.p[0] - v.p[2]) * 1.6, v.p[1] * 1.2, WOOD); } else { N.push(v.n[0], v.n[1], v.n[2]); C.push(bark[0], bark[1], bark[2]); X.push((v.p[0] + v.p[2]) * .55, v.p[1] * .3, BARK); } } };
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < SIDES; i++) { const n = (i + 1) % SIDES, A = rows[j][i], B = rows[j][n], D = rows[j + 1][n], F = rows[j + 1][i], w = Math.floor(hash1(i, j) * 4), sh = hs[j] < T.y ? .95 : .82; tri(A, F, D, A.cut + F.cut + D.cut > 1 ? w : null, sh); tri(A, D, B, A.cut + D.cut + B.cut > 1 ? w : null, sh); }
  if (part) {                                    // the torn end: rings of growth, and splinters where the last wood gave way
    const e = rows[part < 0 ? rows.length - 1 : 0], c = [0, 0]; for (const v of e) { c[0] += v.p[0] / SIDES; c[1] += v.p[2] / SIDES; } const ring = (f, i) => { const v = e[i]; return { p: [lerp(c[0], v.p[0], f), T.y + (f < 1 ? (hash1(i, f * 9) - .4) * .05 * (v.cut ? .3 : 1) : 0), lerp(c[1], v.p[2], f)] }; }, fs = [0, .3, .55, .78, 1];
    for (let j = 0; j < 4; j++) for (let i = 0; i < SIDES; i++) { const n = (i + 1) % SIDES, A = ring(fs[j], i), B = ring(fs[j], n), D = ring(fs[j + 1], n), F = ring(fs[j + 1], i), w = j % 2 ? 1 : 2, q = j === 3 ? .8 : 1; if (part < 0) { tri(A, D, F, w, q); if (j) tri(A, B, D, w, q); } else { tri(A, F, D, w, q); if (j) tri(A, D, B, w, q); } }
    for (let i = 0; i < SIDES; i++) { const v = e[i]; if (v.cut || hash1(i, 5) < .35) continue; const f = .55 + hash1(i, 6) * .4, x = lerp(c[0], v.p[0], f), z = lerp(c[1], v.p[2], f), h = (.05 + hash1(i, part + 8) * .15) * -part, r = .016 + hash1(i, 9) * .014, pt = q => ({ p: [x + Math.cos(q) * r, T.y - .02 * -part, z + Math.sin(q) * r] }), top = { p: [x + (hash1(i, 3) - .5) * .03, T.y + h, z] }; for (let q = 0; q < 3; q++) { const A = pt(q * 2.09), B = pt((q + 1) * 2.09); part < 0 ? tri(A, top, B, i, .95) : tri(A, B, top, i, .95); } }
  }
  return shapeOf([P1, N, C, X]);
}
const lerp3 = (a, b) => a.map((v, i) => (v + b[i]) / 2);
const eighth = (o, x, z) => { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.r), s = Math.sin(o.r); return ((Math.round(Math.atan2(dx * s + dz * c, dx * c - dz * s) / TAU * 8) % 8) + 8) % 8; };
const deep = (o, part) => { const k = kitOf(o.type); return (k.a.r.reduce((a, b) => a + b) / SIDES) * 2 * part; };

/* something is hit but still stands: it gets a shape of its own, which shows every blow */
function wound(o, x, z, part) {
  if (!isTree(o) && !rocky(o.type) || o.gone) return; const T = TYPES[o.type];
  if (!o.cut) {
    if (hurtList.length > 22) { let f = null, d = 0; for (const q of hurtList) { const e = Math.hypot(q.x - P.x, q.z - P.z); if (e > d) { d = e; f = q; } } mend(f); }
    const g = new THREE.Group(); o.cut = { g, cuts: [], cracks: [], part: 0 }; g.scale.setScalar(o.s); hurtList.push(o); world.add(g);
    if (isTree(o)) { const k = kitOf(o.type); k.loG ||= shapeOf(k.lo.out); k.hiG ||= shapeOf(k.hi.out); g.add(mesh(k.loG), mesh(k.hiG), mesh(geo[T.meshes[1]], matFor(T.meshes[1]))); }
    else { const q = geo[T.meshes[0]].clone(); o.cut.base = q; g.add(mesh(q)); }
  }
  const c = o.cut; c.part = Math.max(c.part, part);
  if (isTree(o)) { const q = eighth(o, x, z), gap = w => Math.min((w.q - q + 8) % 8, (q - w.q + 8) % 8); let w = c.cuts.find(w => gap(w) < 2); if (!w) { if (c.cuts.length > 2) w = c.cuts[0]; else c.cuts.push(w = { q, d: 0 }); } const used = c.cuts.reduce((s, v) => s + (v === w ? 0 : v.d), 0); w.d = Math.max(w.d + .03, deep(o, .1 + part * .66) - used * .8); const m = mesh(notched(o.type, c.cuts)); if (c.band) { c.g.remove(c.band); c.band.geometry.dispose(); } c.g.add(c.band = m); }
  else crackRock(o, x, z);
  place(o);
}
function mend(o) { const c = o.cut; if (!c) return; o.cut = null; hurtList = hurtList.filter(q => q !== o); world.remove(c.g); c.band?.geometry.dispose(); c.base?.dispose(); c.lines?.geometry.dispose(); if (!o.gone) place(o); }

/* rock: each blow knocks a flat face off it and sends cracks across what is left */
function crackRock(o, x, z) {
  const c = o.cut, g = c.base, p = g.attributes.position, col = g.attributes.color, dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz) || 1, C1 = Math.cos(o.r), S1 = Math.sin(o.r), j = () => rand(-.45, .45), n = V((dx * C1 - dz * S1) / l + j(), .35 + rand(.6), (dx * S1 + dz * C1) / l + j()).normalize(), v = V();
  let far1 = -9; for (let i = 0; i < p.count; i++) far1 = Math.max(far1, v.fromBufferAttribute(p, i).dot(n)); const d = far1 - rand(.17, .27); c.faces ||= []; const face = c.faces.push(n) - 1; c.of ||= new Int16Array(p.count).fill(-1);
  for (let i = 0; i < p.count; i++) { const q = v.fromBufferAttribute(p, i).dot(n) - d; if (q > 0) { v.addScaledVector(n, -q * .95); p.setXYZ(i, v.x, v.y, v.z); const f = c.of[i] < 0 ? 1.34 : 1.02; c.of[i] = face; col.setXYZ(i, Math.min(1, col.getX(i) * f + .02), Math.min(1, col.getY(i) * f + .02), Math.min(1, col.getZ(i) * f + .02)); } }
  p.needsUpdate = col.needsUpdate = true; g.computeVertexNormals(); smoothNormals(g); for (let i = 0; i < p.count; i += 3) if (c.of[i] >= 0 && c.of[i] === c.of[i + 1] && c.of[i] === c.of[i + 2]) for (let q = i; q < i + 3; q++) g.attributes.normal.setXYZ(q, ...c.faces[c.of[i]].toArray()); g.attributes.normal.needsUpdate = true; g.computeBoundingSphere();
  const mid = V(0, .3, 0), start = n.clone().multiplyScalar(d).sub(mid); start.y = Math.max(start.y, .3); start.normalize(); for (let b = 0; b < 4; b++) { let a = b * 1.6 + rand(1.2), q = start.clone(); const line = [q.clone()], side = V(0, 1, 0).cross(q).normalize(), up = q.clone().cross(side), N1 = 5 + Math.floor(rand(7)); for (let i = 0; i < N1; i++) { a += rand(-.95, .95); q = q.clone().addScaledVector(side, Math.cos(a) * .1).addScaledVector(up, Math.sin(a) * .1).normalize(); if (q.y < -.25) break; line.push(q); } if (line.length > 2) c.cracks.push(line); } if (c.cracks.length > 18) c.cracks.splice(0, c.cracks.length - 18);
  const tris = p.array, out = [], outN = [], ray = q => { let best = 0; for (let t = 0; t < tris.length; t += 9) { const ax = tris[t], ay = tris[t + 1] - .3, az = tris[t + 2], bx = tris[t + 3] - ax, by = tris[t + 4] - .3 - ay, bz = tris[t + 5] - az, cx = tris[t + 6] - ax, cy = tris[t + 7] - .3 - ay, cz = tris[t + 8] - az, px = q.y * cz - q.z * cy, py = q.z * cx - q.x * cz, pz = q.x * cy - q.y * cx, D = bx * px + by * py + bz * pz; if (Math.abs(D) < 1e-9) continue; const u = -(ax * px + ay * py + az * pz) / D; if (u < 0 || u > 1) continue; const qx = -ay * bz + az * by, qy = -az * bx + ax * bz, qz = -ax * by + ay * bx, w = (q.x * qx + q.y * qy + q.z * qz) / D; if (w < 0 || u + w > 1) continue; const e = (cx * qx + cy * qy + cz * qz) / D; if (e > best) best = e; } return best ? q.clone().multiplyScalar(best + .006).add(mid) : null; };
  for (const line of c.cracks) { const fine = []; line.forEach((q, i) => { if (i) fine.push(line[i - 1].clone().lerp(q, .5).normalize()); fine.push(q); }); const pts = fine.map(ray); let L = null, R = null; pts.forEach((q, i) => { if (!q) { L = R = null; return; } const nx = pts[i + 1] || pts[i - 1]; if (!nx) return; const w = V().subVectors(nx, q).cross(fine[i]).normalize().multiplyScalar((.004 + .011 * (1 - i / pts.length)) * (.6 + hash1(i, line.length) * .8)), a = q.clone().add(w), b = q.clone().sub(w); if (L) for (const e of [L, a, R, R, a, b, L, R, a, R, b, a]) { out.push(e.x, e.y, e.z); outN.push(fine[i].x, fine[i].y, fine[i].z); } L = a; R = b; }); }
  if (c.lines) { c.g.remove(c.lines); c.lines.geometry.dispose(); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(outN, 3)); c.g.add(c.lines = new THREE.Mesh(lg, crackMat));
}
const crackMat = new THREE.MeshLambertMaterial({ color: '#241f1b' });

/* stumps stand wherever a tree was taken, until it grows back */
const stumpG = {}, stumpDir = o => o.dir ?? o.id % 8;
function setStumps() {
  const want = new Map(), R1 = isTouch ? 48 : 70; stumpAt = [P.x, P.z];
  for (const o of res) if (o.stump = !!(o.gone && o.gone < 1e8 && isTree(o) && Math.abs(o.x - P.x) < R1 && Math.abs(o.z - P.z) < R1 && !built.some(b => Math.hypot(b.x - o.x, b.z - o.z) < (b.k === 'shelter' ? 4 : b.k === 'hut' ? 2.4 : 1.1)))) { const k = o.type + stumpDir(o); (want.get(k) || want.set(k, []).get(k)).push(o); }
  for (const [k, m] of stumps) if (!want.has(k)) m.count = 0;
  for (const [k, l] of want) { let m = stumps.get(k); if (!m || m.instanceMatrix.count < l.length) { if (m) { world.remove(m); m.dispose(); } const o = l[0]; stumpG[isle + k] ||= fuse([kitOf(o.type).lo.out], notched(o.type, [{ q: stumpDir(o), d: deep(o, FELLED) }], -1)); m = new THREE.InstancedMesh(stumpG[isle + k], vc, l.length + 12); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; world.add(m); stumps.set(k, m); } l.forEach((o, i) => m.setMatrixAt(i, M4.compose(V(o.x, o.y, o.z), Q.setFromEuler(E.set(0, o.r, 0)), V(o.s, o.s, o.s)))); m.count = l.length; m.instanceMatrix.needsUpdate = true; }
}
function fuse(outs, g) { const all = [[], [], [], []]; for (const o of outs) o.forEach((a, i) => append(all[i], a)); ['position', 'normal', 'color', 'tx'].forEach((n, i) => append(all[i], g.attributes[n].array)); g.dispose(); return shapeOf(all); }

/* a tree comes down: it turns on the last of its wood, meets the ground, slides off the stump and stays there */
function bringDown(o, dx, dz) {
  const away = Math.atan2(dx, dz), L0 = CUT[o.type].up * o.s + 1.4, hits = a => { for (let q = 1.2; q < L0; q += .6) for (const w of [-.9, 0, .9]) { const x = o.x + Math.sin(a) * q + Math.cos(a) * w, z = o.z + Math.cos(a) * q - Math.sin(a) * w; if (hallsAt(x, z).some(h => inside(h, x, z, .3)) || built.some(b => ['shelter', 'hut'].includes(b.k) && Math.hypot(b.x - x, b.z - z) < (b.k === 'hut' ? 2 : 3.2))) return true; } return false; };
  const a0 = [0, .5, -.5, 1, -1, 1.5, -1.5].map(q => away + q).find(a => !hits(a)) ?? away; dx = Math.sin(a0); dz = Math.cos(a0);      // it does not come down through a house
  const T = CUT[o.type], k = kitOf(o.type), c = o.cut?.cuts, w = c?.length ? c.reduce((a, b) => b.d > a.d ? b : a) : { q: eighth(o, o.x - dx, o.z - dz) }, d = deep(o, FELLED); o.dir = w.q; mend(o);
  const f = { o, dx, dz, a: 0, v: .16, t: 0, st: 0, ax: V(dz, 0, -dx), p: new THREE.Group(), parts: [] }, half1 = deep(o, .5) * o.s, M = new THREE.Matrix4().compose(V(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.r, 0)), V(o.s, o.s, o.s)), cen = V(lerp(k.a.x, k.b.x, .3), T.y, lerp(k.a.z, k.b.z, .3)).applyMatrix4(M);
  f.x = o.x + cen.x + dx * half1 * .8; f.y = o.y + cen.y; f.z = o.z + cen.z + dz * half1 * .8; const back = new THREE.Matrix4().makeTranslation(o.x - f.x, o.y - f.y, o.z - f.z).multiply(M);
  const wood = fuse([k.hi.out], notched(o.type, [{ q: w.q, d }], 1)).applyMatrix4(back), leaf = geo[TYPES[o.type].meshes[1]].clone().applyMatrix4(back);
  for (const [g, m, thick] of [[wood, vc, .02], [leaf, leafMat, .3]]) { g.computeBoundingSphere(); g.boundingSphere.radius += 2; const q = mesh(g, m); f.p.add(q); f.parts.push({ g, base: g.attributes.position.array.slice(), thick }); } f.p.position.set(f.x, f.y, f.z); scene.add(f.p);
  // where it will lie: points along the trunk, plus the crown, which the branches hold a little off the ground
  const pts = [], pw = f.parts[0].base, core = (T.core || 9) * o.s; for (let i = 0; i < pw.length; i += 9) { const x = pw[i] + f.x - o.x, z = pw[i + 2] + f.z - o.z; if (Math.hypot(x, z) < core) pts.push([pw[i] * dx + pw[i + 2] * dz, pw[i + 1], pw[i] * -dz + pw[i + 2] * dx, 0]); } pts.push([0, (T.up - T.y) * o.s, 0, T.soft * o.s]);
  const need = (a, x, z) => { let h = -99; const C1 = Math.cos(a), S1 = Math.sin(a); for (const [q, y, side, pad] of pts) { const F = q * C1 + y * S1, U1 = -q * S1 + y * C1; h = Math.max(h, floorAt1(x + dx * F - dz * side, z + dz * F + dx * side) + pad - U1); } return h; };
  f.a1 = 1.1; while (f.a1 < 2.2 && need(f.a1 + .02, f.x, f.z) < f.y) f.a1 += .02; while (f.a1 > .5 && need(f.a1, f.x, f.z) > f.y) f.a1 -= .02;
  f.x2 = f.x + dx * .16; f.z2 = f.z + dz * .16; let low = 1e9; const com = (T.up - T.y) * o.s * .5; for (let a = f.a1 - .7; a < f.a1 + .25; a += .02) { const h = need(a, f.x2, f.z2), e = h + Math.cos(a) * com; if (e < low) { low = e; f.a2 = a; f.y2 = h; } }
  falling.push(f); f.r = half1; stumpAt = null; wipeUp(o, -dx, -dz); return f;
}
const floorAt1 = (x, z) => heightAt(x, z);
function press(f) {                              // nothing goes through the ground: twigs and leaves are pushed flat against it
  const C1 = Math.cos(f.a), S1 = Math.sin(f.a), { dx, dz } = f, p = f.p.position; for (const q of f.parts) { const A = q.g.attributes.position, a = A.array, b = q.base; for (let i = 0; i < b.length; i += 3) { const along = b[i] * dx + b[i + 2] * dz, side = b[i + 2] * dx - b[i] * dz, F = along * C1 + b[i + 1] * S1; let H1 = b[i + 1] * C1 - along * S1; const g = floorAt1(p.x + dx * F - dz * side, p.z + dz * F + dx * side) + .02 + q.thick * hash1(Math.floor(i / 18), 2) - p.y; if (H1 < g) { H1 = g; const n = F * C1 - H1 * S1; a[i] = dx * n - dz * side; a[i + 2] = dz * n + dx * side; a[i + 1] = F * S1 + H1 * C1; } else { a[i] = b[i]; a[i + 1] = b[i + 1]; a[i + 2] = b[i + 2]; } } A.needsUpdate = true; }
}
function stepFalling(dt) {
  for (const f of falling) {
    f.t += dt;
    if (!f.st) { f.v += dt * 2.3 * (Math.sin(f.a) + .1); f.a += f.v * dt; if (f.a >= f.a1) { f.a = f.a1; f.st = 1; f.t = 0; f.hit = 1; sfx.fall(f.o); timber(f); const L = (CUT[f.o.type].up - .6) * f.o.s, x = f.o.x + f.dx * L, z = f.o.z + f.dz * L; puff(x, floorAt1(x, z) + .4, z, ['#6cb23c', '#8fae4a', '#c9b88a'], 26, { w: 1.4, sp: 3.4, up: 2.6 }); puff(f.o.x + f.dx * L * .5, floorAt1(f.o.x + f.dx * L * .5, f.o.z + f.dz * L * .5) + .2, f.o.z + f.dz * L * .5, ['#cdb583', '#a8905f'], 14, { w: 1, up: 1.4, sp: 2.6, s: .13 }); const d = Math.hypot(P.x - x, P.z - z); if (!calm && d < 14) shake = Math.max(shake, .22 * (1 - d / 14)); } }
    else { const k = Math.min(1, f.t / .55), e = k * k * (3 - 2 * k), hop = Math.sin(Math.min(1, f.t / .4) * Math.PI) * .07 * (1 - k * .5); f.a = lerp(f.a1, f.a2, e) - hop; f.p.position.set(lerp(f.x, f.x2, e), lerp(f.y, f.y2, Math.min(1, k * k * 1.3)), lerp(f.z, f.z2, e)); if (k === 1 && f.t > .56) { f.a = f.a2; f.p.position.y = f.y2; f.done = 1; play('land', f.o, 1.2, .7); } }
    f.p.quaternion.setFromAxisAngle(f.ax, f.a); if (f.a > .6) press(f);
  }
  if (falling.some(f => f.done)) { for (const f of falling) if (f.done) { const L = (CUT[f.o.type].up - CUT[f.o.type].y) * f.o.s * .8, s = Math.sin(f.a), c = Math.cos(f.a); for (const q of f.parts) q.base = null; f.A = [f.p.position.x, f.p.position.y, f.p.position.z]; f.B = [f.A[0] + f.dx * s * L, f.A[1] + c * L, f.A[2] + f.dz * s * L]; logs.push(f); } falling = falling.filter(f => !f.done); while (logs.length > (isTouch ? 8 : 14)) { let b = logs[0], d = -1; for (const q of logs.slice(0, -1)) { const e = Math.hypot(q.o.x - P.x, q.o.z - P.z); if (e > d) { d = e; b = q; } } dropLog(b); } }
}
function dropLog(f) { scene.remove(f.p); for (const q of f.parts) q.g.dispose(); logs = logs.filter(q => q !== f); }
const logGap = (f, x, z) => { const ex = f.B[0] - f.A[0], ez = f.B[2] - f.A[2], t = clamp(((x - f.A[0]) * ex + (z - f.A[2]) * ez) / (ex * ex + ez * ez), 0, 1); return [Math.hypot(f.A[0] + ex * t - x, f.A[2] + ez * t - z), t]; };
function logTop(x, z, y) {                       // you step up onto a fallen trunk
  let b = -99; for (const f of logs) { const [d, t] = logGap(f, x, z), r = f.r * (1 - t * .4); if (d > r) continue; const h = lerp(f.A[1], f.B[1], t) + Math.sqrt(r * r - d * d); if (h < y + .62) b = Math.max(b, h); } return b;
}

/* chips and chunks that fly off, land and stay */
const SCRAPS = isTouch ? 60 : 90, scrapSet = [[mk([[boulder(31, 9, 1), '#ffffff', [0, 0, 0], undefined, [1, .7, .85]]]), 0], [mk([[G.box(1, .16, .5), '#ffffff', [0, 0, 0], [0, 0, .1], undefined, undefined, WOOD], [G.box(.7, .14, .3), '#e6d6c2', [.35, .05, .1], [0, .3, .35], undefined, undefined, WOOD]]), 0]].map(([g]) => { const m = new THREE.InstancedMesh(g, vc, SCRAPS); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !isTouch; for (let i = 0; i < SCRAPS; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, CCb.set('#fff')); } scene.add(m); return { m, l: Array(SCRAPS).fill(null), i: 0 }; });
function scrap(kind, x, y, z, vx, vy, vz, s, col, long = 1) { const q = scrapSet[kind], i = q.i; q.i = (i + 1) % SCRAPS; q.l[i] = { x, y, z, vx, vy, vz, s, long, a: rand(TAU), b: rand(TAU), wa: rand(-9, 9), wb: rand(-9, 9), live: 1 }; q.m.setColorAt(i, CCb.set(col)); q.m.instanceColor.needsUpdate = true; }
function stepScraps(dt) { for (const q of scrapSet) { let any = 0; q.l.forEach((b, i) => { if (!b || !b.live) return; any = 1; b.vy -= 11 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.wa * dt; b.b += b.wb * dt; const g = heightAt(b.x, b.z) + b.s * (q === scrapSet[0] ? .4 : .1); if (b.y < g) { b.y = g; if (b.vy < -1.6) { b.vy *= -.28; b.vx *= .5; b.vz *= .5; b.wa *= .4; b.wb *= .4; } else { b.live = 0; if (q === scrapSet[1]) b.a = rand(-.15, .15); } } q.m.setMatrixAt(i, M4.compose(V(b.x, b.y, b.z), Q.setFromEuler(E.set(b.a, b.b, 0)), V(b.s * b.long, b.s, b.s))); }); if (any) q.m.instanceMatrix.needsUpdate = true; } }
function chipsFrom(o, x, z, n) { const l = Math.hypot(x - o.x, z - o.z) || 1, ux = (x - o.x) / l, uz = (z - o.z) / l, tree1 = isTree(o), r = tree1 ? deep(o, .5) * o.s : .8 * o.s, y = o.y + (tree1 ? CUT[o.type].y * o.s : .6 * o.s), col = tree1 ? PALE : rockCol(o); for (let i = 0; i < n; i++) scrap(tree1 ? 1 : 0, o.x + ux * r, y + rand(-.06, .1), o.z + uz * r, ux * rand(.6, 2.4) + rand(-1.3, 1.3), rand(1, 3), uz * rand(.6, 2.4) + rand(-1.3, 1.3), tree1 ? rand(.05, .11) : rand(.05, .12), pick(col)); }
const rockCol = o => { const c = geo[TYPES[o.type].meshes[0]].attributes.color, l = []; for (let i = 0; i < 4; i++) { const k = Math.floor(rand(c.count)); l.push(new THREE.Color(c.getX(k), c.getY(k), c.getZ(k))); } return l; };
function wipeUp(o, ux, uz) { chipsFrom(o, o.x + ux, o.z + uz, 5); }
function shatter(o) { const col = rockCol(o); mend(o); for (let i = 0; i < 16; i++) { const a = i * 2.4 + rand(.6), r = rand(.15, .75) * o.s, big1 = i < 7; scrap(0, o.x + Math.cos(a) * r, o.y + rand(.2, .8) * o.s, o.z + Math.sin(a) * r, Math.cos(a) * rand(.5, big1 ? 1.4 : 3), rand(.4, big1 ? 1.6 : 3.4), Math.sin(a) * rand(.5, big1 ? 1.4 : 3), (big1 ? rand(.2, .36) : rand(.06, .14)) * o.s, pick(col)); } puff(o.x, o.y + .4, o.z, ['#b4b0ab', '#8f8a86'], 18, { w: .6, s: .15, up: 1.8 }); }
function splinter(x, y, z, n, w = .8) { for (let i = 0; i < n; i++) scrap(1, x + rand(-w, w), y + rand(-.6, .6), z + rand(-w, w), rand(-2.4, 2.4), rand(1, 3.6), rand(-2.4, 2.4), rand(.1, .22), pick(['#8b6b4a', '#a08262', '#6f543b']), rand(1.5, 4)); }
function clearBreaks() { for (const o of [...hurtList]) { o.gone = 1; mend(o); } hurtList = []; for (const f of [...logs]) dropLog(f); for (const m of stumps.values()) m.dispose(); stumps.clear(); stumpAt = null; cutKit = {}; for (const q of scrapSet) { q.l.fill(null); for (let i = 0; i < SCRAPS; i++) q.m.setMatrixAt(i, ZERO); q.m.instanceMatrix.needsUpdate = true; } }
function stepBreaks(dt) { if (falling.length) stepFalling(dt); stepScraps(dt); if (!stumpAt || Math.abs(stumpAt[0] - P.x) + Math.abs(stumpAt[1] - P.z) > 14) setStumps(); }

/* ---------- input ---------- */
const keys = {}, stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, looks = new Map(); let mouseAct = false, btnAct = false, wantJump = false, holdJump = false, canLock = true, dragged = 0;
const input = {
  move() { let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), z = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0); if (stick.id != null) { x = stick.x; z = stick.y; } return [x, z]; },
  sprint: () => keys.ShiftLeft || keys.ShiftRight || stick.id != null && Math.hypot(stick.x, stick.y) > .93, jump: () => keys.Space || wantJump, diving: () => keys.Space || holdJump, acting: () => mouseAct || btnAct || keys.KeyE,
  clear() { for (const k in keys) keys[k] = false; mouseAct = btnAct = wantJump = holdJump = false; P.charge = 0; P.held = false; parkStick(); looks.clear(); }
};
// The movement circle rests at the bottom left the whole time. It follows a thumb that lands elsewhere on the left side, then goes back.
function parkStick() { stick.id = null; stick.x = stick.y = 0; const s = $('stick'); s.className = s.style.left = s.style.top = s.firstChild.style.transform = ''; }
function pushStick(e) { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; $('stick').firstChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; }
function grabStick(e) { const s = $('stick'), b = s.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, home = Math.hypot(e.clientX - cx, e.clientY - cy) < b.width / 2 + 10; Object.assign(stick, { id: e.pointerId, ox: home ? cx : e.clientX, oy: home ? cy : e.clientY }); s.className = 'held'; if (!home) { s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; } pushStick(e); }
const turnBy = (dx, dy, k) => { view.yaw -= dx * k; view.pitch = clamp(view.pitch - dy * k, -1.15, .55); };
function lock() { if (tale || touching || !canLock || mode !== 'play' || navigator.userActivation?.isActive === false) return; try { const p = canvas.requestPointerLock(); p?.catch?.(e => { if (e.name !== 'AbortError' && e.name !== 'InvalidStateError') canLock = false; }); } catch (e) { canLock = false; } }
document.addEventListener('pointerlockerror', () => canLock = false);
let hadLock = false; document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === canvas; if (!on && hadLock && mode === 'play') pause(); hadLock = on; });
document.addEventListener('mousemove', e => { if (hadLock && mode === 'play') turnBy(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), .0023); });
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); if ((e.pointerType === 'touch') !== touching) { touching = e.pointerType === 'touch'; $('keys').hidden = touching; touchUI(); }
  if (mode === 'look' || mode === 'photo') { looks.set(e.pointerId, [e.clientX, e.clientY]); return; } if (mode !== 'play') return; audioOn();
  if (touching) { if (e.isPrimary) { parkStick(); looks.clear(); }          // the only finger down: forget any whose lift never arrived
    if (e.clientX < innerWidth * .45 && stick.id == null) grabStick(e); else looks.set(e.pointerId, [e.clientX, e.clientY]); }
  else if (hadLock) mouseAct = e.button === 0; else { looks.set(e.pointerId, [e.clientX, e.clientY]); dragged = 0; lock(); }
});
addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) return pushStick(e);
  const p = looks.get(e.pointerId); if (!p || hadLock) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (mode === 'photo' && looks.size > 1) { const o = [...looks].find(q => q[0] !== e.pointerId)[1]; ph.d = clamp(ph.d * Math.hypot(p[0] - o[0], p[1] - o[1]) / Math.max(20, Math.hypot(e.clientX - o[0], e.clientY - o[1])), 1.6, 26); looks.set(e.pointerId, [e.clientX, e.clientY]); return; } looks.set(e.pointerId, [e.clientX, e.clientY]); dragged += Math.abs(dx) + Math.abs(dy); if (mode === 'photo') { ph.yaw += dx * .006; ph.pitch = clamp(ph.pitch - dy * .005, -1.3, .35); } else if (mode === 'look') spin += dx * .012; else turnBy(dx, dy, touching ? .0062 : .005);
});
const lift = e => { if (e.pointerId === stick.id) parkStick(); if (looks.delete(e.pointerId) && !touching && !hadLock && dragged < 6 && mode === 'play') { if (!canLock) act(); } if (e.pointerType !== 'touch') mouseAct = false; };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
$('bAct').addEventListener('pointerdown', e => { e.preventDefault(); btnAct = true; looks.set(e.pointerId, [e.clientX, e.clientY]); }); for (const n of ['pointerup', 'pointercancel']) $('bAct').addEventListener(n, () => btnAct = false);
$('bJump').addEventListener('pointerdown', e => { e.preventDefault(); wantJump = holdJump = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('bJump').addEventListener(n, () => holdJump = false);
$('bRoll').addEventListener('pointerdown', e => { e.preventDefault(); audioOn(); dodge(); });
const torch = () => { if (hasLight()) { S.torch = S.torch ? 0 : 1; hudDirty = true; touchUI(); } }; const tap = (id, f) => $(id).addEventListener('click', e => { play('tick', null, 1.4); f(e); });
tap('bCraft', () => { if (mode === 'play') toggleBar(); }); tap('bBag', () => { if (mode === 'play') { toggleBar(false); chest = null; play('bag'); show('bag'); } }); tap('bTorch', torch); tap('bCancel', stopPlacing); tap('pause', () => pause()); tap('bFolk', () => { if (mode === 'play') show('people'); }); tap('craftX', close); tap('resume', close);
$('inv').addEventListener('pointerdown', e => { if (mode !== 'play') return; if (e.target.closest('[data-all]')) { e.preventDefault(); stopPlacing(); return show('craft'); } const m = e.target.closest('[data-c]'); if (m) { e.preventDefault(); return tapBar(+m.dataset.c); } if (e.target.closest('[data-bag]')) { e.preventDefault(); chest = null; return show('bag'); } const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); useSlot(+b.dataset.i); } });
$('list').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) craft(RECIPES[b.dataset.r]); });
function pause() { if (mode !== 'play' || tale) return; save(); help(); drawModes(); $('spd').textContent = fps ? `Running at ${Math.round(fps)} frames a second, ${detail || !sun.castShadow ? 'with less detail to keep it smooth' : 'full detail'}.` : ''; show('paused'); }
addEventListener('keydown', e => {
  if (tale && e.isTrusted) return taleKey(e); if (e.target.tagName === 'INPUT') return; if (e.repeat) { if (mode === 'play') e.preventDefault(); return; }
  if (mode === 'note' && ['KeyE', 'KeyM', 'Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); return closeNote(); } if (mode === 'map' && e.code === 'KeyM') return close();
  if (mode === 'legend' && e.code === 'KeyK') return close();
  if (['craft', 'bag', 'talk', 'people', 'map', 'legend', 'trade'].includes(mode) && ['KeyC', 'KeyB', 'KeyE', 'KeyF', 'Tab', 'Escape'].includes(e.code)) { e.preventDefault(); return close(); } if (mode === 'photo' && e.code === 'Escape') return closePhoto(); if (mode === 'card' && e.code === 'Escape') return $('cdX').click(); if (mode === 'paused' && e.code === 'Escape') return close(); if (mode !== 'play') return;
  if (['Space', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); keys[e.code] = true;
  if (e.code === 'KeyM') return openMap(); if (e.code === 'KeyK') return openLegend(); if (e.code === 'KeyG') usePower('watch'); if (e.code === 'KeyV') usePower('ship'); if (e.code === 'KeyH') usePower('radio'); if (e.code === 'KeyR') dodge(); if (e.code === 'KeyC') toggleBar(); if (e.code === 'Tab') { e.preventDefault(); stopPlacing(); show('craft'); } if (e.code === 'KeyT') torch(); if (e.code === 'KeyQ') stopPlacing(); if (e.code === 'Escape' || e.code === 'KeyP') pause(); if (e.code === 'KeyF') return show('people'); if (e.code === 'KeyB') { chest = null; show('bag'); } const n = +e.code.replace('Digit', ''); if (n >= 1 && n <= 7) craftBar ? tapBar(n - 1) : useSlot(n - 1);
});
addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => input.clear()); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); AC?.suspend?.(); } else AC?.resume?.().catch(() => {}); });
for (const n of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(n, () => { if (AC && AC.state !== 'running') audioOn(); }, true);   // iPad and iPhone only let sound start as a finger lifts, and Continue on the website opens the game without a touch
for (const n of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());

/* ---------- saving ---------- */
const linked = new URLSearchParams(location.search), onIsland = () => { if (linked.size) history.replaceState(null, '', '?continue'); };   // the website's buttons open ?new or ?continue; a reload then carries on
const store = (k, v) => { if (tale && /^deadtide-(save|dawn|daily)$/.test(k)) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
function pack() { return { ...S, seen: packSeen(), x: P.x, z: P.z, y: P.y, yaw: view.yaw, gone: res.filter(o => o.gone).map(o => [o.id, o.gone]), builds: built.map(({ k, x, z, ry, fuel, hp, items, n, open, frame, theirs, stage, put, lvl }) => ({ k, x, z, ry, fuel, hp, items, n, open, frame, theirs, stage, put, lvl })), drops: drops.map(({ k, n, x, y, z, auto }) => ({ k, n, x, y, z, auto })), spawnLeft, folk: folk.filter(f => !f.sos).map(saveFolk) }; }
function save(k = 'deadtide-save') { if (!S.daily && ['play', 'craft', 'paused', 'bag', 'talk', 'people', 'legend', 'trade'].includes(mode)) store(k, pack()); }
function clearMobs() { dropKing(); clearPals(); clearCamp(); P.ride = null; P.fly = null; soon = null; stoneT = 0; if (raftM) raftM.visible = false; P.soft = 0; cine = redK = tideK = 0; waveWas = -1; wave = rock = null; burning = []; kRing.visible = kRock.visible = kCirc.visible = false; for (const m of [...monsters, ...boars]) { scene.remove(m.rig.g); m.rig.skel?.dispose(); } monsters = []; boars = []; for (const f of falling) scene.remove(f.p); falling = []; for (const f of folk) scene.remove(f.rig.g); folk = []; for (const q of shots) scene.remove(q.a); shots = []; for (const m of corpses) scene.remove(m.rig.g); corpses = []; Object.assign(P, { roll: 0, safe: 0, charge: 0, counter: 0, kick: 0, heavy: 0 }); freeze = slowT = 0; dropSkeeter(); skeetN = 0; seaIn = 6; pending = null; target = null; }
function upgrade(d) { return toBigIsland(upgrade1(d)); }
function toBigIsland(d) {                      // older saves were on the small island: keep the pack and boat, hand back what was built
  if (d.v >= 3) return { ...d, v: 4 }; const n = { ...d, v: 4, builds: [], drops: [], looted: 0 }, back = {}, add = (k, c) => back[k] = (back[k] || 0) + c; delete n.gone;
  for (const b of d.builds || []) { const R = RECIPES.find(q => q.id === b.k); if (R) for (const k in R.cost) add(k, R.cost[k]); for (const s of b.items || []) if (s) add(s.k, s.n); } for (const q of d.drops || []) add(q.k, q.n);
  n.back = back; return n;
}
function upgrade1(d) {                          // brings a save from the first version (beacon, no backpack) up to date
  if (d.v >= 2) return d; const f = fresh(d.seed), n = { ...f, ...d, v: 2, pack: f.pack, slots: 7, has: d.has?.vest ? { vest: 1 } : {}, stage: 0, put: {}, lit: false, won: false, drops: [] }, old = { ...d.inv }, items = Array(14).fill(null);
  if (d.has?.axe) n.pack[2] = { k: 'sharp', n: 1 }; if (d.has?.spear) stow(n.pack, 'spear', 1); STAGES1.slice(0, d.stage || 0).forEach(c => { for (const k in c) old[k] = (old[k] || 0) + c[k]; });
  for (const k in old) if (old[k] > 0 && NAMES[k]) { const left = stow(n.pack, k, old[k]); if (left) stow(items, k, left); }
  if (items[0] && Number.isFinite(d.x)) n.builds = [...d.builds, { k: 'chest', x: d.x + 1.5, z: d.z, ry: 0, items }]; delete n.inv; return n;
}
const fitPack = () => { while (S.pack.length < (S.has.bag ? 21 : 14)) S.pack.push(null); };
function giveBack() {
  const b = S.back; delete S.back; if (!b || !Object.keys(b).length) return; let items = null, n = 0; const flush = () => { if (items) { const a = spawn.a + 3.14 + (n - .5) * .7; addBuild({ k: 'chest', x: spawn.x + Math.cos(a) * 3.4, z: spawn.z + Math.sin(a) * 3.4, ry: -a, items }); n++; } items = Array(14).fill(null); };
  flush(); for (const k in b) { let left = b[k]; while (left > 0) { const was = left; left = stow(items, k, left); if (left === was || left > 0) flush(); } } if (items.some(Boolean)) flush(); say('Your things are in the chest beside you');
}
const STAGES1 = [{ stone: 12 }, { wood: 20 }, { fibre: 10, hide: 2 }];
function load(d) {
  d = upgrade(d); stopPlacing(); clearMobs(); chest = null; craftBar = false; S = Object.assign(fresh(d.seed), JSON.parse(JSON.stringify(d))); legacy(d); fitPack(); setIsle(S.isle); buildWorld(S.seed); for (const [id, g] of d.gone || []) if (res[id]) { res[id].gone = g; place(res[id]); } P.x = d.gone ? d.x : spawn.x; P.z = d.gone ? d.z : spawn.z; addSecrets(); addIsle(); addHouses(); for (const b of S.builds) addBuild({ ...b }); S.builds = []; giveBack(); for (const q of S.drops) addDrop(q.k, q.n, q.x, q.z, q.y).auto = q.auto; S.drops = [];
  P.car = null; if (!d.gone) { P.x = spawn.x; P.z = spawn.z; view.yaw = Math.atan2(spawn.x, spawn.z); } else { P.x = d.x; P.z = d.z; view.yaw = d.yaw || 0; } view.pitch = -.2; P.y = footAt(P.x, P.z, d.y ?? -99); P.face = view.yaw; P.vx = P.vz = P.vy = 0; P.ground = true; P.hurt = 0; P.swim = P.wasSwim = false; P.air = 100; P.top = -99; spawnLeft = d.spawnLeft || 0; spawnIn = 2; wasNight = isNight();
  addMounds(); loadFolk(S.folk); loadCamp(); scanT = 1; for (const k in S.pals) addPal(k); if (S.pal && pals[S.pal]) { pals[S.pal].x = P.x + 1.2; pals[S.pal].z = P.z + 1; } dress(); held.now = weapon(); showBoat(); addAnimals(); addBirds(); addSeaLife(); hudDirty = true;
}
function startNew() { load(Object.assign(fresh(Math.floor(rand(1, 1e9))), { isle: newIsle, mode: newMode })); landfall(); show('play'); save('deadtide-dawn'); save(); onIsland(); lock(); say(who ? `${who}, you made it to shore.` : 'You made it to shore.'); say(here().hello || 'The sun is up. Gather what you can.'); }
const resume = d => { load(d); if (S.sailed) { atEnd(); return onIsland(); } show('play'); onIsland(); audioOn(); lock(); };
function atEnd() { S.t = .29; ending = 12; boatG.parts.forEach((m, i) => m.visible = i > 0); for (const f of folk) f.rig.g.visible = !!f.met; for (const k in toolGeo) held[k].visible = false; sailed(); }
tap('new', () => { audioOn(); openLook('new'); }); tap('cont', () => { const d = hotSave || read('deadtide-save'); if (d) resume(d); }); tap('retry', () => { const d = keepLegend(read('deadtide-dawn')); d ? resume(d) : startNew(); }); for (const i of ['again', 'again2']) tap(i, () => openLook('new'));
tap('restart', () => openLook('new')); tap('relook', () => openLook('play')); tap('stay', () => { S.sailed = 0; S.won = true; S.lit = false; S.t = .27; P.x = spawn.x; P.z = spawn.z; P.ground = true; boatG.position.set(boat.x, Math.max(.1, heightAt(boat.x, boat.z)) - .05, boat.z); boatG.rotation.set(0, boat.ry, 0); boatG.parts[0].visible = true; show('play'); lock(); save(); }); { const set = () => { $('music').textContent = 'Music: ' + (musicOn ? 'on' : 'off'); }; if (read('deadtide-music') === 0) musicOn = false; set(); tap('music', () => { musicOn = !musicOn; store('deadtide-music', musicOn ? 1 : 0); set(); }); } tap('mute', () => { muted = !muted; if (out) out.gain.value = muted ? 0 : .8; $('mute').textContent = 'Sound: ' + (muted ? 'off' : 'on'); });

/* ---------- the voyage: sailing on, game modes, the island of the day, photos and postcards ---------- */
let newIsle = 'green', newMode = 'survivor', plan = null;
const clone = o => JSON.parse(JSON.stringify(o)), done4 = () => S.voy?.done || [], cap1 = t => t[0].toUpperCase() + t.slice(1);
// A small painted view of each island, for the cards, the postcard stamp and the chart.
function paintIsle(c, k, W, H) {
  const g = c.getContext('2d'), R = rng(77), [sky1, sky2, land2, sand] = ISLES[k].art, night = k === 'ice'; c.width = W; c.height = H; const q = g.createLinearGradient(0, 0, 0, H * .7); q.addColorStop(0, night ? '#0c2036' : sky1); q.addColorStop(1, night ? '#3d7385' : sky2); g.fillStyle = q; g.fillRect(0, 0, W, H); const u = H / 100, X = v => W / 2 + v * u, hz = 66 * u;
  const poly = (p, f) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(X(x), y * u) : g.moveTo(X(x), y * u)); g.fill(); }, disc = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(X(x), y * u, r * u, 0, 7); g.fill(); };
  if (k === 'green') disc(34, 26, 8, '#fff3cf'); if (k === 'city') disc(-30, 30, 7, '#fff2cc');
  if (night) { for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${.3 + R() * .6})`; g.fillRect(R() * W, R() * hz * .6, u * .7, u * .7); } for (let j = 0; j < 3; j++) for (let x = 0; x < W; x += u) { const y = (16 + j * 9 + Math.sin(x / u * .06 + j * 2) * 6) * u, a = g.createLinearGradient(0, y - 15 * u, 0, y); a.addColorStop(0, 'rgba(90,120,255,0)'); a.addColorStop(1, 'rgba(90,255,180,.17)'); g.fillStyle = a; g.fillRect(x, y - 15 * u, u * 1.1, 15 * u); } }
  if (k === 'fire') { for (let i = 0; i < 14; i++) { g.globalAlpha = .28; disc(i * 2.4 - 2, 24 - i * 1.7 + R() * 3, 4 + i * .9, i % 3 ? '#2a2024' : '#a8482a'); } g.globalAlpha = 1; }
  const sea = { green: '#2f7f92', ice: '#1f4f6a', fire: '#4a3034', city: '#5a7a68' }[k]; g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
  if (k === 'green') { poly([[-52, 66], [-34, 52], [-20, 46], [-6, 32], [6, 42], [18, 48], [34, 56], [50, 66]], '#40603a'); poly([[-58, 67], [-40, 60], [0, 58], [40, 61], [58, 67], [40, 71], [-40, 71]], sand); for (let i = 0; i < 13; i++) { const x = -44 + i * 7.4 + R() * 3, h = 11 + R() * 9, y = 63 + R() * 3; g.strokeStyle = '#5d4630'; g.lineWidth = 1.1 * u; g.beginPath(); g.moveTo(X(x), y * u); g.quadraticCurveTo(X(x + 1), (y - h * .6) * u, X(x + 3), (y - h) * u); g.stroke(); g.strokeStyle = i % 2 ? '#2f5a2b' : '#4b7a35'; g.lineWidth = 1.5 * u; for (let a = 0; a < 7; a++) { const t = a / 6 * 3.4 - .1; g.beginPath(); g.moveTo(X(x + 3), (y - h) * u); g.quadraticCurveTo(X(x + 3 + Math.cos(t) * 5), (y - h - Math.sin(t) * 4 - 2) * u, X(x + 3 + Math.cos(t) * 8), (y - h - Math.sin(t) * 3 + 3) * u); g.stroke(); } } }
  if (k === 'ice') { poly([[-56, 66], [-34, 44], [-24, 50], [-4, 20], [10, 42], [22, 34], [54, 66]], '#7fa3b8'); poly([[-34, 44], [-24, 50], [-4, 20], [10, 42], [22, 34], [34, 47], [24, 44], [14, 50], [2, 36], [-8, 44], [-16, 52], [-28, 50]], '#eef6fa'); poly([[-62, 67], [-30, 60], [20, 59], [60, 67], [40, 71], [-40, 71]], '#dfebf2'); for (let i = 0; i < 17; i++) { const x = -50 + i * 6.2 + R() * 3, h = 11 + R() * 9, y = 65 + R() * 3; for (let t = 0; t < 4; t++) { const w = (4 - t) * 1.25 + .6, b = y - t * h * .24; poly([[x - w, b], [x, b - h * .36], [x + w, b]], t % 2 ? '#e6f1f6' : '#3b5f5a'); } } poly([[-74, 80], [-60, 77], [-46, 80], [-60, 83]], '#dcebf2'); poly([[30, 86], [48, 82], [66, 86], [48, 90]], '#dcebf2'); }
  if (k === 'fire') { poly([[-58, 66], [-22, 44], [-9, 22], [-4, 25], [4, 25], [9, 22], [24, 46], [58, 66]], '#2b2326'); g.strokeStyle = '#ff7a26'; g.lineCap = 'round'; for (const p of [[[-3, 25], [-6, 36], [-2, 48], [-10, 67]], [[4, 25], [8, 38], [16, 50], [20, 67]]]) { g.lineWidth = 2.4 * u; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(X(x), y * u) : g.moveTo(X(x), y * u)); g.stroke(); g.strokeStyle = '#ffd27a'; g.lineWidth = .9 * u; g.stroke(); g.strokeStyle = '#ff7a26'; } disc(0, 25, 3.4, '#ffb04a'); poly([[-62, 67], [-30, 62], [30, 62], [62, 67], [40, 71], [-40, 71]], '#3a3032'); g.strokeStyle = '#171214'; for (let i = 0; i < 12; i++) { const x = -48 + i * 8.6 + R() * 3, h = 9 + R() * 9; g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(X(x), 67 * u); g.lineTo(X(x + 1), (67 - h) * u); g.moveTo(X(x + .6), (67 - h * .6) * u); g.lineTo(X(x + 4), (67 - h * .9) * u); g.moveTo(X(x + .6), (67 - h * .5) * u); g.lineTo(X(x - 3), (67 - h * .8) * u); g.stroke(); } }
  if (k === 'city') { for (const [n, col, lo, hi] of [[11, '#a3ad9c', 16, 38], [9, '#6f7a68', 12, 34]]) for (let i = 0; i < n; i++) { const w = 6 + R() * 5, x = -56 + i * 112 / n + R() * 4, h = lo + R() * (hi - lo), y = 68 - h; poly([[x, 72], [x, y + 3], [x + w * .3, y], [x + w * .45, y + 3], [x + w * .8, y + 1], [x + w, y + 5], [x + w, 72]], col); for (let a = 0; a < 3; a++) for (let b = 0; b < h / 5 - 2; b++) { g.fillStyle = R() < .07 ? '#c8ffe4' : 'rgba(20,30,28,.55)'; g.fillRect(X(x + w * (.16 + a * .27)), (y + 8 + b * 5) * u, w * .16 * u, 2.4 * u); } } g.strokeStyle = '#2f5f70'; g.lineWidth = 3.4 * u; g.beginPath(); for (let x = -70; x < 40; x += 2) { const y = 78 - Math.max(-2, Math.sin(x * .16) * 7); x === -70 ? g.moveTo(X(x), y * u) : g.lineTo(X(x), y * u); } g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 26; i++) g.fillRect(R() * W, hz + R() * (H - hz), (4 + R() * 12) * u, .7 * u);
}
const arts = {}, artOf = k => { if (!arts[k]) { const c = document.createElement('canvas'); paintIsle(c, k, 400, 225); arts[k] = c.toDataURL('image/png'); } return arts[k]; };
const cardsOf = (list, on, tag) => list.map(k => `<button class="isc" data-${tag}="${k}" aria-pressed="${on === k}"><img src="${artOf(k)}" alt=""><strong>${ISLES[k].name}</strong><small>${ISLES[k].kind}${done4().includes(k) && mode !== 'look' ? '. Sailed from' : ''}</small></button>`).join('');
const modesOf = (on, tag) => Object.entries(RULES).map(([k, r]) => `<button data-${tag}="${k}" aria-pressed="${on === k}">${r.name}</button>`).join('');

/* where a new game starts */
function drawWhere() { const el = $('where'); el.hidden = lookBack !== 'new'; if (el.hidden) return; el.innerHTML = `<h3 id="wh1">Which island?</h3><div class="isles" role="group" aria-labelledby="wh1">${cardsOf(ISLE_IDS, newIsle, 'w')}</div><p class="hint">${ISLES[newIsle].line}</p><h3 id="wh2">How hard?</h3><div class="opts" role="group" aria-labelledby="wh2">${modesOf(newMode, 'm')}</div><p class="hint">${RULES[newMode].text}.</p>`; }
$('where').addEventListener('click', e => { const a = e.target.closest('[data-w]'), b = e.target.closest('[data-m]'); if (!a && !b) return; if (a) newIsle = a.dataset.w; else if (b) newMode = b.dataset.m; play('tick', null, 1.4); drawWhere(); (a ? $('where').querySelector(`[data-w=${newIsle}]`) : $('where').querySelector(`[data-m=${newMode}]`)).focus({ preventScroll: true }); });
function drawModes() { $('modes').innerHTML = S.daily ? '' : `<h3 id="md1">How hard?</h3><div class="opts" role="group" aria-labelledby="md1">${modesOf(S.mode || 'survivor', 'm')}</div><p class="hint">${rules().text}. You can change this at any time.</p>`; $('quitD').hidden = !S.daily; $('restart').hidden = $('daily2').hidden = $('relook').hidden = !!S.daily; }
$('modes').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; S.mode = b.dataset.m; play('tick', null, 1.4); drawModes(); });

/* leaving an island for the next one */
function sailedText() {
  const n = S.day - 1, with2 = folk.filter(f => f.met && !f.sos).map(f => f.name), all = new Set([...done4(), isle]).size, V0 = S.voy; let t = `${who || 'You'} survived ${n} ${n === 1 ? 'night' : 'nights'} on ${here().name}${with2.length ? ' with ' + with2.join(', ') : ''}, and put down ${S.kills} of the drowned.`;
  if (V0?.done?.length) t += ` That makes ${V0.nights + n} nights and ${V0.kills + S.kills} kills over ${V0.done.length + 1} islands.`; if (all === 4) t += (V0?.lamps || 0) + (S.light ? 1 : 0) >= 4 ? ' Four lamps are burning again behind you. The sea has gone quiet, and nothing is following the boat.' : ' You have crossed all four islands. Some of the lamps behind you are still dark, and the sea is still listening.'; return t;
}
function sailed() { S.sailed = 1; $('tally').textContent = sailedText(); $('wonT').textContent = new Set([...done4(), isle]).size === 4 ? 'You have crossed the sea' : 'You got away'; show('won'); store('deadtide-save', pack()); }
const DEVICES = () => { const l = []; if (S.has.tide) l.push(['tide', 'heart', 'The Tide Heart', 'Heavy blows send out a wave']); for (const i of S.relics) l.push(['relic' + i, 'star', RELICS[i], 'Its power comes too']); for (const k in RARE) if (S.has[k]) l.push(['has' + k, k === 'coin' ? 'gold' : k === 'boots' ? 'jump' : k === 'cloak' ? 'vest' : 'star', RARE[k][0], RARE[k][1]]); for (const p of S.parts) l.push(['part' + p, PARTS[p].icon, PARTS[p].name, 'Fit it to any weapon']); for (const k of Object.keys(WEAPON)) if (has(k) && !['pick', 'shovel', 'axe'].includes(k)) l.push(['arm' + k, k, S.wname[k] || NAMES[k], `${S.temper[k] ? 'Tempered. ' : ''}${WEAPON[k].dmg} damage`]); return l; };
function openChart() {
  const best = folk.filter(f => f.met && !f.sos && f.trust >= 40).sort((a, b) => b.trust - a.trust)[0], todo = ISLE_IDS.filter(k => k !== isle && !done4().includes(k)), L = DEVICES();
  plan = { to: todo[0] || ISLE_IDS.find(k => k !== isle), item: L[0]?.[0] || '', pal: S.pal || Object.keys(PALS).find(tamed) || '', best, mode: S.mode || 'survivor' }; show('chart'); drawChart();
}
function drawChart() {
  const L = DEVICES(), pl = Object.keys(PALS).filter(tamed), I = ISLES[plan.to]; $('chB').innerHTML = `<h3 id="ch1">Where to?</h3><div class="isles" role="group" aria-labelledby="ch1">${cardsOf(ISLE_IDS.filter(k => k !== isle), plan.to, 'to')}</div><p class="hint">${I.line}</p>
    <h3 id="ch2">Take one treasure</h3>${L.length ? `<div class="two" role="group" aria-labelledby="ch2">${L.map(([k, i, n, t]) => `<button data-item="${k}" aria-pressed="${plan.item === k}">${icon(i)}<strong>${esc(n)}</strong><small>${t}</small></button>`).join('')}</div>` : '<p class="hint">You found no treasure here. There will be more.</p>'}
    ${pl.length ? `<h3 id="ch3">Take one companion</h3><div class="opts" role="group" aria-labelledby="ch3">${pl.map(k => `<button data-pal="${k}" aria-pressed="${plan.pal === k}">${esc(palName(k))}</button>`).join('')}</div>` : ''}
    ${plan.best ? `<p class="friend">${icon('person')}<span><b>${esc(plan.best.name)}</b> is coming with you. The others will keep the fires going here.</span></p>` : ''}
    <h3 id="ch4">How hard?</h3><div class="opts" role="group" aria-labelledby="ch4">${modesOf(plan.mode, 'm')}</div><p class="hint">Your skills, perks, trophies and recipes always come with you. Everything else stays on ${here().name}.</p>`;
}
$('chB').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, y = $('chart').scrollTop; if (d.to) plan.to = d.to; if (d.item) plan.item = d.item; if (d.pal) plan.pal = d.pal; if (d.m) plan.mode = d.m; play('tick', null, 1.4); drawChart(); $('chart').scrollTop = y; const k = Object.keys(d)[0]; $('chB').querySelector(`[data-${k}="${d[k]}"]`)?.focus({ preventScroll: true }); });
function sailOn() {
  const p = plan, o = S, V0 = o.voy || { done: [], nights: 0, kills: 0, lamps: 0 }, d = fresh(Math.floor(rand(1, 1e9))); for (const k of ['sk', 'pk', 'dig', 'wname', 'wk', 'tro', 'off', 'met', 'idea']) d[k] = clone(o[k]); if (o.all) d.all = 1; d.isle = p.to; d.mode = p.mode; d.made = clone(o.made);
  d.voy = { done: [...new Set([...V0.done, isle])], nights: V0.nights + o.day - 1, kills: V0.kills + o.kills, lamps: V0.lamps + (o.light ? 1 : 0) }; const it = p.item; if (it === 'tide') d.has.tide = o.has.tide; else if (it.startsWith('relic')) d.relics = [+it.slice(5)]; else if (it.startsWith('has')) d.has[it.slice(3)] = 1; else if (it.startsWith('part')) { d.parts = [it.slice(4)]; d.pc = 1; } else if (it.startsWith('arm')) { const k = it.slice(3); d.pack[4] = { k, n: 1 }; d.weapon = k; if (o.temper[k]) d.temper[k] = o.temper[k]; if (o.fit[k]) { d.parts = [o.fit[k]]; d.fit[k] = o.fit[k]; d.pc = 1; } if (k === 'bow') d.pack[5] = { k: 'arrow', n: 12 }; }
  if (p.pal) { d.pals = { [p.pal]: clone(o.pals[p.pal]) }; d.pal = p.pal; } if (p.best) d.folk = [{ ...clone(saveFolk(p.best)), hutAt: null, fol: 0, q: undefined, job: 'home', hp: 100, food: 90, water: 90, down: 0, x: 0, z: 0 }]; d.pack[1] = { k: 'cooked', n: 3 };
  load(d); const f = folk[0]; if (f && p.best) { f.x = spawn.x - Math.cos(spawn.a) * 2.2 + 1.4; f.z = spawn.z - Math.sin(spawn.a) * 2.2; f.y = heightAt(f.x, f.z); } landfall(); show('play'); save('deadtide-dawn'); save(); onIsland(); lock(); pop(here().name); say(here().hello);
}
function landfall() {                            // what is waiting on a new island
  if (isle === 'fire' && !folk.some(f => f.name === 'Wren')) { const a = spawn.a + .07, l = Math.hypot(spawn.x, spawn.z) - 7; addFolk({ name: 'Wren', trait: 'funny', story: 7, tal: talentFor(7), x: Math.cos(a) * l, z: Math.sin(a) * l, trust: 45, hp: 90 }); tagEls(); S.track = folk.length - 1; say('Somebody is waving from the trees. It must be Wren.'); }
}
tap('sailOn', openChart); tap('chGo', sailOn); tap('chX', () => show('won'));

/* the island of the day: the same for everybody, one Red Tide, one score */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, dayName = k => new Date(k + 'T12:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });
function dailyOf(k) { let h = 2166136261; for (const c of 'tide' + k) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return { seed: h % 999999999 + 1, isle: ISLE_IDS[Math.round(Date.parse(k + 'T12:00Z') / 864e5) % 4] }; }
const dailyBest = () => { const b = read('deadtide-daily'); return b?.day === today() ? b : { day: today(), best: 0, tries: 0 }; };
function startDaily() {
  const k = today(), q = dailyOf(k), d = fresh(q.seed); Object.assign(d, { isle: q.isle, mode: 'survivor', daily: k, day: 3, t: .585, all: 1, score: 0, sk: { fight: 0 }, tro: {}, tipF: 1, water: 100, food: 100, weapon: 'cspear' }); d.has.vest = 1; if (q.isle === 'ice') d.has.furs = 1;
  [['water', 5], ['cooked', 4], ['cspear', 1], ['lantern', 1], ['bow', 1], ['arrow', 24], ['farrow', 8], ['bandage', 4], ['sharp', 1], ['wood', 30], ['stone', 20], ['fibre', 12], ['copper', 4], null].forEach((s, i) => d.pack[i] = s && { k: s[0], n: s[1] }); load(d); const a = spawn.a, l = Math.hypot(spawn.x, spawn.z) - 9; for (const [k2, da, r, more] of [['fire', 0, 0, { fuel: 390 }], ['ballista', .035, 3, {}], ['spikes', -.05, -4, {}], ['spikes', .06, -5, {}]]) { const x = Math.cos(a + da) * (l - r), z = Math.sin(a + da) * (l - r); clearRes(x, z, 2); addBuild({ k: k2, x, z, ry: -a - 1.57, ...more }); }
  P.x = Math.cos(a) * (l + 3); P.z = Math.sin(a) * (l + 3); P.y = heightAt(P.x, P.z); held.now = weapon(); show('play'); if (linked.size) history.replaceState(null, '', location.pathname); lock(); pop('Island of the day'); say(`${here().name}, ${dayName(k)}. Score all you can before dawn.`);
}
const POINTS = { zombie: 10, crawler: 15, brute: 45, shark: 30, serpent: 60 };
function points2(m) { if (S.daily) S.score += Math.round((POINTS[m.type] || 5) * (P.counter > 0 ? 1.5 : 1)); }
function endDaily(how) {
  const hurt = king ? 1 - king.hp / king.max : how === 'won' ? 1 : S.kHp ? 1 - S.kHp : 0, left = how === 'won' ? Math.round((1 - clamp(nightK(), 0, 1)) * 600) : 0, giant = Math.round(hurt * 600) + (how === 'won' ? 400 : 0), alive = how === 'dead' ? 0 : 150 + Math.round(S.hp), sum2 = S.score + giant + left + alive, b = dailyBest(), best = sum2 > b.best; b.tries++; if (best) b.best = sum2; store('deadtide-daily', b);
  const nm = foe()?.king || 'The Drowned King', rows = [['Monsters put down', S.score], [how === 'won' ? `${nm} beaten` : `Damage to ${nm.replace('The', 'the')}`, giant], ['Time to spare', left], ['Still standing', alive]]; $('dyT').textContent = how === 'dead' ? 'The tide took you' : how === 'won' ? 'You broke the tide' : 'You saw the dawn';
  $('dyB').innerHTML = `<p>${ISLES[isle].name}, ${dayName(S.daily)}</p><p class="big">${sum2.toLocaleString('en-AU')}</p><p class="hint">${best ? b.tries > 1 ? 'A new best for today!' : 'Your first score today. Can you beat it?' : `Your best today is ${b.best.toLocaleString('en-AU')}.`}</p><dl>${rows.map(([a, n]) => `<dt>${a}</dt><dd>${n}</dd>`).join('')}</dl><p class="hint">Everybody gets the same island until midnight, so send your score to a friend and see if they can beat it.</p>`; $('dyS').dataset.t = `Dead Tide, island of the day, ${dayName(S.daily)}: ${sum2.toLocaleString('en-AU')} points on ${ISLES[isle].name}. Can you beat me?`; $('dyS').textContent = 'Send my score'; stopPlacing(); if (P.fly) stopFly(); play(how === 'dead' ? 'dead' : 'treasure'); show('daily');
}
const gameLink = () => /claude|localhost/.test(location.hostname) ? '' : ' ' + location.origin + location.pathname + '?daily';
async function share(text, file, btn) { const d = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text } : { text }; try { if (navigator.share) { await navigator.share(d); return true; } } catch (e) { if (e.name === 'AbortError') return true; } if (file) return false; try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch (e) { btn.textContent = 'Could not copy'; } return false; }
tap('dyS', () => share($('dyS').dataset.t + gameLink(), null, $('dyS'))); tap('dyA', startDaily); tap('dyX', leaveDaily); tap('quitD', leaveDaily); tap('daily2', () => { save(); audioOn(); startDaily(); }); tap('daily1', () => { audioOn(); startDaily(); });
function leaveDaily() { const d = read('deadtide-save'); S.daily = 0; if (d) resume(d); else { openTitle(); openLook('new'); } }

/* photo mode */
const FILTERS = [['Natural', ''], ['Golden', 'sepia(.35) saturate(1.35) contrast(1.05)'], ['Cold', 'saturate(.8) hue-rotate(-12deg) contrast(1.08) brightness(1.04)'], ['Vivid', 'saturate(1.5) contrast(1.12)'], ['Old film', 'grayscale(1) contrast(1.2)'], ['Faded', 'sepia(.55) saturate(.75) contrast(.92) brightness(1.08)']], POSES = ['As you were', 'Stand', 'Wave', 'Cheer', 'Point', 'Arms wide']; let ph = null;
function openPhoto() { ph = { yaw: view.yaw + Math.PI, pitch: -.12, d: 4.6, f: 0, pose: 0, t: S.t, face: P.face, was: S.t, fov: 60 }; show('photo'); drawPhoto(); }
function drawPhoto() { $('phF').textContent = FILTERS[ph.f][0]; $('phP').textContent = POSES[ph.pose]; $('phT').value = ph.t; canvas.style.filter = FILTERS[ph.f][1]; }
function closePhoto() { canvas.style.filter = ''; P.face = ph.face; const q = hero; q.g.rotation.z = 0; ph = null; show('paused'); }
function stepPhoto(dt) {
  const q = ph.pose; if (q && !P.car && !P.fly && !P.swim) { P.face = ph.yaw; hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.set(0, P.face, 0); animate(hero, 0, 0, q === 2 ? { armR: 2.75 + Math.sin(perf * 6) * .2 } : q === 3 ? { armL: 2.9, armR: 2.9, foreL: .1, foreR: .1 } : q === 4 ? { armR: 1.55, foreR: .02 } : { foreL: .16, foreR: .16 }); hero.torso.rotation.set(0, 0, 0); hero.head.rotation.set(0, Math.sin(perf * .5) * .08, 0); if (q === 2) hero.armR.rotation.z = .35; if (q === 3) { hero.armL.rotation.z = -.4; hero.armR.rotation.z = .4; } if (q === 5) { hero.armL.rotation.set(0, 0, -1.45); hero.armR.rotation.set(0, 0, 1.45); } } else { P.face = ph.face; hero.g.rotation.y = P.face; }
}
function aimPhoto() {
  const c = Math.cos(ph.pitch), tx = P.x, ty = P.y + 1.35, tz = P.z, x = -Math.sin(ph.yaw) * c, y = -Math.sin(ph.pitch), z = -Math.cos(ph.yaw) * c; let d = ph.d; for (let q = .8; q < d; q += .3) if (ty + y * q < heightAt(tx + x * q, tz + z * q) + .3 || wallAt(tx + x * q, ty + y * q, tz + z * q, .2, inHall)) { d = Math.max(1.1, q - .3); break; } camera.position.set(tx + x * d, ty + y * d, tz + z * d); camera.lookAt(tx, ty + ph.d * .05, tz); aimCut(-x, -y, -z, camera.position.y);
}
function grab(w, h, f) {                         // draws the scene once and copies it, cropped to w by h
  renderer.render(scene, camera); const c = document.createElement('canvas'), g = c.getContext('2d'), a = canvas.width / canvas.height, b = w / h; c.width = w; c.height = h; const sw = a > b ? canvas.height * b : canvas.width, sh = a > b ? canvas.height : canvas.width / b; g.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, 0, 0, w, h); if (f) tone(g, w, h, f); return c;
}
function tone(g, w, h, f) {                      // the same looks as the live filters, worked out pixel by pixel because Safari has no canvas filters
  const im = g.getImageData(0, 0, w, h), d = im.data, [sat, con, bri, sep, cold] = [[1, 1, 1, 0, 0], [1.25, 1.05, 1, .35, 0], [.8, 1.08, 1.04, 0, 1], [1.5, 1.12, 1, 0, 0], [0, 1.2, 1, 0, 0], [.75, .92, 1.08, .55, 0]][f]; for (let i = 0; i < d.length; i += 4) { let r = d[i], G2 = d[i + 1], b = d[i + 2]; if (sep) { const R1 = r * .393 + G2 * .769 + b * .189, G1 = r * .349 + G2 * .686 + b * .168, B1 = r * .272 + G2 * .534 + b * .131; r += (R1 - r) * sep; G2 += (G1 - G2) * sep; b += (B1 - b) * sep; } const l = r * .3 + G2 * .59 + b * .11; r = l + (r - l) * sat; G2 = l + (G2 - l) * sat; b = l + (b - l) * sat; if (cold) { r *= .93; b *= 1.08; } d[i] = ((r - 128) * con + 128) * bri; d[i + 1] = ((G2 - 128) * con + 128) * bri; d[i + 2] = ((b - 128) * con + 128) * bri; } g.putImageData(im, 0, 0);
}
let shotC = null, cardBack = 'photo', cardName = '';
function showCard(c, name, back) { shotC = c; cardBack = back; cardName = name; $('cdI').src = c.toDataURL('image/jpeg', .92); $('cdI').alt = name === 'postcard' ? 'Your postcard' : 'Your photo'; $('cdT').textContent = name === 'postcard' ? 'Your postcard' : 'Your photo'; $('cdM').hidden = name === 'postcard'; $('cdS').textContent = 'Save or share'; window.claude?.use?.('downloads').then(d => saver = d, () => {}); canvas.style.filter = ''; show('card'); }
const snapFile = () => new Promise(r => shotC.toBlob(b => r(b && new File([b], `dead-tide-${cardName}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', .92));
let saver = null;                                 // inside Claude a page may not download by itself, so the app does it
async function keepShot() {
  const f = await snapFile(); if (!f) return; if (saver) { const b = $('cdS'); try { await saver.save({ filename: f.name, data: f }); b.textContent = 'Saved'; } catch (e) { b.textContent = e.code === 'declined' || e.code === 'rate_limited' ? 'Save or share' : 'Press and hold the picture instead'; } return; }
  if (touching && navigator.canShare?.({ files: [f] })) return share('Dead Tide', f, $('cdS')); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
tap('photo', openPhoto); tap('phX', closePhoto); tap('phF', () => { ph.f = (ph.f + 1) % FILTERS.length; drawPhoto(); }); tap('phP', () => { ph.pose = (ph.pose + 1) % POSES.length; drawPhoto(); }); $('phT').addEventListener('input', e => { ph.t = +e.target.value; });
tap('phG', () => { aimPhoto(); play('clunk', null, .8, 2.2); const a = Math.min(1.9, Math.max(.6, canvas.width / canvas.height)), w = a > 1 ? 1600 : Math.round(1600 * a); showCard(grab(w, Math.round(w / a), ph.f), 'photo', 'photo'); }); tap('cdS', keepShot); tap('cdM', () => showCard(postcard(grabPhoto()), 'postcard', 'photo')); tap('cdX', () => { if (cardBack === 'photo') { show('photo'); drawPhoto(); } else show(cardBack); });
const grabPhoto = () => { aimPhoto(); return grab(1500, 1000, ph.f); };
function postcard(pic) {                         // the picture with a painted border, the numbers and a stamp
  const c = document.createElement('canvas'), g = c.getContext('2d'), W = c.width = 1600, H = c.height = 1100, F = '"Stardos Stencil","Rockwell",serif', B = '"Barlow Semi Condensed",sans-serif'; g.fillStyle = '#f3e8cd'; g.fillRect(0, 0, W, H); g.drawImage(pic, 0, 0, pic.width, pic.height, 40, 40, W - 80, H - 80); let q = g.createLinearGradient(0, H * .52, 0, H - 40); q.addColorStop(0, 'rgba(8,22,24,0)'); q.addColorStop(1, 'rgba(8,22,24,.82)'); g.fillStyle = q; g.fillRect(40, H * .5, W - 80, H * .5 - 40); q = g.createLinearGradient(0, 40, 0, H * .3); q.addColorStop(0, 'rgba(8,22,24,.5)'); q.addColorStop(1, 'rgba(8,22,24,0)'); g.fillStyle = q; g.fillRect(40, 40, W - 80, H * .3);
  g.fillStyle = '#ffb52e'; g.textBaseline = 'alphabetic'; g.font = `600 46px ${B}`; g.fillText('Greetings from', 92, H - 268); g.fillStyle = '#fbf3df'; let fs = 150; do g.font = `700 ${fs}px ${F}`; while (g.measureText(here().name).width > 1050 && (fs -= 6)); g.fillText(here().name, 86, H - 142);
  const n = S.day - 1, bits2 = [n ? `${n} ${n === 1 ? 'night' : 'nights'} survived` : 'First day ashore', `${S.kills} drowned put down`, ...(S.kings ? [`${S.kings} ${S.kings === 1 ? 'giant' : 'giants'} beaten`] : []), ...(folk.filter(f => f.met).length ? [`${folk.filter(f => f.met).length} ${folk.filter(f => f.met).length === 1 ? 'friend' : 'friends'} made`] : [])]; g.font = `600 40px ${B}`; g.fillText(bits2.join('   ·   '), 92, H - 84); if (who) { g.textAlign = 'right'; g.font = `600 46px ${B}`; g.fillText(who, W - 92, H - 84); g.textAlign = 'left'; }
  const st = document.createElement('canvas'); paintIsle(st, isle, 300, 210); const sx = W - 420, sy = 84; g.save(); g.translate(sx + 160, sy + 125); g.rotate(.035); g.fillStyle = '#fbf6e6'; g.fillRect(-168, -124, 336, 266); g.fillStyle = '#e9dcc0'; g.globalCompositeOperation = 'source-over'; g.drawImage(st, -150, -106); g.fillStyle = '#3d2a17'; g.font = `700 30px ${F}`; g.textAlign = 'center'; g.fillText('DEAD TIDE POST', 0, 132); g.restore();
  g.save(); g.translate(sx - 20, sy + 190); g.rotate(-.2); g.strokeStyle = g.fillStyle = 'rgba(251,243,223,.85)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 68, 0, 7); g.stroke(); g.textAlign = 'center'; g.font = `700 32px ${B}`; g.fillText('DAY', 0, -14); g.font = `700 54px ${F}`; g.fillText(String(S.day), 0, 36); g.restore(); return c;
}
function campPicture() {                         // finds a clear view of your camp in evening light
  const c = campAt(), y = heightAt(c.x, c.z); let best = null; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, d = 11 + (i % 3) * 3, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, h = Math.max(0, heightAt(x, z)) + 3.4 + (i % 2) * 1.6; let bad = blockAt(x, h, z, 1) ? 50 : 0; for (let q = .1; q < .9; q += .12) { const X = lerp(x, c.x, q), Z = lerp(z, c.z, q), Y = lerp(h, y + 1.4, q); if (heightAt(X, Z) > Y - .3) bad += 6; near(X, Z, 4, o => { if (o.type && o.rad && !o.gone && Math.hypot(o.x - X, o.z - Z) < 1.6) bad += q < .5 ? 3 : 1; }); } const s = -bad + (Math.cos(a) * c.x + Math.sin(a) * c.z) / 200; if (!best || s > best.s) best = { s, x, h, z }; }
  const p0 = camera.position.clone(), r0 = camera.quaternion.clone(), v = [P.x, P.z]; camera.clearViewOffset(); camera.position.set(best.x, best.h, best.z); camera.lookAt(c.x, y + 1.6, c.z); P.x = c.x; P.z = c.z; for (const b of shacks()) { b.roof.visible = true; b.walls.forEach(w => w.visible = true); } cutU.uCut.value.w = 0; cullIn = 0; cull(1); const w0 = { ...wx }; Object.assign(wx, { c: .1, r: 0, f: 0 }); rain.visible = false; light(isle === 'fire' ? .62 : .69, { x: c.x, y, z: c.z }); hero.g.visible = false; const pic = grab(1500, 1000, 0); hero.g.visible = true; Object.assign(wx, w0); [P.x, P.z] = v; camera.position.copy(p0); camera.quaternion.copy(r0); cullIn = 0; return pic;
}
tap('card1', () => showCard(postcard(campPicture()), 'postcard', 'won'));
canvas.addEventListener('wheel', e => { if (mode === 'photo') ph.d = clamp(ph.d * (1 + e.deltaY * .001), 1.6, 26); }, { passive: true });
const atSea = () => mode === 'ending' || mode === 'won' || mode === 'chart' || mode === 'card' && cardBack === 'won';
const furG = (() => { let g; const ring2 = (y, w, d, r, n, c) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = 1 + (i % 3) * .12; return blob([Math.sin(a) * w, y + (i % 2) * .012, Math.cos(a) * d], [r * k, r * .85, r], c[i % c.length], CLOTH, 9, 7); }), pale = ['#d9cdb8', '#c2b39a', '#e6dcc8']; return () => g ||= mk([
  sheet(30, 12, (u, v) => { const a = Math.PI - .16 - u * (TAU - .32), y = .47 - v * .66, k = v < .2 ? lerp(.82, 1, v / .2) : v < .6 ? 1 - Math.sin((v - .2) / .4 * 3.14) * .05 : 1 + (v - .6) * .42; return [Math.sin(a) * .212 * k, y, Math.cos(a) * .158 * k]; }, (u, v) => mixC('#6d4c33', '#8a6444', .5 + .5 * Math.sin(u * 40 + v * 9) * Math.sin(v * 23)), CLOTH),
  ...ring2(.49, .15, .115, .058, 16, pale), ...ring2(-.19, .243, .182, .04, 24, pale), ...both(s => Array.from({ length: 9 }, (_, i) => blob([s * .034, .4 - i * .07, -.163 - (i > 5 ? (i - 5) * .008 : 0)], [.026, .04, .022], pale[i % 3], CLOTH, 8, 6)))]); })();
/* ---------- About and How to play: short scenes the game itself acts out ---------- */
// Nothing here is a video. Each scene loads an island of its own, moves the castaway and the camera, and is thrown away
// afterwards. While `tale` is set nothing is written to a saved island (see store), and yours is put back at the end.
// A scene is a generator: it yields a number of seconds to wait, or a function to wait for until it returns true.
let tale = null;
const bp = (f, s = 0) => { const c = Math.cos(spawn.a), n = Math.sin(spawn.a); s += tale?.o || 0; return { x: spawn.x + c * f - n * s, z: spawn.z + n * f + c * s }; };   // f metres towards the sea from where you land, s along the beach
const seaward = (o = 0) => Math.atan2(-Math.cos(spawn.a), -Math.sin(spawn.a)) + o, doorOut = () => Math.atan2(Math.cos(spawn.a), Math.sin(spawn.a));
function cast(f, s, face = seaward()) { const q = bp(f, s); P.x = q.x; P.z = q.z; P.y = P.top = footAt(q.x, q.z, 99) || 0; P.y = P.top = heightAt(q.x, q.z); P.vx = P.vz = P.vy = 0; P.ground = true; P.swim = P.wasSwim = false; P.face = view.yaw = face; view.pitch = -.12; P.fly = null; P.moving = 0; cullIn = 0; }
const shotFrom = (f, s, h, F, s2, H) => { const a = bp(f, s), b = bp(F, s2); return [a.x, h, a.z, b.x, H, b.z]; };      // camera at (f, s) and h above the sea, looking at (F, s2) and H
const mix = (A, B, u) => A.map((v, i) => lerp(v, B[i], u)), easeIO = u => smooth(0, 1, u);
const hour = t => { S.t = t; wasNight = isNight(); spawnLeft = 0; }, weather = k => { S.wx = k; S.wxT = 1e6; Object.assign(wx, WX[k]); };
const placeAtB = (k, f, s, o = {}) => { const q = bp(f, s); addBuild({ k, x: q.x, z: q.z, ry: doorOut(), fuel: k === 'fire' ? 250 : 0, n: 6, open: k === 'shelter', ...o }); return built.at(-1); };
const mobAt = (type, f, s, rise = 1) => { const q = bp(f, s), m = addMonster(type, q.x, q.z, rise); m.face = seaward(3.14); m.cool = 1; return m; };
const pal2 = (name, f, s, o = {}) => { const q = bp(f, s), v = addFolk({ name, x: q.x, z: q.z, met: 1, trust: 90, mood: 90, food: 90, water: 90, ...o }); tagEls(); return v; };
const talkNow = (f, t, n = 3) => { tale.said = f; f.words = t; f.wordsT = n; play('talk', f, 1.5, voiceOf(f)); };
const clearAnimals = () => { for (const b of boars) { scene.remove(b.rig.g); b.rig.skel?.dispose(); } boars = []; };
const caption = t => { const e = $('tlS'); e.textContent = t; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); };

const ABOUT = [
  { name: 'The trip', *play(q) {                  // a small boat, a big night, and company
    hour(.752); weather('storm'); wx.r = 1; P.fly = 'tale'; const c = bp(40, 0), sr = seaRig('serpent'), g = bp(52, -5), m = { type: 'serpent', x: g.x, z: g.z, y: -7, face: 0, rig: sr, step: 0, v: 2.4, vy: 0, jaw: 0, pts: [], state: 'rear', amp: 1 }; m.face = Math.atan2(-(c.x - m.x), -(c.z - m.z)); for (let k = 0; k < SPN; k++) m.pts.push(V(m.x + Math.sin(m.face) * k * sr.seg, m.y, m.z + Math.cos(m.face) * k * sr.seg)); scene.add(sr.g); q.trash.push(sr.g); let rise1 = 0, lunge = 0, over = 0;
    boatG.parts.forEach((p, i) => p.visible = i > 0);
    q.each = dt => { const w = q.t, y = -.1 + Math.sin(w * 1.5) * .42, a = spawn.a; boatG.position.set(c.x, y, c.z); boatG.rotation.set(Math.sin(w * 1.5 + .8) * .17, boat.ry, Math.sin(w * 1.1) * .2 + over * .9, 'YXZ'); P.x = c.x - Math.cos(a) * 1.1; P.z = c.z - Math.sin(a) * 1.1; P.y = y + .33; P.face = rise1 > .1 ? seaward(-.35) : seaward(); if (Math.random() < dt * 26) { const u = rand(-2.6, 2.6), v = pick([-1, 1]); const b = bp(40 + u, v); puff(b.x, .1, b.z, '#dfeff2', 2, { up: 3, sp: 1.6, s: .09 }); }
      if (rise1) { rise1 = Math.min(1, rise1 + dt * .55); const u = easeIO(rise1); m.y = lerp(-7, 5.4, u) - lunge * 2.6 + Math.sin(w * 1.7) * .25; m.x = lerp(g.x, c.x, lunge * .72); m.z = lerp(g.z, c.z, lunge * .72); m.jaw = lerp(m.jaw, lunge || rise1 > .85 ? .75 : .2, 1 - Math.exp(-dt * 5)); m.step += dt * 3; if (rise1 < .7 && Math.random() < dt * 40) puff(g.x + rand(-1.6, 1.6), .1, g.z + rand(-1.6, 1.6), '#eaf6f6', 3, { up: 5, w: .5, s: .14 }); } bendSpine(m, dt); };
    q.pose = () => { hero.g.rotation.order = 'YXZ'; hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.set(boatG.rotation.x * .5, P.face, 0); animate(hero, 0, 0, rise1 > .4 ? { armR: 2.7, armL: 2.6, foreL: .4, foreR: .4 } : { armR: 1.2 + Math.sin(q.t * 2) * .2, armL: 1.1, foreR: .5, foreL: .5 }); hero.torso.rotation.x = rise1 > .4 ? .18 : -.15; hero.head.rotation.x = rise1 > .4 ? .35 : 0; for (const k of HANDS) held[k].visible = false; held.torch.visible = held.lantern.visible = false; showGear(false); };
    q.cam = t => mix(shotFrom(33.5, 7.5, 2.1, 41, -1, 1.8), shotFrom(32.5, 5, 1.5, 44, -2, 3.1), easeIO(t / 7));
    caption('It was meant to be a quiet day of fishing.'); view.yaw = seaward(); yield 1.2; strikeBolt(); yield 2.2; rise1 = .001; play('lurk', null, 1.4, .8); play('bigsplash', m, 2, .7); yield .7; caption('The sea had other plans.'); strikeBolt(); yield 1.5; cry(m, 'bite'); strikeBolt(); if (!calm) shake = .5;
    for (let u = 0; u < 1; u += .09) { lunge = u * u; over = u * .8; yield .03; } play('bigsplash', null, 2.4, .6); play('chomp', null, 1.4, .7);
  } },
  { name: 'The beach', *play(q) {                 // face down in the sand, being judged by a crab
    hour(.3); weather('clear'); clearAnimals(); P.fly = 'tale'; cast(3.2, 0, seaward(3.14)); P.fly = 'tale'; const h = V(P.x, P.y, P.z); let up = 0; const r = rigFrom(crabG()); r.g.rotation.order = 'YXZ'; scene.add(r.g); q.trash.push(r.g); let crab = 0;
    q.each = dt => { const u = clamp(crab, 0, 1), p = bp(lerp(2.6, .72, easeIO(u)), lerp(3.6, .62, easeIO(u)) + (up > .1 ? (up - .1) * 2.4 : 0)); r.g.position.set(p.x, heightAt(p.x, p.z) + (up > .15 && up < .5 ? Math.abs(Math.sin(up * 22)) * .14 : 0), p.z); r.g.rotation.y = seaward(-2.2); r.g.scale.setScalar(1.7); const go = u > 0 && u < 1 || up > .1 && up < .9; for (let i = 0; i < 6; i++) if (r['l' + i]) { const a = Math.sin(q.t * (go ? 26 : 2) + i * 2) * (go ? .4 : .05); r['l' + i].rotation.y = a; } if (r.c0) r.c0.rotation.x = r.c1.rotation.x = u >= 1 && up < .1 ? .3 + Math.max(0, Math.sin(q.t * 9)) * .5 : .25; };
    q.pose = () => { const k = easeIO(clamp(up, 0, 1)), sit = Math.sin(clamp(up, 0, 1) * 3.14); hero.g.rotation.order = 'YXZ'; hero.g.position.set(h.x, h.y + lerp(.17, 0, k) - sit * .12, h.z); hero.g.rotation.set(-1.5 * (1 - k), P.face, 0); animate(hero, 0, 0, { armL: lerp(2.5, .1, k) + sit * -.7, armR: lerp(2.1, .1, k) + sit * -.6, foreL: .5 * (1 - k) + .1, foreR: .9 * (1 - k) + .1 }); hero.legL.rotation.x = sit * 1.1; hero.shinL.rotation.x = -sit * 1.7 - .06; hero.legR.rotation.x = sit * .3; hero.shinR.rotation.x = -sit * 1.3 - .06; hero.torso.rotation.x = -sit * .3; hero.head.rotation.set(up <= 0 && q.t > 3.6 ? .5 : 0, up <= 0 && q.t > 3.6 ? -.5 : up >= 1 ? Math.sin(q.t * 1.3) * .6 : 0, 0); for (const k of HANDS) held[k].visible = false; held.torch.visible = false; showGear(false); };
    q.cam = t => up < .05 ? mix(shotFrom(-1.5, 2.2, h.y + 1.25, 1.7, 0, h.y + .25), shotFrom(-1.3, 1.1, h.y + .8, 1.5, .1, h.y + .3), easeIO(t / 4.5)) : mix(shotFrom(-1.3, 1.1, h.y + .8, 1.5, .1, h.y + .3), shotFrom(-1.6, 2.6, h.y + 1.7, 3.2, -.4, h.y + 1.1), easeIO(up));
    caption('You wake up with a mouth full of sand.'); play('gull', null, 1); yield 1; play('skitter', null, 1); while (crab < 1) { crab += .025; yield .03; } yield .9; caption('The locals are not impressed.'); yield 2; while (up < 1) { up += .028; yield .03; } yield 2.2;
  } },
  { name: 'The days', *play(q) {                  // a tree comes down, a house goes up
    hour(.36); weather('clear'); S.pack[2] = { k: 'sharp', n: 1 }; dress(); const T = q.tree(), o = T.o;
    cast(T.f + 1.25, T.s, seaward(3.14)); q.cam = t => mix(shotFrom(T.f + 2.6, T.s + 3.6, P.y + 1.5, T.f + .3, T.s, P.y + 1.3), shotFrom(T.f + 4.4, T.s + 3, P.y + 1.2, T.f - .4, T.s, P.y + 2.6), easeIO(t / 5));
    caption('The days are yours. Chop, dig, hunt and cook.'); yield .5; for (let i = 0; i < 12 && o && !o.gone; i++) { act(); yield .53; } yield 2.3;
    yield* q.cut(() => { q.o = -22; cast(-9.5, 2.6, seaward(3.14)); hour(.33); q.house = placeAtB('shelter', -16, 0); q.t2 = q.t; clearRes(bp(-9, 3).x, bp(-9, 3).z, 3); clearRes(bp(-3, 6).x, bp(-3, 6).z, 4); clearRes(bp(-6, 0).x, bp(-6, 0).z, 10.5); });
    const y = q.house.y; q.cam = () => { const u = clamp((q.t - q.t2) / 8, 0, 1), a = lerp(-.5, .55, easeIO(u)), d = lerp(9, 13.5, u); return shotFrom(-16 + Math.cos(a) * d, Math.sin(a) * d, y + lerp(2.4, 4, u), -16, 0, y + lerp(1.7, 3, u)); };
    q.each = () => { S.t = lerp(.33, .7, clamp((q.t - q.t2) / 8, 0, 1)); if (P.swing <= 0) { P.swing = 1; held.now = 'sharp'; P.face = Math.atan2(P.x - q.house.x, P.z - q.house.z); } };
    caption('A shack becomes a cabin. A cabin becomes a stronghold.'); yield 1.2; for (let i = 0; i < 5; i++) { cast(-11, 1.2, seaward(3.14)); upgradeHouse(); cast(-9.5, 2.6, seaward(3.14)); yield 1.15; } yield 1.4;
  } },
  { name: 'The nights', *play(q) {                // they walk out of the sea
    S.day = 2; q.o = -22; hour(.885); weather('clear'); S.pack[4] = { k: 'gsword', n: 1 }; S.weapon = 'gsword'; S.torch = 1; dress(); placeAtB('fire', -4.4, -1.6); placeAtB('shelter', -13, 0, { lvl: 2 }); cast(-3.4, .6);
    for (const [t, f, s] of [['zombie', 11, -1.6], ['zombie', 13.2, 1.4], ['zombie', 14.5, -4.4], ['zombie', 15.5, 4], ['zombie', 16.5, .2], ['brute', 17.2, -2.6], ['crawler', 14, 6.2]]) { const m = mobAt(t, f, s); m.sp *= .55; } wx.f = .25; S.wx = 'cloudy';
    q.cam = t => mix(shotFrom(-7.6, 1.9, P.y + 2.4, 8, 0, 1), shotFrom(-6.4, 1.7, P.y + 1.8, 8, -.4, .9), easeIO(t / 5)); caption('Then the sun goes down, and the drowned walk out of the sea.'); play('groan', null, 1.4); yield 4.6;
    yield* q.cut(() => { clearMobs(); cast(-3.4, .6); for (const [t, f, s] of [['zombie', -1.6, .2], ['zombie', -.6, 1.6], ['zombie', .6, -.9], ['brute', 3.4, .4], ['zombie', 3, 2.6]]) { const m = mobAt(t, f, s); m.hp *= .8; m.sp *= .7; } });
    const t0 = q.t; q.cam = () => mix(shotFrom(-4.2, 5.4, P.y + 1.9, -1.8, 0, P.y + 1.1), shotFrom(-1.4, 5.8, P.y + 1.4, -1.8, -.2, P.y + 1.1), easeIO((q.t - t0) / 5)); caption('They have not had dinner in a hundred years.'); for (let i = 0; i < 9; i++) { target = findTarget(); act(); yield .53; }
  } },
  { name: 'The others', *play(q) {                // a camp fire, new friends and one bad singer
    S.day = 5; q.o = -24; hour(.742); weather('clear'); clearAnimals(); placeAtB('shelter', -26, -1, { lvl: 3 }); const fr = placeAtB('fire', -17, 0); placeAtB('hut', -21, 6.5, { ry: doorOut() - .7 }); placeAtB('hut', -21, -8, { ry: doorOut() + .7 }); placeAtB('chest', -20.5, -3.4); clearRes(bp(-13, 0).x, bp(-13, 0).z, 6);
    const l = [pal2('Ruby', -18.6, 1.2, { trait: 'funny', story: 0 }), pal2('Finn', -18.4, -1.4, { trait: 'brave', story: 2 }), pal2('Mia', -16.2, 1.9, { trait: 'gentle', story: 4 }), pal2('Leo', -16, -1.9, { trait: 'grumpy', story: 3 })]; S.pals = { dog: { fed: 3, name: 'Biscuit' } }; S.pal = 'dog'; addPal('dog'); cast(-15, .1, seaward(3.14)); { const d = pals.dog, b = bp(-14.6, 1.2); if (d) { d.x = b.x; d.z = b.z; } } feastT = 60; feastAt = fr; const y = fr.y;
    q.pose = () => { animate(hero, 0, 0, { armR: 2.5 + Math.sin(q.t * 6) * .25, foreR: .3 }); hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.set(0, P.face, 0); for (const k of HANDS) held[k].visible = false; };
    q.each = () => { S.t = .742; for (const f of l) if (f !== q.said) f.wordsT = 0; }; q.cam = t => { const a = lerp(.75, -.35, easeIO(t / 9)), d = lerp(7.4, 6.2, t / 9); return shotFrom(-17 + Math.cos(a) * d, Math.sin(a) * d, y + 2.3, -17.6, 0, y + 1.15); };
    caption('You are not the only one the sea spat out.'); yield 1.4; talkNow(l[0], 'I asked a crab for directions. Useless.', 3.2); yield 3; caption('Win them over, and your camp becomes a home.'); talkNow(l[3], 'Sand. Sand in everything.', 2.6); yield 2.4; talkNow(l[1], 'Five stars for the beach. One star for the zombies.', 3); yield 3;
  } },
  { name: 'The Red Tide', *play(q) {              // something very big stands up
    S.day = 3; S.pack[4] = { k: 'gsword', n: 1 }; S.weapon = 'gsword'; S.torch = 1; dress(); hour(.99); weather('clear'); redK = 1; clearAnimals(); cast(4.6, 0); clearRes(P.x, P.z, 9); view.pitch = .1; placeAtB('fire', 3.4, 3.2);
    q.cam = t => mix(shotFrom(.8, 1.4, P.y + 1.7, 20, -1, 3), shotFrom(-1.6, 1.7, P.y + 1.9, 26, -1, 7.4), easeIO((t - .6) / 4)); caption('Some nights the sea turns red.'); P.fly = 'tale'; q.pose = () => { hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.set(0, P.face, 0); animate(hero, 0, 0, { armL: .75, foreL: .6, armR: .2, foreR: .45 }); hero.head.rotation.x = smooth(1.5, 4, q.t) * .4; hero.torso.rotation.x = 0; for (const k of HANDS) held[k].visible = k === 'gsword'; held.torch.visible = true; showGear(true); };
    play('kingHorn', null, 1); yield 1.4; if (!king) raiseKing(); cine = 0; yield 2.6; caption('And something very big stands up in it.'); play('kingUp', null, 1.3); if (!calm) shake = .8; yield 5;
  } },
  { name: 'The way home', *play(q) {              // out to sea at sunrise, with one fan on the beach
    weather('clear'); clearAnimals(); S.stage = 4; showBoat(); win(); ending = 0; const fans = [mobAt('zombie', 1.5, 1.5), mobAt('zombie', .4, -3.4)]; for (const m of fans) m.face = seaward();
    q.each = () => { S.t = .29; ending = Math.min(ending, 8.6); }; q.pose = () => { fans.forEach((m, i) => { m.step += .01; poseMonster(m); m.rig.g.position.set(m.x, m.y, m.z); m.rig.g.rotation.y = m.face; if (!i) { m.rig.armR.rotation.x = 2.75; m.rig.armR.rotation.z = .3 + Math.sin(q.t * 7) * .35; } }); };
    caption('So build a boat. Survive one last night. Set sail.'); yield 5; { const t0 = q.t; q.cam = () => { const a = boat.a, bx = boatG.position.x, bz = boatG.position.z, u = (q.t - t0) / 3.6, d = 7.5 + u; return [bx + Math.cos(a) * d - Math.sin(a) * 3.4, 2.5, bz + Math.sin(a) * d + Math.cos(a) * 3.4, bx - Math.cos(a) * 8, 1.7, bz - Math.sin(a) * 8]; }; } caption('They will miss you.'); yield 3.6;
  } },
  { name: 'The horizon', *play(q) {               // the other three islands
    const isles2 = [['ice', .86, 'Of course, there are other islands. Frost Key, where the cold hunts you.'], ['fire', .735, 'Ash Key, where the ground is on fire.'], ['city', .72, 'Salt Key, where a whole city drowned.']]; let t0 = 0, lava0 = null;
    for (let i = 0; i < 3; i++) { const [k, h, t] = isles2[i], go = () => { if (i) setStage(k); hour(h); weather('clear'); clearAnimals(); S.has.furs = k === 'ice' ? 1 : 0; S.torch = 1; dress(); if (k === 'fire') { const p = lavaPts.reduce((a, b) => far(b, spawn) < far(a, spawn) ? b : a), a = Math.atan2(summit.z - p.z, summit.x - p.x); lava0 = { x: p.x, y: p.y, z: p.z, a }; P.x = p.x - Math.cos(a) * 5 - Math.sin(a) * 1; P.z = p.z - Math.sin(a) * 5 + Math.cos(a) * 1; P.y = P.top = heightAt(P.x, P.z); P.ground = true; P.vx = P.vz = 0; P.face = view.yaw = Math.atan2(P.x - p.x, P.z - p.z); clearRes(P.x, P.z, 9); cullIn = 0; } else if (k === 'city') { cast(3, 1, seaward(-.35)); clearRes(P.x, P.z, 9); } else cast(-1, 0, seaward(3.14)); t0 = q.t; }; if (i) yield* q.cut(go); else go(); q.each = () => { S.t = h; };
      q.cam = () => { const u = easeIO((q.t - t0) / 4.6); if (k === 'fire') { const l = lava0, c = Math.cos(l.a), n = Math.sin(l.a), at = (d, w, h, D, H) => [l.x - c * d + n * w, l.y + h, l.z - n * d - c * w, l.x + c * D, l.y + H, l.z + n * D]; return mix(at(8.5, 1.4, 1.7, 6, camera.aspect > 1 ? .2 : 2), at(11, 2, 4.4, 20, camera.aspect > 1 ? 1.2 : 4), u); } if (k === 'city') return mix(shotFrom(-1.2, 0, P.y + 1.5, 30, 14, P.y + 5), shotFrom(-3.4, -1, P.y + 5, 36, 14, P.y + 6), u); return mix(shotFrom(3.2, 1.6, P.y + 1.3, -12, -1, P.y + 3.4), shotFrom(5.6, 2.2, P.y + 4.4, -26, -1, P.y + 7), u); }; caption(t); yield 4.4; }
    caption('Your turn.'); q.end = 1; $('tale').classList.add('end'); for (;;) yield 9;
  }, isle: 'ice' }
];

/* the hand (or the keys) that shows you what to press */
const HAND_ID = 7707, seen2 = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
function send(el, type, x, y) { el.dispatchEvent(type === 'click' ? new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y }) : new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: HAND_ID, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })); }
function* reach(q, x, y, s = .5) { const h = q.hand, a = h.x, b = h.y; h.on = 1; if (a == null) { h.x = x + 60; h.y = y + 120; return yield* reach(q, x, y, s); } for (let t = 0; t < s;) { t += q.dt; const u = easeIO(t / s); h.x = lerp(a, x, u); h.y = lerp(b, y, u); yield 0; } }
function* tapOn(q, el, hold = .16) { el = typeof el === 'string' ? $(el) : el; if (!el) return; const [x, y] = seen2(el); yield* reach(q, x, y); q.hand.down = 1; send(el, 'pointerdown', x, y); yield hold; q.hand.down = 0; send(el, 'pointerup', x, y); send(el, 'click', x, y); yield .3; }
const keyDo = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }));
function caps(list) { $('tlK').innerHTML = (list || []).map(([t, on]) => t === 'mouse' ? `<i class="ms${on ? ' on' : ''}"></i>` : `<kbd${on ? ' class="on"' : ''}>${t}</kbd>`).join(''); }
function* keyTap(name, code, hold = .18) { caps([[name, 0]]); yield .45; caps([[name, 1]]); keyDo(code, true); yield hold; keyDo(code, false); caps([[name, 0]]); yield .35; }
// Each of these does the same thing in the way your device does it.
function* walk2(q, x, y, secs, run) {
  if (touching) { const [cx, cy] = seen2($('stick')), r = run ? 56 : 34; if (stick.id !== HAND_ID) { yield* reach(q, cx, cy); q.hand.down = 1; send(canvas, 'pointerdown', cx, cy); } yield* reach(q, cx + x * r, cy + y * r, .25); q.drag = 1; yield secs; }
  else { const on = { W: y < -.3, A: x < -.3, S: y > .3, D: x > .3 }; for (const k in on) keyDo('Key' + k, on[k]); keyDo('ShiftLeft', !!run); caps([['W', on.W], ['A', on.A], ['S', on.S], ['D', on.D], ['Shift', run]]); yield secs; }
}
function* stop2(q) { if (touching) { q.hand.down = 0; send(canvas, 'pointerup', q.hand.x, q.hand.y); q.drag = 0; parkStick(); } else { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) keyDo(k, false); caps([]); } yield .2; }
function* use2(q, hold = .16) { if (touching) { const e = $('bAct'), [x, y] = seen2(e); yield* reach(q, x, y, q.hand.y != null && Math.hypot(q.hand.x - x, q.hand.y - y) < 8 ? .01 : .5); q.hand.down = 1; send(e, 'pointerdown', x, y); yield hold; q.hand.down = 0; send(e, 'pointerup', x, y); } else { caps([['mouse', 1]]); mouseAct = true; yield hold; mouseAct = false; caps([['mouse', 0]]); } yield .28; }
function* look2x(q, dx, dy, secs) { if (touching) { const x = innerWidth * .78, y = innerHeight * .42; yield* reach(q, x - dx * .5, y - dy * .5); q.hand.down = 1; for (let t = 0; t < secs;) { t += q.dt; const u = easeIO(t / secs); q.hand.x = x + dx * (u - .5); q.hand.y = y + dy * (u - .5); turnBy(dx * q.dt / secs, dy * q.dt / secs, .0062); yield 0; } q.hand.down = 0; } else { caps([['mouse', 0]]); $('tlK').classList.add('mv'); for (let t = 0; t < secs;) { t += q.dt; turnBy(dx * q.dt / secs, dy * q.dt / secs, .0062); yield 0; } $('tlK').classList.remove('mv'); } yield .25; }
const btn2 = function* (q, id, name, code, hold) { if (touching) yield* tapOn(q, id, hold); else yield* keyTap(name, code, hold); };
const slotOf = k => S.pack.findIndex(s => s?.k === k);
function* slot2(q, i) { if (touching) yield* tapOn(q, $('inv').children[i]); else yield* keyTap(String(i + 1), 'Digit' + (i + 1)); }
const by = (t, k) => () => touching ? t : k;

// From over the shoulder and off to one side, so that nothing hides behind you.
function sideCam(q, m) { let y = P.y, cx = null, cz = 0, w = 1; q.cam = () => { const live = m && !m.dead && far(m, P) < 6, x = live ? (P.x + m.x) / 2 : P.x, z = live ? (P.z + m.z) / 2 : P.z, k = cx == null ? 1 : 1 - Math.exp(-q.dt * 3); cx = lerp(cx ?? x, x, k); cz = lerp(cz || z, z, k); y = lerp(y, P.y, k); w = lerp(w, live ? clamp(far(m, P) / 2.2, 1, 1.7) : 1, k); const c = Math.cos(spawn.a), n = Math.sin(spawn.a); return [cx - (c * 2.9 + n * 3.3) * w, y + 1.5 + 1.2 * w, cz - (n * 2.9 - c * 3.3) * w, cx, y + 1.5 + (w - 1) * .8, cz]; }; }
const LESSONS = [
  { name: 'Move', text: by('Slide your left thumb on the circle to walk. Push it to the edge to run.', 'Press W, A, S and D to walk. Hold Shift to run.'), *play(q) { cast(-1.5, -9, seaward(-1.57)); view.pitch = -.2; yield .5; yield* walk2(q, 0, -1, 1.7); yield* walk2(q, .7, -.7, .9); yield* walk2(q, 0, -1, 2, 1); yield* stop2(q); yield .6; } },
  { name: 'Look around', text: by('Drag your right thumb anywhere on the right side.', 'Move the mouse.'), *play(q) { cast(-1.5, 0, seaward(-.6)); yield .4; yield* look2x(q, 150, 0, 1.4); yield* look2x(q, -240, 14, 1.9); yield* look2x(q, 90, -14, 1.1); yield .4; } },
  { name: 'The big button', text: by('It does whatever suits the thing in front of you: chop, pick up, drink, open, talk. The picture on it changes to match.', 'Click, or press E. It does whatever suits the thing in front of you: chop, pick up, drink, open, talk.'), *play(q) {
    S.pack[2] = { k: 'sharp', n: 1 }; dress(); const T = q.tree(); cast(T.f + 1.35, T.s, seaward(3.14)); view.yaw += .35; view.pitch = -.12; yield .5; for (let i = 0; i < 12 && T.o && !T.o.gone; i++) yield* use2(q); yield 2.6; } },
  { name: 'Build things', text: by('Tap the hammer. Anything green can be made right now. Tap it, then tap the big button to put it down.', 'Press C. Anything green can be made right now. Press its number, then click to put it down.'), *play(q) {
    S.pack[4] = { k: 'wood', n: 12 }; S.pack[5] = { k: 'stone', n: 10 }; hudDirty = true; hour(.7); cast(-2, -8, seaward(-1.9)); view.pitch = -.55; yield .5; yield* btn2(q, 'bCraft', 'C', 'KeyC'); yield .7; const i = barIds.indexOf('fire'); if (touching) yield* tapOn(q, $('inv').querySelector(`[data-c="${i}"]`)); else yield* keyTap(String(i + 1), 'Digit' + (i + 1)); yield .9; yield* use2(q); yield 1; if (craftBar) yield* btn2(q, 'bCraft', 'C', 'KeyC'); yield 1; } },
  { name: 'Eat and drink', text: by('Watch the orange and blue bars. Tap food or water in the bottom bar. Fill your flask at a pond with the big button.', 'Watch the orange and blue bars. Press the number of your food or water. Fill your flask at a pond with a click.'), *play(q) {
    const w = ponds.reduce((a, b) => Math.hypot(a.x - spawn.x, a.z - spawn.z) < Math.hypot(b.x - spawn.x, b.z - spawn.z) ? a : b); S.food = 18; S.water = 16; S.pack[0].n = 2; const a = Math.atan2(spawn.z - w.z, spawn.x - w.x); let d = 7.6; P.x = w.x + Math.cos(a) * d; P.z = w.z + Math.sin(a) * d; clearRes(w.x + Math.cos(a) * 11, w.z + Math.sin(a) * 11, 4); P.y = heightAt(P.x, P.z); P.face = view.yaw = Math.atan2(P.x - w.x, P.z - w.z); view.pitch = -.2; yield .7; yield* slot2(q, slotOf('cooked')); yield .5; yield* slot2(q, slotOf('water')); yield .5; yield* use2(q); yield .3; yield* use2(q); yield 1; } },
  { name: 'Your backpack', text: by('The round bag opens it. Tap two things to swap them. The top row is the bar at the bottom of your screen. Tap a weapon there to hold it.', 'Press B to open it. Click two things to swap them. The top row is the bar at the bottom of your screen. Press its number to hold a weapon.'), *play(q) {
    S.pack[8] = { k: 'spear', n: 1 }; S.pack[7] = { k: 'wood', n: 14 }; S.pack[9] = { k: 'stone', n: 9 }; S.pack[10] = { k: 'coconut', n: 3 }; S.weapon = 'axe'; hudDirty = true; dress(); cast(-2, -8, seaward(-1.9)); view.yaw += .5; yield .5; yield* btn2(q, 'bBag', 'B', 'KeyB'); yield .8; const cell = i => $('packG').querySelector(`[data-i="${i}"]`); yield* tapOn(q, cell(8)); yield .5; yield* tapOn(q, cell(4)); yield .7; yield* tapOn(q, 'bagX'); if (mode === 'bag') close(); if (!touching) q.hand.on = 0; yield .6; yield* slot2(q, slotOf('spear')); yield 1.6; } },
  { name: 'Light the night', text: by('Tap the torch before it gets dark. Fires keep most monsters back.', 'Press T before it gets dark. Fires keep most monsters back.'), *play(q) { hour(.84); cast(-4, -7, seaward(-1.9)); yield .9; yield* btn2(q, 'bTorch', 'T', 'KeyT'); yield 1.6; yield* walk2(q, 0, -1, 1.6); yield* stop2(q); yield .8; } },
  { name: 'Fight', text: by('Tap the big button to hit. Hold it until it glows, then let go for a heavy blow.', 'Click to hit. Hold the button down, then let go for a heavy blow.'), *play(q) {
    hour(.86); S.day = 2; S.torch = 1; S.pack[4] = { k: 'spear', n: 1 }; S.pack[5] = { k: 'gsword', n: 1 }; S.weapon = 'gsword'; dress(); hudDirty = true; cast(-3, 0); view.pitch = -.16; clearRes(P.x, P.z, 9); const m = mobAt('zombie', 1.6, .1); sideCam(q, m); m.sp = 1.5; m.hp = m.max = 200; yield 1; yield () => far(m, P) < 2; yield* use2(q); yield* use2(q); yield .7; P.cool = 0; m.hp = Math.min(m.hp, 60); yield () => far(m, P) < 2.3; yield* use2(q, .95); yield 1.8; } },
  { name: 'Dodge', text: by('When a monster rears back, tap the roll button. Time it well and the world slows down for you to hit back.', 'When a monster rears back, press R. Time it well and the world slows down for you to hit back.'), *play(q) {
    hour(.86); S.day = 2; S.torch = 1; S.pack[5] = { k: 'gsword', n: 1 }; S.weapon = 'gsword'; dress(); hudDirty = true; cast(-1, 0); clearRes(P.x, P.z, 9); const m = mobAt('zombie', 2.6, 0); sideCam(q, m); m.sp = 1.7; m.cool = .2; m.hp = m.max = 90; if (touching) { const [x, y] = seen2($('bRoll')); yield* reach(q, x, y); } else caps([['R', 0]]); yield () => m.state === 'wind' || m.windT > 0 || m.tell > 0 || far(m, P) < 1.6; yield .18; if (touching) { q.hand.down = 1; send($('bRoll'), 'pointerdown', q.hand.x, q.hand.y); yield .16; q.hand.down = 0; } else { caps([['R', 1]]); keyDo('KeyR', true); yield .16; keyDo('KeyR', false); caps([['R', 0]]); } yield .5; P.face = view.yaw = Math.atan2(P.x - m.x, P.z - m.z); P.cool = 0; yield* use2(q); yield* use2(q); yield 1.2; } },
  { name: 'Jump, swim and dive', text: by('The arrow button jumps. In the water, hold it down to dive. Something will notice you, day or night.', 'Press Space to jump. In the water, hold it down to dive. Something will notice you, day or night.'), *play(q) {
    hour(.45); cast(-3, 3, seaward()); yield .4; yield* btn2(q, 'bJump', 'Space', 'Space'); yield .8; yield* q.cut(() => { q.o = -14; cast(26, 0); P.y = FLOAT; clearRes(P.x, P.z, 9); P.swim = P.wasSwim = true; view.pitch = -.12; seaIn = 99; }); yield .8; yield* btn2(q, 'bJump', 'Space', 'Space', 2.4); yield 1.6; } },
  { name: 'Make friends', text: by('Walk up to anyone who washes ashore and tap the big button. Share food and water to win them over, then give them a job.', 'Walk up to anyone who washes ashore and click. Share food and water to win them over, then give them a job.'), *play(q) {
    clearAnimals(); cast(-2, -5, seaward(-1.57)); const f = pal2('Mia', -2, -3.2, { trust: 34, water: 30, trait: 'gentle' }); f.face = seaward(1.57); f.v = 0; { const y = P.y; q.cam = () => shotFrom(-4.6, -7, y + 2, -1.8, -4, y + 1.5); } q.each = () => { f.x = bp(-2, -3.2).x; f.z = bp(-2, -3.2).z; }; yield .7; yield* use2(q); if (mode !== 'talk') openTalk(f); q.low = 1; yield .9; const g = () => $('tkG').querySelector(`[data-i="${slotOf('water')}"]`); g()?.scrollIntoView({ block: 'center' }); yield .3; yield* tapOn(q, g()); yield 1; $('talk').scrollTo({ top: 0 }); yield 1.2; close(); q.low = 0; yield .8; } },
  { name: 'Find your way', text: by('Tap the compass at the top for your map. It draws itself as you explore.', 'Press M for your map. It draws itself as you explore.'), *play(q) { S.found = ['mast']; cast(-6, -7, seaward(-2.2)); for (let i = 0; i < seen.length; i++) { const x = (i % SEEN + .5) * SCELL - half, z = (Math.floor(i / SEEN) + .5) * SCELL - half; if (Math.hypot(x - spawn.x, z - spawn.z) < 95) seen[i] = 1; } yield .5; yield* btn2(q, 'bMap', 'M', 'KeyM'); q.low = 1; yield 3; close(); q.low = 0; yield .5; } },
  { name: 'Build the boat, go home', text: by('This is how you win. Bring what the boat needs, tap the big button to build, then live through one last night.', 'This is how you win. Bring what the boat needs, click to build, then live through one last night.'), *play(q) {
    clearAnimals(); const d = { x: boat.x - Math.cos(boat.a) * 3.3, z: boat.z - Math.sin(boat.a) * 3.3 }; P.x = d.x; P.z = d.z; P.y = heightAt(d.x, d.z); P.face = view.yaw = Math.atan2(d.x - boat.x, d.z - boat.z); P.vx = P.vz = 0; view.pitch = -.12; clearRes(boat.x, boat.z, 9); { const c = Math.cos(boat.a), n = Math.sin(boat.a), y = P.y; q.cam = () => [boat.x - c * 6.6 - n * 3.6, y + 2.6, boat.z - n * 6.6 + c * 3.6, boat.x, y + 1.7, boat.z]; } yield .8; for (const c of STAGES) { S.pack.fill(null, 4); let i = 4; for (const k in c.cost) S.pack[i++] = { k, n: c.cost[k] }; hudDirty = true; yield .5; yield* use2(q); yield .7; } yield 1.6; } },
  { name: 'All the buttons', page: 1, *play(q) { hour(.42); S.day = 2; S.has.glider = 1; S.relics = [0, 3]; S.pack[4] = { k: 'spear', n: 1 }; S.pack[5] = { k: 'wood', n: 9 }; hudDirty = true; cast(-2, -8, seaward(-1.9)); yield 0; yield 0; yield 0; drawButtons(); for (;;) yield 9; } }
];
const taleList = () => tale.k === 'about' ? ABOUT : LESSONS;

const beachTree = () => { const c = Math.cos(spawn.a), n = Math.sin(spawn.a); return res.filter(o => isTree(o) && !o.gone && o.type !== 'tall').map(o => { const dx = o.x - spawn.x, dz = o.z - spawn.z; return { o, f: dx * c + dz * n, s: -dx * n + dz * c }; }).filter(v => v.f > -10 && v.f < -4 && Math.abs(v.s) < 10).sort((a, b) => Math.abs(a.s) - Math.abs(b.s))[0] || { f: -8, s: 0 }; };
function* blackCut(f) { $('tlB').classList.add('on'); yield .3; f(); yield 0; yield 0; $('tlB').classList.remove('on'); }
function setStage(k) { for (const g of tale.trash) scene.remove(g); tale.trash = []; load(Object.assign(fresh(20261), { isle: k || 'green', mode: 'story' })); S.wxT = 1e6; S.tipF = S.flew = S.rafted = 1; }
function* runScene(i) {
  const q = tale, sc = taleList()[i], el = $('tale'); $('tlB').classList.add('on'); yield .3; letGoAll(); q.o = 0; q.each = q.pose = q.cam = null; q.low = 0; q.drag = 0; q.hand = {}; caps([]); el.classList.remove('end', 'page'); q.end = 0; q.i = i;
  setStage(sc.isle); hour(.4); show('play'); taleText(); const it = sc.play(q); let r = it.next(); q.t = 0; yield 0; yield 0; $('tlB').classList.remove('on'); while (!r.done) { yield r.value; r = it.next(); }
  if (q.k === 'about') return goScene(i + 1); yield 1.1; goScene(i);
}
function letGoAll() { input.clear(); if (mode !== 'play') show('play'); }
function goScene(i) { const n = taleList().length; if (!tale || i < 0) return; if (i >= n) return closeTale(); tale.run = runScene(i); tale.wait = 0; tale.to = i; taleText(); }
function taleText() {
  const q = tale, L = taleList(), i = q.to, sc = L[i], a = q.k === 'about'; $('tlP').innerHTML = L.map((_, k) => `<i class="${k < i ? 'was' : k === i ? 'now' : ''}"></i>`).join('');
  $('tlH').textContent = sc.name; $('tlN').textContent = `${i + 1} of ${L.length}`; if (!a) $('tlS').textContent = sc.text ? sc.text() : ''; $('tlBack').disabled = i === 0; $('tlNext').textContent = !a && i === L.length - 1 ? 'Done' : 'Next';
  $('tlGo').textContent = q.back === 'paused' ? 'Back to my island' : hotSave || read('deadtide-save') ? 'Continue your island' : 'Start playing';
}
function openTale(k) {
  const back = tale ? tale.back : mode === 'paused' ? 'paused' : 'title', home = tale ? tale.home : back === 'paused' ? { ...pack(), spawnLeft: spawnLeft + monsters.filter(m => !m.sea).length } : null, raft = P.fly === 'raft'; stopPlacing();
  tale = { k, back, home, raft: tale ? tale.raft : raft, i: -1, to: 0, t: 0, dt: .016, wait: 0, trash: tale?.trash || [], hand: {}, cut: blackCut, tree: beachTree, look: tale ? tale.look : { yaw: view.yaw, pitch: view.pitch } };
  $('tale').className = k; document.body.classList.add('tale', 't-' + k); document.body.classList.remove(k === 'about' ? 't-how' : 't-about'); $('tale').hidden = false; $('tlS').textContent = ''; $('btnP').hidden = true; for (const s of Object.values(SCREENS)) $(s).hidden = true; goScene(0);
}
function closeTale(play1) {
  const q = tale; if (!q) return; input.clear(); q.trash.forEach(g => scene.remove(g)); tale = null; $('tale').hidden = $('btnP').hidden = true; $('btnP').replaceChildren(); $('tlB').classList.add('on'); caps([]); document.body.classList.remove('tale', 't-about', 't-how'); $('tags').replaceChildren(); ending = 0; hadLock = false;
  setTimeout(() => $('tlB').classList.remove('on'), 60);
  if (q.back === 'paused') { load(q.home); if (q.raft && S.raft) boardRaft(); view.yaw = q.look.yaw; view.pitch = q.look.pitch; help(); drawModes(); show('paused'); return; }
  if (play1) { const d = hotSave || read('deadtide-save'); if (d) return resume(d); openTitle(); audioOn(); return openLook('new'); }
  if (linked.has('about') || linked.has('howto')) { if (/\/play\/(index\.html)?$/.test(location.pathname)) return location.replace('../'); history.replaceState(null, '', location.pathname); } openTitle();
}
function stepTale(dt) {
  const q = tale; q.dt = dt; q.t += dt; S.hp = 100; S.stam = Math.max(S.stam, 60); P.hurt = 0; spawnLeft = 0;
  if (q.fault > 3) return closeTale();
  try { for (let n = 0; n < 4 && tale === q; n++) {
    if (typeof q.wait === 'function') { if (!q.wait() && (q.lim -= dt) > 0) break; q.wait = 0; } else if (q.wait > 0) { q.wait -= dt; if (q.wait > 0) break; }
    if (!q.run) break; const r = q.run.next(); if (r.done) break; q.wait = r.value; q.lim = 6; if (q.wait === 0) break;
  } if (tale === q) q.each?.(dt); } catch (e) { console.warn('A scene stopped early', e); q.fault = (q.fault || 0) + 1; q.each = null; goScene(Math.min(q.to + 1, taleList().length - 1)); }
  if (!tale) return; const h = $('tlHand'), c = q.hand; h.hidden = !c.on; if (c.on) { h.style.transform = `translate(${c.x}px,${c.y}px)`; h.classList.toggle('dn', !!c.down); h.classList.toggle('up', c.y > innerHeight - 74); if (q.drag && stick.id === HAND_ID) pushStick({ clientX: c.x, clientY: c.y }); } $('tale').classList.toggle('low', !!q.low || ['bag', 'talk', 'map'].includes(mode));
}
function taleCam() {
  const q = tale, v = q.cam(q.t); if (camera.aspect < 1) { const k = 1.22; v[0] = lerp(v[3], v[0], k); v[2] = lerp(v[5], v[2], k); } const j = calm ? 0 : shake * .35; shake = Math.max(0, shake - q.dt); const y = Math.max(v[1], heightAt(v[0], v[2]) + .4, .35);
  camera.position.set(v[0] + rand(-j, j), y + rand(-j, j), v[2] + rand(-j, j)); camera.lookAt(v[3], v[4], v[5]); aimCut(0, 0, 0, 99);
}
tap('about1', () => { audioOn(); openTale('about'); }); tap('how1', () => { audioOn(); openTale('how'); }); tap('about2', () => openTale('about')); tap('how2', () => openTale('how'));
tap('tlX', () => closeTale()); tap('tlX2', () => closeTale()); tap('tlNext', () => goScene(tale.to + 1)); tap('tlBack', () => goScene(tale.to - 1)); tap('tlGo', () => closeTale(true)); tap('tlHow', () => openTale('how')); tap('tlAgain', () => openTale('about'));
{ let at = null; const T = $('tale'); T.addEventListener('pointerdown', e => { if (e.isTrusted) touching = e.pointerType === 'touch'; at = e.target.closest('button,#btnP') ? null : [e.clientX, e.clientY]; });
  T.addEventListener('pointerup', e => { if (!at || !tale) return; const dx = e.clientX - at[0], dy = e.clientY - at[1]; at = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) goScene(tale.to + (dx < 0 ? 1 : -1)); else if (tale.k === 'about' && !tale.end && Math.hypot(dx, dy) < 12) goScene(tale.to + (e.clientX < innerWidth * .3 ? -1 : 1)); }); }
function taleKey(e) { if (e.code === 'Tab') return; if (['Enter', 'Space'].includes(e.code) && document.activeElement?.closest?.('#tale')) return; e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape') closeTale(); else if (e.code === 'ArrowLeft') goScene(tale.to - 1); else if (['ArrowRight', 'Space', 'Enter'].includes(e.code) && !tale.end) goScene(tale.to + 1); }

/* every button, numbered on a picture of the real screen */
const BUTTONS = [
  ['#stats', 'Health, hunger, thirst and energy', 'Keep them up. Hunger and thirst hurt you when they run out.'], ['#compass', 'Compass', 'Marks the way to water, the boat, caves and people. Tap it for the map.', 'Marks the way to water, the boat, caves and people. Press M for the map.'], ['#powers', 'Star and powers', 'Your skills, weapons, companion and trophies, and any treasure you can use.', 'Press K for your skills, weapons, companion and trophies.'],
  ['#when', 'Day and time', 'Night starts just before seven. Red letters mean a giant comes tonight.'], ['#bFolk', 'People', 'Find anyone who has washed ashore.', 'Press F to find anyone who has washed ashore.'], ['#pause', 'Pause', 'Photo mode, difficulty, sound and this guide.', 'Press Esc. Photo mode, difficulty, sound and this guide.'], ['#goal', 'What to do next', 'A hint, and what it takes.'],
  ['#stick', 'Movement circle', 'Slide to walk. Push to the edge to run.', '', 1], ['#bAct', 'The big button', 'Hit, chop, pick up, drink, open, talk. Hold it for a heavy blow.', '', 1], ['#bRoll', 'Roll', 'Dodge an attack.', '', 1], ['#bJump', 'Jump', 'Hold it in the water to dive.', '', 1], ['#bCraft', 'Hammer', 'Switches the bottom bar to things you can make.', '', 1], ['#bBag', 'Backpack', 'Everything you carry.', '', 1], ['#bTorch', 'Torch', 'Light it or put it out.', '', 1],
  ['#inv', 'Bottom bar', 'Tap food to eat it, or a weapon to hold it.', 'Press 1 to 7 to eat food or hold a weapon.']
], KEYLIST = [['W A S D', 'Walk. Hold Shift to run'], ['Mouse', 'Look around'], ['Click or E', 'Hit, chop, pick up, drink, open, talk. Hold it for a heavy blow'], ['R', 'Dodge'], ['Space', 'Jump. Hold it in the water to dive'], ['C', 'Things you can make'], ['Tab', 'The full list of things to make'], ['B', 'Backpack'], ['T', 'Torch']];
function drawButtons() {
  const W = innerWidth, H = innerHeight, box = $('btnP'), list = BUTTONS.filter(b => touching || !b[4]), rects = list.map(b => document.querySelector('#hud ' + b[0])?.getBoundingClientRect()).map(r => r && r.width > 1 && r.height > 1 ? r : null);
  aimCamera(0); const pic = grab(Math.round(Math.min(W, 1100)), Math.round(Math.min(W, 1100) * H / W), 0), hud = $('hud').cloneNode(true), c = hud.querySelector('canvas'); c.width = $('compass').width; c.height = $('compass').height; c.getContext('2d').drawImage($('compass'), 0, 0); hud.hidden = false; hud.setAttribute('inert', ''); hud.setAttribute('aria-hidden', 'true'); for (const s of ['toast', 'pop', 'boss', 'keys', 'aim']) hud.querySelector('#' + s)?.remove();
  const f = document.createElement('div'), dl = document.createElement('div'), h = document.createElement('div'); f.id = 'btnF'; dl.id = 'btnL'; h.id = 'btnH'; f.append(pic, h); h.append(hud); box.replaceChildren(f, dl); box.hidden = false; $('tale').classList.add('page');
  const wide = W / H > 1.05, room = box.clientWidth - 28, w = wide ? Math.min(room * .58, (H - 120) * W / H) : Math.min(room, (H * .5) * W / H), k = w / W; f.style.width = w + 'px'; f.style.height = H * k + 'px'; h.style.cssText = `width:${W}px;height:${H}px;transform:scale(${k})`;
  let n = 0; const put = []; list.forEach((b, i) => { const r = rects[i]; if (!r) return; n++; const e = document.createElement('b'); e.textContent = n; let x = clamp((['#stats', '#goal', '#inv'].includes(b[0]) ? r.left + 10 : b[0] === '#when' ? r.left - 6 : r.left + r.width * (r.width > 60 ? .2 : .1)) * k, 11, w - 11), y = clamp((b[0] === '#inv' || r.height > 60 && b[0] !== '#stick' && b[0] !== '#bAct' ? r.top + 8 : r.top + r.height * .12) * k, 11, H * k - 11); for (let t = 0; t < 12; t++) { const o = put.find(o => Math.hypot(o[0] - x, o[1] - y) < 22); if (!o) break; y += 6; } put.push([x, y]); e.style.left = x + 'px'; e.style.top = y + 'px'; f.append(e); dl.insertAdjacentHTML('beforeend', `<p><b>${n}</b><span><strong>${b[1]}</strong>${!touching && b[3] || b[2]}</span></p>`); });
  if (!touching) dl.insertAdjacentHTML('beforeend', KEYLIST.map(([a, t]) => `<p><kbd>${a}</kbd><span>${t}</span></p>`).join(''));
}
/* ---------- main loop ---------- */
const ring = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, opacity: .8, depthTest: false, fog: false })); ring.renderOrder = 5; scene.add(ring);
let perf = 0, wasNight = false, saveIn = 12, ending = 0, hotSave = null;
function newDay() {
  for (const b of built) if (b.k === 'barrel') b.n = 6; asNew();
  folkDawn(); campDawn(); S.day++; for (const o of res) if (o.gone && o.gone <= S.day && Math.hypot(o.x - P.x, o.z - P.z) > 5) { let ok = true; for (const b of built) if (Math.hypot(b.x - o.x, b.z - o.z) < (b.k === 'shelter' ? 4.5 : 2.2)) ok = false; if (ok) { o.gone = 0; place(o); } } for (const b of boars) if (b.shorn && b.shorn <= S.day) b.shorn = 0; { const c = boars.find(b => b.kind === 'fowl' && b.male); play('crow', c && Math.hypot(c.x - P.x, c.z - P.z) < 60 ? c : { x: P.x + 25, z: P.z + 14 }, 1.6, 1, 4); } moreAnimals();
}
function win() { if (P.car) getOut(); if (P.fly) stopFly(); for (const f of folk) f.rig.g.visible = f.met; mode = 'ending'; show('ending'); ending = 0; S.torch = 0; S.t = .29; boatG.parts[0].visible = false; for (const k in toolGeo) held[k].visible = false; sfx.dawn(); }
function die() { if (tale) { S.hp = 100; return; } if (saved()) return; if (S.daily) { S.hp = 0; return endDaily('dead'); } if (P.car) getOut(); if (P.fly) stopFly(); S.hp = 0; $('why').textContent = `${cause || 'The island won'} on day ${S.day}, after ${S.kills} ${S.kills === 1 ? 'kill' : 'kills'}.`; stopPlacing(); play('dead'); show('dead'); }
function tick(dt) {
  S.t += dt / 600 * (!isNight() ? 1 : redNight() ? king?.st === 'die' ? 0 : .8 : S.redDone === S.day ? 3.5 : 1.35); if (S.t >= 1) S.t -= 1;
  const n = isNight();
  if (n && !wasNight) { say(redDay() ? 'The Red Tide has come.' : S.day === 1 ? 'Night is falling. Something is moving under the sand.' : 'Night ' + S.day + '. They are coming.'); if (!S.tipF) { S.tipF = 1; say(touching ? 'Tap the roll button to dodge. Hold the big button for a heavy blow.' : 'Press R to dodge. Hold the attack for a heavy blow.'); } sfx.dusk(); spawnLeft = Math.round((9 + S.day * 6 + (S.lit ? 12 : 0)) * rules().n); spawnIn = 3; }
  if (!n && wasNight) { for (const m of monsters) if (!m.sea) dropMonster(m, true); monsters = monsters.filter(m => m.sea); spawnLeft = 0; if (S.daily) { wasNight = n; return endDaily('dawn'); } newDay(); if (S.lit) { wasNight = n; return win(); } say(`Dawn of day ${S.day}. The dead burn away.`); if (redDay()) say('The sea is the wrong colour. The Red Tide comes tonight.'); sfx.dawn(); save(); save('deadtide-dawn'); }
  wasNight = n;
  if (n && !redDay() && S.redDone !== S.day && spawnLeft > 0 && (spawnIn -= dt) < 0 && monsters.filter(m => !m.sea).length < Math.min(16, 5 + S.day * 2 + (S.lit ? 4 : 0)) * Math.min(1.2, rules().n)) { if (spawnNear()) spawnLeft--; spawnIn = rand(4, 9) / (1 + S.day * .12 + (S.lit ? .6 : 0)); }
  movePlayer(dt); P.cool -= dt; P.hurt = Math.max(0, P.hurt - dt * 1.6);
  if (pending && (pending.in -= dt) < 0) { const { t, h } = pending; pending = null; strike(t, h); }
  target = findTarget(); if (placing) stepPlacing(); stepAct(dt); stepCorpses(dt); wantJump = false;
  for (const d of drops) if (d.auto && Math.hypot(d.x - P.x, d.z - P.z) < 1.5) { const left = stow(S.pack, d.k, d.n); if (left < d.n) { say(`+${d.n - left} ${NAMES[d.k].toLowerCase()}`); sfx.take(); hudDirty = true; } if (left) { d.n = left; d.auto = 0; say('Backpack full'); } else { world.remove(d.m); d.n = 0; } }
  if (drops.some(d => !d.n)) drops = drops.filter(d => d.n);
  stepHalls(dt); stepSecrets(dt); if (mode !== 'play') return; stepIsle(dt); if (mode !== 'play') return; stepLegend(dt); stepCamp(dt); if (mode !== 'play') return; stepFolks(dt); stepSeaLife(dt); stepSeaSpawns(dt); stepSkeeter(dt); stepShots(dt); for (const m of monsters) if (!m.dead) stepMonster(m, watchT > 0 ? dt * .15 : dt); monsters = monsters.filter(m => !m.dead); for (const b of boars) stepBoar(b, dt); stepBirds(dt); stepSwarms(dt); boars = boars.filter(b => !b.dead);
  for (const f of fires) if (f.fuel > 0) { f.fuel -= dt; if (f.fuel <= 0 && !f.theirs) say('A campfire has gone out'); }
  const jade = relicHas(7) ? .67 : 1; S.food = Math.max(0, S.food - dt * .15 * rules().need * jade * (P.sprint ? 1.6 : 1)); S.water = Math.max(0, S.water - dt * .19 * rules().need * here().thirst * jade * (P.sprint ? 1.6 : 1));
  if (S.venom > 0) { S.venom -= dt; if (S.hp > 8) S.hp -= dt * 1.1; if (Math.random() < dt * 1.5) puff(P.x, P.y + 1.2, P.z, '#7fae3a', 1, { up: .6, s: .04 }); }
  if (S.food <= 0 || S.water <= 0) { S.hp -= dt * 1.4; cause = `${who || 'You'} ran out of ${S.water <= 0 ? 'water' : 'food'}`; } else if (S.food > 45 && S.water > 45) S.hp = Math.min(100, S.hp + dt * .4);
  if (S.hp <= 0) return die(); if ((saveIn -= dt) < 0) { saveIn = 12; save(); }
}
function flicker(f, s) { f.scale.set(s * (1 + Math.sin(perf * 13 + s) * .12), s * (1 + Math.sin(perf * 17) * .16 + Math.sin(perf * 7) * .1), s * (1 + Math.cos(perf * 11) * .12)); f.rotation.y = perf * 2; }
function visuals(dt) {                          // everything that moves whether or not the game is paused
  drawWalls(); wind.value = wx.windT; for (const o of res) if (o.wob > 0) { o.wob -= dt; place(o, o.s, o.wob > 0 ? Math.sin(o.wob * 40) * o.wob * .12 : 0); }
  stepBreaks(dt);
  const list = []; for (const f of fires) { const on = f.fuel > 0, s = .55 + clamp(f.fuel / 200, 0, 1) * .5; f.f.visible = on; if (on) { flicker(f.f, s); list.push([f.x, f.y + 1, f.z, 26 * s]); if (Math.random() < dt * 5) puff(f.x, f.y + .7, f.z, ['#ffb52e', '#ff7a18'], 1, { lit: 1, g: -1, up: 1, sp: .5, life: 1.4, s: .05 }); } }
  for (const b of built) if (b.jolt > 0) { b.jolt -= dt; b.m.position.x = b.x + (b.jolt > 0 ? Math.sin(perf * 55) * .05 : 0); }
  for (const b of built) if (b.shake > 0) { if (b.k === 'wall') wallsDirty = true; b.shake -= dt; b.m.position.x = b.x + (b.shake > 0 ? Math.sin(b.shake * 60) * .05 : 0); }
  for (const b of built) if (b.k === 'post' || b.k === 'furnace') { flicker(b.f, b.k === 'post' ? .42 : .32); const [x, z] = outOf(b, 0, b.k === 'post' ? 0 : 1); list.push([x, b.y + (b.k === 'post' ? 2.2 : .7), z, b.k === 'post' ? 20 : 9]); }
  for (const b of built) if (b.k === 'car') { if (P.car !== b && b.fuel > 0 && b.puffT > 0) b.puffT = 0; if (P.car === b && isNight()) list.unshift([b.x - Math.sin(b.ry) * 4.5, b.y + 1.5, b.z - Math.cos(b.ry) * 4.5, 42]); }
  for (const b of shacks()) if (b.lvl > 1) { if (isNight()) { const [x, z] = outOf(b, .78, 2.6); list.push([x, b.y + 1.9, z, 16]); } if (Math.random() < dt * 2.2 && far(b, P) < 50) { const [x, z] = outOf(b, SHACK.W + .42, -.9); puff(x, b.y + (b.lvl > 3 ? 7.3 : 4.4), z, ['#a9a9a6', '#8b8b88'], 1, { up: 1.2, g: -.8, sp: .3, s: .16, life: 2 }); } }
  drawSecrets(dt, list); drawIsle(dt, list); drawLegend(dt); drawCamp(dt);
  if (S.torch && held.lantern.visible) { const v = held.lantern.getWorldPosition(V()); list.unshift([v.x, v.y + .3, v.z, 38]); }
  if (S.torch && held.torch.visible) { flicker(held.flame, .34); const v = held.flame.getWorldPosition(V()); list.unshift([v.x, v.y + .2, v.z, 15]); }
  list.sort((a, b) => Math.hypot(a[0] - camera.position.x, a[2] - camera.position.z) - Math.hypot(b[0] - camera.position.x, b[2] - camera.position.z)); lamps.forEach((l, i) => { const q = list[i]; l.intensity = q ? q[3] * (1 + Math.sin(perf * 12 + i) * .08) * lerp(1, .35, U.uDay.value) : 0; if (q) { l.position.set(q[0], q[1], q[2]); l.distance = q[3] > 30 ? 30 : 17; } });
  ring.visible = mode === 'play' && tale?.k !== 'about' && !!target && !target.noRing && !placing; if (ring.visible) { const t = target, s = t.kind === 'loot' ? 2.2 : t.kind === 'boat' || t.kind === 'sail' ? 2.9 : t.kind === 'rest' ? 1.2 : t.kind === 'cave' || t.kind === 'leave' ? 1.6 : (t.kind === 'mob' || t.kind === 'shear' ? t.o.r : Math.max(.35, t.o.rad || .35)) + .35; ring.position.set(t.x, (halls.length && P.x < 500 ? footAt(t.x, t.z, P.y) : heightAt(t.x, t.z)) + .12, t.z); ring.scale.setScalar(s); ring.material.color.set(t.kind === 'mob' ? '#ff5a48' : '#ffd166'); }
  sea.position.y = Math.sin(perf * .5) * .05 - tideK * .75; sea.material.uniforms.uL.value = -tideK * .75; stepBits(dt); stepAudio(dt);
}
let camD = 4;
function aimCamera(dt) {
  const port = camera.aspect < 1; camera.clearViewOffset(); const W = innerWidth, Hh = innerHeight;
  if (tale?.cam) return taleCam();
  if (mode === 'title') { const a = spawn.a + Math.sin(perf * .06) * .25, x = spawn.x + Math.cos(a) * 9.5, z = spawn.z + Math.sin(a) * 9.5; camera.position.set(x, 1.7, z); camera.lookAt(spawn.x - Math.cos(spawn.a) * 6, 3.6, spawn.z - Math.sin(spawn.a) * 6); return; }
  if (mode === 'look') { const f = P.face, d = port ? 3.4 : 3.1; camera.position.set(P.x - Math.sin(f) * d, P.y + 1.35, P.z - Math.cos(f) * d); camera.lookAt(P.x, P.y + .95, P.z); port ? camera.setViewOffset(W, Hh, 0, Hh * .27, W, Hh) : camera.setViewOffset(W, Hh, Math.min(220, W * .23), 0, W, Hh); return; }
  if (ph && (mode === 'photo' || mode === 'card')) return aimPhoto();
  if (atSea()) {   // the boat slides off the beach and out to sea with the castaway aboard
    const a = boat.a, q = 2 + smooth(0, 3, ending) * 7 + Math.max(0, ending - 1.5) ** 1.5 * 1.7, c = Math.cos(a), n = Math.sin(a), bx = boat.x + c * q, bz = boat.z + n * q, y = Math.max(-.3, heightAt(bx, bz)) + (q > 9 ? Math.sin(perf * 1.6) * .09 : 0);
    boatG.position.set(bx, y, bz); boatG.rotation.set(Math.sin(perf * 1.3) * .03, boat.ry, Math.sin(perf) * .05); P.x = bx - c * 1.1; P.z = bz - n * 1.1; hero.g.position.set(P.x, y + .33, P.z); hero.g.rotation.y = boat.ry + smooth(4, 5.5, ending) * 3.14; animate(hero, 0, 0, { armR: ending > 4.5 ? 2.7 + Math.sin(perf * 7) * .3 : undefined }); if (ending > 4.5) hero.armR.rotation.z = .3; hero.torso.rotation.x = hero.head.rotation.x = 0;
    const k = 7 + ending * .35; camera.position.set(boat.x + c * (q * .8 - 6.5) - n * k * .75, 2.6 + ending * .12, boat.z + n * (q * .8 - 6.5) + c * k * .75); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 1.5); camera.lookAt(bx, y + 1.9, bz); return;
  }
  const cp = Math.cos(view.pitch), fx = -Math.sin(view.yaw) * cp, fy = Math.sin(view.pitch), fz = -Math.cos(view.yaw) * cp, sh = port ? .15 : .55, tx = P.x + Math.cos(view.yaw) * sh, ty = P.y + 1.7, tz = P.z - Math.sin(view.yaw) * sh; let d = (port ? 5.2 : 4.3) + (P.car ? 2.8 : P.fly ? 3.2 : 0);
  for (let q = .5; q < d; q += .25) if (ty - fy * q < Math.max(heightAt(tx - fx * q, tz - fz * q) + .35, P.swim ? -99 : .3)) { d = Math.max(.8, q - .25); break; }
  const cave = caveOf(P.x); if (cave) for (let q = .4; q < d; q += .2) { const x = tx - fx * q, z = tz - fz * q; if (z > cave.exit.z - .6 || wallDist(x, z) > -.5 || ty - fy * q > caveGrid(cave, cave.hi, x, z) - .35) { d = Math.max(.7, q - .3); break; } }
  const home = shackAt(P.x, P.z);              // indoors: lift off the roof and any wall between you and the camera
  for (const b of shacks()) { const on = b === home; b.roof.visible = !on; const n = [[0, 1], [0, -1], [-1, 0], [1, 0]]; b.walls.forEach((w, i) => { const [ox, oz] = outOf(b, ...n[i]); w.visible = !on || (ox - b.x) * -fx + (oz - b.z) * -fz < .25; }); b.door.visible = b.hp > 0 && b.walls[0].visible; }
  near(tx - fx * d, tz - fz * d, 4, o => {       // step in front of a trunk that would fill the view
    if (!o.type || !o.rad || o.gone || TYPES[o.type].give.stone) return; const q = -((o.x - tx) * fx + (o.z - tz) * fz) / (cp * cp), side = Math.abs((o.x - tx) * Math.cos(view.yaw) - (o.z - tz) * Math.sin(view.yaw)); if (q > d - 1.7 && q < d + .8 && side < o.rad + .35) d = Math.max(1.8, Math.min(d, q - .7));
  });
  if (halls.length && P.x < 500) for (let q = .5; q < d; q += .2) if (wallAt(tx - fx * q, ty - fy * q, tz - fz * q, .2, inHall)) { d = Math.max(.9, q - .3); break; }
  if (P.ride) d = port ? 6 : 5.4;
  camD = d < camD ? d : lerp(camD, d, 1 - Math.exp(-dt * 5)); shake = Math.max(0, shake - dt); P.kick = calm ? 0 : P.kick * Math.exp(-dt * 11); camD -= P.kick * .3 * (1 - Math.exp(-dt * 60)); const j = shake * .35; camera.position.set(tx - fx * camD + rand(-j, j), ty - fy * camD + rand(-j, j), tz - fz * camD + rand(-j, j)); camera.lookAt(tx + fx * 5, ty + fy * 5, tz + fz * 5); aimCut(fx, fy, fz, camera.position.y);
  if (cine > 0 && king) { const u = smooth(0, .7, 4.6 - cine) * smooth(0, .7, cine); view.yaw = turn(view.yaw, Math.atan2(P.x - king.x, P.z - king.z), 1 - Math.exp(-dt * 5)); camera.lookAt(kv[5].set(tx + fx * 60, ty + fy * 60, tz + fz * 60).lerp(kv[6].set(king.x, king.kind ? king.y + (king.kind === 'queen' ? 3 : 7) : 12, king.z), u)); }
}
let titleMobs = [];
function openTitle() {
  load(fresh(20261)); clearMobs(); S.t = .81; hero.g.visible = false; const a = spawn.a; for (const [o, d, t] of [[-3.4, 1.5, 'zombie'], [2.6, 4, 'zombie'], [.2, 8, 'zombie'], [-6, 6, 'zombie'], [5.4, 9, 'brute'], [-2.2, -2.2, 'crawler']]) { const x = spawn.x - Math.cos(a) * d - Math.sin(a) * o, z = spawn.z - Math.sin(a) * d + Math.cos(a) * o, m = addMonster(t, x, z, true); m.face = Math.atan2(-Math.cos(a), -Math.sin(a)) + rand(-.3, .3); }
  $('cont').hidden = !(hotSave || read('deadtide-save')); if (!$('cont').hidden) $('new').classList.add('alt'); show('title');
}
function openLinked() {                         // skip the title screen when the website has already asked
  const d = linked.has('continue') && read('deadtide-save'); if (d) { try { return resume(d); } catch (e) { console.warn('Could not open the saved island', e); return openTitle(); } }
  openTitle(); if (linked.has('about') || linked.has('howto')) return openTale(linked.has('about') ? 'about' : 'how'); if (linked.has('daily')) return startDaily(); if (linked.has('new') || linked.has('continue')) openLook('new');
}
function frame(dt) {
  perf += dt; let g = dt; if (tale) stepTale(dt); if (mode === 'play') { if (cine > 0) { cine -= dt; g = dt * .06; } else if (freeze > 0) { freeze -= dt; g = dt * .04; } else if (slowT > 0) { slowT -= dt; g = dt * .35; } tick(g); if (mode === 'play') stepRed(g, dt); drawBoss(); } hero.g.visible = mode !== 'title';
  if (mode !== 'play') trail.visible = false; if (mode === 'play') { poseHero(g); drawHud(); drawAct(); }
  else if (mode === 'look') { const f = Math.atan2(-Math.cos(spawn.a), -Math.sin(spawn.a)); if (lookBack === 'new') { P.x = spawn.x; P.z = spawn.z; P.y = heightAt(P.x, P.z); P.face = f; } hero.g.position.set(P.x, P.y, P.z); hero.g.rotation.y = P.face + spin; const b = calm ? 0 : Math.sin(perf * 1.8) * .04; for (const n of ['legL', 'legR']) hero[n].rotation.set(0, 0, 0); hero.armL.rotation.set(b, 0, -.13); hero.armR.rotation.set(-b, 0, .13); hero.foreL.rotation.x = hero.foreR.rotation.x = .16; hero.shinL.rotation.x = hero.shinR.rotation.x = -.04; hero.head.rotation.set(0, Math.sin(perf * .7) * .15, 0); hero.torso.rotation.set(0, 0, 0); for (const k in toolGeo) held[k].visible = false; }
  else if (ph && mode === 'photo') { if (!ph.pose) { P.face = ph.face; poseHero(0); } else stepPhoto(dt); }
  else if (mode === 'title') for (const m of monsters) { m.step += dt * (m.type === 'crawler' ? .8 : 1.1); poseMonster(m); m.rig.g.position.set(m.x, m.y, m.z); m.rig.g.rotation.y = m.face; }
  if (mode === 'ending') { ending += dt; if (ending > 9 && !tale) sailed(); }
  if (tale) tale.pose?.();
  aimCamera(dt); drawTells(); if (P.swim && P.y > FLOAT - .35 && mode === 'play') camera.position.y = Math.max(camera.position.y, .35); cull(dt); visuals(dt); stepWeather(dt); drawTags(dt); light(mode === 'look' ? .36 : atSea() ? .3 : ph ? ph.t : S.t, mode === 'title' ? spawn3 : P); renderer.render(scene, camera);
}
/* ---------- weather ---------- */
const WX = { clear: { c: 0, r: 0, f: 0, w: 1 }, cloudy: { c: .75, r: 0, f: .08, w: 1.3 }, rain: { c: .92, r: .6, f: .3, w: 1.7 }, storm: { c: 1, r: 1, f: .42, w: 2.8 }, fog: { c: .6, r: 0, f: .97, w: .5 } };
const rainN = isTouch ? 2600 : 4500, rainU = { uFl: { value: 0 }, uT: { value: 0 }, uA: { value: 0 }, uC: { value: V() }, uH4: { value: new THREE.Vector4(0, 0, 0, 0) }, uCol: { value: V() }, uW: { value: 0 } };
const rain = (() => { const p = [], e = [], ix = []; for (let i = 0; i < rainN; i++) { const a = [rand(1), rand(1), rand(1)]; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(...a); e.push(u, v); } const q = i * 4; ix.push(q, q + 1, q + 2, q, q + 2, q + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: rainU, vertexShader: `attribute vec2 e;uniform float uT,uW,uFl;uniform vec3 uC;uniform vec4 uH4;varying float a;
    void main(){vec3 b=vec3(24.,15.,24.);float sp=14.+fract(position.x*7.3)*5.;if(uFl>.5)sp=(uFl>1.5?1.1:1.9)+fract(position.x*7.3)*1.2;vec3 w=position*b;w.y-=uT*sp;w.x+=uT*uW*(uFl>.5?.8:1.);if(uFl>.5){w.x+=sin(uT*1.3+position.y*40.)*.5;w.z+=cos(uT*1.1+position.x*40.)*.5;}w=mod(w-uC,b)-b*.5+uC;vec2 q=w.xz-uH4.xy;vec2 l=vec2(q.x*cos(uH4.z)-q.y*sin(uH4.z),q.x*sin(uH4.z)+q.y*cos(uH4.z));
    float dry=uH4.w>.5&&abs(l.x)<2.6&&abs(l.y)<2.5?0.:1.,d=distance(w,uC);if(uFl>.5){float z=(.022+fract(position.z*9.1)*.022)*(1.+d*.05);w+=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*(e.y*2.-1.)*z+vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*e.x*z;}else{w+=vec3(-uW/sp,1.,0.)*e.y*.62;w+=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*e.x*(.005+.0013*d);}a=dry*(uFl>.5?1.6:1.-e.y*.75)*smoothstep(12.,7.,distance(w.xz,uC.xz))*smoothstep(.6,2.,d);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: 'uniform float uA;uniform vec3 uCol;varying float a;void main(){gl_FragColor=vec4(uCol,a*uA);}' })); m.frustumCulled = false; m.visible = false; scene.add(m); return m; })();
const boltG = new THREE.BufferGeometry(); boltG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(14 * 18), 3)); const bolt = new THREE.Mesh(boltG, new THREE.MeshBasicMaterial({ color: '#eaf2ff', side: THREE.DoubleSide, fog: false, toneMapped: false })); bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
const wx = { c: 0, r: 0, f: 0, w: 1, flash: 0, next: 9, windT: 0 };
function strikeBolt() {
  const a = view.yaw + rand(-1.1, 1.1), d = rand(75, 130), cx = P.x - Math.sin(a) * d, cz = P.z - Math.cos(a) * d, y0 = Math.max(0, heightAt(cx, cz)), rx = Math.cos(a), rz = -Math.sin(a), o = [], w = .35; let px = rand(-9, 9), py = 75;
  for (let i = 1; i <= 14; i++) { const x = i === 14 ? 0 : px * .8 + rand(-6, 6), y = lerp(75, y0, i / 14), v = (u, h) => [cx + rx * u, h, cz + rz * u]; o.push(...v(px - w, py), ...v(px + w, py), ...v(x + w, y), ...v(px - w, py), ...v(x + w, y), ...v(x - w, y)); px = x; py = y; }
  boltG.attributes.position.array.set(o); boltG.attributes.position.needsUpdate = true; wx.flash = 1; const wait = d / 90; play(d < 75 ? 'clap1' : 'clap2', null, clamp(1.15 - d / 260, .35, 1), 1, wait);
}
function stepWeather(dt) {                      // S.wx is the current kind, S.wxT the seconds left of it
  if (mode === 'play') {
    if ((S.wxT -= dt) < 0) {
      const next = { clear: ['cloudy', 'cloudy', 'rain', 'fog'], cloudy: ['rain', 'rain', 'storm', 'clear'], rain: ['storm', 'cloudy', 'clear'], storm: ['rain', 'cloudy'], fog: ['clear', 'cloudy'] }; S.wx = pick(next[S.wx] || next.clear); S.wxT = { clear: rand(90, 170), cloudy: rand(35, 70), rain: rand(60, 120), storm: rand(50, 90), fog: rand(50, 90) }[S.wx];
      if (P.x < 500) say({ clear: 'The sky is clearing', cloudy: 'Clouds are rolling in', rain: 'It has started to rain', storm: 'A storm is breaking over the island', fog: 'Fog is creeping in from the sea', ...here().sayWx }[S.wx]);
    }
    if (wx.r > .3 && P.x < 500) { if (here().flake < 2) for (const b of built) if (b.k === 'barrel' && b.n < 6 && (b.wet = (b.wet || 0) + dt * wx.r) > 9) { b.wet = 0; b.n++; } for (const f of fires) if (f.fuel > 0 && f.x < 500 && !shackAt(f.x, f.z)) f.fuel -= dt * wx.r * [1.1, .5, 0][here().flake]; if (!here().flake && !shackAt(P.x, P.z)) S.water = Math.min(100, S.water + dt * .12 * wx.r); }
  }
  const W = ['play', 'craft', 'paused', 'bag', 'talk', 'people', 'rest', 'dead', 'photo', 'card'].includes(mode) && !atSea() ? WX[S.wx] || WX.clear : WX.clear, k = 1 - Math.exp(-dt * .28); for (const n of ['c', 'r', 'f', 'w']) wx[n] = lerp(wx[n], W[n], k); wx.windT += dt * wx.w; wx.flash = Math.max(0, wx.flash - dt * 2.6);
  const out2 = P.x < 500, home = shackAt(P.x, P.z); if (S.wx === 'storm' && wx.r > .75 && mode === 'play' && out2 && isle !== 'ice' && (wx.next -= dt) < 0) { wx.next = rand(7, 18); strikeBolt(); }
  bolt.visible = out2 && wx.flash > .62 && (wx.flash > .85 || wx.flash < .75); rain.visible = out2 && !inHall && wx.r > .02 && camera.position.y > sea.position.y; const u = rainU, kd = .3 + .7 * U.uDay.value; u.uT.value += dt * 1; u.uC.value.copy(camera.position); u.uA.value = Math.min(1, wx.r * 1.3) * .6; u.uFl.value = here().flake; here().flake === 1 ? u.uCol.value.set(.96 * kd, .98 * kd, kd) : here().flake ? u.uCol.value.set(.22, .19, .18) : u.uCol.value.set(.74 * kd, .82 * kd, .9 * kd); u.uW.value = -1.5 - (wx.w - 1) * 2; home ? u.uH4.value.set(home.x, home.z, home.ry, 1) : u.uH4.value.set(0, 0, 0, 0);
  if (rain.visible && !here().flake && Math.random() < dt * 40 * wx.r) { const a = rand(6.28), d = rand(1.5, 8), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (!shackAt(x, z) && !hallOf(x, z, P.y)) puff(x, Math.max(0, heightAt(x, z)) + .03, z, '#cfe0e6', 2, { up: 1.1, sp: .6, s: .03, life: .25, w: .02 }); }
}
const spawn3 = { get x() { return spawn.x; }, y: 0, get z() { return spawn.z; } };
function resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
addEventListener('resize', resize);
let last = 0, slow = 0, frames = 0;
function ease() {                               // first a slightly softer picture, then less far scenery, then simpler shadows
  if (ratio > 1.05) { ratio = Math.max(1, ratio * .82); return resize(); }
  if (detail < 3) { detail++; cullIn = 0; if (detail > 1) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.setScalar(detail === 2 ? 768 : 512); } return; }
  if (ratio > .75) { ratio = Math.max(.75, ratio * .82); return resize(); } if (sun.castShadow) sun.castShadow = false;
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (raw <= 0) return;
  if (raw < .25) { slow += raw; if (++frames === 60) { const f = slow / 60; fps = 1 / f; if (f > .026) ease(); slow = frames = 0; } }   // lower the resolution on slow devices
  frame(Math.min(.05, raw));
}
function boot(d) {
  const tries = read('deadtide-boot') || 0; store('deadtide-boot', tries + 1);   // still there next time means the last start died: open with less detail, then without the saved island
  if (tries) { ratio = 1; detail = 3; sun.castShadow = false; }
  setTimeout(() => store('deadtide-boot', 0), 4000); addEventListener('pagehide', () => store('deadtide-boot', 0));
  const l = read('deadtide-look'); if (l?.look) { for (const k in LOOKS) if (Number.isInteger(l.look[k])) look[k] = clamp(l.look[k], 0, (LOOKS[k].opts || LOOKS[k].sw).length - 1); who = String(l.who || '').slice(0, 16); }
  if (d?.save) { hotSave = d.save; } resize(); hotSave || tries > 1 ? openTitle() : openLinked(); $('load').remove(); setTimeout(makeSounds, 600);
window.deadtide = { atSide, hallRoute, stepFolks, get tale() { return tale; }, openTale, closeTale, goScene, ABOUT, LESSONS, bp, get logs() { return logs; }, get falling() { return falling; }, get hurtList() { return hurtList; }, get stumps() { return stumps; }, scrapSet, bringDown, hallOfT: (x, z) => hallsAt(x, z).some(h => inside(h, x, z)), wound, isTree, setStumps, fell, strike, geo, TYPES, place, get halls() { return halls; }, get spots() { return spots; }, get inHall() { return inHall; }, footAt, hallRoute, hallPush, wallAt, outOf, localTo, place3, local, ISLES, RULES, get isle() { return isle; }, lob, onLava, get lavaPts() { return lavaPts; }, get blocks() { return blocks; }, get lobs() { return lobs; }, get patches() { return patches; }, get boat() { return boat; }, get caves() { return caves; }, rawHeight, raiseBoss, placeR: place, get lane() { return LANE; }, ISLES, setHere(k) { newIsle = k; }, setMode(k) { newMode = k; }, openChart, sailOn, sailed, get plan() { return plan; }, startDaily, endDaily, dailyOf, openPhoto, closePhoto, drawPhoto, get ph() { return ph; }, postcard, campPicture, showCard, resume, get ending() { return ending; }, set ending(v) { ending = v; }, TALENT, get fires() { return fires; }, QUESTS, RARE, ROWS, startQuest, nextStep, stepOf, goalAt, raise, setUp, useStation, callForHelp, rescued, startRow, settle, startFeast, sing, dock, undock, buy, openTrade, syncProps, campDawn, campM, model, skilled, talentFor, addFolk, get sos() { return sos; }, set feastT(v) { feastT = v; }, get feastT() { return feastT; }, get trader() { return trader; }, get deal() { return deal; }, get props() { return props; }, get campG() { return campG; }, SKILLS, TROPHY, PALS, RECIPES, level, perk, gain, choose, knows, trophy, wonNight, openLegend, usePal, stepDog, stepMacaw, addPal, meetPals, keepLegend, landFoe, get pals() { return pals; }, get yanks() { return yanks; }, get zaps() { return zaps; }, get burning() { return burning; }, PLACES, NOTES, chooseSpots, place3, placeAt, readNote, closeNote, usePower, look3, openGlider, rideZip, boardRaft, stopFly, launchRaft, shoreAt, openMap, drawMap, zipAt, heightAt, die, get seen() { return seen; }, get bottles() { return bottles; }, get idols() { return idols; }, get watchT() { return watchT; }, get spawn() { return spawn; }, get peaks() { return peaks; }, get res2() { return res; }, get king() { return king; }, raiseKing, stepRed, redDay, redNight, waveNow, grabArm, fireBallista, ringBell, get shots() { return shots; }, get redK() { return redK; }, get cine() { return cine; }, set cine(v) { cine = v; }, dodge, stepAct, strike, blow, ease, mus, danger, stepMusic, get corpses() { return corpses; }, get detail() { return detail; }, get freeze() { return freeze; }, get slowT() { return slowT; }, input, KIN, addAnimal, spook, beastRig, stepBoar, poseAnimal, get flock() { return flock; }, get swarms() { return swarms; }, play, loops, bank, SND, stepAudio, audioOn, underfoot, get audio() { return { AC, out, unmade, voices, heard }; }, addSkeeter, stepSkeeter, swat, get skeeter() { return skeeter; }, seaRig, bendSpine, stepSeaMonster, get seaIn() { return seaIn; }, toggleBar, tapBar, get barIds() { return barIds; }, stopPlacing, finishPlace, get mounds() { return mounds; }, get holes() { return holes; }, dig, digLevel, get worn() { return worn; }, get hero() { return hero; }, get held() { return held; }, dress, wayTo, trustUp, handOver, upgradeHouse, get CARS() { return CARS; }, getIn, getOut, fitCar, get folk() { return folk; }, addFolk, openTalk, setJob, stepFolk, folkDawn, planCamp, wx, strikeBolt, mobWalled, shackAt, spawnNear, get S() { return S; }, P, view, frame, tick, load, fresh, addMonster, give, craft, RECIPES, act, show, startNew, openLook, useSlot, upgrade, count, win, addSeaMonster, get sea1() { return sea1; }, camera2: 0, get drops2() { return drops; }, get boat() { return boat; }, get caves() { return caves; }, wallDist, travel, addBuild, heightAt, pack, get drops() { return drops; }, get monsters() { return monsters; }, get boars() { return boars; }, get res() { return res; }, get ponds() { return ponds; }, get summit() { return summit; }, get mode() { return mode; }, camera, get target() { return target; }, get built() { return built; }, keys, renderer, get placing() { return placing; } };
  if (!window.__still) requestAnimationFrame(t => { last = t; loop(t); });
}
const hot = window.claude?.hot; hot?.snapshot?.(() => tale ? tale.home && !tale.home.daily && !tale.home.sailed ? { save: tale.home } : {} : ['play', 'craft', 'paused', 'bag', 'talk', 'people', 'map', 'note', 'legend', 'trade', 'photo', 'card'].includes(mode) && !S.daily && !S.sailed ? { save: pack() } : {});
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
