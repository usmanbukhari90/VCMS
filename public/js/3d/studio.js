// Shows a ship in 3D: <ship-view type="Oil Tanker" name="MT Example"> is a view the
// user can rotate. photograph() made the pictures in public/img/ships, which lists
// and maps use because pictures load faster than 3D models.
import { THREE, buildShip, removeShip } from './ship-model.js';
import { shipFile } from '../visuals.js';
import { noiseCode, waveCode } from './shaders.js';

// Soft daylight from all sides, so steel and glass have something to reflect
function daylight(renderer) {
  const sky = new THREE.Scene();
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 d; void main() { float y = normalize(d).y; vec3 c = y > 0. ? mix(vec3(.85,.88,.86), vec3(.22,.42,.62), pow(y, .5)) : mix(vec3(.30,.40,.44), vec3(.05,.13,.17), pow(-y, .4)); gl_FragColor = vec4(c, 1.); }',
  })));
  const maker = new THREE.PMREMGenerator(renderer);
  const result = maker.fromScene(sky, 0.02).texture;
  maker.dispose();
  return result;
}
function sunlight(scene, size, [x, y, z] = [0.55, 0.9, 0.75]) {
  const sun = new THREE.DirectionalLight('#fff0d8', 3.1);
  sun.position.set(x, y, z).multiplyScalar(size);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -size * 0.6, right: size * 0.6, top: size * 0.6, bottom: -size * 0.6, near: 1, far: size * 3 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = size * 0.0008;
  scene.add(sun);
  return sun;
}

// ---- Pictures ----
let studio = null;
function getStudio() {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  studio = { renderer, light: daylight(renderer) };
  return studio;
}
export function photograph(type, view) {
  const { renderer, light } = getStudio();
  const scene = new THREE.Scene();
  scene.environment = light;
  scene.environmentIntensity = 0.75;
  const ship = buildShip(type);
  scene.add(ship);
  const { length: L, height: H, beam: B } = ship.userData;
  sunlight(scene, L, view === 'top' ? [0.25, 1, 0.45] : undefined);
  let camera;
  if (view === 'top') {
    renderer.setSize(200, 64, false);
    camera = new THREE.OrthographicCamera(-L * 0.52, L * 0.52, L * 0.1664, -L * 0.1664, 1, L * 3);
    camera.position.set(0, L, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    ship.scale.z = Math.min(1.5, (L * 0.3) / B);        // a little wider, easier to see when small
  } else {
    renderer.setSize(560, 280, false);
    renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.4)];
    camera = new THREE.PerspectiveCamera(20, 2, 1, L * 12);
    const yaw = 0.62;
    const wide = L * Math.cos(yaw) + B * Math.sin(yaw);
    const distance = Math.max(wide * 1.6, H * 4);
    camera.position.set(Math.sin(yaw) * distance, distance * 0.17, Math.cos(yaw) * distance);
    camera.lookAt(L * 0.035, H * 0.4, 0);
  }
  renderer.setClearColor(0, 0);
  renderer.render(scene, camera);
  renderer.clippingPlanes = [];
  const picture = renderer.domElement.toDataURL('image/webp', 0.9);
  removeShip(ship);
  return picture;
}
// ---- Rotating view with moving water ----
const waterVertex = 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const waterFragment = `
varying vec3 at;
uniform float time, scale, moving;
uniform vec2 hull;
uniform vec3 sun;
${noiseCode}${waveCode}
vec3 sky(vec3 d) { float y = max(d.y, 0.); return mix(vec3(.80, .87, .89), vec3(.20, .44, .63), pow(y, .55)); }
void main() {
  vec3 view = normalize(at - cameraPosition);
  float far = length(at - cameraPosition);
  vec2 p = at.xz * scale;
  vec2 s = slope(p + vec2(-time * moving * 1.4, 0.), time) / (1. + far * scale * .018);
  vec3 n = normalize(vec3(-s.x * .34, 1., -s.y * .34));
  vec3 r = reflect(view, n); r.y = abs(r.y);
  float mirror = .03 + .97 * pow(1. - max(dot(n, -view), 0.), 5.);
  vec3 c = mix(vec3(.012, .13, .19) + vec3(.02, .10, .10) * max(s.y, 0.), sky(r), min(mirror, .9));
  c += vec3(1., .93, .78) * pow(max(dot(r, sun), 0.), 380.) * 1.4;
  // darker water next to the ship, foam along the hull and behind it
  vec2 q = at.xz / hull;
  float body = pow(abs(q.x), 3.2) + pow(abs(q.y), 2.);
  c *= mix(.42, 1., smoothstep(.9, 2.6, body));
  float grain = noise(p * 5. + s * 2. + vec2(time * moving * 6., 0.));
  float foam = smoothstep(1.30, 1.0, body + grain * .24) * .75;
  float behind = max(-q.x - .9, 0.);
  float wake = smoothstep(.95 + behind * .22, .1, abs(q.y)) * smoothstep(0., .12, behind) * exp(-behind * .85) * smoothstep(.32, .75, grain + .22);
  float arms = smoothstep(.30, .0, abs(abs(q.y) - 1.0 - (1. - q.x) * .95)) * step(q.x, .92) * exp(-(1. - q.x) * 1.1) * smoothstep(.42, .8, grain);
  c = mix(c, vec3(.93, .96, .96), clamp(foam + (wake + arms * .8) * moving, 0., .92));
  c = mix(c, vec3(.80, .87, .89), smoothstep(12., 42., far * scale * .1));
  gl_FragColor = vec4(pow(c, vec3(1. / 2.2)) , 1.);
}`;

class ShipView extends HTMLElement {
  connectedCallback() {
    if (this.firstChild) return;
    this.innerHTML = '<canvas tabindex="0" role="img"></canvas><div class="view-tools"><button type="button" data-turn aria-pressed="true">Stop turning</button><button type="button" data-zoom="0.8" aria-label="Zoom in">+</button><button type="button" data-zoom="1.25" aria-label="Zoom out">−</button></div><p class="view-hint">Drag to look around</p>';
    this.querySelector('canvas').setAttribute('aria-label', `3D model of ${this.getAttribute('name') || 'the ship'}`);
    try {
      this.start();
    } catch (error) {
      console.warn(error);
      this.innerHTML = '<img alt="">';                    // no WebGL: show the picture
      this.firstChild.src = shipFile(this.getAttribute('type'));
    }
  }

  start() {
    const canvas = this.querySelector('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.environment = daylight(renderer);
    scene.environmentIntensity = 0.8;
    const ship = buildShip(this.getAttribute('type'), { name: this.getAttribute('name') || '' });
    const { length: L, beam: B, height: H, turning } = ship.userData;
    scene.add(ship);
    const sun = sunlight(scene, L, [0.5, 0.75, 0.85]);
    const moving = this.hasAttribute('stopped') ? 0 : 1;
    const water = new THREE.Mesh(new THREE.CircleGeometry(L * 16, 64), new THREE.ShaderMaterial({
      vertexShader: waterVertex, fragmentShader: waterFragment,
      uniforms: { time: { value: 0 }, scale: { value: 26 / L }, moving: { value: moving }, hull: { value: new THREE.Vector2(L * 0.475, B * 0.5) }, sun: { value: sun.position.clone().normalize() } },
    }));
    water.rotation.x = -Math.PI / 2;
    scene.add(water);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(L * 17, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { time: water.material.uniforms.time },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform float time; ${noiseCode}
        void main() { vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(vec3(.80, .87, .89), vec3(.20, .44, .63), pow(y, .55));
        float k = clouds(v.xz / (y + .12) * 1.1 + time * .006); c = mix(c, vec3(.97), smoothstep(.48, .78, k) * smoothstep(.015, .12, y) * .8); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.); }`,
    })));
    const camera = new THREE.PerspectiveCamera(30, 1, L * 0.02, L * 40);
    let yaw = 0.7; let pitch = 0.17; let zoom = 1; let turn = !matchMedia('(prefers-reduced-motion: reduce)').matches; let visible = true;

    const turnButton = this.querySelector('[data-turn]');
    const setTurn = (on) => { turn = on; turnButton.setAttribute('aria-pressed', on); turnButton.textContent = on ? 'Stop turning' : 'Turn'; };
    setTurn(turn);
    turnButton.onclick = () => setTurn(!turn);
    this.querySelectorAll('[data-zoom]').forEach((b) => { b.onclick = () => { zoom = Math.min(1.8, Math.max(0.35, zoom * Number(b.dataset.zoom))); }; });
    let last = null;
    canvas.onpointerdown = (e) => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); setTurn(false); this.classList.add('touched'); };
    canvas.onpointermove = (e) => {
      if (!last) return;
      yaw -= (e.clientX - last[0]) * 0.008;
      pitch = Math.min(1.35, Math.max(0.03, pitch + (e.clientY - last[1]) * 0.006));
      last = [e.clientX, e.clientY];
    };
    canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
    canvas.onkeydown = (e) => {
      const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.key];
      if (!step) return;
      e.preventDefault(); setTurn(false); yaw += step[0]; pitch = Math.min(1.35, Math.max(0.03, pitch + step[1]));
    };
    const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    watcher.observe(this);
    const begin = performance.now();
    let before = begin; let slow = 0;
    const loop = (now) => {
      if (!this.isConnected) { watcher.disconnect(); removeShip(ship); renderer.dispose(); renderer.forceContextLoss(); return; }
      requestAnimationFrame(loop);
      const step = Math.min(0.1, (now - before) / 1000);
      before = now;
      const { clientWidth: w, clientHeight: h } = this;
      if (!visible || !w || !h) return;
      slow = step > 0.04 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 15 && renderer.getPixelRatio() > 0.6) { renderer.setPixelRatio(renderer.getPixelRatio() * 0.75); canvas.width = 0; slow = 0; }
      if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      const time = (now - begin) / 1000;
      if (turn) yaw += step * 0.16;
      water.material.uniforms.time.value = time;
      ship.rotation.set(Math.sin(time * 0.7) * 0.009, 0, Math.sin(time * 0.5) * 0.005);
      ship.position.y = Math.sin(time * 0.6) * L * 0.0012;
      turning.forEach((part) => { part.rotation.y = time * part.userData.spin; });
      const distance = Math.max(L * 2.0 / Math.min(2.2, camera.aspect), H * 4.2) * zoom * 1.05;
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * distance, Math.max(L * 0.012, Math.sin(pitch) * distance + H * 0.3), Math.cos(yaw) * Math.cos(pitch) * distance);
      camera.lookAt(0, H * 0.34, 0);
      renderer.render(scene, camera);
    };
    requestAnimationFrame(loop);
  }
}
customElements.define('ship-view', ShipView);
