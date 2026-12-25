// Los sombreadores del cielo de Créditos. Todo se mide en px de CSS con el origen arriba a la izquierda, y todo sale con el color ya
// multiplicado por su opacidad: así se enciman las nubes y el globo con la misma mezcla. Ojo: aquí adentro no van comillas invertidas.
const HEAD = `#version 300 es
precision highp float;
`;

/** Un cuadro cualquiera: `box` es su lugar, `spin` su giro (coseno, seno) y `src` qué parte de la textura usa. Al pintar, `at` es el
 * punto de la textura, `q` el del cuadro y `on` el de la pantalla. */
export const SPRITE_VS = `${HEAD}
in vec2 uv;
uniform vec4 box;
uniform vec2 view;
uniform vec2 spin;
uniform vec4 src;
out vec2 at;
out vec2 q;
out vec2 on;
void main() {
  vec2 c = (uv - 0.5) * box.zw;
  c = vec2(c.x * spin.x - c.y * spin.y, c.x * spin.y + c.y * spin.x);
  vec2 p = (box.xy + 0.5 * box.zw + c) / view * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  at = mix(src.xy, src.zw, uv);
  q = uv;
  on = p * 0.5 + 0.5;
}`;

/** El aire según la hora (light.ts) y el resplandor del sol. `sun` lleva su lugar (0 a 1), su radio en px y cuánto alumbra. */
const AIR = `
uniform vec3 air[4];
uniform vec4 sun;
uniform vec3 heat;
uniform vec2 view;
vec3 airAt(float y) {
  y = clamp(y, 0.0, 1.0);
  vec3 c = mix(air[0], air[1], smoothstep(0.0, 0.42, y));
  c = mix(c, air[2], smoothstep(0.28, 0.75, y));
  return mix(c, air[3], smoothstep(0.71, 0.98, y));
}
vec3 skyAt(vec2 q) {
  vec3 c = airAt(q.y);
  vec2 d = q - sun.xy;
  float glare = 1.0 - smoothstep(0.0, 1.0, length(d * vec2(1.0, view.y / view.x * 1.25)));
  // Lo tibio del horizonte se queda del lado del sol; del otro ya va entrando la noche.
  c *= mix(vec3(1.0), vec3(0.80, 0.84, 0.99), smoothstep(0.15, 1.05, abs(d.x)) * smoothstep(0.35, 0.95, q.y) * min(1.0, sun.w * 1.5));
  return 1.0 - (1.0 - c) * (1.0 - heat * sun.w * glare * glare * glare);
}
`;

/** Donde hay letras (veil.ts) se abre un claro: `thin` dice cuánta nube queda. El claro se busca un poco movido para que su
 * orilla no sea pareja. `hush` es qué tanto se está leyendo ya: 0 en el viaje, 1 arriba. */
const OPEN = `
uniform sampler2D veil;
uniform float hush;
float openAt(vec2 q) {
  vec2 stir = vec2(sin(q.y * 27.0 + q.x * 9.0) + 0.5 * sin(q.y * 61.0), sin(q.x * 21.0 - q.y * 7.0) + 0.5 * sin(q.x * 47.0));
  return texture(veil, q + stir * vec2(0.007, 0.010)).r * hush;
}
float thin(vec2 q) { return 1.0 - 0.88 * openAt(q); }
`;

/** Nubes pintadas: rojo = luz (ya por la opacidad) y azul = opacidad. El color lo ponen los dos tonos de la hora. */
export const CLOUD_FS = `${HEAD}
uniform sampler2D map;
uniform vec4 look;
uniform vec4 life;
uniform vec3 shade;
uniform vec3 lit;
uniform vec3 mist;
uniform vec4 sun;
uniform vec3 heat;
uniform vec2 view;
in vec2 at;
in vec2 q;
in vec2 on;
out vec4 color;
void main() {
  float t = life.x, s = life.y;
  // La orilla nunca está quieta: dos ondas lentas la estiran.
  vec2 sway = vec2(
    sin(q.y * 9.0 + t * 0.17 + s) + 0.6 * sin(q.x * 15.0 - t * 0.23 + s * 2.1),
    cos(q.x * 11.0 - t * 0.14 + s * 1.7) + 0.6 * sin(q.y * 12.0 + t * 0.21));
  vec3 m = texture(map, at + sway * look.w, look.z).rgb;
  float a = clamp((m.b - life.z) / (1.0 - life.z), 0.0, 1.0);
  if (life.w > 0.0) a *= 1.0 - smoothstep(1.0 - life.w, 1.0, q.y + 0.05 * sin(q.x * 23.0 + s));
  vec3 c = mix(mix(shade, lit, clamp(m.r / max(m.b, 0.02), 0.0, 1.0)), mist, look.y);
  // Cerca del sol se encienden, y más en la orilla delgada, por donde pasa la luz.
  vec2 d = (on - sun.xy) * vec2(view.x / view.y, 1.0);
  c = 1.0 - (1.0 - c) * (1.0 - heat * sun.w * exp(-dot(d, d) * 2.4) * (0.35 + 0.85 * (1.0 - a)));
  a *= look.x;
  color = vec4(c * a, a);
}`;

/** Dentro de la nube: dos paredes de motas que bajan; la de cerca es más grande, más vaga y más rápida. `fog` lleva cuánta hay, cuánto
 * se ha subido, qué tan adentro se está y hacia dónde es más espesa; `tile`, lo que mide un azulejo de motas. */
export const FOG_FS = `${HEAD}
uniform sampler2D map;
uniform vec4 fog;
uniform vec4 clear;
uniform vec2 view;
uniform float tile;
uniform vec3 shade;
uniform vec3 lit;
in vec2 q;
out vec4 color;
void main() {
  vec2 p = q * view / tile;
  vec3 a = texture(map, vec2(p.x + 0.13, p.y - fog.y * 0.42), 0.5).rgb;
  vec3 b = texture(map, vec2(p.x, p.y - fog.y * 0.86) * 0.52 + vec2(0.61, 0.20), 1.4).rgb;
  vec3 far = mix(shade, lit, mix(0.22, a.r / max(a.b, 0.06), a.b));
  vec3 near = mix(shade, lit, b.r / max(b.b, 0.06));
  // En lo más espeso ya no se distingue nada: todo es del mismo color.
  vec3 c = mix(mix(far, near, b.b * 0.9), mix(shade, lit, 0.46), fog.z);
  float body = 1.0 - (1.0 - a.b) * (1.0 - b.b);
  // Entra por jirones: primero lo más espeso de la nube y al final todo.
  float amt = clamp(fog.x + (q.y - 0.5) * fog.w, 0.0, 1.0);
  float k = smoothstep(1.0 - amt * 1.5, 1.45 - amt * 1.5, body) * smoothstep(0.0, 0.12, amt);
  // Alrededor del globo se abre un poco: nunca se pierde de vista.
  vec2 d = (q * view - clear.xy) / max(clear.z, 1.0);
  k *= 1.0 - clear.w * exp(-dot(d, d) * 1.6);
  color = vec4(c * k, k);
}`;

/** Fondo: aire, sol, luna, estrellas y las nubes de atrás; y el hueco por donde se ve la hoja de la página al despegar. `hour` lleva
 * cuántas estrellas han salido, cuánto se ve la luna y si ya se está arriba. */
export const SKY_FS = `${HEAD}
${AIR}
${OPEN}
uniform sampler2D back;
uniform sampler2D front;
uniform sampler2D moon;
uniform vec3 hour;
uniform vec3 disc;
uniform mat3 sheet;
uniform vec4 page;
uniform float time;
uniform float dpr;
in vec2 q;
out vec4 color;
vec3 hash3(vec2 p) {
  vec3 a = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  a += dot(a, a.yxz + 33.33);
  return fract((a.xxy + a.yzz) * a.zyx);
}
float noise(float x, float seed) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash3(vec2(i, seed)).x, hash3(vec2(i + 1.0, seed)).x, f);
}
float stars(vec2 p, float cell, float keep, float size) {
  vec2 g = floor(p / cell);
  vec3 h = hash3(g + cell);
  if (h.z > keep) return 0.0;
  float d = length((fract(p / cell) - (0.15 + 0.7 * h.xy)) * cell);
  float r = size * (0.55 + 0.9 * h.x);
  float glow = smoothstep(r + 0.7 / dpr, r - 0.5 / dpr, d) + 0.16 * exp(-d * d / (r * r * 7.0));
  // Salen de una en una, primero las que más brillan.
  float born = smoothstep((1.0 - h.y) * 0.72, (1.0 - h.y) * 0.72 + 0.28, hour.x);
  return glow * born * (0.72 + 0.28 * sin(time * (0.5 + h.y) + h.x * 40.0)) * (0.45 + 0.55 * h.y);
}
void main() {
  vec2 p = q * view;
  vec3 c = skyAt(q);
  float up = hour.z;
  vec4 b = texture(back, vec2(q.x, 1.0 - q.y)) * thin(q);
  if (sun.z > 0.0) {
    // El sol: el disco, casi blanco, y un halo corto. Detrás de una nube se pierde el disco y queda su resplandor.
    float r = length((q - sun.xy) * view) / sun.z;
    vec3 core = mix(vec3(1.0, 0.96, 0.84), heat, 0.18);
    c = 1.0 - (1.0 - c) * (1.0 - heat * up * min(1.0, sun.w * 1.7) * (0.62 * exp(-max(0.0, r - 1.0) * 0.55) + 0.30 * exp(-max(0.0, r - 1.0) * 0.16)));
    float clear = (1.0 - b.a) * (1.0 - texture(front, vec2(q.x, 1.0 - q.y)).a);
    c = mix(c, core, (1.0 - smoothstep(0.93, 1.05, r)) * up * smoothstep(0.12, 0.8, clear));
  }
  if (hour.x > 0.0) {
    float s = stars(p, 34.0, 0.34, 0.62) + stars(p + 91.0, 83.0, 0.42, 1.05);
    c += vec3(.86, .91, 1.0) * s * up * (1.0 - smoothstep(0.50, 0.86, q.y)) * (1.0 - 0.7 * openAt(q));
  }
  if (hour.y > 0.0) {
    float night = hour.y * up;
    vec2 m = (p - disc.xy) / disc.z;
    float r = length(m);
    c += vec3(.42, .55, .92) * night * night * (0.34 * exp(-r * r * 0.055) + 0.30 * exp(-r * 0.95));
    if (r < 1.0) {
      // El nivel se dice a mano: dentro de un if la tarjeta lo adivina mal justo en la orilla y deja puntos sueltos.
      float px = disc.z * dpr;
      vec4 face = textureLod(moon, m * 0.5 + 0.5, max(0.0, log2(float(textureSize(moon, 0).x) / (2.0 * px)) - 0.3));
      c = mix(c, face.rgb / max(face.a, 0.01), face.a * (1.0 - smoothstep(1.0 - 1.5 / px, 1.0, r)) * night);
    }
  }
  c = c * (1.0 - b.a) + b.rgb;
  float a = 1.0;
  // La hoja: lo que cae dentro de su contorno rasgado queda transparente y deja ver la página de verdad. page.z dice cuánto se nota la
  // rasgadura: casi en cero la orilla queda fuera de la pantalla.
  if (page.z > 0.0) {
    vec3 s = sheet * vec3(p, 1.0);
    vec2 r = s.xy / s.z;
    vec2 far = max(-r, r - page.xy);
    float d = max(far.x, far.y);
    bool side = far.x > far.y;
    float along = side ? r.y + 3000.0 : r.x;
    float seed = side ? (r.x < 0.0 ? 1.0 : 2.0) : (r.y < 0.0 ? 3.0 : 4.0);
    float edge = d + ((noise(along / 46.0, seed) - 0.5) * 13.0 + (noise(along / 11.0, seed + 7.0) - 0.5) * 5.0
      + (noise(along / 3.1, seed + 13.0) - 0.5) * 2.0) * page.z - (1.0 - page.z) * 14.0;
    float core = page.w * (0.55 + 0.9 * noise(along / 27.0, seed + 21.0));
    float w = max(fwidth(edge), 0.6);
    float there = step(0.0, s.z);
    float whole = (1.0 - smoothstep(-w, w, edge - core)) * there;
    float open = (1.0 - smoothstep(-w, w, edge)) * there;
    vec3 fiber = vec3(.957, .937, .890) * (0.93 + 0.09 * noise(along / 2.3, seed + 31.0)) * mix(1.0, 0.62, hour.y);
    c = mix(c, fiber, whole);
    a = 1.0 - open;
  }
  // Grano de papel: además de textura, evita que el degradado se vea en franjas.
  c += (hash3(gl_FragCoord.xy).x - 0.5) * 0.013;
  color = vec4(c * a, a);
}`;

/** El globo es la pintura tal cual: solo se le agrega volumen (lo de enfrente se mueve un poco más) y la luz del cielo. */
export const BALLOON_FS = `${HEAD}
uniform sampler2D map;
uniform sampler2D dome;
uniform vec2 yaw;
uniform vec4 tone;
uniform vec3 rim;
uniform vec3 aim;
in vec2 at;
in vec2 q;
out vec4 color;
void main() {
  float h = texture(dome, q).r;
  vec4 c = texture(map, at + yaw * h);
  vec2 e = vec2(0.012, 0.0);
  vec2 slope = vec2(texture(dome, q + e.xy).r - texture(dome, q - e.xy).r, texture(dome, q + e.yx).r - texture(dome, q - e.yx).r);
  vec3 n = normalize(vec3(-slope * 6.0, 0.55));
  float lit = dot(n, normalize(aim));
  c.rgb *= tone.rgb * (1.0 + tone.a * (lit - 0.42));
  float edge = 1.0 - smoothstep(0.0, 0.34, h);
  c.rgb += rim * edge * smoothstep(0.1, 0.9, lit) * c.a;
  color = c;
}`;

/** Las nubes de enfrente. Además del claro de los créditos, se adelgazan sobre la cara del globo (`face`: centro y radios): le pasan
 * por encima, pero nunca se pierde. Fuera de su silueta no se nota nada. */
export const NEAR_FS = `${HEAD}
${OPEN}
uniform sampler2D front;
uniform vec4 face;
in vec2 q;
out vec4 color;
void main() {
  float bare = 1.0 - smoothstep(0.35, 1.0, length((q - face.xy) / face.zw));
  color = texture(front, vec2(q.x, 1.0 - q.y)) * thin(q) * (1.0 - 0.68 * bare * hush);
}`;

/** Lo que tarda en escribirse todo, en segundos: con eso se guarda en la hoja a qué hora le toca a cada trazo (ink.ts). */
export const WRITING = 4.8;

/** La tinta de abajo: blanca contra el cielo y azul donde una nube cerrada pasa por detrás, como si la letra fuera un hueco en ella. En la
 * hoja, alfa = letra, verde = a qué hora se escribe y azul = si es letra chica. Para que se lea siempre, alrededor de la letra blanca la
 * nube se abre lo que haga falta. `pen` = segundos que lleva escribiendo y cuánto se ve. */
export const INK_FS = `${HEAD}
${AIR}
${OPEN}
uniform sampler2D map;
uniform sampler2D back;
uniform sampler2D front;
uniform vec2 pen;
uniform vec3 pale;
uniform vec3 blue;
uniform float dpr;
in vec2 at;
in vec2 on;
out vec4 color;
const vec3 EYE = vec3(0.2126, 0.7152, 0.0722);
vec3 toLight(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
vec3 toPaint(vec3 c) { return max(1.055 * pow(max(c, 0.0), vec3(0.41667)) - 0.055, 0.0); }
vec3 behind(vec2 p) {
  float k = thin(p);
  vec4 b = texture(back, vec2(p.x, 1.0 - p.y)) * k, f = texture(front, vec2(p.x, 1.0 - p.y)) * k;
  return (skyAt(p) * (1.0 - b.a) + b.rgb) * (1.0 - f.a) + f.rgb;
}
float lightOf(vec2 p) { return dot(toLight(behind(p)), EYE); }
float written(vec4 m) { return smoothstep(0.0, 0.2, pen.x - m.g / max(m.a, 0.004) * ${WRITING}); }
void main() {
  vec4 m = textureLod(map, at, 0.0);
  float blur = log2(dpr);
  vec4 aura = textureLod(map, at, 2.0 + blur) * 0.45 + textureLod(map, at, 3.4 + blur) * 0.55;
  if (aura.a < 0.004) discard;
  vec3 scene = toLight(behind(on));
  float here = dot(scene, EYE);
  vec2 near = 11.0 / view;
  float y = (here + lightOf(on + vec2(near.x, 0.0)) + lightOf(on - vec2(near.x, 0.0)) + lightOf(on + vec2(0.0, near.y)) + lightOf(on - vec2(0.0, near.y))) / 5.0;
  float fine = clamp(aura.b / aura.a, 0.0, 1.0);
  float turn = mix(0.33, 0.21, fine);
  float soft = max(fwidth(y) * 0.7, 0.0002);
  float flip = smoothstep(turn - soft, turn + soft, y);
  // Letra blanca: se asoma el cielo que hay detrás de la nube. Letra azul: la nube se aclara, si acaso.
  float most = mix(0.24, 0.12, fine);
  vec3 air = toLight(skyAt(on));
  float airY = dot(air, EYE);
  vec3 open = mix(scene, air, clamp((here - most) / max(here - airY, 0.02), 0.0, 1.0));
  open *= min(1.0, most / max(dot(open, EYE), 0.001));
  float least = mix(0.32, 0.36, fine);
  vec3 full = scene * max(1.0, least / max(here, 0.01));
  vec3 ground = mix(open, full, flip);
  float bright = max(here, least);
  float deep = clamp(((bright + 0.05) / mix(4.0, 5.8, fine) - 0.05) / dot(toLight(blue), EYE), 0.0, 1.0);
  vec3 ink = mix(pale, toPaint(toLight(blue) * deep), flip);
  float letter = m.a * written(m) * pen.y;
  float halo = smoothstep(0.008, 0.12, aura.a) * written(aura) * pen.y * (1.0 - letter);
  color = vec4(ink * letter + toPaint(ground) * halo, letter + halo);
}`;

/** Copia una textura tal cual. */
export const COPY_FS = `${HEAD}
uniform sampler2D map;
in vec2 at;
out vec4 color;
void main() { color = texture(map, at); }`;
