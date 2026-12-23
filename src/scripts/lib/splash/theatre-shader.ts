// El teatro de papel del splash, pintado por la tarjeta de video: una caja de luz hecha con hojas recortadas, una detrás de
// otra. Cada hoja es una función que dice a qué distancia (en px) está su orilla: con eso salen el recorte, el alma clara
// del papel roto y la sombra que deja sobre la hoja de atrás. También pinta la salida, cuando todo se rasga y se enrolla.
// El paisaje es un panorama más ancho que la ventana, como los de los teatros de papel con rodillos: de día se ve el poniente
// (Popocatépetl, Iztaccíhuatl y el santuario de Cholula) y de noche el oriente (La Malinche y la ciudad de Puebla).
import { PAPERS } from '../../../data/theatre';

export const UNIFORMS = [
  'res',
  'dpr',
  'unit',
  'stage',
  'foot',
  'ball',
  'holes',
  'hills',
  'mood',
  'pan',
  'lamp',
  'cam',
  'clock',
  'rip',
  'paper',
  'kraft',
] as const;

export const VERTEX = `#version 300 es
in vec2 uv;
void main() { gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;

const vec = (hex: string) =>
  `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;

/** Cada papel queda como una mezcla entre su color de día y el de noche: LIGHT, SKY_FAR, HILL_NEAR… */
const INKS = Object.entries(PAPERS)
  .map(([name, [day, night]]) => {
    const macro = name.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase();
    return `#define ${macro} mix(${vec(day)}, ${vec(night)}, mood.x)`;
  })
  .join('\n');

const TOOLS = `
const float PI = 3.14159265;
float rnd(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float rnd2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float wob(float x) {
  float i = floor(x);
  float f = x - i;
  return mix(rnd(i), rnd(i + 1.0), f * f * (3.0 - 2.0 * f)) - 0.5;
}
// Orilla rota, en px: vaivén, mordidas y pelusa.
float tear(float x, float seed) {
  return wob(x * 0.031 + seed) * 9.0 + wob(x * 0.12 + seed * 1.7) * 4.0 + wob(x * 0.47 + seed * 2.3) * 1.8;
}
float bell(float x, float s) { return exp(-x * x / (2.0 * s * s)); }
// Cuánto tapa la hoja este pixel: la orilla se suaviza a un pixel exacto.
float cover(float d) { return clamp(d / max(length(vec2(dFdx(d), dFdy(d))), 1e-3) + 0.5, 0.0, 1.0); }
// Lo mismo para piezas chicas, que ya miden su distancia en px (y saltan de golpe donde termina su casilla).
float solid(float d) { return clamp(d * dpr + 0.5, 0.0, 1.0); }
// Sombra suave: d es la distancia a la orilla en el punto corrido por la luz.
float shade(float d, float blur) { return smoothstep(-blur, blur * 0.4, d); }
// La misma mezcla «soft-light» del CSS, para que el papel sea el mismo en toda la página.
vec3 soft(vec3 b, float s) {
  vec3 d = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b));
  return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b);
}
vec3 sheet(vec3 ink, vec2 p) { return soft(ink, 0.5 + (texture(paper, p / 384.0).r - 0.5) * mood.w * 1.25); }
vec3 board(vec3 ink, vec2 p) { return soft(ink, 0.5 + (texture(kraft, p / 512.0).r - 0.5) * mood.w); }`;

const SHAPES = `
vec2 size;   // hueco del marco
vec2 eye;    // centro de los huecos del cielo
float span;  // ancho con el que se dibujan los cerros: en un celular no se aprietan
float rise;  // y alto: en una pantalla vertical no se estiran
vec2 fall;   // hacia dónde caen las sombras: se alejan del sol o de la luna
vec2 popo;
vec2 izta;
float base;  // pie de los volcanes
vec4 slide;  // px que se recorre cada plano: volcanes, cerro de en medio, cerro del hombrecito y cerro cercano
vec2 malin;
float town;  // desde dónde hay ciudad en el cerro de en medio
float nave;  // eje de la catedral

void measure() {
  size = stage.zw - stage.xy;
  float wide = smoothstep(0.55, 1.5, size.x / size.y);
  span = mix(size.y * 0.80, size.x, wide);
  rise = mix(min(size.y, size.x * 1.3), size.y, wide);
  eye = vec2((stage.x + stage.z) * 0.5, stage.y + size.y * 0.43);
  fall = vec2(mix(0.62, -0.62, mood.x), 0.78) * unit;
  base = stage.y + size.y * 0.86;
  popo = vec2(stage.x + size.x * mix(0.24, 0.315, wide), rise * 0.47);
  izta = vec2(stage.x + size.x * mix(0.80, 0.745, wide), rise * 0.33);
  // Lo de la noche está dibujado en el mismo papel, más a la derecha. Lo cercano pasa más rápido.
  float pace = max(size.x, span * 0.95);
  slide = pan * vec4(pace, pace * 1.25, span * 1.5, size.x * 2.0);
  malin = vec2(stage.x + pace + size.x * mix(0.66, 0.69, wide), rise * mix(0.47, 0.55, wide));
  town = stage.x + size.x + pace * 0.13;
  nave = stage.x + pace * 1.25 + size.x * mix(0.24, 0.272, wide);
}

// Hoja de cielo con un hueco ondulado: > 0 en el papel.
float mouth(vec2 p, vec2 r, float box, float wave, float k, float ph) {
  vec2 v = p - eye;
  v.y *= v.y > 0.0 ? 0.74 : 1.0;
  vec2 q = v / max(r, vec2(1.0));
  vec2 qq = q * q;
  float f = mix(sqrt(qq.x + qq.y), sqrt(sqrt(dot(qq, qq))), box);
  float a = atan(q.y, q.x);
  float w = 1.0 + wave * (0.62 * sin(a * k + ph) + 0.38 * sin(a * (k + 3.0) - ph * 1.7));
  return length(v) * (1.0 - w / max(f, 1e-4));
}

// La Malinche: laderas larguísimas y una cresta de picos rotos.
float crags(float s) {
  float h = 0.8 * exp(-abs(s) / 0.225);
  h = max(h, 1.0 - abs(s + 0.004) * 5.6);
  h = max(h, 0.88 - abs(s + 0.062) * 4.6);
  h = max(h, 0.9 - abs(s - 0.055) * 5.0);
  h = max(h, 0.62 - abs(s + 0.13) * 3.0);
  return max(h, 0.7 - abs(s - 0.118) * 3.2);
}
// Popocatépetl a la izquierda e Iztaccíhuatl a la derecha, como se ven desde Puebla; del otro lado, La Malinche. Regresa la
// altura. Aquí y en lo que sigue x ya va en el papel del panorama, no en la ventana.
float ridge(float x) {
  float p = (x - popo.x) / span;
  float cone = min(popo.y * 1.26 * exp(-abs(p) / 0.098), popo.y + p * rise * 0.24);
  float i = (x - izta.x) / span;
  float lady = 0.72 * bell(i + 0.137, 0.034) + bell(i + 0.018, 0.056) + 0.66 * bell(i - 0.122, 0.048);
  return max(max(cone, izta.y * lady), malin.y * crags((x - malin.x) / span)) + rise * 0.012 * sin(p * 41.0);
}
float volcano(vec2 p) { return p.y - (base - ridge(p.x)) + tear(p.x, 3.0); }
float snow(vec2 p, float d) {
  float left = step(p.x, eye.x);
  float at = (p.x - mix(izta.x, popo.x, left)) / span;
  float line = mix(izta.y * 0.70, popo.y * 0.70, left);
  // A La Malinche apenas le nieva en los picos.
  line = mix(line, malin.y * 0.815, step(malin.x - span * 0.4, p.x));
  float drip = (abs(fract(at * 27.0) - 0.5) - 0.25) * rise * 0.085 + tear(p.x * 1.3, 9.0);
  return min(d, base - line + drip - p.y);
}
// Fumarola: humo de papel que sale del cráter, crece y se va con el viento.
float smoke(vec2 p) {
  vec2 c = vec2(popo.x + rise * 0.004, base - popo.y);
  float d = -1e3;
  for (int k = 0; k < 9; k++) {
    float t = fract(float(k) / 9.0 + clock * 0.009);
    vec2 at = c + rise * vec2(0.27 * t * t + 0.03 * t, -0.115 * pow(t, 0.7) + 0.012 * sin(float(k) * 2.4) * t);
    d = max(d, rise * ((0.012 + 0.036 * t) * smoothstep(1.0, 0.8, t) - 0.004) - length((p - at) * vec2(0.86, 1.0)));
  }
  return d;
}
// Banco de nubes que se atora a media falda de La Malinche.
float scarf(vec2 p) {
  vec2 q = (p - vec2(malin.x - span * 0.025, base - malin.y * 0.56)) / unit;
  q.x -= 7.0 * sin(clock * 0.11);
  if (abs(q.x) > 200.0 || abs(q.y) > 60.0) return -1e3;
  float d = -1e3;
  for (int k = 0; k < 9; k++) {
    float z = float(k) - 4.0;
    d = max(d, 25.0 - 1.1 * z * z + 9.0 * rnd(z + 21.0) - length((q - vec2(z * 27.0, 4.0 * sin(z * 2.1))) * vec2(0.82, 1.0)));
  }
  return min(d, 13.0 - q.y + 1.5 * sin(q.x * 0.27)) * unit;
}
float cloud(vec2 q) {
  float d = 21.0 - length(q - vec2(-36.0, 3.0));
  d = max(d, 30.0 - length(q - vec2(-9.0, -9.0)));
  d = max(d, 24.0 - length(q - vec2(23.0, -3.0)));
  d = max(d, 15.0 - length(q - vec2(46.0, 6.0)));
  return min(d, 14.0 - q.y + 1.6 * sin(q.x * 0.31));
}
float crestFar(float x) {
  float t = (x - eye.x) / span;
  return stage.y + size.y * 0.752 + rise * (0.043 * sin(t * 8.4 + 0.6) + 0.018 * sin(t * 19.0 + 2.2));
}
// Oyameles sobre el cerro de en medio: tres pisos cortados con tijera, uno por casilla.
float pines(vec2 p) {
  float w = 36.0 * unit;
  float id = floor(p.x / w);
  float x = (id + 0.5 + (rnd(id) - 0.5) * 0.3) * w;
  float tall = (26.0 + 34.0 * rnd(id + 4.0)) * unit;
  float up = (crestFar(x) + 5.0 - p.y) / tall;
  float wide = tall * 0.25 * (1.04 - up) * (1.0 - 0.42 * fract(up * 3.0));
  return min(min(wide - abs(p.x - x), min(1.0 - up, up + 0.3) * tall), step(0.46, rnd(id + 11.0)) * 2e3 - 1e3);
}
// El santuario de Cholula, con el Popo detrás. x > 0 en el muro, y > 0 en puerta y ventanas.
vec2 church(vec2 p) {
  float x0 = popo.x + rise * 0.012;
  vec2 q = vec2(p.x - x0, crestFar(x0) + 1.0 - p.y) / unit;
  float ax = abs(q.x);
  if (ax > 34.0 || q.y > 56.0 || q.y < -14.0) return vec2(-1e3);
  float wall = min(24.0 - ax, 21.0 - q.y);
  wall = max(wall, min(5.6 - abs(ax - 18.6), 32.0 - q.y));
  wall = max(wall, 5.0 - length(q - vec2(q.x > 0.0 ? 18.6 : -18.6, 32.0)));
  wall = max(wall, min(0.9 - abs(ax - 18.6), 42.0 - q.y));
  wall = max(wall, 12.4 - length((q - vec2(0.0, 23.0)) * vec2(1.0, 0.94)));
  wall = max(wall, min(2.2 - ax, 40.0 - q.y));
  wall = max(wall, min(0.8 - ax, 50.0 - q.y));
  wall = max(wall, min(3.0 - ax, 0.8 - abs(q.y - 46.0)));
  float gap = max(min(3.7 - ax, 9.0 - q.y), 3.7 - length(q - vec2(0.0, 9.0)));
  gap = max(gap, max(min(1.7 - abs(ax - 18.6), 2.6 - abs(q.y - 24.0)), 1.7 - length(vec2(ax - 18.6, q.y - 26.6))));
  return vec2(wall, gap) * unit;
}
// La ciudad: casas pegadas unas a otras, una por casilla. Regresa el muro, el punto dentro de la casa y cuál es.
vec4 house(vec2 p) {
  float w = 40.0 * unit;
  float id = floor(p.x / w);
  float x = (id + 0.5) * w;
  vec2 q = vec2(p.x - x, crestFar(x) - p.y) / unit;
  float ax = abs(q.x);
  float kind = rnd(id + 7.0);
  float tall = 21.0 + 24.0 * rnd(id + 2.0);
  // Frente a la catedral queda libre la plaza.
  if (abs(x - nave) < 66.0 * unit) return vec4(-1e3, q, id);
  // Azotea con pretiles, techo de dos aguas o capilla con su cúpula.
  float top = kind < 0.46 ? tall + 2.6 * step(15.5, ax) : tall + (kind < 0.76 ? 8.0 - ax * 0.55 : 0.0);
  float d = min(20.4 - ax, top - q.y);
  if (kind >= 0.76) d = max(d, max(9.5 - length(q - vec2(0.0, tall)), min(0.9 - ax, tall + 17.0 - q.y)));
  return vec4(d * unit, q, id);
}
// Ventanas de esa casa: qué tan adentro del vano está el punto y qué tan prendida está. Se prenden una por una al anochecer.
vec2 panes(vec4 h) {
  vec2 at = vec2(floor(h.y / 11.0 + 0.5), floor((h.z - 2.0) / 13.0));
  vec2 q = abs(vec2(h.y - at.x * 11.0, h.z - 8.5 - at.y * 13.0));
  float k = rnd2(at + h.w * vec2(3.0, 7.0));
  float d = min(min(2.5 - q.x, 3.7 - q.y) * unit, h.x - 2.0 * unit);
  return vec2(k < 0.2 ? -1e3 : d, step(0.44, k) * smoothstep(k * 0.72, k * 0.72 + 0.08, mood.x));
}
// La catedral de Puebla, con sus dos torres altísimas y la cúpula en medio. x > 0 en el muro, y > 0 en puertas y ventanas;
// z es la altura sobre el suelo.
vec3 cathedral(vec2 p) {
  const float BIG = 1.72;
  vec2 q = vec2(p.x - nave, crestFar(nave) + 6.0 * unit - p.y) / (unit * BIG);
  float ax = abs(q.x);
  if (ax > 40.0 || q.y > 98.0) return vec3(-1e3, -1e3, q.y);
  float t = abs(ax - 25.0);
  float wall = min(25.0 - ax, 33.0 - q.y);
  wall = max(wall, min(13.0 - ax, 42.0 - ax * 0.55 - q.y));
  wall = max(wall, min(12.5 - length(q - vec2(0.0, 43.0)), q.y - 30.0));
  wall = max(wall, min(2.0 - ax, 62.0 - q.y));
  wall = max(wall, max(min(0.8 - ax, 72.0 - q.y), min(3.0 - ax, 0.8 - abs(q.y - 68.0))));
  wall = max(wall, min(7.4 - t, 51.0 - q.y));
  wall = max(wall, min(8.8 - t, 1.3 - abs(q.y - 51.0)));
  wall = max(wall, min(6.1 - t, 64.0 - q.y));
  wall = max(wall, min(7.4 - t, 1.2 - abs(q.y - 64.5)));
  wall = max(wall, min(4.9 - t, 75.0 - q.y));
  wall = max(wall, 5.3 - length(vec2(t, q.y - 75.5)));
  wall = max(wall, max(min(0.8 - t, 92.0 - q.y), min(2.8 - t, 0.8 - abs(q.y - 88.0))));
  float gap = max(min(4.3 - ax, 11.0 - q.y), 4.3 - length(q - vec2(0.0, 11.0)));
  float side = abs(ax - 13.5);
  gap = max(gap, max(min(2.3 - side, 7.0 - q.y), 2.3 - length(vec2(side, q.y - 7.0))));
  gap = max(gap, 3.2 - length(q - vec2(0.0, 25.0)));
  gap = max(gap, max(min(2.0 - t, 2.6 - abs(q.y - 56.0)), 2.0 - length(vec2(t, q.y - 58.6))));
  gap = max(gap, max(min(1.5 - t, 1.8 - abs(q.y - 68.6)), 1.5 - length(vec2(t, q.y - 70.4))));
  gap = max(gap, min(1.2 - t, 3.2 - abs(q.y - 32.0)));
  return vec3(vec2(wall, gap) * unit * BIG, q.y);
}
// Cerro del hombrecito: un montículo debajo de sus pies de cada lado del panorama. Entre uno y otro viaja colgado del globo.
float crest(float x) {
  float t = (x - foot.x) / span;
  float down = 1.0 - exp(-t * t / 0.034) - exp(-(t - 1.5) * (t - 1.5) / 0.034);
  return foot.y + rise * down * (0.112 + 0.016 * sin(t * 21.0 + 0.7)) + tear(x, 17.0) * (0.2 + 0.8 * down);
}
float crestNear(float x) {
  float t = (x - eye.x) / size.x * 2.0;
  // Sube hacia las orillas y se repite a lo ancho del panorama: siempre queda un valle al centro.
  float bank = 0.5 - 0.5 * cos(PI * t);
  return mix(foot.y, stage.w, 0.62) - rise * (0.15 * pow(bank, 1.3) - 0.012 * sin(t * 11.0 + 2.0)) + tear(x, 23.0);
}
// Hueco del marco: esquinas muescadas, como un boleto. > 0 dentro del hueco.
float opening(vec2 p) {
  vec2 h = size * 0.5 * holes.x;
  vec2 q = abs(p - (stage.xy + stage.zw) * 0.5);
  float d = min(min(h.x - q.x, h.y - q.y), length(h - q) - 30.0 * unit * holes.x);
  return holes.x > 0.002 ? d + wob(dot(p, vec2(0.013, 0.017))) * 2.4 : -1e3;
}`;

const SCENE = `
// Luz que atraviesa la orilla de la hoja y penumbra lejos de la lámpara.
vec3 lit(vec3 c, vec2 p, float d, float edge) {
  vec2 v = (p - lamp) / (size.x * 0.42 + size.y * 0.2);
  float near = exp(-dot(v, v));
  c *= 0.86 + 0.24 * near * mood.z;
  return c + LIGHT * edge * exp(-max(d, 0.0) / (9.0 * unit)) * (0.3 + 0.7 * near) * mood.z;
}
// Estrellas: agujeritos en el cielo por donde pasa la luz de atrás. Se van perforando al caer la noche.
vec3 stars(vec3 c, vec2 p, float cell, float seed) {
  if (mood.x < 0.01) return c;
  vec2 g = p / cell;
  vec2 id = floor(g);
  float k = rnd2(id + seed);
  vec2 q = (fract(g) - 0.5 - (vec2(rnd2(id + seed + 3.1), rnd2(id + seed + 7.7)) - 0.5) * 0.6) * cell;
  float on = step(0.36, k) * smoothstep(k * 0.75, k * 0.75 + 0.12, mood.x) * mood.z;
  float big = step(0.88, rnd2(id + seed + 5.5));
  float r = mix(0.9 + 1.3 * k, 8.5, big) * max(unit, 0.75);
  vec2 s = sqrt(abs(q));
  float d = mix(r - length(q), r - (s.x + s.y) * (s.x + s.y), big);
  float blink = 0.82 + 0.18 * sin(clock * (0.7 + k) + k * 40.0);
  vec3 bulb = vec3(1.0, 0.93, 0.74);
  c += bulb * 0.42 * on * blink * exp(-dot(q, q) / (r * r * mix(7.0, 0.7, big)));
  return mix(c, bulb * blink * 1.05, solid(d) * on);
}
// Cerro de papel roto a mano: asoma el alma clara y luego el color.
vec3 hill(vec3 c, float d, vec3 ink, vec2 p, float seed) {
  float core = 1.6 + 9.0 * max(0.0, wob(p.x * 0.019 + seed) + 0.32) + 1.5 * wob(p.x * 0.33 + seed);
  vec3 pulp = sheet(CORE, p * vec2(1.0, 2.6)) * (0.9 + 0.1 * smoothstep(0.0, core, d));
  vec3 body = sheet(ink, p + seed * 37.0) * (1.05 - 0.2 * smoothstep(0.0, 150.0 * unit, d));
  body *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 2.2, d - core));
  return mix(mix(c, pulp, cover(d)), body, cover(d - core));
}

// Al fondo, la hoja iluminada: rayos de papel de día y halos alrededor de la luna de noche.
vec3 glow(vec2 q) {
  float u = unit;
  vec2 v = q - lamp;
  float r = length(v);
  float a = atan(v.y, v.x);
  float ray = r * asin(clamp(sin(a * 11.0 + clock * 0.014), -1.0, 1.0)) / 11.0;
  vec3 noon = mix(LIGHT, BEAM, cover(ray));
  noon *= 1.0 - 0.1 * smoothstep(-8.0 * u, 0.0, ray) * step(ray, 0.0);
  vec3 moon = BEAM;
  for (int k = 0; k < 4; k++) {
    float ring = (500.0 - 118.0 * float(k)) * u + 7.0 * u * sin(a * 5.0 + float(k) * 2.0) - r;
    moon *= 1.0 - 0.13 * shade(ring - 3.0 * u, 13.0 * u);
    moon = mix(moon, mix(BEAM, LIGHT, float(k + 1) / 4.0), cover(ring));
  }
  return sheet(mix(noon, moon, mood.x), q) * (0.9 + 0.16 * mood.z);
}

const vec3 WARM = vec3(1.0, 0.86, 0.5);
// Lo que hay sobre el cerro de en medio. q es el punto en la ventana (para la luz) y g, en el papel del panorama.
vec3 woods(vec3 c, vec2 q, vec2 g) {
  float u = unit;
  c *= 1.0 - 0.3 * shade(pines(g - fall * 7.0), 7.0 * u);
  c = mix(c, lit(sheet(PINE, g + 90.0), q, 1e3, 0.0), solid(pines(g)));
  c *= 1.0 - 0.34 * shade(church(g - fall * 6.0).x, 6.0 * u);
  vec2 wall = church(g);
  c = mix(c, sheet(WALL, g * 1.4) * (0.9 + 0.1 * smoothstep(0.0, 3.0, wall.x)), solid(wall.x));
  return mix(c, mix(WALL * 0.42, WARM, mood.x * mood.z), solid(wall.y));
}
vec3 city(vec3 c, vec2 q, vec2 g) {
  float u = unit;
  float lights = mood.x * mood.z;
  float up = max(0.0, crestFar(g.x) - g.y) / u;
  // Resplandor de la ciudad contra el monte.
  c += vec3(1.0, 0.62, 0.32) * 0.2 * lights * exp(-up / 46.0);
  c *= 1.0 - 0.3 * shade(cathedral(g - fall * 8.0).x, 8.0 * u);
  vec3 big = cathedral(g);
  vec3 ink = sheet(CLOUD, g * 1.4) * (0.9 + 0.1 * smoothstep(0.0, 3.0, big.x));
  // La iluminan desde el piso, como a la de verdad.
  ink = mix(ink, ink * 0.5 + vec3(0.86, 0.56, 0.26) * 0.72, lights * (0.25 + 0.6 * exp(-big.z / 40.0)));
  c = mix(c, ink, solid(big.x));
  c = mix(c, mix(CLOUD * 0.42, WARM, lights), solid(big.y));

  c *= 1.0 - 0.36 * shade(house(g - fall * 6.0).x, 6.0 * u);
  vec4 h = house(g);
  float k = rnd(h.w + 4.0);
  ink = k < 0.34 ? WALL : k < 0.62 ? HILL_FAR : k < 0.82 ? SKY_NEAR : CLOUD;
  // Cada fachada se oscurece del lado contrario a la luz: así no se funden una con otra.
  ink *= 1.0 - 0.24 * smoothstep(9.0, 20.0, h.y * sign(fall.x));
  c = mix(c, lit(sheet(ink, g * 1.3 + h.w * 31.0), q, 1e3, 0.0) + vec3(0.16, 0.09, 0.03) * lights * exp(-h.z / 16.0), solid(h.x));
  vec2 pane = panes(h);
  return mix(c, mix(ink * 0.42, WARM, pane.y * mood.z), solid(pane.x));
}

// Todo lo que se ve por el hueco del cielo cercano, de atrás hacia adelante.
vec3 backdrop(vec2 p) {
  float u = unit;
  vec3 c = glow(p - cam * 16.0 * u);

  // Cielo lejano y, delante, los volcanes.
  vec2 far = size * vec2(0.315, 0.335) * holes.w;
  vec2 q = p - cam * 12.0 * u;
  float d = mouth(q, far, 0.35, 0.055, 4.0, 1.3);
  c *= 1.0 - 0.3 * shade(mouth(q - fall * 13.0, far, 0.35, 0.055, 4.0, 1.3), 17.0 * u);
  c = mix(c, lit(sheet(SKY_FAR, q + 71.0), q, d, 0.34), cover(d));

  q = p - cam * 9.0 * u - vec2(0.0, (1.0 - hills.w) * size.y * 0.8);
  vec2 g = q + vec2(slide.x, 0.0);
  float awake = smoothstep(0.9, 1.0, hills.w);
  d = smoke(g) + tear(g.x + g.y, 13.0) * 0.2;
  c *= 1.0 - 0.2 * shade(smoke(g - fall * 9.0), 9.0 * u) * awake;
  c = mix(c, sheet(CLOUD, g) * (0.93 + 0.07 * smoothstep(0.0, 10.0 * u, d)), cover(d) * awake);
  d = volcano(g);
  c *= 1.0 - 0.34 * shade(volcano(g - fall * 14.0), 18.0 * u);
  c = hill(c, d, lit(PEAK, q, 1e3, 0.0), g, 3.0);
  float cap = snow(g, d - 1.5);
  c *= 1.0 - 0.26 * shade(snow(g - fall * 3.0, d), 3.5 * u) * step(0.0, d);
  c = mix(c, sheet(SNOW, g * 1.3) * (0.93 + 0.07 * smoothstep(0.0, 8.0, cap)), cover(cap));
  if (pan > 0.0) {
    d = scarf(g);
    c *= 1.0 - 0.32 * shade(scarf(g - fall * 10.0), 10.0 * u);
    c = mix(c, sheet(CLOUD, g * 1.7) * (0.92 + 0.08 * smoothstep(0.0, 9.0 * u, d)), solid(d));
  }

  // Cielo de en medio, con dos nubes colgadas.
  vec2 mid = size * vec2(0.402, 0.415) * holes.z;
  q = p - cam * 6.0 * u;
  d = mouth(q, mid, 0.7, 0.042, 5.0, 4.1);
  c *= 1.0 - 0.36 * shade(mouth(q - fall * 17.0, mid, 0.7, 0.042, 5.0, 4.1), 22.0 * u);
  c = mix(c, stars(lit(sheet(SKY_MID, q + 23.0), q, d, 0.2), q, 62.0 * u, 2.0), cover(d));
  for (int k = 0; k < 2; k++) {
    float z = float(k);
    vec2 at = mix(vec2(0.335, 0.150), vec2(0.690, 0.235), z);
    // Con el panorama salen por un lado y vuelven a entrar por el otro, ya en su lugar de noche.
    at.x = mod(at.x - pan * (1.275 + 0.06 * z) + 0.15, 1.3) - 0.15;
    at.y += pan * mix(0.07, -0.115, z);
    at = stage.xy + size * at;
    at.x += (5.0 + 4.0 * z) * u * sin(clock * 0.16 + z * 2.4);
    at.y -= (1.0 - holes.z) * size.y * 0.5;
    float s = u * mix(1.24, 0.92, z) * mix(0.72, 1.0, smoothstep(500.0, 1100.0, size.x));
    vec2 w = (p - cam * 3.0 * u - at) / s;
    float cord = max(abs(w.x + 9.0) - 0.7 / s, w.y + 30.0);
    c = mix(c, CLOUD, solid(-cord * s) * 0.5);
    float g = cloud(w) + tear(w.x * 2.0, 40.0 + z) * 0.22;
    c *= 1.0 - 0.3 * shade(cloud(w - fall * 13.0), 11.0);
    c = mix(c, sheet(CLOUD, w * 1.7) * (0.9 + 0.1 * smoothstep(0.0, 9.0, g)), cover(g));
  }

  // Cerro de en medio: de un lado del panorama, el bosque y el santuario; del otro, la ciudad.
  q = p - cam * 3.0 * u - vec2(0.0, (1.0 - hills.z) * size.y * 0.7);
  g = q + vec2(slide.y, 0.0);
  c = g.x < town ? woods(c, q, g) : city(c, q, g);
  d = g.y - crestFar(g.x) + tear(g.x, 6.0);
  c *= 1.0 - 0.4 * shade(g.y - 14.0 * u - crestFar(g.x - fall.x * 16.0), 20.0 * u);
  return hill(c, d, lit(HILL_FAR, q, 1e3, 0.0), g, 6.0);
}

vec3 scene(vec2 p) {
  float u = unit;
  float o = opening(p);
  vec3 c = vec3(0.0);
  // Lo que tapa el marco no se calcula, ni lo que tapan la hoja de cielo cercana y el cerro (con 3 px de margen).
  if (o > -3.0) {
    vec2 near = size * vec2(0.472, 0.476) * holes.y;
    float sky = mouth(p, near, 1.0, 0.028, 6.0, 2.2);
    vec2 q = p - vec2(0.0, (1.0 - hills.y) * size.y * 0.6);
    vec2 g = q + vec2(slide.z, 0.0);
    float ground = g.y - crest(g.x);
    if (max(sky, ground) < 3.0) c = backdrop(p);

    c *= 1.0 - 0.42 * shade(mouth(p - fall * 21.0, near, 1.0, 0.028, 6.0, 2.2), 27.0 * u);
    c = mix(c, stars(lit(sheet(SKY_NEAR, p + 50.0), p, sky, 0.14), p, 74.0 * u, 8.0), cover(sky));

    // Globo: su sombra cae sobre todo lo de atrás.
    vec2 v = (p - ball.xy - fall * 46.0) / ball.z;
    c *= 1.0 - 0.2 * ball.w * smoothstep(1.25, 0.55, length(v * vec2(1.06, 0.94)));

    // Cerro del hombrecito, con la sombra de sus pies, y cerro cercano.
    c *= 1.0 - 0.4 * shade(g.y - 13.0 * u - crest(g.x - fall.x * 14.0), 20.0 * u);
    c = hill(c, ground, lit(HILL, q, 1e3, 0.0), g, 17.0);
    // Despegada del suelo, la sombra de los pies se abre y se aclara, pero no se pierde: así se ve que flota.
    v = (p - foot.xy - vec2(fall.x * 9.0, 7.0 * u)) / (vec2(33.0, 9.0) * mix(1.5, 1.0, foot.z) * max(u, 0.6));
    c *= 1.0 - mix(0.3, 0.48, foot.z) * exp(-dot(v, v)) * smoothstep(0.0, 3.0, ground) * hills.y;
    q = p + vec2(cam.x * 5.0 * u, -(1.0 - hills.x) * size.y * 0.4);
    g = q + vec2(slide.w, 0.0);
    float d = g.y - crestNear(g.x);
    c *= 1.0 - 0.42 * shade(g.y - 12.0 * u - crestNear(g.x - fall.x * 12.0), 18.0 * u);
    c = hill(c, d, lit(HILL_NEAR, q, 1e3, 0.0), g, 23.0);

    // Atardecer: a medio cambio de tema todo se tiñe.
    c = mix(c, c * vec3(1.13, 0.82, 0.72) + vec3(0.05, 0.005, 0.02), mood.y);
  }

  // Marco de cartón: sombra hacia adentro, canto corrugado y cara impresa.
  vec2 m = p - (stage.xy + stage.zw) * 0.5;
  vec2 gap = size * 0.5 * holes.x - abs(m);
  bool side = gap.x < gap.y;
  float thick = 9.0 * max(u, 0.7) + (side ? sign(m.x) * cam.x : sign(m.y) * cam.y) * 3.0;
  c *= 1.0 - 0.52 * shade(thick - opening(p - fall * 24.0), 46.0 * u);
  float w = o / thick;
  float flute = abs(w - 0.5 - 0.31 * sin((side ? p.y : p.x) * 0.46)) * thick;
  float liner = max(max(step(w, 0.17), step(0.83, w)), 1.0 - smoothstep(0.7, 1.7, flute));
  float turned = 0.88 + 0.16 * (side ? -sign(m.x) * sign(fall.x) : sign(m.y));
  c = mix(c, KRAFT * mix(0.34, turned, liner), cover(thick - o));
  vec3 face = board(KRAFT, p);
  float print = max(1.0 - smoothstep(0.7, 1.5, abs(o + 13.0 * u)), 0.8 - smoothstep(0.1, 0.9, abs(o + 18.0 * u)));
  face *= 1.0 - 0.5 * max(print, 0.0) * smoothstep(0.55, 1.0, holes.x) * (0.75 + 0.5 * wob(p.x * 0.21 + p.y * 0.17));
  face += 0.09 * smoothstep(-2.4, 0.0, o);
  return mix(c, face, cover(-o));
}`;

const RIP = `
// Por dónde se rompe, a grandes rasgos. Lo áspero de la orilla va aparte: el papel se dobla parejo aunque se rompa chueco.
float seam(float y) {
  return res.x * 0.5 + unit * (30.0 * sin(y * 0.0052 + 0.6) + 13.0 * sin(y * 0.0161 + 2.1));
}
// Desde la punta de la rasgadura las dos mitades se abren y se enrollan sobre un cilindro, cada una hacia su lado.
vec4 torn(vec2 px) {
  float e = seam(px.y);
  float side = px.x < e ? -1.0 : 1.0;
  float u = abs(px.x - e);
  float above = max(0.0, rip.x * res.y * 1.14 - res.y * 0.05 - px.y) / res.y;
  float reach = res.x * 0.5 + 150.0 * unit;
  float g = 170.0 * unit * pow(above, 1.3) + rip.y * reach * (1.12 - 0.12 * px.y / res.y);
  float big = min(70.0 * unit, g * 0.4) + 1e-3;
  float v = g - u;
  float t = clamp(v / big, 0.0, 1.0);
  float turn = asin(t);
  float open = smoothstep(0.0, 26.0, g);
  float ripped = step(0.06, open);
  // Distancia, sobre el papel, de este punto a la orilla rota: por el frente y por el reverso.
  float rough = side * 1.7 * tear(px.y * 1.1, 31.0) * open;
  float front = (v > 0.0 ? g - big * turn : u) - rough;
  float rear = (v > 0.0 ? g - big * (PI - turn) : g - PI * big + v) - rough;

  vec3 c = scene(vec2(e + side * (front + rough), px.y));
  float pulp = (2.0 + 8.0 * max(0.0, wob(px.y * 0.027 + side) + 0.4)) * open;
  c = mix(c, sheet(CORE, px * 1.6), solid(pulp - front) * ripped);
  c *= 1.0 - 0.5 * (1.0 - sqrt(1.0 - t * t));
  c *= 1.0 - 0.46 * exp(min(0.0, rear) / (9.0 + big * 0.4)) * step(rear, 0.0) * smoothstep(2.0, 30.0, g);

  vec3 back = board(REAR, vec2((rear + rough) * side, px.y));
  float bend = v > 0.0 ? 1.0 - t : 1.0;
  back *= mix(0.56, 1.0, smoothstep(0.0, 0.85, bend)) + 0.14 * bell(bend - 0.62, 0.2) * (side * fall.x > 0.0 ? 1.0 : 0.35);
  back = mix(back, sheet(CORE, px * 1.6) * mix(0.7, 1.0, bend), 1.0 - smoothstep(pulp * 0.8, pulp * 0.8 + 1.2, rear));
  c = mix(c, back, solid(rear) * ripped);

  float there = mix(1.0, (v > 0.0 ? solid(big - v) : 1.0) * solid(max(front, rear)), ripped);
  float dim = 0.4 * exp(-max(0.0, v - big) / (14.0 + big * 0.55)) * open;
  return vec4(c * there, max(there, dim * (1.0 - there)));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / dpr;
  measure();
  if (rip.x > 0.0) color = torn(px);
  else color = vec4(scene(px), 1.0);
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 res;      // ventana, en px de CSS
uniform float dpr;
uniform float unit;    // escala de la escena: 1 en 1440 × 900
uniform vec4 stage;    // hueco del marco: izquierda, arriba, derecha y abajo
uniform vec3 foot;     // dónde pisa el hombrecito y qué tan pegado está al suelo
uniform vec4 ball;     // globo: centro, radio y qué tanto pesa su sombra
uniform vec4 holes;    // qué tan abierto va cada hueco: marco, cielo cercano, medio y lejano
uniform vec4 hills;    // qué tan arriba va cada cerro: cercano, del hombrecito, medio y volcanes
uniform vec4 mood;     // noche, atardecer, fuerza de la luz y textura
uniform float pan;     // qué tanto se recorrió el panorama: 0 poniente, 1 oriente
uniform vec2 lamp;     // de dónde sale la luz: el sol o la luna
uniform vec2 cam;      // hacia dónde mira la persona, de −1 a 1
uniform float clock;
uniform vec2 rip;      // avance de la rasgadura y de las mitades que se enrollan
uniform sampler2D paper;
uniform sampler2D kraft;
out vec4 color;
${INKS}
${TOOLS}
${SHAPES}
${SCENE}
${RIP}`;
