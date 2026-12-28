// Builds a 3D ship from simple parts: a shaped hull, cabins, cranes, containers...
// 1 unit = 1 metre. x points to the bow, y up, z to the right side. Water is y = 0.
import * as THREE from '/lib/three/three.module.js';

const steel = (color, roughness = 0.55, metalness = 0.15) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const mats = {
  white: steel('#eef0ec'), grey: steel('#8b979c'), dark: steel('#2a3236'), black: steel('#15191b', 0.8), yellow: steel('#d8982a'), orange: steel('#e8591c', 0.5),
  glass: new THREE.MeshStandardMaterial({ color: '#10212b', roughness: 0.08, metalness: 0.7 }), red: steel('#a63328'), green: steel('#3f6b56'), wood: steel('#a5805a', 0.9, 0), pipe: steel('#b9a28a', 0.45, 0.35), net: steel('#3f7f73', 0.95, 0),
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// repeatable random numbers, so a ship looks the same every time
function randomFrom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// ---- Hull: many cross-sections from stern to bow, joined to a smooth skin ----
function hull(group, { length: L, beam: B, deck: D, draft: T, rise, color, boot = '#8c2f27', name = '', deckColor = '#6d3b31', bowFull = 0.72, stripe = '#ffffff' }) {
  const across = 72;
  const up = 20;
  const deckHalf = (t) => (0.84 + 0.16 * smooth(0, 0.12, t)) * (1 - Math.max(0, (t - bowFull) / (1 - bowFull)) ** 2.3) * B / 2;
  const waterHalf = (t) => (0.5 + 0.5 * smooth(0, 0.26, t)) * (1 - Math.min(1, Math.max(0, (t - bowFull + 0.09) / (0.97 - bowFull + 0.09))) ** 1.7) * B / 2;
  const deckY = (t) => D + rise * smooth(0.83, 0.86, t) + rise * 0.35 * smooth(0.86, 1, t) + rise * 0.1 * (1 - smooth(0, 0.1, t));
  const point = (t, v, side) => {
    const top = deckY(t);
    const y = -T + (top + T) * v;
    const water = T / (top + T);
    const low = Math.min(1, v / water);
    const high = Math.max(0, (v - water) / (1 - water));
    const bilge = Math.sqrt(1 - (1 - low) ** 3.2);
    const half = v < water ? waterHalf(t) * bilge : waterHalf(t) + (deckHalf(t) - waterHalf(t)) * high ** 1.25;
    const rake = 0.065 * smooth(0.72, 1, t) * (1 - high * 0.95) * (1 - (v < water ? 0.35 * Math.sin(low * Math.PI) : 0));   // leaning bow, with a bulb below water
    const x = -L / 2 + L * (t - rake) + (1 - low) * L * 0.05 * (1 - smooth(0, 0.16, t));
    return [x, y, side * half];
  };
  for (const side of [1, -1]) {
    const positions = [];
    const uvs = [];
    const index = [];
    for (let i = 0; i <= across; i++) {
      for (let j = 0; j <= up; j++) {
        const t = i / across;
        const [x, y, z] = point(t, j / up, side);
        positions.push(x, y, z);
        uvs.push(side > 0 ? t : 1 - t, (y + T) / (D + rise * 1.4 + T));
        if (i < across && j < up) {
          const a = i * (up + 1) + j;
          const quad = [a, a + up + 1, a + 1, a + 1, a + up + 1, a + up + 2];
          index.push(...(side > 0 ? quad : quad.reverse()));
        }
      }
    }
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    skin.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    skin.setIndex(index);
    skin.computeVertexNormals();
    const total = D + rise * 1.4 + T;
    const map = paint(2048, 256, (c, w, h) => {
      const at = (y) => h - ((y + T) / total) * h;
      const px = w / L;
      const random = randomFrom(Math.round(L * 7 + name.length * 131));
      c.fillStyle = color; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(0,0,0,.09)'; c.lineWidth = 1;                              // steel plates
      for (let x = 0; x < w; x += 9 * px) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let y = 0; y < D + rise; y += 2.6) { c.beginPath(); c.moveTo(0, at(y)); c.lineTo(w, at(y)); c.stroke(); }
      for (let i = 0; i < 70; i++) {                                                   // rust and salt
        const x = random() * w; const y = at(D * (0.35 + random() * 0.65)); const run = 8 + random() * 60;
        const fade = c.createLinearGradient(0, y, 0, y + run);
        fade.addColorStop(0, `rgba(${random() > 0.4 ? '122,66,34' : '225,225,215'},${0.12 + random() * 0.24})`); fade.addColorStop(1, 'rgba(120,70,40,0)');
        c.fillStyle = fade; c.fillRect(x, y, 1 + random() * 3, run);
      }
      c.fillStyle = boot; c.fillRect(0, at(0.7), w, h);
      c.fillStyle = stripe; c.fillRect(0, at(1.05), w, at(0.7) - at(1.05));
      c.fillStyle = 'rgba(30,40,25,.35)'; c.fillRect(0, at(0.25), w, at(-0.6) - at(0.25));
      const light = new THREE.Color(color).getHSL({}).l > 0.55;
      c.fillStyle = light ? '#1b3444' : '#f4f4ee';
      const text = Math.max(0.7, Math.min(D * 0.42, L * 0.0135)) * (h / total);
      c.save();                                                                         // the texture is stretched, keep letters in shape
      const squeeze = (px * total) / h;
      const place = (x, words, size) => { c.save(); c.translate(x, at(D * 0.8)); c.scale(squeeze, 1); c.font = `700 ${size}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, 0, 0); c.restore(); };
      place(side > 0 ? w * 0.765 : w * 0.235, name.toUpperCase(), text);
      for (let d = 0; d < 5; d++) c.fillRect(side > 0 ? w * 0.905 : w * 0.095, at(1.4 + d * D * 0.1), 3, 2);
      c.restore();
    });
    const mesh = new THREE.Mesh(skin, new THREE.MeshStandardMaterial({ map, roughness: 0.48, metalness: 0.12, side: THREE.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  // deck, stern plate and the low wall around the bow
  const surface = (rows, material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
    const index = [];
    for (let i = 0; i < rows.length - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const deckPaint = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.85, side: THREE.DoubleSide });
  surface(Array.from({ length: across + 1 }, (_, i) => { const [x, y, z] = point(i / across, 1, 1); return [[x, y - 0.05, -z], [x, y - 0.05, z]]; }), deckPaint);
  surface(Array.from({ length: up + 1 }, (_, j) => { const [x, y, z] = point(0, j / up, 1); return [[x, y, -z], [x, y, z]]; }), new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide }));
  const wall = new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    surface(Array.from({ length: 21 }, (_, i) => { const [x, y, z] = point(0.855 + (0.145 * i) / 20, 1, side); return [[x, y, z], [x + 0.2, y + Math.max(0.7, L * 0.006), z * 1.01]]; }), wall);
  }
  // railings
  const posts = [];
  for (const side of [1, -1]) {
    for (let i = 2; i < 60; i++) {
      const [x, y, z] = point(i / 71, 1, side); const [x2, y2, z2] = point((i + 1) / 71, 1, side);
      posts.push(x, y, z * 0.985, x, y + 1.1, z * 0.985);
      for (const h of [0.55, 1.1]) posts.push(x, y + h, z * 0.985, x2, y2 + h, z2 * 0.985);
    }
  }
  const rail = new THREE.BufferGeometry();
  rail.setAttribute('position', new THREE.Float32BufferAttribute(posts, 3));
  group.add(new THREE.LineSegments(rail, new THREE.LineBasicMaterial({ color: '#e3e6e2', transparent: true, opacity: 0.8 })));
  return { deckY: (x) => deckY(x / L + 0.5), half: (x) => deckHalf(x / L + 0.5) };
}

// ---- Building blocks ----
function kit(group) {
  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d, material, x, y, z = 0) => add(new THREE.BoxGeometry(w, h, d), material, x, y + h / 2, z);
  const tube = (r, h, material, x, y, z = 0, r2 = r) => add(new THREE.CylinderGeometry(r2, r, h, 18), material, x, y + h / 2, z);
  const ball = (r, material, x, y, z = 0) => add(new THREE.SphereGeometry(r, 28, 18), material, x, y, z);
  // a bar between two points
  const bar = (from, to, r, material) => {
    const a = new THREE.Vector3(...from); const b = new THREE.Vector3(...to);
    const mesh = add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), material, 0, 0, 0);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    return mesh;
  };
  const cabinPaint = paint(128, 96, (c) => {
    c.fillStyle = '#f0f1ed'; c.fillRect(0, 0, 128, 96);
    c.fillStyle = '#c9cfce'; c.fillRect(0, 90, 128, 6);
    c.fillStyle = '#1c303b'; for (const x of [16, 80]) { c.beginPath(); c.roundRect(x, 30, 30, 30, 5); c.fill(); }
    c.fillStyle = '#6f8a97'; for (const x of [16, 80]) c.fillRect(x + 4, 34, 10, 9);
  });
  cabinPaint.wrapS = cabinPaint.wrapT = THREE.RepeatWrapping;
  const cabinWall = new THREE.MeshStandardMaterial({ map: cabinPaint, roughness: 0.5 });
  // a block with rows of windows, one row for each floor
  const cabin = (w, floors, d, x, y, z = 0, floor = 2.8) => {
    const h = floors * floor;
    const geometry = new THREE.BoxGeometry(w, h, d);
    const uv = geometry.attributes.uv;
    [d, d, w, w, w, w].forEach((size, face) => {
      for (let i = 0; i < 4; i++) uv.setXY(face * 4 + i, uv.getX(face * 4 + i) * Math.max(1, Math.round(size / (floor * 1.4))), uv.getY(face * 4 + i) * floors);
    });
    const mesh = add(geometry, [cabinWall, cabinWall, mats.white, mats.white, cabinWall, cabinWall], x, y + h / 2, z);
    for (let i = 1; i <= floors; i++) box(w + 0.7, 0.16, d + 0.9, mats.white, x, y + i * floor - 0.1, z);
    return mesh;
  };
  const bridge = (w, d, x, y, h = 3) => {
    box(w, h * 0.36, d, mats.white, x, y); box(w + 0.15, h * 0.4, d + 0.15, mats.glass, x, y + h * 0.36); box(w + 1, h * 0.24, d + 0.8, mats.white, x, y + h * 0.76);
    for (let i = 0; i <= Math.round(d / 1.8); i++) for (const s of [1, -1]) box(0.1, h * 0.4, 0.14, mats.white, x + s * (w / 2 + 0.09), y + h * 0.36, -d / 2 + (i * d) / Math.round(d / 1.8));
  };
  const mast = (x, y, h) => {
    tube(h * 0.03, h, mats.white, x, y, 0, h * 0.018);
    box(0.25, 0.25, h * 0.5, mats.white, x, y + h * 0.62);
    const scanner = box(0.35, 0.3, h * 0.42, mats.white, x, y + h * 0.78);
    scanner.userData.spin = 2.4;
    for (const s of [1, -1]) { ball(h * 0.07, mats.white, x, y + h * 0.2, s * h * 0.22); bar([x, y + h * 0.66, s * h * 0.24], [x, y + h * 1.05, s * h * 0.24], 0.05, mats.grey); }
  };
  const funnel = (x, y, size, color) => {
    box(size, size * 1.25, size * 0.9, color, x, y); box(size * 1.02, size * 0.28, size * 0.92, mats.white, x, y + size * 0.7); box(size, size * 0.22, size * 0.9, mats.black, x, y + size * 1.25);
    for (const s of [0.24, -0.24]) tube(size * 0.09, size * 0.45, mats.dark, x + s * size, y + size * 1.4);
  };
  const lifeboat = (x, y, z, size = 7) => {
    const boat = add(new THREE.CapsuleGeometry(size * 0.17, size * 0.62, 6, 14), mats.orange, x, y, z);
    boat.rotation.z = Math.PI / 2;
    box(size * 0.24, size * 0.14, size * 0.2, mats.orange, x - size * 0.18, y + size * 0.12, z);
    for (const s of [1, -1]) bar([x + s * size * 0.3, y - size * 0.2, z * 0.93], [x + s * size * 0.3, y + size * 0.36, z], 0.12, mats.white);
  };
  const crane = (x, y, height, reach, turn = 0, z = 0, material = mats.yellow) => {
    tube(height * 0.075, height, material, x, y, z); box(height * 0.2, height * 0.2, height * 0.2, mats.white, x, y + height * 0.92, z);
    const tip = [x + Math.cos(turn) * reach, y + height * 1.18, z + Math.sin(turn) * reach];
    for (const s of [1, -1]) bar([x, y + height * 0.98, z + s * height * 0.045], tip, height * 0.028, material);
    bar([x, y + height * 1.3, z], tip, 0.09, mats.dark); bar([x, y + height, z], [x, y + height * 1.32, z], height * 0.04, material);
    bar(tip, [tip[0], y + height * 0.55, tip[2]], 0.07, mats.dark); box(0.9, 1.1, 0.9, mats.dark, tip[0], y + height * 0.5, tip[2]);
  };
  return { add, box, tube, ball, bar, cabin, bridge, mast, funnel, lifeboat, crane };
}

const boxPaints = ['#a8432f', '#23608a', '#d39a2c', '#4d7a5c', '#7f8f97', '#7a3d4f', '#d9dcd6', '#1e4d6b', '#c4622d'];
let ribs = null;
function containers(group, { from, to, wide, y, tiers, seed = 5 }) {
  ribs ??= paint(128, 64, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 64);
    for (let x = 0; x < 128; x += 6) { c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(x, 3, 2, 58); c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(x + 2, 3, 2, 58); }
    c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 4; c.strokeRect(0, 0, 128, 64);
    c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(82, 14, 30, 6); c.fillRect(82, 24, 20, 4);
  });
  const random = randomFrom(seed * 977 + 13);
  const spots = [];
  const bays = Math.floor((to - from) / 13.2);
  for (let bay = 0; bay < bays; bay++) {
    const x = from + 6.5 + bay * 13.2;
    const rows = Math.floor(wide(x) / 2.5);
    const high = tiers(bay / Math.max(1, bays - 1));
    for (let row = 0; row < rows; row++) {
      const levels = Math.max(1, high - (random() > 0.72 ? 1 : 0) - (random() > 0.93 ? 1 : 0));
      for (let level = 0; level < levels; level++) spots.push([x, y + 1.35 + level * 2.65, (row - (rows - 1) / 2) * 2.5]);
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(12.2, 2.6, 2.44), new THREE.MeshStandardMaterial({ map: ribs, roughness: 0.6, metalness: 0.1 }), spots.length);
  const matrix = new THREE.Matrix4();
  spots.forEach((s, i) => { mesh.setMatrixAt(i, matrix.makeTranslation(...s)); mesh.setColorAt(i, new THREE.Color(boxPaints[Math.floor(random() * boxPaints.length)])); });
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

// Bridge, cabins, funnel, mast and lifeboats of a big ship
function tower(k, x, y, { floors, wide, long = 13, color, span = wide }) {
  k.cabin(long, floors, wide * 0.8, x, y);
  k.bridge(long * 0.62, span, x + long * 0.12, y + floors * 2.8);
  k.mast(x, y + floors * 2.8 + 3, 9);
  k.funnel(x - long * 0.5 - 6, y + floors * 1.4, 7, color);
  k.cabin(9, Math.max(1, Math.round(floors / 2)), wide * 0.55, x - long * 0.5 - 5, y);
  for (const s of [1, -1]) k.lifeboat(x - 1, y + 7, s * wide * 0.47);
}
const hatches = (k, list, y, width, material) => list.forEach(([x, w]) => {
  k.box(w, 1.6, width, mats.grey, x, y); k.box(w + 0.6, 0.7, width + 0.8, material, x, y + 1.6);
  for (let i = 1; i < 4; i++) k.box(0.25, 0.25, width + 0.8, mats.dark, x - w / 2 + (i * w) / 4, y + 2.25);
});
const foredeck = (k, h, L) => {
  const x = L * 0.4; const y = h.deckY(x);
  for (const s of [1, -1]) { k.tube(L * 0.006, L * 0.008, mats.dark, x, y, s * L * 0.018); k.box(L * 0.014, L * 0.007, L * 0.01, mats.green, x - L * 0.02, y, s * L * 0.018); }
  k.tube(0.28, L * 0.05, mats.white, x + L * 0.03, y, 0, 0.16);
};

const types = {
  'Container Ship': { hull: { length: 215, beam: 32, deck: 11, draft: 9, rise: 4.5, color: '#17405a', deckColor: '#55616a' }, build(g, k, h) {
    tower(k, -62, 11, { floors: 9, wide: 30, long: 12, color: mats.red, span: 32 });
    containers(g, { from: -48, to: 82, y: 12.6, wide: (x) => Math.min(31, h.half(x + 6) * 1.95), tiers: (t) => (t < 0.2 ? 6 : t < 0.7 ? 7 : t < 0.9 ? 5 : 4), seed: 5 });
    containers(g, { from: -104, to: -77, y: 12.6, wide: () => 28, tiers: () => 4, seed: 8 });
    for (let x = -48; x < 80; x += 13.2) { k.box(0.8, 9, Math.min(31, h.half(x) * 1.9), mats.grey, x - 0.1, 11.5); }
    k.box(128, 1.6, 30, mats.dark, -14, 11); k.box(34, 1.6, 23, mats.dark, 66, 11); k.box(26, 1.6, 27, mats.dark, -91, 11); foredeck(k, h, 215);
  } },
  'Oil Tanker': { hull: { length: 205, beam: 34, deck: 7.5, draft: 11, rise: 3.5, color: '#262a2c', deckColor: '#7d3a2c', bowFull: 0.8 }, build(g, k, h) {
    tower(k, -78, 7.5, { floors: 6, wide: 31, color: mats.red, span: 34 });
    for (const z of [-3.4, -1.7, 0, 1.7, 3.4]) k.bar([-64, 9.3, z], [80, 9.3, z], 0.42, mats.pipe);
    for (let x = -60; x < 80; x += 9) k.box(0.4, 1.7, 9, mats.grey, x, 7.5);
    for (const x of [-4, 0, 4, 8]) { k.bar([x, 9.9, -14.5], [x, 9.9, 14.5], 0.38, mats.pipe); for (const s of [1, -1]) k.box(1, 1.6, 1.2, mats.red, x, 8.6, s * 14); }
    for (let x = -54; x < 80; x += 18) for (const s of [1, -1]) { k.tube(1.3, 1.3, mats.red, x, 7.5, s * 8.5); k.tube(0.3, 2.6, mats.white, x + 5, 7.5, s * 6.5); }
    k.crane(2, 7.5, 13, 15, 1.2, -7); k.crane(2, 7.5, 13, 15, -1.2, 7);
    k.box(144, 0.25, 1.6, mats.green, 8, 11, 5.6); foredeck(k, h, 205);
  } },
  'Chemical Tanker': { hull: { length: 145, beam: 23, deck: 6.5, draft: 8, rise: 3, color: '#b9501f', deckColor: '#3f6b56', boot: '#2e3a40', bowFull: 0.77 }, build(g, k, h) {
    tower(k, -53, 6.5, { floors: 5, wide: 21, long: 11, color: mats.yellow, span: 23 });
    for (const z of [-3, -2, -1, 0, 1, 2, 3]) k.bar([-42, 8.2 + Math.abs(z) * 0.12, z], [55, 8.2 + Math.abs(z) * 0.12, z], 0.27, mats.white);
    for (let x = -36; x < 42; x += 11) for (const s of [1, -1]) { k.ball(2, mats.white, x, 6.6, s * 6.8); k.box(1.4, 1.8, 1.4, mats.yellow, x + 4, 6.5, s * 5); }
    for (const x of [2, 5, 8]) k.bar([x, 9, -10.5], [x, 9, 10.5], 0.3, mats.pipe);
    k.crane(-1, 6.5, 11, 13, 0.3); foredeck(k, h, 145);
  } },
  'LNG Carrier': { hull: { length: 220, beam: 36, deck: 11, draft: 9, rise: 3, color: '#1c5a78', deckColor: '#7d8d90' }, build(g, k, h) {
    tower(k, -86, 11, { floors: 7, wide: 32, color: mats.white, span: 36 });
    for (const x of [-52, -14, 24, 61]) { k.tube(16.2, 6, mats.white, x, 10.5); const dome = k.ball(16, mats.white, x, 16.4); dome.castShadow = true; k.tube(2, 3.4, mats.grey, x, 31); }
    k.box(128, 0.6, 3, mats.grey, 4, 34); for (const x of [-33, 5, 43]) for (const s of [1, -1]) k.bar([x, 11, s * 5], [x, 34, s * 1.2], 0.45, mats.grey);
    for (const z of [-1, 0, 1]) k.bar([-60, 35.2, z], [68, 35.2, z], 0.3, mats.pipe); foredeck(k, h, 220);
  } },
  'Bulk Carrier': { hull: { length: 190, beam: 31, deck: 8, draft: 11, rise: 3, color: '#6f2b22', deckColor: '#7a4a3c', boot: '#262c2f', bowFull: 0.8 }, build(g, k, h) {
    tower(k, -72, 8, { floors: 6, wide: 28, color: mats.green, span: 31 });
    hatches(k, [-50, -25, 0, 25, 50].map((x) => [x, 17]), 8, 16, mats.red);
    [-37.5, -12.5, 12.5, 37.5].forEach((x, i) => k.crane(x, 8, 19, 21, i % 2 ? 0.12 : Math.PI - 0.12)); foredeck(k, h, 190);
  } },
  'Cargo Ship': { hull: { length: 145, beam: 23, deck: 7, draft: 8, rise: 3.2, color: '#1f5a48', deckColor: '#7a4a3c' }, build(g, k, h) {
    tower(k, -52, 7, { floors: 5, wide: 21, long: 11, color: mats.yellow, span: 23 });
    hatches(k, [[-28, 22], [4, 26], [36, 20]], 7, 14, mats.green);
    containers(g, { from: -9, to: 18, y: 9.4, wide: () => 13, tiers: () => 2, seed: 3 });
    k.crane(-13, 7, 18, 20, Math.PI - 0.1, -8); k.crane(21, 7, 18, 20, 0.1, -8); foredeck(k, h, 145);
  } },
  'Refrigerated Cargo': { hull: { length: 140, beam: 21, deck: 8, draft: 7.5, rise: 3, color: '#e9ecea', deckColor: '#4f6f63', boot: '#1f5f86', stripe: '#1f5f86' }, build(g, k, h) {
    tower(k, -48, 8, { floors: 5, wide: 19, long: 11, color: mats.red, span: 21 });
    hatches(k, [-27, -3, 21, 42].map((x) => [x, 14]), 8, 11, mats.white);
    for (const x of [-15, 9, 32]) {
      for (const s of [1, -1]) { k.tube(0.6, 17, mats.yellow, x, 8, s * 5, 0.4); k.bar([x, 11, s * 5], [x + 9, 20, s * 3], 0.3, mats.yellow); k.bar([x, 11, s * 5], [x - 9, 20, s * 3], 0.3, mats.yellow); k.bar([x, 25, s * 5], [x + 9, 20, s * 3], 0.07, mats.dark); k.bar([x, 25, s * 5], [x - 9, 20, s * 3], 0.07, mats.dark); }
      k.box(0.9, 0.9, 11, mats.yellow, x, 23.5);
    } foredeck(k, h, 140);
  } },
  'Passenger Ship': { hull: { length: 185, beam: 27, deck: 9, draft: 7, rise: 3, color: '#f4f5f2', deckColor: '#b08d62', boot: '#17405a', stripe: '#1f6f95', bowFull: 0.66 }, build(g, k, h) {
    k.cabin(146, 2, 25, -12, 9); k.cabin(136, 2, 24, -13, 14.6); k.cabin(122, 2, 22, -15, 20.2); k.cabin(66, 1, 17, -8, 25.8);
    k.bridge(9, 27, 52, 14.6); k.mast(38, 25.8, 11);
    k.box(26, 0.5, 10, mats.wood, 34, 25.8 - 0.3); k.box(14, 0.4, 6, steel('#38a6c4', 0.1), -52, 25.9);
    k.box(12, 9, 8, steel('#17607f'), -36, 28.6); k.box(12.3, 2, 8.3, mats.white, -36, 33); k.box(12, 1.4, 8, mats.black, -36, 37.6); for (const s of [2.5, -2.5]) k.tube(0.9, 3, mats.dark, -36 + s, 38);
    for (let x = -66; x < 40; x += 13) for (const s of [1, -1]) k.lifeboat(x, 17.5, s * 13.6, 9); foredeck(k, h, 185);
  } },
  'Research Vessel': { hull: { length: 82, beam: 16, deck: 4.5, draft: 5, rise: 2.6, color: '#17607f', deckColor: '#4f6f63' }, build(g, k, h) {
    k.cabin(32, 2, 14, 10, 4.5); k.cabin(22, 1, 12.5, 12, 10.1); k.bridge(9, 15, 18, 12.9); k.mast(12, 15.9, 9); k.funnel(-2, 10.1, 4, mats.yellow);
    k.ball(2, mats.white, 4, 14.8, 3.5); k.ball(1.4, mats.white, 4, 14.3, -3.8);
    for (const s of [1, -1]) { k.bar([-36, 4.5, s * 5], [-40, 15, s * 4], 0.5, mats.yellow); k.lifeboat(6, 9, s * 7.6, 5.5); } k.bar([-40, 15, 4], [-40, 15, -4], 0.55, mats.yellow);
    k.crane(-16, 4.5, 9, 13, 2.7, -4); k.box(6, 2.6, 2.4, steel('#d3d8d4'), -24, 4.5, 4); k.box(6, 2.6, 2.4, steel('#2d6f8f'), -24, 4.5, 1); k.tube(1.3, 2.4, mats.dark, -29, 4.5, -3); foredeck(k, h, 82);
  } },
  'Fishing Vessel': { hull: { length: 42, beam: 10, deck: 2.6, draft: 3.6, rise: 2.4, color: '#1f6485', deckColor: '#8d7a5e', bowFull: 0.62 }, build(g, k, h) {
    k.cabin(9, 1, 6.8, 3.4, 2.6, 0, 2.5); k.cabin(7.4, 1, 6, 3.8, 5.1, 0, 2.3); k.bridge(5.8, 6.6, 4.4, 7.4, 2.4); k.mast(3.2, 9.8, 6.5);
    k.tube(0.45, 3, mats.yellow, -0.8, 5.1, 2, 0.4);
    for (const s of [1, -1]) { k.bar([-17, 2.6, s * 3.7], [-17, 10, s * 3], 0.24, mats.yellow); k.bar([-17, 10, s * 3], [-1, 8, s * 2.6], 0.14, mats.yellow); k.bar([-2, 2.6, s * 3.6], [-1, 8, s * 2.6], 0.2, mats.yellow); k.bar([1, 9, s * 3], [-6, 13.5, s * 7], 0.13, mats.white); k.bar([3.2, 15, 0], [-6, 13.5, s * 7], 0.04, mats.dark); }
    k.bar([-17, 10, 3.2], [-17, 10, -3.2], 0.28, mats.yellow);
    const drum = k.tube(1.5, 5, mats.net, -11.5, 1.9); drum.rotation.x = Math.PI / 2; drum.position.y = 4.4; for (const s of [1, -1]) k.box(0.3, 3.4, 2.4, mats.yellow, -11.5, 2.6, s * 2.7);
    k.bar([-11.5, 5.8, 0], [-17, 9.8, 0], 0.05, mats.dark); k.ball(1.2, mats.net, -7, 3.2, -2); k.ball(0.9, mats.net, -6.4, 3, -0.4);
    for (let i = 0; i < 7; i++) k.ball(0.38, mats.orange, -8 + i * 0.8, 3, 3.4); for (const x of [-4.4, -2.6]) k.box(1.5, 1.1, 1.8, steel('#2b7fa8'), x, 2.6, 1.6);
    for (let i = 0; i < 4; i++) k.ball(0.24, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff2cf', emissiveIntensity: 0.7 }), 2 + i, 10, i % 2 ? 2.6 : -2.6); foredeck(k, h, 42);
  } },
  Tug: { hull: { length: 32, beam: 11, deck: 2.4, draft: 3.8, rise: 1.4, color: '#9c2f25', deckColor: '#5f6b66', boot: '#20282b', bowFull: 0.55 }, build(g, k, h) {
    k.cabin(12, 1, 7.4, 3, 2.4, 0, 2.6); k.cabin(7, 1, 6, 4.2, 5, 0, 2.4); k.bridge(5.4, 5.8, 4.6, 7.4, 2.6); k.mast(3.6, 10, 6);
    for (const s of [1, -1]) { k.tube(0.75, 5, mats.yellow, -1.6, 5, s * 2.3, 0.6); k.tube(0.76, 0.8, mats.black, -1.6, 9.4, s * 2.3); }
    const winch = k.tube(1.1, 3.2, mats.dark, -7, 2); winch.rotation.x = Math.PI / 2; winch.position.y = 3.7; k.box(1, 2.2, 0.5, mats.yellow, -11, 2.4, 1.4); k.box(1, 2.2, 0.5, mats.yellow, -11, 2.4, -1.4); k.box(1, 0.5, 3.3, mats.yellow, -11, 4.4);
    for (let i = 0; i < 13; i++) for (const s of [1, -1]) { const x = -14 + i * 2.1; const tyre = k.add(new THREE.TorusGeometry(0.62, 0.27, 8, 16), mats.black, x, 1.7, s * (h.half(x) + 0.12)); tyre.rotation.y = s * smooth(2, 16, x) * 0.7; }
    for (const s of [0.45, -0.45, 1.3, -1.3]) k.ball(0.9, mats.black, 14.6 - Math.abs(s) * 0.5, 3, s); foredeck(k, h, 32);
  } },
};

export const knownType = (type) => (types[type] ? type : 'Cargo Ship');

export function buildShip(type, { name = '' } = {}) {
  const plan = types[knownType(type)];
  const ship = new THREE.Group();
  const shape = hull(ship, { ...plan.hull, name });
  plan.build(ship, kit(ship), shape);
  const { length, beam } = plan.hull;
  const box = new THREE.Box3().setFromObject(ship);
  ship.userData = { length, beam, height: box.max.y, turning: [] };
  ship.traverse((part) => { if (part.userData.spin && part !== ship) ship.userData.turning.push(part); });
  return ship;
}

export function removeShip(ship) {
  const shared = new Set([...Object.values(mats)]);
  ship.traverse((part) => {
    part.geometry?.dispose();
    for (const material of [part.material].flat()) if (material && !shared.has(material)) { if (material.map && material.map !== ribs) material.map.dispose(); material.dispose(); }
  });
}
export { THREE };
