// Pieces of shader code shared by the sign-in page and the ship viewer.
export const noiseCode = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0., part = .5;
  for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 17.; part *= .5; }
  return sum;
}`;

// Sum of many small waves in turning directions. Returns the slope of the water.
export const waveCode = `
vec2 slope(vec2 p, float time) {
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
}`;
