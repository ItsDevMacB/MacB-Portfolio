// Los sombreadores del escritorio de Mac. Lo que rebota y las luces fijas vienen horneados de Blender (light-a, light-b, light-c); el sol se
// calcula en cada cuadro, con sombras que se mueven y con la cortina abierta o cerrada. Las unidades son las de Blender: así se comparan.
//
// Los nombres evitan las palabras reservadas de GLSL (lección 38): nada de sample, flat, half, filter, active, noise…

/** Lo que se dibuja con el mismo sombreador. Va en la señal `kind`. */
export const KIND = { piece: 0, plane: 1, hung: 2, cord: 3, screen: 4, cloth: 5, view: 6 } as const;
/** Cómo se mueve la pieza. Va en la señal `node`. */
export const MOVES = { stiff: 0, keys: 1, leaves: 2 } as const;
/** La vista de la ventana: qué tan lejos está y qué tanto abarca (cm). Sobra alrededor de su imagen: al levantar la cámara se alcanza a ver
    muy hacia abajo y, en una pantalla muy ancha, muy de lado; sin nada ahí se asomaría la página. */
export const VIEW = { x: [-380, 580], z: [-1100, 190], y: 260 } as const;
const IMAGE = { x: [-60, 260], z: [-150, 90] } as const;
/** De la posición en el fondo (0 a 1) a la de su imagen: cuánto se estira y dónde empieza. */
const fitted = (axis: 'x' | 'z'): string => {
  const [from, to] = IMAGE[axis];
  const [low, high] = VIEW[axis];
  return `vec2(${((high - low) / (to - from)).toFixed(4)}, ${((low - from) / (to - from)).toFixed(4)})`;
};
/** Cuántas manchas de contacto caben (lo que se mueve oscurece apenas la mesa o la pared que tiene junto). */
export const BLOBS = 8;

/** Cada malla entra por los mismos lugares; lo que se cuelga (KIND.hung) trae una cuadrícula de 0 a 1 en vez de caja. */
const PLACE = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aNor;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aSkin;
layout(location = 4) in vec4 aTag;
uniform mat4 eye, model;
uniform vec3 lo, size;
uniform vec4 press[22];
uniform vec4 wind;
uniform vec2 shove;
uniform int node, kind;
uniform vec4 hang, sway, drape;
/** Qué tan hacia afuera está ese pedazo del pliegue: −1 hasta el fondo, 1 hasta enfrente. */
float deep = 0.0;
const float FOLD = 6.2831853 / 17.0;

/** La tela colgada. q = (cm de tela desde la orilla fija, altura). Es drape de docs/tools/bench/room_desk.py, y además se mece. */
vec3 draped(vec2 q, out vec3 n) {
  // En pantallas paradas se ve más arriba: la tela sigue otro tanto, y su dibujo no se estira porque se mide en cm.
  q.y += 2.6 * max(0.0, q.y - 60.0);
  float way = drape.y, wide = drape.z, seed = drape.w;
  float fall = clamp((70.0 - q.y) / 130.0, 0.0, 1.0);
  float wave = wind.z * fall * sin(0.05 * q.x - wind.x * 1.1 + 0.02 * q.y);
  float th = FOLD * q.x + 0.85 * sin(0.117 * q.x + seed) + 0.4 * sin(0.031 * q.y + 0.05 * q.x + seed) + 0.6 * wave;
  float dth = FOLD + 0.0995 * cos(0.117 * q.x + seed) + 0.02 * cos(0.031 * q.y + 0.05 * q.x + seed);
  float amp = 2.0 / FOLD * sqrt(max(0.0, 1.0 - wide)) * (0.84 + 0.2 * sin(0.193 * q.x + 1.7 * seed)) * (0.78 + 0.3 * fall);
  float bulge = amp * amp * FOLD / 8.0;
  deep = sin(th);
  float dx = wide - 2.0 * bulge * dth * cos(2.0 * th);
  float dy = -amp * dth * cos(th);
  n = normalize(vec3(way * dy, -dx, 0.05 * wave));
  float blown = 2.4 * wind.z * fall * fall * (0.7 + 0.3 * sin(wind.x * 0.7 - 0.03 * q.x));
  return vec3(drape.x + way * (wide * q.x - bulge * sin(2.0 * th)), 64.5 - amp * deep - blown, q.y);
}

vec3 unfold(vec2 e) {
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
  return normalize(n);
}

/** Papel colgado de su orilla de arriba: gira en el cordón, se tuerce, se curva y se voltea. */
void hung(out vec3 p, out vec3 n) {
  float u = aPos.x - 0.5;
  float v = aPos.y;
  float tilt = sway.x * (0.72 + 0.28 * v);
  float turn = sway.w + sway.y * v;
  float bow = sway.z * sin(v * 3.1416) - 0.5 * abs(sway.y) * u * u * v;
  vec3 q = vec3(u * hang.z, bow * 1.4, 0.0);
  float ct = cos(turn), st = sin(turn);
  vec3 side = vec3(ct, st, 0.0);
  vec3 face = vec3(-st, ct, 0.0);
  float cl = cos(tilt), sl = sin(tilt);
  p = side * q.x + face * q.y + vec3(0.0, sl, -cl) * (v * hang.w);
  n = normalize(-face + vec3(0.0, 0.0, -sl) + vec3(0.0, 0.0, 1.0) * sway.z * cos(v * 3.1416) * 0.5 + side * sway.y * u * v);
}

vec3 placed(out vec3 n) {
  if (kind == ${KIND.hung}) {
    vec3 q;
    hung(q, n);
    return vec3(hang.x, 0.0, hang.y) + (model * vec4(q, 1.0)).xyz;
  }
  vec3 p = lo + aPos * size;
  if (kind == ${KIND.cloth}) return draped(p.xz, n);
  n = unfold(aNor / 1000.0);
  int part = int(aTag.x + 0.5);
  if (node == ${MOVES.keys}) p.z -= press[part >> 2][part & 3];
  if (node == ${MOVES.leaves}) {
    float phase = aTag.x;
    vec2 d = wind.y * vec2(sin(wind.x * 1.15 + phase * 1.7), cos(wind.x * 0.86 + phase * 2.3));
    d += shove * (0.7 + 0.3 * sin(phase * 5.1));
    p.xy += d * aSkin.w;
    p.z -= 0.09 * dot(d, d) * aSkin.w;
  }
  n = normalize(mat3(model) * n);
  return (model * vec4(p, 1.0)).xyz;
}
`;

export const ROOM_VS = `#version 300 es
precision highp float;
${PLACE}
out vec3 at;
out vec3 nor;
centroid out vec2 uv;
out vec3 skin;
out vec2 tag;
void main() {
  at = placed(nor);
  uv = kind == ${KIND.screen} || kind == ${KIND.view} ? aPos.xz : kind == ${KIND.hung} ? aPos.xy : aUv;
  skin = aSkin.xyz;
  if (kind == ${KIND.cloth}) {
    // La tela mide 72 × 72 cm antes de repetirse.
    uv = vec2((lo.x + aPos.x * size.x) * drape.y, -at.z) / 72.0;
    skin = vec3(deep, drape.z, 0.0);
  }
  tag = aTag.yz;
  gl_Position = eye * vec4(at, 1.0);
}`;

/** Solo el lugar: para los mapas de sombra. */
export const SHADOW_VS = `#version 300 es
precision highp float;
${PLACE}
void main() {
  vec3 n;
  gl_Position = eye * vec4(placed(n), 1.0);
}`;

export const SHADOW_FS = `#version 300 es
precision mediump float;
void main() {}`;

/** Cuántos pixeles del mapa de sombra resume cada pixel del mapa chico. */
export const NEAR_BLOCK = 8;
export const FULL_VS = `#version 300 es
layout(location = 0) in vec2 uv;
void main() { gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
/** De cada cuadro de 8 × 8 se queda con lo más cercano a la luz: así, buscar qué tapa no se brinca lo delgado (el cordón, una hoja). */
export const NEAR_FS = `#version 300 es
precision highp float;
uniform highp sampler2D art;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * ${NEAR_BLOCK};
  float d = 1.0;
  for (int i = 0; i < ${NEAR_BLOCK * NEAR_BLOCK}; i++) d = min(d, texelFetch(art, at + ivec2(i % ${NEAR_BLOCK}, i / ${NEAR_BLOCK}), 0).r);
  gl_FragDepth = d;
}`;

const TONE = `
/** El revelado de las vistas previas: AgX con contraste medio alto. Fórmula ajustada contra Blender 5.3 con 16 mil colores; se aparta 1.4
    niveles de 255. El paso por la curva de en medio es lo que le deja a la madera y al rojo su color completo. */
vec3 develop(vec3 c) {
  c = mat3(0.56024, 0.10461, 0.10085, 0.30512, 0.83452, 0.18616, 0.13464, 0.06087, 0.71299) * c;
  vec3 x = clamp((log2(max(c, 1e-7)) + 8.0107) / 9.7018, 0.0, 1.0);
  x = 0.00196 + x * (0.12177 + x * (2.9467 + x * (-16.1425 + x * (45.72171 + x * (-51.15356 + x * 19.4688)))));
  x = mat3(0.75289, -0.13255, 0.09859, 0.09287, 1.0856, 0.07829, 0.15424, 0.04695, 0.82312) * x;
  x = pow(max(x, 0.0), vec3(2.015));
  x = mat3(2.53191, -0.14461, -0.59413, -0.67079, 1.06604, -0.29606, -0.86111, 0.07857, 1.8902) * x;
  return pow(clamp(x, 1e-6, 1.0), vec3(0.49628));
}
/** Ruido sin patrón a la vista, uno por pixel: reparte las muestras de sombra y borra los escalones de los degradados. */
float speck(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
`;

const LIGHT = `
uniform vec3 look;
uniform vec3 sunWay, sunTone, skyTone, clothTone, fillTone, ledTone, glassTone, keysTone, stripTone, paneTone, beamTone;
uniform vec3 ledA, ledB;
uniform mat4 sunEye;
uniform vec4 sunSpan;
uniform float soft;
uniform vec4 gust;
/** Por dónde entra el día: orilla izquierda y derecha de la abertura. */
uniform vec2 drawn;
uniform sampler2D air;
uniform int taps, isMoon, blobs;
uniform vec4 blobAt[${BLOBS}], blobTurn[${BLOBS}];
uniform highp sampler2DShadow sunMap;
uniform highp sampler2D sunNear;

const float PI = 3.14159265;
/** Dónde cuelga la tela y dónde está el marco de la ventana (room_spots.py). */
const float CLOTH_Y = 64.5, SASH_Y = 71.0;
/** Muestras repartidas en espiral (ángulo áureo). */
vec2 spiral(int i, int n, float spin) {
  float r = sqrt((float(i) + 0.5) / float(n));
  float a = float(i) * 2.39996323 + spin;
  return r * vec2(cos(a), sin(a));
}

/** Lo que deja pasar la ventana en ese punto del vidrio: el marco cada 39 cm y dos ramas que se mecen por separado. */
float panes(vec2 q, float w) {
  float x = abs(mod(q.x + 1.5, 39.0) - 19.5);
  float open = smoothstep(1.5 - w, 1.5 + w, x) * smoothstep(1.1 - w, 1.1 + w, abs(q.y - 37.0)) * smoothstep(7.2 - w, 7.2 + w, q.y);
  vec2 g = vec2(q.x - 10.0, 120.0 - q.y) / 120.0;
  float blur = log2(1.0 + w * 2.1);
  // La punta de la rama se mece más que donde nace.
  open *= 1.0 - 0.8 * textureLod(air, g + gust.xy * (0.3 + g.y), blur).r;
  return open * (1.0 - 0.8 * textureLod(air, g + gust.zw * (0.3 + g.y), blur).g);
}
/** Qué tanto le da el día por la espalda a la tela a esa altura: abajo la tapa el muro de la ventana. */
float backlit(float z) {
  return smoothstep(1.0, 13.0, z);
}
/** Cuánto sol llega a ese punto del cuarto: la abertura de la cortina y luego la ventana. Entre más lejos, más borroso. */
float gate(vec3 p) {
  float t = (CLOTH_Y - p.y) / sunWay.y;
  vec2 q = p.xz + sunWay.xz * t;
  float w = 0.35 + 0.0105 * t;
  float rag = 0.7 * sin(q.y * 0.17);
  float open = smoothstep(drawn.x - w, drawn.x + w, q.x + rag) * (1.0 - smoothstep(drawn.y - w, drawn.y + w, q.x - rag));
  if (open <= 0.0) return 0.0;
  t += (SASH_Y - CLOTH_Y) / sunWay.y;
  return open * panes(p.xz + sunWay.xz * t, 0.3 + 0.0105 * t);
}

/** Seis muestras bien abiertas: si coinciden, el punto está todo en luz o todo en sombra y no hace falta más. */
#define SOFTEN(map, uv, z, reach, spin) \
  float lit = 0.0; \
  for (int i = 0; i < 6; i++) lit += texture(map, vec3(uv + spiral(i * 2 + 1, 12, spin) * reach, z)); \
  if (lit < 0.01) return 0.0; \
  if (lit > 5.99) return 1.0; \
  for (int i = 0; i < taps; i++) lit += texture(map, vec3(uv + spiral(i, taps, spin + 1.3) * reach, z)); \
  return lit / float(taps + 6);

float sunShade(vec3 p, vec3 n) {
  vec3 s = (sunEye * vec4(p + n * 0.12 + sunWay * 0.05, 1.0)).xyz * 0.5 + 0.5;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
  // La luna apenas alumbra: con una muestra basta.
  if (isMoon == 1) return texture(sunMap, vec3(s.xy, s.z - 0.001));
  float spin = speck(gl_FragCoord.xy) * 6.2832;
  float near = 0.0, hits = 0.0;
  for (int i = 0; i < 7; i++) {
    float d = texture(sunNear, s.xy + spiral(i, 7, spin) * sunSpan.xy * 2.2).r;
    if (d < s.z - 0.0012) {
      near += d;
      hits += 1.0;
    }
  }
  if (hits < 0.5) return 1.0;
  // Entre más lejos esté lo que tapa, más borrosa la sombra.
  float w = clamp((s.z - near / hits) * sunSpan.z * 0.024, 0.09, 3.0) * soft;
  float z = s.z - 0.0005 - 0.0004 * w;
  SOFTEN(sunMap, s.xy, z, sunSpan.xy * w, spin)
}

/** Lo que se mueve no está en la luz horneada: aquí deja su mancha de contacto. */
float contact(vec3 p, float isWall) {
  float open = 1.0;
  for (int i = 0; i < blobs; i++) {
    vec4 b = blobAt[i], t = blobTurn[i];
    if (abs(t.w - isWall) > 0.5) continue;
    vec2 q = (isWall > 0.5 ? p.xz : p.xy) - b.xy;
    q = vec2(q.x * t.x + q.y * t.y, q.y * t.x - q.x * t.y);
    vec2 d = abs(q) - b.zw;
    float far = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    float w = 0.5 + t.z * 1.1;
    open *= 1.0 - (1.0 - smoothstep(-w, w * 2.2, far)) * 0.78 / (1.0 + t.z * 0.28);
  }
  return open;
}

float lobe(float nh, float a) {
  float d = nh * nh * (a * a - 1.0) + 1.0;
  return a * a / (PI * d * d);
}
float mask(float nl, float nv, float a) {
  float k = a * a;
  return 1.0 / ((nl + sqrt(k + (1.0 - k) * nl * nl)) * (nv + sqrt(k + (1.0 - k) * nv * nv)));
}
vec3 fresnel(vec3 f0, float c) {
  return f0 + (1.0 - f0) * pow(1.0 - c, 5.0);
}
vec3 gleam(vec3 n, vec3 v, vec3 l, vec3 f0, float a) {
  float nl = dot(n, l);
  if (nl <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + l);
  float nv = max(dot(n, v), 0.03);
  // El tope evita pixeles que parpadean en las piezas muy lisas.
  return min(lobe(max(dot(n, h), 0.0), a) * mask(nl, nv, a), 24.0) * nl * PI * fresnel(f0, max(dot(v, h), 0.0));
}
/** La tapa de la laptop: su bisagra, hacia dónde sube y hacia dónde mira (rig.ts, HINGE y LEAN). */
const vec3 HINGE = vec3(0.0, 41.0, 10.0), LID_UP = vec3(0.0, 0.29237, 0.9563), LID_OUT = vec3(0.0, -0.9563, 0.29237);
/** Lo que se refleja en algo que brilla: la pantalla si la tiene enfrente, la cortina, el día por la abertura o, hacia abajo, la mesa.
    Más borroso entre más áspero. «here» = la luz que hay junto. */
vec3 mirror(vec3 p, vec3 r, float a, vec3 here) {
  vec3 seen = here * mix(vec3(0.62, 0.4, 0.24), vec3(0.8), smoothstep(-0.25, 0.35, r.z));
  if (r.y > 0.03) {
    float t = (CLOTH_Y - p.y) / r.y;
    vec2 q = p.xz + r.xz * t;
    float w = 1.2 + a * t * 0.8;
    float open = smoothstep(drawn.x - w, drawn.x + w, q.x) * (1.0 - smoothstep(drawn.y - w, drawn.y + w, q.x));
    open *= 1.0 - (1.0 - smoothstep(1.5 - w, 1.5 + w, abs(q.x - 57.0))) * clamp(3.0 / w, 0.0, 1.0);
    vec2 g = clamp(vec2((q.x + 100.0) / 200.0, (q.y + 10.0) / 102.0), 0.002, 0.998);
    float warm = texture(lightB, vec2(g.x, (1536.0 + g.y * 256.0) / 1792.0)).r;
    vec3 wall = 0.5 * (clothTone * backlit(q.y) + warm * warm * topB[1].r * ledTone + fillTone);
    // Arriba de la cortina ya no hay nada que alumbre.
    float high = 1.0 - smoothstep(78.0 - w, 78.0 + w * 2.0, q.y);
    seen = mix(seen, mix(wall, paneTone, open) * mix(0.35, 1.0, high), smoothstep(-w, w, q.y - 2.0) * smoothstep(0.03, 0.12, r.y));
  }
  float facing = dot(r, LID_OUT);
  if (facing < -0.02) {
    float t = dot(HINGE - p, LID_OUT) / facing;
    vec3 q = p + r * t - HINGE;
    float high = dot(q, LID_UP), w = 0.5 + a * max(t, 0.0) * 0.55;
    vec2 lid = smoothstep(vec2(-w), vec2(w), vec2(18.7 - abs(q.x), min(high, 23.0 - high)));
    vec2 pane = smoothstep(vec2(-w), vec2(w), vec2(17.2 - abs(q.x), min(high - 2.1, 21.4 - high)));
    if (t > 0.0) seen = mix(seen, glassTone * pane.x * pane.y + here * 0.03, lid.x * lid.y);
  }
  return seen;
}
/** El punto de la barra de luz que más se acerca al reflejo. */
vec3 barWay(vec3 p, vec3 r) {
  vec3 a = ledA - p, d = ledB - ledA;
  float rd = dot(r, d);
  float t = clamp((dot(r, a) * rd - dot(a, d)) / max(dot(d, d) - rd * rd, 1e-3), 0.0, 1.0);
  return a + d * t;
}
`;

export const ROOM_FS = `#version 300 es
precision highp float;
precision highp int;
in vec3 at;
in vec3 nor;
centroid in vec2 uv;
in vec3 skin;
in vec2 tag;
out vec4 ink;
uniform int kind, twoSided;
uniform sampler2D albedo, wood, cloth, lightA, lightB, lightC, art, dayView, nightView;
uniform vec3 topA[2], topB[2], topC[2];
uniform vec3 paint;
/** Con qué color se ve la calle y qué tan de noche es. */
uniform vec4 street;
uniform vec4 hang, trim;
uniform float awake, plain, textured, held, sheer;
${TONE}
${LIGHT}

struct Bounce { vec3 a, b, c; };
Bounce read(vec2 where, int i) {
  vec3 a = texture(lightA, where).rgb, b = texture(lightB, where).rgb, c = texture(lightC, where).rgb;
  return Bounce(a * a * topA[i], b * b * topB[i], c * c * topC[i]);
}
/** Las tres partes de cada textura de luz: piezas (1024 renglones), mesa (512) y cortina (256). */
Bounce ofPiece(vec2 q) {
  return read(vec2(q.x, clamp(q.y, 0.0005, 0.9995) * 1024.0 / 1792.0), 0);
}
Bounce ofDesk(vec2 p) {
  vec2 q = clamp(vec2((p.x + 64.0) / 128.0, (p.y + 2.0) / 64.0), 0.001, 0.999);
  return read(vec2(q.x, (1024.0 + q.y * 512.0) / 1792.0), 1);
}
Bounce ofWall(vec2 p) {
  vec2 q = clamp(vec2((p.x + 100.0) / 200.0, (p.y + 10.0) / 102.0), 0.002, 0.998);
  return read(vec2(q.x, (1536.0 + q.y * 256.0) / 1792.0), 1);
}

/** Cuánto del sol y cuánto del cielo atraviesan la tela. */
const vec2 SHEER = vec2(0.3, 0.5);
/** Hilo de la tela, de muy cerca. */
float thread(vec2 q) {
  return 0.5 + 0.25 * (sin(q.x * 1100.0) + sin(q.y * 1100.0));
}

void main() {
  vec3 n = normalize(nor);
  vec3 v = normalize(look - at);
  float grit = (speck(gl_FragCoord.xy) - 0.5) / 255.0;
  if (kind == ${KIND.view}) {
    // A los lados la calle sigue en espejo; arriba, el mismo cielo, y abajo, el mismo suelo.
    const vec2 across = ${fitted('x')}, upward = ${fitted('z')};
    vec2 q = vec2(uv.x * across.x + across.y, 1.0 - uv.y * upward.x - upward.y);
    q.x = 1.0 - abs(1.0 - mod(q.x, 2.0));
    vec3 far = mix(texture(dayView, q).rgb * 3.4, texture(nightView, q).rgb * 0.7, street.a);
    ink = vec4(develop(far * street.rgb) + grit, 1.0);
    return;
  }
  if (kind == ${KIND.screen}) {
    // La pantalla: su imagen, y encima el vidrio con un poco de lo que hay en el cuarto.
    vec3 shot = texture(art, vec2(uv.x, 1.0 - uv.y)).rgb;
    float edge = pow(1.0 - max(dot(n, v), 0.0), 5.0);
    vec3 lit = develop(pow(shot, vec3(2.2)) * awake + fillTone * (0.012 + 0.3 * edge));
    ink = vec4(mix(lit, shot, plain) + grit, 1.0);
    return;
  }
  vec3 base = paint;
  float rough = skin.x, metal = skin.y, shine = skin.z;
  int glow = int(tag.x + 0.5), grain = int(tag.y + 0.5);
  bool isPlane = kind == ${KIND.plane}, isCloth = kind == ${KIND.cloth};
  float shade = 1.0;
  Bounce from;
  if (kind == ${KIND.piece}) {
    base = texture(albedo, uv, -0.6).rgb;
    from = ofPiece(uv);
  } else if (isPlane) {
    if (grain == 6) {
      // Vidrio esmerilado: casi liso, con un grano que apenas se nota.
      base = vec3(0.205, 0.254, 0.227) * (1.0 + 0.05 * textured * (texture(air, at.xy / 11.0).b - 0.5));
    } else {
      vec3 plank = texture(wood, vec2(at.x / 125.0, -at.y / 62.5)).rgb;
      base = plank;
      // La veta oscura brilla menos. Es laminado mate: con más brillo, el sol la deja blanca y pierde su color miel.
      rough = 0.36 + 0.16 * (1.0 - clamp(dot(plank, vec3(1.4, 1.0, 0.4)), 0.0, 1.0));
      shine = 0.24;
    }
    from = ofDesk(at.xy);
    // El canto de enfrente mira hacia quien se sienta: ahí no pega la ventana.
    shade = mix(0.42, 1.0, smoothstep(0.1, 0.9, n.z));
  } else if (isCloth) {
    base = texture(cloth, uv).rgb * (1.0 + 0.10 * textured * (thread(uv) - 0.5));
    rough = 0.95;
    shine = 0.1;
    metal = 0.0;
    from = ofWall(at.xz);
    // En lo hondo del pliegue llega menos luz.
    shade = mix(0.55, 1.08, smoothstep(-1.0, 1.0, skin.x));
  } else if (kind == ${KIND.hung}) {
    // Una copia con su margen blanco: al frente la pieza, atrás el papel.
    bool isBack = dot(n, v) < 0.0;
    vec2 q = (vec2(isBack ? 1.0 - uv.x : uv.x, uv.y) * hang.zw - trim.xy) / trim.zw;
    vec2 edge = fwidth(q) + 1e-5;
    vec2 cover = clamp((0.5 - abs(q - 0.5)) / edge + 0.5, 0.0, 1.0);
    vec3 shot = texture(art, clamp(q, 0.0, 1.0)).rgb;
    vec3 sheet = vec3(0.905, 0.872, 0.79) * (1.0 - 0.06 * textured * texture(air, uv * hang.zw / 9.0).b);
    base = isBack ? sheet * 0.94 : mix(sheet, shot, cover.x * cover.y);
    rough = isBack ? 0.85 : 0.42;
    shine = 0.45;
    metal = 0.0;
    from = ofWall(at.xz);
  } else {
    from = ofWall(at.xz);
    rough = 0.9;
    shine = 0.1;
    metal = 0.0;
  }
  if (twoSided == 1 && dot(n, v) < 0.0) n = -n;
  float nv = max(dot(n, v), 0.03);

  float open = isPlane ? contact(at, 0.0) : isCloth ? contact(at, 1.0) : grain == 3 ? contact(at, 0.0) : 1.0;
  vec3 day = (from.a * skyTone + from.c.r * clothTone) * open;
  vec3 night = from.b.r * ledTone * open + from.b.g * glassTone * mix(1.0, open, 0.5) + from.b.b * keysTone + from.c.b * stripTone * open;
  // El título queda lejos de la barra: de noche se le ayuda con luz pareja, para que se lea y las sombras de sus letras no lo manchen.
  if (kind == ${KIND.piece} && sheer > 0.0) night = 1.1 * night + 0.17 * ledTone;
  vec3 lit = (day + from.c.g * fillTone * open + night) * shade;
  vec3 f0 = mix(vec3(0.08 * shine), base, metal);
  float a = max(rough * rough, 0.02);
  vec3 r = reflect(-v, n);
  vec3 spark = vec3(0.0);

  if (isCloth) {
    // A contraluz: el día le pega por la espalda y se ven la sombra del marco y la de las ramas. De canto hay más tela.
    float t = (SASH_Y - at.y) / sunWay.y;
    float thin = pow(abs(n.y), 0.55) * mix(0.8, 1.0, shade) * backlit(at.z) * mix(0.7, 1.0, smoothstep(0.38, 0.8, skin.y));
    lit += thin * (sunTone * SHEER.x * panes(at.xz + sunWay.xz * t, 0.9) + clothTone * SHEER.y);
  } else if (sunTone.r + sunTone.b > 0.0) {
    if (sheer > 0.0) {
      // El papel cuelga frente a la cortina: el día lo atraviesa, con todo y la sombra de las ramas.
      float t = (SASH_Y - at.y) / sunWay.y;
      lit += sheer * backlit(at.z) * (clothTone + 0.2 * sunTone * panes(at.xz + sunWay.xz * t, 2.4));
    }
    float nl = dot(n, sunWay);
    // La hoja deja pasar algo de luz por detrás.
    float through = twoSided == 1 ? 0.45 * max(-nl, 0.0) : 0.0;
    if (nl > 0.0 || through > 0.0) {
      float pass = gate(at);
      if (pass > 0.002) pass *= through > 0.0 ? 1.0 : sunShade(at, n);
      lit += sunTone * pass * (max(nl, 0.0) + through);
      spark += sunTone * pass * gleam(n, v, sunWay, f0, a);
    }
  }
  if (rough < 0.75) {
    // Lo que brilla refleja menos entre más áspero es (la aproximación de Karis).
    vec4 k = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float low = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y;
    vec3 rim = f0 * (k.z - 1.04 * low) + (k.w + 1.04 * low);
    float seen = min(1.0, dot(from.a + from.c.rgg, vec3(0.9, 1.2, 0.7)) + from.b.r * 8.0 + from.b.g * 3.0);
    spark += mirror(at, r, rough, day * 0.8 + from.c.g * fillTone + night) * rim * seen * mix(0.4, 1.0, open);
    if (ledTone.r > 0.0) {
      vec3 w = barWay(at, r);
      float far = length(w);
      w /= far;
      float nl = max(dot(n, w), 0.0);
      // Con la fuerza que ya se horneó en ese punto: así el reflejo pesa lo mismo que la luz.
      spark += ledTone * from.b.r * open * 0.7 * gleam(n, v, w, f0, clamp(a + 3.0 / far, 0.0, 1.0)) / max(nl, 0.2);
    }
  }

  vec3 c = base * (1.0 - metal) * lit + spark;
  if (glow == 1) c += ledTone * 14.0;
  if (glow == 3) c = c * mix(1.0, 0.3, min(1.0, keysTone.r * 2.5)) + keysTone * 2.0;
  if (glow == 4) c += stripTone * 5.0;
  if (glow == 5) c += beamTone * (0.25 + 3.0 * pow(nv, 3.0));
  if (glow == 6) c += vec3(0.1, 1.0, 0.18) * 0.9;
  // La carta en la mano ya no es del cuarto: se ve con la luz pareja de la hoja que se va a abrir.
  ink = vec4(mix(develop(c), pow(base, vec3(0.4545)), held * held) + grit, 1.0);
}`;

/** Resplandores: la barra, la lente y las teclas prendidas. Se suman a lo ya pintado. */
export const HALO_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 uv;
uniform mat4 eye;
uniform vec3 spot, side, rise;
out vec2 q;
void main() {
  q = uv * 2.0 - 1.0;
  gl_Position = eye * vec4(spot + side * q.x + rise * q.y, 1.0);
}`;

export const HALO_FS = `#version 300 es
precision highp float;
in vec2 q;
out vec4 ink;
uniform vec3 tint;
uniform float thin;
${TONE}
void main() {
  float r = length(q);
  float g = pow(max(0.0, 1.0 - r), 2.2) * (1.0 - thin) + exp(-9.0 * r * r) * thin;
  ink = vec4(tint * g + (speck(gl_FragCoord.xy) - 0.5) / 255.0 * g, 0.0);
}`;
