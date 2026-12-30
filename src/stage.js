// The moving picture: a ring of glass tiles, each holding a cover, around a record that carries the song's own cover.
import * as THREE from 'three';

export const SLOTS = 14;
const RING = { radius: 3.72, turn: 0.98, lean: -0.16, x: 0, y: 0.1 };
const CARD = { w: 1.72, h: 1.72, bend: 0.1, frame: 0.062, round: 0.15, shadow: 0.42 };
const CAMERA = { fov: 44, z: 9.4 };
const TAU = Math.PI * 2;

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const cardVertex = `
varying vec2 vUv; varying float vDepth; varying vec3 vWorld;
uniform float uFlat;
void main(){
  vUv = uv; vec3 p = position;
  p.z -= ${CARD.bend.toFixed(3)} * p.x * p.x * (1.0 - uFlat);
  vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
  vec4 v = viewMatrix * w; vDepth = -v.z; gl_Position = projectionMatrix * v;
}`;
const cardFragment = `
varying vec2 vUv; varying float vDepth; varying vec3 vWorld;
uniform sampler2D uMap; uniform vec3 uAccent, uBg, uGlow, uLight; uniform float uFade, uOpen, uDim, uPulse, uHover, uEdge, uZ;
const vec2 SIZE = vec2(${CARD.w.toFixed(3)}, ${CARD.h.toFixed(3)}); const float FRAME = ${CARD.frame.toFixed(3)}, ROUND = ${CARD.round.toFixed(3)}, SHADOW = ${CARD.shadow.toFixed(3)};
const vec2 SUN = vec2(-0.50, 0.866);
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 p = (vUv - 0.5) * (SIZE + 2.0 * SHADOW);
  float d = box(p, SIZE * 0.5, ROUND), aa = max(fwidth(d), 0.0006);
  float shape = 1.0 - smoothstep(-aa, aa, d);
  float under = box(p + vec2(-0.03, 0.10), SIZE * 0.5 - 0.05, ROUND), shade = 0.62 * pow(1.0 - smoothstep(-0.10, SHADOW - 0.12, under), 2.0) * (1.0 - uOpen * 0.5);
  if (max(shape, shade) * uFade < 0.004) discard;
  // The cover sits inside a frame of clear glass, which bends and softens its edge.
  float inner = box(p, SIZE * 0.5 - FRAME, ROUND - FRAME * 0.7), cover = 1.0 - smoothstep(-aa, aa, inner);
  vec2 uv = p / (SIZE - 2.0 * FRAME) + 0.5;
  vec3 art = texture2D(uMap, uv).rgb;
  vec2 bent = 0.5 + (uv - 0.5) * 0.80;
  vec3 clear = texture2D(uMap, bent, 4.5).rgb * 0.72 + 0.075;
  vec2 g = vec2(dFdx(d), dFdy(d)); vec2 n = g / max(length(g), 1e-5);
  float sun = dot(n, SUN), rim = 0.16 + 0.95 * pow(max(sun, 0.0), 1.6) + 0.42 * pow(max(-sun, 0.0), 3.0);
  clear += 0.13 * sun;
  vec3 c = mix(clear, art, cover);
  c *= 1.0 - 0.30 * (1.0 - smoothstep(0.0, 0.028, abs(inner + 0.010))) * cover;                     // the cover's own thin shadow under the glass
  float line = 1.0 - smoothstep(0.0, 0.0085 + aa, abs(d + 0.0085));
  vec3 light = mix(vec3(1.0, 0.985, 0.96), uAccent, 0.22);
  c += light * line * rim * (0.78 + uPulse * 0.7 + uEdge * 0.15);
  // One soft reflection that slides over the glass as the tile travels round the ring.
  float s = p.x * 0.55 + p.y * 0.9 + vWorld.x * 0.26 - 0.35;
  c += light * (0.085 * exp(-s * s * 3.2) + 0.05 * exp(-pow(s - 0.62, 2.0) * 42.0)) * (1.0 - uOpen * 0.6);
  float reach = distance(vWorld, uLight);
  c *= mix(mix(0.80, 1.06, smoothstep(6.0, 1.5, reach)) + uPulse * 0.07, 1.0, uOpen);
  float fog = smoothstep(-1.0, 4.8, vDepth - uZ) * 0.66 * (1.0 - uOpen);
  c = mix(c, mix(uBg, uGlow, 0.10), fog);
  c = mix(c, uBg, uDim * (1.0 - uOpen));
  c = mix(c, c * 1.1 + 0.03, uHover);
  float alpha = shape + shade * (1.0 - shape);
  gl_FragColor = vec4(c * shape / max(alpha, 0.001), alpha * uFade);
}`;

// The record in the middle: dark glass with light that stays still while the grooves and the cover turn, and a prism rim.
const discFragment = `
varying vec2 vUv; uniform sampler2D uMap; uniform float uFade, uDim, uTurn, uTime, uBeat, uHas; uniform vec3 uBg, uAccent;
// blue, cyan, white, gold, ember: the way light leaves a prism
vec3 prism(float x){ x = fract(x) * 5.0; vec3 a = vec3(0.13, 0.22, 0.72), b = vec3(0.24, 0.70, 0.95), c = vec3(1.0, 0.98, 0.94), d = vec3(1.0, 0.72, 0.36), e = vec3(0.82, 0.27, 0.16); return x < 1.0 ? mix(a, b, x) : x < 2.0 ? mix(b, c, x - 1.0) : x < 3.0 ? mix(c, d, x - 2.0) : x < 4.0 ? mix(d, e, x - 3.0) : mix(e, a, x - 4.0); }
float gleam(float a, float at, float tight){ return pow(max(cos(a - at), 0.0), tight); }
void main(){
  vec2 p = (vUv - 0.5) * 2.0 * 1.34; float r = length(p), a = atan(p.y, p.x), aa = max(fwidth(r), 0.0008);
  float body = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  vec3 c = vec3(0.020, 0.021, 0.024);
  float run = a / 6.28318, groove = 0.5 + 0.5 * sin(r * 520.0), wave = 0.5 + 0.5 * sin(r * 61.0 + sin(r * 23.0) * 2.0);
  float gap = smoothstep(0.012, 0.0, abs(r - 0.60)) + smoothstep(0.010, 0.0, abs(r - 0.79));
  float shine = gleam(a, 2.25, 26.0) + gleam(a, -0.89, 26.0) + 0.45 * (gleam(a, 1.25, 60.0) + gleam(a, -1.89, 60.0)) + 0.10;
  vec3 tint = mix(vec3(1.0), 0.35 + prism(run * 2.0 + r * 0.8), 0.30);
  c += tint * shine * (0.17 + 0.11 * wave + 0.05 * groove) * (1.0 - 0.75 * gap) * smoothstep(0.40, 0.52, r);
  // the label: the song's cover, turning
  float t = uTurn, label = 1.0 - smoothstep(0.415 - aa, 0.415 + aa, r); vec2 q = mat2(cos(t), -sin(t), sin(t), cos(t)) * p / 0.83 + 0.5;
  vec3 art = mix(mix(uAccent * 0.35, uAccent * 0.75, q.y), texture2D(uMap, q).rgb, uHas);
  art *= 0.86 + 0.22 * gleam(a, 2.25, 6.0) + 0.10 * gleam(a, -0.89, 6.0);
  c = mix(c, art, label);
  c += vec3(0.62) * smoothstep(0.006 + aa, 0.0, abs(r - 0.418)) * (0.25 + 0.75 * gleam(a, 2.1, 2.0));
  float hole = 1.0 - smoothstep(0.030 - aa, 0.030 + aa, r); c = mix(c, vec3(0.015), hole); c += 0.5 * smoothstep(0.005 + aa, 0.0, abs(r - 0.034)) * (0.3 + 0.7 * gleam(a, 2.1, 2.0));
  // the rim: white light split into colours
  float lit = 0.10 + pow(0.5 + 0.5 * sin(a * 2.0 + uTime * 0.5), 3.0) + 0.55 * pow(0.5 + 0.5 * sin(a * 3.0 - uTime * 0.33 + 1.0), 6.0);
  vec3 split = mix(prism(run * 2.0 + uTime * 0.03), vec3(1.0), 0.12);
  float edge = smoothstep(0.016 + aa, 0.002, abs(r - 0.985));
  c += split * lit * edge * (0.95 + uBeat * 0.8);
  float halo = exp(-max(r - 1.0, 0.0) * 15.0) * step(0.0, r - 0.0) * (1.0 - body) * lit * (0.34 + uBeat * 0.55);
  float shade = 0.55 * pow(1.0 - smoothstep(0.86, 1.30, length(p + vec2(-0.02, 0.09))), 2.0) * (1.0 - body);
  float alpha = body + (1.0 - body) * clamp(shade + halo * 0.8, 0.0, 1.0);
  vec3 rgb = (c * body + split * halo) / max(alpha, 0.001);
  if (alpha * uFade < 0.004) discard;
  gl_FragColor = vec4(mix(rgb, uBg, uDim * 0.8), alpha * uFade);
}`;
// Behind the ring: the cover, blurred into a dark scene, with soft folds of silk flowing through it.
const sceneFragment = `
varying vec2 vUv; uniform sampler2D uA, uB; uniform vec3 uBg, uAcc; uniform float uMix, uScene, uSilk, uTime, uAspect, uBeat;
void main(){
  vec2 w = vUv + 0.035 * vec2(sin(uTime * 0.13 + vUv.y * 5.0), cos(uTime * 0.11 + vUv.x * 4.0));
  vec3 c = mix(texture2D(uA, w).rgb, texture2D(uB, w).rgb, uMix);
  float grey = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(vec3(grey), c, 1.25); c *= 0.56 / (0.72 + grey);
  float edge = smoothstep(1.05, 0.25, length((vUv - vec2(0.52, 0.56)) * vec2(1.0, 0.92)));
  vec3 base = mix(uBg, c * mix(0.32, 0.92, edge), uScene);
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.1;
  for (float i = 1.0; i < 4.0; i++) { p.x += 0.52 / i * sin(i * 1.6 * p.y + uTime * 0.22 + i); p.y += 0.46 / i * cos(i * 1.4 * p.x + uTime * 0.17); }
  float s = 0.5 + 0.5 * sin(p.x * 2.1 + p.y * 1.5), soft = pow(s, 5.0), crest = pow(s, 46.0);
  base += (mix(uAcc, vec3(1.0), 0.25) * soft * 0.13 + mix(uAcc, vec3(1.0), 0.7) * crest * 0.15) * uSilk * edge * (0.75 + uBeat * 0.55);
  base += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0; // keeps the gradients smooth
  gl_FragColor = vec4(base, 1.0);
}`;
const sceneVertex = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const planeVertex = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export class Stage {
  constructor(canvas, { antialias = true } = {}) {
    THREE.ColorManagement.enabled = false;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 60);
    this.bg = new THREE.Color('#060607'); this.bgTo = this.bg.clone();
    this.glow = new THREE.Color('#ffffff'); this.glowTo = this.glow.clone();
    this.owed = 0;
    this.lightPos = new THREE.Vector3(RING.x, RING.y, 0);
    this.basis = new THREE.Matrix4(); this.turnY = new THREE.Matrix4();
    this.spin = 0; this.spinSpeed = 0.1; this.push = 0; this.time = 0;
    this.playing = false; this.energy = { bass: 0, bands: null, beat: 0, live: false }; this.every = 1; this.count = 0;
    this.kick = 0; this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    this.open = -1; this.hover = -1; this.dim = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.shared = { uBg: { value: this.bg }, uGlow: { value: this.glow }, uLight: { value: this.lightPos }, uDim: { value: 0 }, uPulse: { value: 0 }, uEdge: { value: 0 }, uZ: { value: CAMERA.z } };
    this.edgeTo = 0;
    this.#makeScene(); this.#makeCards(); this.#makeDisc();
    this.ray = new THREE.Raycaster();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.#frame(t));
  }

  #makeCards() {
    const geometry = new THREE.PlaneGeometry(CARD.w + 2 * CARD.shadow, CARD.h + 2 * CARD.shadow, 28, 1);
    const blank = new THREE.DataTexture(new Uint8Array([20, 20, 22, 255]), 1, 1); blank.needsUpdate = true;
    this.cards = Array.from({ length: SLOTS }, (_, i) => {
      const uniforms = { ...this.shared, uMap: { value: blank }, uAccent: { value: new THREE.Color('#222') }, uFade: { value: 0 }, uOpen: { value: 0 }, uFlat: { value: 0 }, uHover: { value: 0 } };
      const material = new THREE.ShaderMaterial({ vertexShader: cardVertex, fragmentShader: cardFragment, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.slot = i; mesh.frustumCulled = false; this.scene.add(mesh);
      return { mesh, uniforms, key: null, next: null, swap: 1, delay: 0, open: 0, shown: 0, pulse: 0, texture: null };
    });
  }

  #makeScene() {
    const dark = new THREE.DataTexture(new Uint8Array([16, 16, 20, 255]), 1, 1); dark.needsUpdate = true;
    this.back = { uA: { value: dark }, uB: { value: dark }, uMix: { value: 0 }, uBg: this.shared.uBg, uAcc: { value: new THREE.Color('#8890a0') }, uScene: { value: 0 }, uSilk: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.6 }, uBeat: { value: 0 } };
    this.backTo = { scene: 0, silk: 0, acc: new THREE.Color('#8890a0'), queue: null };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: sceneVertex, fragmentShader: sceneFragment, uniforms: this.back, depthTest: false, depthWrite: false }));
    m.renderOrder = -10; m.frustumCulled = false; this.scene.add(m);
  }
  /** The song's cover becomes the scene behind the ring. */
  setScene(image, accent) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.filter = 'blur(6px)'; x.drawImage(image, -18, -18, 132, 132);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    this.backTo.queue?.dispose(); this.backTo.queue = t; this.backTo.acc.set(accent);
  }
  #moveScene(dt) {
    const b = this.back, to = this.backTo;
    if (to.queue && b.uMix.value === 0) { b.uB.value = to.queue; to.queue = null; b.uMix.value = 0.001; }
    if (b.uMix.value > 0) { b.uMix.value = Math.min(1, b.uMix.value + dt / 1.1); if (b.uMix.value === 1) { if (b.uA.value !== b.uB.value) b.uA.value.dispose(); b.uA.value = b.uB.value; b.uMix.value = 0; } }
    b.uScene.value = damp(b.uScene.value, to.scene, 3, dt); b.uSilk.value = damp(b.uSilk.value, to.silk, 3, dt); b.uAcc.value.lerp(to.acc, 1 - Math.exp(-2.4 * dt));
    b.uTime.value += dt * (this.calm ? 0.2 : this.playing ? 1 : 0.35); b.uAspect.value = this.w / this.h; b.uBeat.value = this.kick;
  }

  /** While a sung word stands in the middle, the record steps back. */
  hush(on) { this.hushTo = on ? 1 : 0; }
  /** Where the middle of the ring is on the window, and how many pixels one unit takes. */
  get middle() { const v = this.view, unit = this.h / (2 * Math.tan((CAMERA.fov * Math.PI) / 360) * v.z); return { x: this.w / 2 + v.x, y: this.h / 2 + v.y - RING.y * unit, unit }; }

  #makeDisc() {
    this.discU = { uMap: { value: null }, uFade: { value: 0 }, uHas: { value: 0 }, uTurn: { value: 0 }, uTime: { value: 0 }, uBeat: { value: 0 }, uAccent: { value: new THREE.Color('#8a8f94') }, uDim: this.shared.uDim, uBg: this.shared.uBg };
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), new THREE.ShaderMaterial({ vertexShader: planeVertex, fragmentShader: discFragment, uniforms: this.discU, transparent: true, depthWrite: false }));
    this.disc.visible = false; this.scene.add(this.disc); this.record = { shown: 0, next: null, key: null };
  }

  /** Puts a song's cover on the record in the middle. image may be missing: then the label is plain. */
  setDisc(key, image, accent) { if ((this.record.next ?? this.record).key !== key) this.record.next = { key, image, accent }; }

  #placeDisc(dt, soft) {
    const s = this.record, u = this.discU;
    if (s.next) {
      s.shown = s.key ? Math.max(0, s.shown - dt / 0.24) : 0;
      if (s.shown === 0) {
        u.uMap.value?.dispose(); u.uMap.value = null; u.uHas.value = s.next.image ? 1 : 0;
        if (s.next.image) { const c = document.createElement('canvas'), i = s.next.image, m = Math.min(i.width, i.height); c.width = c.height = 512; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, (i.width - m) / 2, (i.height - m) / 2, m, m, 0, 0, 512, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; u.uMap.value = t; }
        u.uAccent.value.set(s.next.accent); s.key = s.next.key; s.next = null;
      }
    } else if (s.key) s.shown = Math.min(1, s.shown + dt / 0.7);
    const x = s.shown, grow = 1 - (1 - x) ** 4;
    u.uTurn.value = (u.uTurn.value + dt * (this.playing ? 1.15 : 0.05) * soft) % TAU; u.uTime.value = this.time; u.uBeat.value = this.kick * soft;
    this.hushed = damp(this.hushed ?? 0, this.hushTo ?? 0, 13, dt);
    const m = this.disc; m.visible = x > 0.01 && this.hushed < 0.97; m.position.copy(this.lightPos);
    m.rotation.set(-0.16 + this.pointer.sy * 0.16, 0.12 + this.pointer.sx * 0.22, 0);
    m.scale.setScalar(Math.max(0.001, (0.72 + 0.28 * grow) * (1 - this.hushed * 0.25)) * (1 + this.kick * 0.055 * soft)); u.uFade.value = Math.min(1, x * 1.6) * (1 - this.hushed);
  }

  resize(w = innerWidth, h = innerHeight, rect = this.rectOf?.()) {
    // Beyond about 5 million pixels the extra sharpness isn't visible, only the heat is.
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(5.2e6 / (w * h)));
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.w = w; this.h = h;
    this.fit(rect ?? { x: 0, y: 0, w, h });
  }

  /** Fits the ring into the free part of the window. An upright ring for square or tall spaces, a lying one for wide spaces. */
  fit({ x, y, w, h }) {
    const t = THREE.MathUtils.smoothstep(w / h, 0.95, 1.95), mix = (a, b) => a + (b - a) * t;
    const scale = Math.min(h / mix(7.5, 5.7), w / mix(5.9, 9.6)); // pixels per unit
    this.view = { x: x + w / 2 - this.w / 2, y: y + h / 2 - this.h / 2, z: this.h / (2 * Math.tan((CAMERA.fov * Math.PI) / 360) * scale), lie: t };
    if (!this.now) this.now = { ...this.view };
  }
  setTheme({ bg, glow, edge = 0, scene = 0, silk = 0 }) { this.backTo.scene = scene; this.backTo.silk = silk; this.edgeTo = edge; this.bgTo.set(bg); this.glowTo.set(glow); }

  /** cards: SLOTS items of { key, accent, paint() -> canvas } or null for an empty place. Only changes are swapped. */
  setCards(cards) {
    let order = 0;
    cards.forEach((card, i) => {
      const c = this.cards[i];
      if (!card) { c.next = null; if (c.key && !c.leaving) { c.leaving = true; if (c.swap >= 0.5) c.swap = 0; } return; }
      c.leaving = false;
      if ((c.next ?? c).key === card.key) return;
      c.next = card; c.delay = order++ * 0.055; if (c.swap >= 1) c.swap = 0;
    });
  }

  /** Sends every card away and leaves only the light. */
  clearCards() { for (const c of this.cards) { c.next = null; if (c.key) { c.leaving = true; if (c.swap >= 0.5) c.swap = 0; } } }

  /** Sweeps the ring round until this card is the big one at the front left. */
  bring(i) {
    const gap = ((((i / SLOTS) * TAU - (3.5 + 1.2 * (this.now?.lie ?? 0)) - this.spin) % TAU) + TAU) % TAU;
    this.owed = gap < 0.5 && !this.calm ? gap + TAU : gap;
  }

  /** Whether the picture really arrives: some phones report no error and show nothing. */
  get works() {
    this.#draw(); const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d'); x.drawImage(this.canvas, 0, 0, 12, 12);
    const d = x.getImageData(0, 0, 12, 12).data; let low = 255, high = 0; for (let i = 0; i < d.length; i++) if (i % 4 !== 3) { low = Math.min(low, d[i]); high = Math.max(high, d[i]); } return high - low > 6;
  }

  nudge(amount) { this.push = Math.max(-5, Math.min(5, this.push + amount)); }
  openCard(i) { this.open = this.open === i ? -1 : i; }
  closeCard() { this.open = -1; }

  pick(x, y) {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    const hit = this.ray.intersectObjects(this.cards.map((c) => c.mesh)).find((h) => this.cards[h.object.userData.slot].shown > 0.5);
    return hit ? hit.object.userData.slot : -1;
  }

  #texture(card) {
    const t = new THREE.CanvasTexture(card.paint());
    t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  #frame(t) {
    if (this.every > 1 && this.count++ % this.every) return; // a wallpaper runs at half rate to spare the battery
    const dt = Math.min(0.05, Math.max(0.001, (t - this.last) / 1000)); this.last = t;
    this.onFrame?.(dt); this.#step(dt); this.#draw();
  }

  /** One finished picture at any size, for the lock screen. Works even while the window is covered. */
  snapshot(w, h) {
    for (let i = 0; i < 70; i++) this.#step(0.05);
    const now = this.now; this.now = null; this.kick = 0; this.resize(w, h, { x: 0, y: 0, w, h }); this.#step(0.001); this.#draw();
    const copy = document.createElement('canvas'); copy.width = this.canvas.width; copy.height = this.canvas.height; copy.getContext('2d').drawImage(this.canvas, 0, 0);
    this.now = now; this.resize(); this.#step(0.001); this.#draw();
    return copy;
  }

  #step(dt) {
    this.time += dt; this.#moveScene(dt);
    const e = this.energy, soft = this.calm ? 0.25 : 1;
    if (e.beat) { this.kick = Math.min(1, Math.max(this.kick, 0.35) + 0.65 * e.beat); this.push += 0.32 * e.beat * soft; e.beat = 0; }
    this.kick = damp(this.kick, 0, 6.5, dt);
    this.push = damp(this.push, 0, 1.5, dt);
    const drift = (this.playing ? 0.085 : 0.022) * soft;
    this.spinSpeed = damp(this.spinSpeed, this.open >= 0 ? 0.01 : drift, 1.6, dt);
    const sweep = this.owed * (1 - Math.exp(-3.2 * dt)); this.owed -= sweep;
    this.spin = (this.spin + (this.spinSpeed + this.push) * dt + sweep) % TAU;
    this.dim = damp(this.dim, this.open >= 0 ? 0.62 : 0, 5, dt);
    const colour = 1 - Math.exp(-2.6 * dt);
    this.bg.lerp(this.bgTo, colour); this.glow.lerp(this.glowTo, colour); this.shared.uEdge.value = damp(this.shared.uEdge.value, this.edgeTo, 3, dt);

    const p = this.pointer; p.sx = damp(p.sx, p.x, 3, dt); p.sy = damp(p.sy, p.y, 3, dt);
    const v = this.now, shut = 1 - this.dim / 0.62; for (const k of ['x', 'y', 'z', 'lie']) v[k] = damp(v[k], this.view[k], 5, dt);
    this.basis.makeRotationX(RING.lean - 0.86 * v.lie).multiply(this.turnY.makeRotationY(RING.turn - 0.72 * v.lie)); this.shared.uZ.value = v.z;
    this.camera.setViewOffset(this.w, this.h, -v.x * shut, -v.y * shut, this.w, this.h);
    this.camera.position.set(p.sx * 0.45 * soft, -p.sy * 0.3 * soft, v.z * (1 - this.kick * 0.025 * soft));
    this.camera.lookAt(0, 0, 0); this.camera.updateMatrixWorld();

    this.shared.uDim.value = this.dim; this.shared.uPulse.value = this.kick * soft;
    this.#placeDisc(dt, soft);
    this.cards.forEach((c, i) => this.#placeCard(c, i, dt, soft));
  }

  #draw() {
    const r = this.renderer; r.setClearColor(this.bg, 1); r.clear(); r.render(this.scene, this.camera);
  }

  #placeCard(c, i, dt, soft) {
    if (c.next) {
      if (c.delay > 0) c.delay -= dt;
      else {
        c.swap += dt / 0.46;
        if (c.swap >= 0.5) {
          c.texture?.dispose(); c.texture = this.#texture(c.next); c.uniforms.uMap.value = c.texture;
          c.uniforms.uAccent.value.set(c.next.accent); c.key = c.next.key; c.next = null;
        }
      }
    } else if (c.leaving) {
      c.swap += dt / 0.46;
      if (c.swap >= 0.5) { c.key = null; c.leaving = false; c.swap = 1; }
    } else if (c.key && c.swap < 1) c.swap = Math.min(1, c.swap + dt / 0.46);
    const settled = c.key ? 1 : 0;
    const half = c.swap < 0.5 ? 1 - ease(c.swap * 2) : ease((c.swap - 0.5) * 2);
    c.shown = (c.key || c.next) ? (c.key ? half : 0) : settled;

    // Every card follows its own part of the sound, from bass to treble, so the ring moves like an equaliser.
    c.pulse = damp(c.pulse, this.energy.live && this.playing ? this.energy.bands?.[(i * 5) % SLOTS] ?? 0 : 0, 22, dt);
    const angle = (i / SLOTS) * TAU - this.spin;
    const out = RING.radius * (1 + this.kick * 0.035 * soft);
    const at = new THREE.Vector3(Math.cos(angle) * out, Math.sin(angle) * out, 0).applyMatrix4(this.basis).add(this.lightPos);
    at.y += Math.sin(this.time * 0.45 + i * 0.9) * 0.018 * soft;
    const near = THREE.MathUtils.clamp((at.z + 4) / 8, 0, 1);
    const yaw = -0.5 * Math.cos(angle) + (1 - half) * 1.35;
    const roll = 0; // straight, like pictures on a wall
    const size = (0.62 + near * 0.34) * (0.35 + 0.65 * c.shown) * (1 + (this.kick * 0.045 + c.pulse * 0.085) * soft);

    c.open = damp(c.open, this.open === i ? 1 : 0, 6, dt); if (c.open < 0.001) c.open = 0;
    const o = ease(Math.min(1, c.open));
    const front = this.now.z - 4.4 * Math.max(1, 1.2 / this.camera.aspect);
    const m = c.mesh;
    m.position.set(THREE.MathUtils.lerp(at.x, 0, o), THREE.MathUtils.lerp(at.y, 0.42, o), THREE.MathUtils.lerp(at.z, front, o));
    m.rotation.set(0.05 * Math.sin(angle) * (1 - o) - this.pointer.sy * 0.08 * o, yaw * (1 - o) + this.pointer.sx * 0.12 * o, roll * (1 - o));
    m.scale.setScalar(THREE.MathUtils.lerp(size, 1.02, o));
    m.renderOrder = o > 0.02 ? 5 : 0;
    m.visible = c.shown > 0.01;
    c.uniforms.uFade.value = Math.min(1, c.shown * 1.6);
    c.uniforms.uOpen.value = o; c.uniforms.uFlat.value = o * 0.8;
    c.uniforms.uHover.value = damp(c.uniforms.uHover.value, this.hover === i && o < 0.1 ? 1 : 0, 10, dt);
  }
}
