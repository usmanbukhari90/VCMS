// The moving sea on the sign-in page, drawn by the graphics card (WebGL).
// If WebGL is missing, createOcean returns null and the page keeps a plain
// colour gradient from the style sheet.

const vertexShader = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }';
const fragmentShader = `
precision highp float;
uniform vec2 size;
uniform float time, dawn, zoom, horizon;
uniform sampler2D nearShip, farShip;
uniform vec4 nearBox, farBox;            // centre x, waterline y, width, height

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0., part = .5;
  for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 17.; part *= .5; }
  return sum;
}
vec3 sunDirection() { return normalize(vec3(-.36, mix(-.05, .062, dawn), 1.25)); }

vec3 sky(vec3 d, bool detailed) {
  float up = max(d.y, 0.);
  vec3 color = mix(vec3(.97, .70, .46), vec3(.52, .60, .62), smoothstep(0., .17, up));
  color = mix(color, vec3(.10, .27, .37), smoothstep(.08, .46, up));
  float sun = max(dot(d, sunDirection()), 0.);
  color += vec3(1., .50, .20) * pow(sun, 26.) * .32 + vec3(1., .72, .42) * pow(sun, 320.) * .5;
  if (detailed) {
    vec2 p = vec2(d.x * 2.2, up * 9.) / (up * .8 + .35);
    float cover = smoothstep(.46, .78, clouds(p + vec2(time * .006, 3.))) * smoothstep(.01, .09, up);
    color = mix(color, mix(vec3(.45, .47, .53), vec3(1., .80, .62), smoothstep(.30, .0, up) * .7 + pow(sun, 10.) * .5), cover * .62);
    color += vec3(1., .90, .70) * smoothstep(.99975, .99985, sun) * 1.4;
  }
  return color * mix(vec3(.10, .15, .22), vec3(1.), dawn);
}

// Sum of many small waves in turning directions. Returns the slope of the water.
vec2 slope(vec2 p) {
  vec2 sum = vec2(0.);
  float size = 1., frequency = .55, angle = 0., speed = .9;
  for (int i = 0; i < 17; i++) {
    vec2 way = vec2(sin(angle), cos(angle));
    float x = dot(way, p) * frequency + time * speed;
    float crest = exp(sin(x) - 1.);
    float push = crest * cos(x);
    sum += way * push * size * frequency;
    p -= way * push * size * .16;
    angle += 2.399; size *= .80; frequency *= 1.24; speed *= 1.08;
  }
  return sum;
}

vec4 ship(sampler2D image, vec4 box, vec2 p, float squeeze) {
  vec2 uv = vec2((p.x - box.x) / box.z + .5, (p.y - box.y) / (box.w * squeeze));
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
  return texture2D(image, uv);
}
vec3 addShip(vec3 color, sampler2D image, vec4 box, vec2 p, vec2 ripple, float haze) {
  vec3 light = mix(vec3(.16, .19, .26), vec3(.62, .60, .62), dawn);
  vec3 air = sky(normalize(vec3(p.x, .03, 1.25)), false);
  if (p.y >= box.y) {
    vec4 c = ship(image, box, p, 1.);
    return mix(color, mix(c.rgb / max(c.a, .001) * light, air, haze), c.a);
  }
  float depth = (box.y - p.y) / box.w;
  vec2 mirrored = vec2(p.x + ripple.x * box.w * (.10 + depth * .5), 2. * box.y - p.y + ripple.y * box.w * .25);
  vec4 c = ship(image, box, mirrored, .85);
  color = mix(color, mix(c.rgb / max(c.a, .001) * light * .45, color, .25 + haze * .4), c.a * .72 * smoothstep(1.1, .1, depth));
  // foam where the hull meets the water
  float along = abs(p.x - box.x) / box.z;
  float foam = smoothstep(.5, .44, along) * smoothstep(.05, .0, depth + ripple.y * .03);
  return mix(color, air * .95, foam * .5);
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
    float calm = 1. / (1. + distance * .035);
    vec2 s = slope(water) * calm;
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
  color = addShip(color, farShip, farBox, p, ripple, .42);
  color = addShip(color, nearShip, nearBox, p, ripple, .10);
  color = color / (color * .22 + .86);
  color += (hash(gl_FragCoord.xy + fract(time)) - .5) * .012;
  gl_FragColor = vec4(color, 1.);
}`;

function loadShip(gl, unit, svg) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = 512;
      const paint = canvas.getContext('2d');
      paint.drawImage(image, 0, 0, 2048, 512);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      resolve();
    };
    image.onerror = resolve;
    // the picture must fill the texture exactly
    image.src = `data:image/svg+xml,${encodeURIComponent(String(svg).replace('xMidYMax meet', 'none').replace(/width="\d+" height="100"/, 'width="2048" height="512"'))}`;
  });
}

// ships: { near: { svg, ratio }, far: { svg, ratio } }
// onFrame receives the screen position of both ships, to place the labels.
export async function createOcean(canvas, ships, onFrame) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const at = Object.fromEntries(['size', 'time', 'dawn', 'zoom', 'horizon', 'nearBox', 'farBox'].map((n) => [n, uniform(n)]));
  gl.uniform1i(uniform('nearShip'), 0);
  gl.uniform1i(uniform('farShip'), 1);
  await Promise.all([loadShip(gl, 0, ships.near.svg), loadShip(gl, 1, ships.far.svg)]);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const begin = performance.now();
  let sharpness = Math.min(1.25, window.devicePixelRatio || 1);
  let diveStart = 0;
  let slowFrames = 0;
  let previous = begin;

  function draw(now) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const [w, h] = [Math.round(width * sharpness), Math.round(height * sharpness)];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const seconds = still ? 12 : (now - begin) / 1000;
    const aspect = width / height;
    const narrow = aspect < 1;
    const horizon = narrow ? 0.24 : 0.1;
    const scale = Math.min(1, aspect / 1.5);
    // ships cross slowly and come back in on the other side
    const cross = (start, speed, size) => {
      const span = aspect + size * 1.2;
      return ((((start * aspect + speed * seconds + span / 2) % span) + span) % span) - span / 2;
    };
    const near = { width: 0.62 * scale, y: horizon - 0.052 + Math.sin(seconds * 0.7) * 0.0016 };
    const far = { width: 0.2 * scale, y: horizon - 0.012 + Math.sin(seconds * 0.9 + 1) * 0.0006 };
    near.x = cross(narrow ? -0.2 : -0.23, 0.0085, near.width);
    far.x = cross(narrow ? 0.2 : 0.06, 0.0009, far.width);
    near.height = near.width * ships.near.ratio;
    far.height = far.width * ships.far.ratio;
    const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
    gl.uniform2f(at.size, w, h);
    gl.uniform1f(at.time, seconds);
    gl.uniform1f(at.dawn, still ? 1 : ease(seconds / 3.2));
    gl.uniform1f(at.zoom, diveStart ? ((now - diveStart) / 900) ** 2 : 0);
    gl.uniform1f(at.horizon, horizon);
    gl.uniform4f(at.nearBox, near.x, near.y, near.width, near.height);
    gl.uniform4f(at.farBox, far.x, far.y, far.width, far.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const screen = (s, mast) => ({ x: width / 2 + (s.x + s.width * mast) * height, y: height / 2 - (s.y + s.height) * height });
    onFrame({ near: screen(near, -0.31), far: screen(far, -0.36), seconds });
  }
  function loop(now) {
    if (!canvas.isConnected) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return;
    }
    draw(now);
    // draw fewer pixels on a slow computer
    slowFrames = now - previous > 30 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    previous = now;
    if (slowFrames > 12 && sharpness > 0.35) { sharpness *= 0.75; slowFrames = 0; }
    requestAnimationFrame(loop);
  }
  if (still) {
    draw(begin);
    new ResizeObserver(() => draw(begin)).observe(canvas);
  } else requestAnimationFrame(loop);

  return {
    // moves the view towards the horizon after a successful sign-in
    dive: () => new Promise((resolve) => {
      if (still) { resolve(); return; }
      diveStart = performance.now();
      setTimeout(resolve, 750);
    }),
  };
}
