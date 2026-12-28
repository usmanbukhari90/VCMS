// The sea on the sign-in page. Two 3D ships are drawn into pictures first; a
// shader then draws sky, clouds, waves and the ships with their reflections.
// Without WebGL a recorded film of the same scene plays instead.
import { noiseCode, waveCode } from './3d/shaders.js';

const seaShader = `
uniform vec2 size;
uniform float time, dawn, zoom, horizon;
uniform sampler2D nearShip, farShip;
uniform vec4 nearBox, farBox;            // centre x, waterline y, width, height
uniform vec4 smoke;                      // funnel of the near ship: x, y, size
${noiseCode}${waveCode}
vec3 sunDirection() { return normalize(vec3(-.52, mix(-.05, .085, dawn), 1.25)); }

vec3 sky(vec3 d, bool detailed) {
  float up = max(d.y, 0.);
  vec3 color = mix(vec3(.97, .70, .46), vec3(.52, .60, .62), smoothstep(0., .17, up));
  color = mix(color, vec3(.10, .27, .37), smoothstep(.08, .46, up));
  float sun = max(dot(d, sunDirection()), 0.);
  color += vec3(1., .50, .20) * pow(sun, 26.) * .32 + vec3(1., .72, .42) * pow(sun, 320.) * .5;
  if (detailed) {
    vec2 p = vec2(d.x * 2.2, up * 9.) / (up * .8 + .35);
    float cover = smoothstep(.44, .76, clouds(p + vec2(time * .006, 3.))) * smoothstep(.01, .09, up);
    color = mix(color, mix(vec3(.45, .47, .53), vec3(1., .80, .62), smoothstep(.30, .0, up) * .7 + pow(sun, 10.) * .5), cover * .66);
    color += vec3(1., .90, .70) * smoothstep(.99975, .99985, sun) * 1.4;
    // distant hills on the horizon
    float ridge = .012 + .016 * noise(vec2(d.x * 7. + 4., 1.)) + .006 * noise(vec2(d.x * 31., 2.));
    ridge *= smoothstep(.02, .30, d.x) * smoothstep(.75, .4, d.x);
    color = mix(color, vec3(.60, .52, .50), smoothstep(ridge, ridge - .002, d.y) * .75 * step(.0005, ridge));
  }
  return color * mix(vec3(.10, .15, .22), vec3(1.), dawn);
}
vec4 look(sampler2D image, vec4 box, vec2 p, float squeeze) {
  vec2 uv = vec2((p.x - box.x) / box.z + .5, (p.y - box.y) / (box.w * squeeze));
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
  return texture2D(image, uv);
}
vec3 addShip(vec3 color, sampler2D image, vec4 box, vec2 p, vec2 ripple, float haze) {
  vec3 light = mix(vec3(.10, .13, .2), vec3(1.08, 1., .93), dawn);
  vec3 air = sky(normalize(vec3(p.x, .03, 1.25)), false);
  float depth = (box.y - p.y) / box.w;
  if (depth <= 0.) {
    vec4 c = look(image, box, p, 1.);
    color = mix(color, mix(c.rgb / max(c.a, .001) * light, air, haze), c.a);
  } else {
    vec2 mirrored = vec2(p.x + ripple.x * box.w * (.10 + depth * .5), 2. * box.y - p.y + ripple.y * box.w * .25);
    vec4 c = look(image, box, mirrored, .9);
    color = mix(color, mix(c.rgb / max(c.a, .001) * light * .42, color, .22 + haze * .4), c.a * .78 * smoothstep(1.1, .1, depth));
  }
  // white water: along the hull, thrown up at the bow, and trailing behind
  float x = (p.x - box.x) / box.z;
  float grain = noise(vec2(p.x * 150. - time * 5., p.y * 500.)) * .6 + noise(vec2(p.x * 420. - time * 9., p.y * 900.)) * .4;
  float line = smoothstep(.034, .0, abs(depth - .004 + ripple.y * .01)) * smoothstep(.49, .44, abs(x));
  float bow = smoothstep(.10, .0, abs(x - .455)) * smoothstep(.055 - .4 * max(x - .44, 0.), .0, abs(depth + .012));
  float wake = smoothstep(-.44, -.5, x) * exp((x + .45) * 2.4) * smoothstep(.055, .0, abs(depth - .012 + ripple.y * .02));
  return mix(color, mix(vec3(.96, .95, .92) * light, air, haze + .15), clamp((line * .7 + bow * 1.3 + wake * .9) * smoothstep(.25, .7, grain + .12), 0., .92));
}

void main() {
  vec2 p = (gl_FragCoord.xy - .5 * size) / size.y;
  p = (p - vec2(0., horizon)) / (1. + zoom * .9) + vec2(0., horizon - zoom * .02);
  vec3 d = normalize(vec3(p.x, p.y - horizon, 1.25));
  vec3 color;
  vec2 ripple = vec2(0.);
  if (d.y > 0.) {
    color = sky(d, true);
  } else {
    float distance = 1.5 / max(-d.y, .0008);
    vec2 water = d.xz * distance + vec2(0., time * .35 + zoom * 9.);
    vec2 s = slope(water, time) / (1. + distance * .035);
    ripple = s;
    vec3 normal = normalize(vec3(-s.x * .42, 1., -s.y * .42));
    vec3 bounce = reflect(d, normal);
    bounce.y = abs(bounce.y);
    float mirror = .02 + .98 * pow(1. - max(dot(normal, -d), 0.), 5.);
    vec3 deep = mix(vec3(.004, .015, .03), vec3(.015, .115, .155), dawn);
    color = mix(deep, sky(bounce, false), clamp(mirror, 0., .92));
    color += vec3(.03, .14, .15) * max(s.y, 0.) * .5 * dawn;
    float glint = pow(max(dot(bounce, sunDirection()), 0.), 420.);
    color += vec3(1., .66, .36) * min(glint * 2.2, 1.6) * dawn;
    color = mix(color, sky(normalize(vec3(d.x, .012, d.z)), false), smoothstep(70., 900., distance) * .75);
  }
  color = addShip(color, farShip, farBox, p, ripple, .40);
  // smoke drifts back from the funnel
  vec2 q = (p - smoke.xy) / smoke.z;
  float trail = max(-q.x, 0.);
  float puff = clouds(vec2(q.x * 1.3 + time * .55, q.y * 2.2 - time * .12)) * smoothstep(.12 + trail * .22, 0., abs(q.y - trail * .34)) * smoothstep(0., .12, trail) * exp(-trail * .75);
  color = mix(color, vec3(.34, .33, .35) * mix(.3, 1., dawn), clamp(puff * 1.05, 0., .55));
  color = addShip(color, nearShip, nearBox, p, ripple, .05);
  color = color / (color * .22 + .86);
  color += (hash(gl_FragCoord.xy + fract(time)) - .5) * .012;
  gl_FragColor = vec4(color, 1.);
}`;

// One ship with its own camera, close to the water and seen slightly from the front
function shipStage(THREE, buildShip, light, { type, name, yaw, picture }) {
  const ship = buildShip(type, { name });
  const { length: L, beam: B, height: H } = ship.userData;
  const scene = new THREE.Scene();
  scene.environment = light;
  scene.environmentIntensity = 0.7;
  scene.add(ship);
  const sun = new THREE.DirectionalLight('#ffd3a0', 3.6);
  sun.position.set(-0.35, 0.42, 0.95).multiplyScalar(L);
  const back = new THREE.DirectionalLight('#ffb070', 2.2);
  back.position.set(-0.8, 0.35, -0.7).multiplyScalar(L);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -L * 0.55, right: L * 0.55, top: L * 0.4, bottom: -L * 0.4, near: 1, far: L * 3 });
  sun.shadow.normalBias = L * 0.001;
  scene.add(sun, back);
  const width = (L * Math.cos(yaw) + B * Math.sin(yaw)) * 1.08;
  const height = H * 1.06;
  const far = L * 5;
  const eye = L * 0.03;
  const camera = new THREE.PerspectiveCamera();
  const near = L * 2;
  const k = near / far;
  camera.projectionMatrix.makePerspective(-width / 2 * k, width / 2 * k, (height - eye) * k, -eye * k, near, L * 9);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.position.set(Math.sin(yaw) * far, eye, Math.cos(yaw) * far);
  camera.lookAt(0, eye, 0);
  const target = new THREE.WebGLRenderTarget(picture, Math.max(64, Math.round(picture * height / width)), { samples: 4, type: THREE.HalfFloatType });
  return { ship, scene, camera, target, ratio: height / width };
}

async function liveOcean(canvas, ships, onFrame) {
  const { THREE, buildShip } = await import('./3d/ship-model.js');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });   // fails without WebGL
  renderer.shadowMap.enabled = true;
  const surroundings = new THREE.Scene();
  surroundings.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 d; void main() { vec3 v = normalize(d); vec3 c = v.y > 0. ? mix(vec3(1.,.66,.40), vec3(.18,.34,.46), pow(v.y, .45)) : vec3(.05,.12,.16); gl_FragColor = vec4(c, 1.); }',
  })));
  const maker = new THREE.PMREMGenerator(renderer);
  const light = maker.fromScene(surroundings, 0.03).texture;
  const near = shipStage(THREE, buildShip, light, { ...ships.near, yaw: 0.5, picture: 1500 });
  const far = shipStage(THREE, buildShip, light, { ...ships.far, yaw: 0.36, picture: 640 });
  for (const target of [near.target, far.target]) target.texture.minFilter = THREE.LinearFilter;

  const uniforms = Object.fromEntries(Object.entries({
    size: new THREE.Vector2(), time: 0, dawn: 0, zoom: 0, horizon: 0.1, nearShip: near.target.texture, farShip: far.target.texture,
    nearBox: new THREE.Vector4(), farBox: new THREE.Vector4(), smoke: new THREE.Vector4(0, 0, 0.1, 0),
  }).map(([key, value]) => [key, { value }]));
  // the ships are stored in linear colours, the rest of the shader works in screen colours
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: seaShader.replaceAll('c.rgb / max(c.a, .001)', 'pow(c.rgb / max(c.a, .001), vec3(1. / 2.2))'),
  });
  const screen = new THREE.Scene();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sheet.frustumCulled = false;
  screen.add(sheet);
  const flat = new THREE.Camera();
  const waterline = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const begin = performance.now();
  let sharpness = Math.min(1.25, window.devicePixelRatio || 1);
  let diveStart = 0;
  let slowFrames = 0;
  let previous = begin;
  let frame = 0;
  let recorded = false;
  // the browser can take the graphics card away at any time
  canvas.addEventListener('webglcontextlost', () => { if (canvas.isConnected) { recorded = true; recordedOcean(canvas, onFrame); } });

  function photograph(stage, seconds) {
    stage.ship.rotation.set(Math.sin(seconds * 0.6) * 0.008, 0, Math.sin(seconds * 0.45) * 0.0035);
    stage.ship.userData.turning.forEach((part) => { part.rotation.y = seconds * part.userData.spin; });
    renderer.clippingPlanes = waterline;
    renderer.setRenderTarget(stage.target);
    renderer.setClearColor(0, 0);
    renderer.render(stage.scene, stage.camera);
    renderer.setRenderTarget(null);
    renderer.clippingPlanes = [];
  }
  function draw(now) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(1);
    const [w, h] = [Math.round(width * sharpness), Math.round(height * sharpness)];
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    const seconds = still ? 12 : (now - begin) / 1000;
    if (frame % 2 === 0) photograph(near, seconds);
    if (frame % 20 === 0) photograph(far, seconds);
    renderer.shadowMap.autoUpdate = frame < 40;            // the light does not move
    frame += 1;
    const aspect = width / height;
    const narrow = aspect < 1;
    const horizon = narrow ? 0.24 : 0.17;
    const scale = Math.min(1, aspect / 1.5);
    // ships cross slowly and come back in on the other side
    const cross = (start, speed, size) => {
      const span = aspect + size * 1.2;
      return ((((start * aspect + speed * seconds + span / 2) % span) + span) % span) - span / 2;
    };
    const place = (stage, box, wide, y, x) => box.value.set(x, y, wide, wide * stage.ratio);
    const a = 0.8 * scale;
    const b = 0.21 * scale;
    place(near, uniforms.nearBox, a, horizon - 0.085 + Math.sin(seconds * 0.7) * 0.0018, cross(narrow ? 0 : -0.2, 0.03, a));
    place(far, uniforms.farBox, b, horizon - 0.014 + Math.sin(seconds * 0.9 + 1) * 0.0006, cross(narrow ? 0.2 : 0.09, 0.002, b));
    const n = uniforms.nearBox.value;
    uniforms.smoke.value.set(n.x - n.z * 0.375, n.y + n.w * 0.66, a * 0.3, 0);
    const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
    uniforms.size.value.set(w, h);
    uniforms.time.value = seconds;
    uniforms.dawn.value = still ? 1 : ease(seconds / 3.2);
    uniforms.zoom.value = diveStart ? ((now - diveStart) / 900) ** 2 : 0;
    uniforms.horizon.value = horizon;
    renderer.render(screen, flat);
    const spot = (box, mast) => ({ x: width / 2 + (box.x + box.z * mast) * height, y: height / 2 - (box.y + box.w) * height });
    onFrame({ near: spot(n, -0.27), far: spot(uniforms.farBox.value, -0.36), seconds });
  }
  function loop(now) {
    if (recorded) return;
    if (!canvas.isConnected) {
      renderer.dispose();
      renderer.forceContextLoss();
      return;
    }
    draw(now);
    // draw fewer pixels on a slow computer
    slowFrames = now - previous > 30 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    previous = now;
    if (slowFrames > 14 && sharpness > 0.35) { sharpness *= 0.78; slowFrames = 0; }
    requestAnimationFrame(loop);
  }
  if (still) {
    draw(begin);
    new ResizeObserver(() => draw(begin)).observe(canvas);
  } else requestAnimationFrame(loop);

  return {
    // moves the view towards the horizon after a successful sign-in
    dive: () => new Promise((resolve) => {
      if (still || recorded) { resolve(); return; }
      diveStart = performance.now();
      setTimeout(resolve, 750);
    }),
  };
}

// The film shows 72 seconds of the same sea and repeats without a visible cut.
// In that time the near ship sails across once and comes back in on the left.
// The labels follow the ships, so their places in the film are calculated here.
const film = { width: 1600, height: 900, seconds: 72, near: { from: 0.1785, y: 0.2261, lap: 1.54 }, far: { x: 0.5475, y: 0.3063 } };
function recordedOcean(canvas, onFrame) {
  const video = document.createElement('video');
  Object.assign(video, { src: '/img/sea.mp4', poster: '/img/sea.jpg', muted: true, loop: true, playsInline: true });
  canvas.replaceWith(video);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) video.play().catch(() => {});   // the poster stays if playing is not allowed
  const begin = performance.now();
  function loop(now) {
    if (!video.isConnected) return;
    const [w, h] = [video.clientWidth, video.clientHeight];
    const scale = Math.max(w / film.width, h / film.height);           // same rule as object-fit: cover
    const spot = (x, y) => ({ x: (w - film.width * scale) * 0.36 + x * film.width * scale, y: (h - film.height * scale) * 0.4 + y * film.height * scale });
    let x = film.near.from + film.near.lap * video.currentTime / film.seconds;
    if (x > 1.12) x -= film.near.lap;                    // out on the right, in again on the left
    onFrame({ near: spot(x, film.near.y), far: spot(film.far.x, film.far.y), seconds: (now - begin) / 1000 });
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  return { dive: async () => {} };
}

// ships: { near: { type, name }, far: { type, name } }
// onFrame receives the screen position of both ships, to place the labels.
export async function createOcean(canvas, ships, onFrame) {
  try {
    return await liveOcean(canvas, ships, onFrame);
  } catch (error) {
    console.warn('No 3D graphics, playing the recorded sea instead:', error.message);
    return recordedOcean(canvas, onFrame);
  }
}
