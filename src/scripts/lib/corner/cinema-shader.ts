// El sombreador de la función: la obra proyectada en el yeso, el haz con su polvo, la sombra de la mano que se mete en la luz y, enfrente,
// la mesa con quien la está viendo. Todo en pixeles de CSS, con el origen arriba a la izquierda, para acomodarse a lo que mida el HTML.
import { FULL_VS } from './shaders';

export const CINEMA_VS = FULL_VS;

export const CINEMA_FS = /* glsl */ `#version 300 es
precision highp float;

/** Ancho y alto de la ventana, y cuánto mide un pixel del lienzo. */
uniform vec3 view;
/** Las dos obras que pueden estar puestas a la vez: x, y, ancho y alto. */
uniform vec4 boxes[2];
/** Cuánto va corrida la obra dentro de su cuadro, desenfoque (px), fuerza de la luz y barrido. */
uniform vec4 reels[2];
/** Qué nivel de la imagen toca a ese tamaño, y el más chico que tiene. */
uniform vec4 lods;
uniform sampler2D filmA;
uniform sampler2D filmB;
uniform sampler2D wall;
uniform sampler2D front;
uniform vec4 table;
uniform vec2 lensAt;
uniform vec3 ambient;
/** El color de la obra, promediado: con él se ilumina lo que está enfrente. */
uniform vec3 tint;
uniform float time;
uniform float flash;
/** Dónde está la mano, su tamaño y qué tan oscura cae. */
uniform vec4 hand;
/** Hacia dónde apunta (coseno y seno) y qué tanto abre el hocico. */
uniform vec3 wrist;
out vec4 ink;

const float TURN = 2.39996;
const int SLICES = 9;

float grain(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec2 scatter(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

/** Distancia a un dedo: de un punto a otro, más delgado hacia la punta. */
float finger(vec2 p, vec2 a, vec2 b, float wide, float thin) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * t) - mix(wide, thin, t);
}

float join(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

/** El perrito de sombra: palma, dos dedos de hocico, dos de quijada, el pulgar de oreja y el brazo. */
float dog(vec2 p, float bite) {
  float jaw = -0.16 - bite * 0.62;
  vec2 low = vec2(cos(jaw), sin(jaw));
  float d = finger(p, vec2(-0.34, -0.06), vec2(0.3, 0.06), 0.45, 0.36);
  d = join(d, finger(p, vec2(-0.4, -0.3), vec2(-0.95, -2.2), 0.37, 0.5), 0.3);
  d = join(d, finger(p, vec2(-0.95, -2.2), vec2(-3.6, -10.0), 0.5, 1.15), 0.4);
  // Índice y medio, encimados: el hocico, con la nariz un poco caída.
  d = join(d, finger(p, vec2(0.3, 0.2), vec2(0.86, 0.2), 0.2, 0.17), 0.12);
  d = join(d, finger(p, vec2(0.86, 0.2), vec2(1.3, 0.1), 0.17, 0.125), 0.05);
  // Anular y meñique: la quijada.
  vec2 hinge = vec2(0.26, -0.2);
  d = join(d, finger(p, hinge, hinge + low * 0.86, 0.17, 0.115), 0.1);
  // El pulgar, doblado hacia atrás en la punta.
  d = join(d, finger(p, vec2(-0.2, 0.3), vec2(-0.1, 0.78), 0.17, 0.14), 0.16);
  d = join(d, finger(p, vec2(-0.1, 0.78), vec2(-0.2, 1.08), 0.14, 0.1), 0.05);
  // El ojo: el hueco que deja el índice doblado.
  return max(d, 0.075 - length((p - vec2(0.3, 0.27)) * vec2(0.8, 1.15)));
}

/** Cuánta luz tapa la mano en ese punto de la pared. */
float shade(vec2 p) {
  if (hand.w <= 0.0) return 1.0;
  vec2 q = (p - hand.xy) / hand.z;
  q = vec2(q.x * wrist.x - q.y * wrist.y, -(q.x * wrist.y + q.y * wrist.x));
  if (abs(q.x) > 5.0 || q.y > 1.6 || q.y < -11.0) return 1.0;
  // El brazo queda más lejos de la pared que la mano: su orilla es más suave.
  float soft = 0.05 + 0.22 * smoothstep(0.2, 6.0, -q.y);
  return 1.0 - hand.w * (1.0 - smoothstep(-soft, soft, dog(q, wrist.z)));
}

/** Cuánto entra ese punto en un cuadro de 0 a 1, con la orilla así de suave. */
float gate(vec2 uv, vec2 soft) {
  vec2 a = smoothstep(-soft, soft, uv) * smoothstep(-soft, soft, 1.0 - uv);
  return a.x * a.y;
}

/** La obra tal como sale de la lente: enfocada, o abierta en muchas copias si está fuera de foco o pasando. */
vec3 through(sampler2D film, vec2 uv, vec4 box, vec4 reel, float lod, float spin) {
  vec2 at = vec2(uv.x, uv.y + reel.x);
  vec2 wide = vec2(reel.y) / box.zw;
  if (reel.y < 0.4 && reel.w < 0.002) {
    // Los lentes viejos separan un pelo los colores hacia las orillas.
    vec2 off = (uv - 0.5) * abs(uv - 0.5) * 0.0024;
    vec3 c = vec3(textureLod(film, at + off, lod).r, textureLod(film, at, lod).g, textureLod(film, at - off, lod).b);
    return c * gate(at, vec2(0.7) / box.zw);
  }
  float level = max(lod, lod + log2(max(reel.y * 0.5, 1.0)));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float r = sqrt((float(i) + 0.5) / 12.0);
    float a = float(i) * TURN + spin * 6.2832;
    vec2 q = at + vec2(cos(a), sin(a)) * r * wide;
    q.y += reel.w * ((float(i) + spin) / 12.0 - 0.5);
    sum += textureLod(film, q, level).rgb * gate(q, vec2(1.0) / box.zw + wide * 0.35);
  }
  return sum / 12.0;
}

/** Lo que cae en la pared de una de las dos obras, con el resplandor que se le escapa a la lente. */
vec3 thrown(sampler2D film, vec2 p, vec4 box, vec4 reel, vec2 lod, float spin) {
  if (reel.z <= 0.0) return vec3(0.0);
  vec2 uv = (p - box.xy) / box.zw;
  // El proyector ve la pared de lado: el cuadro abre un pelo hacia arriba.
  uv.x = (uv.x - 0.5) * (1.0 + 0.012 * (uv.y - 0.5)) + 0.5;
  vec2 far = (p - clamp(p, box.xy, box.xy + box.zw)) / max(box.z, box.w);
  float near = exp(-length(far) * 5.0);
  vec3 spill = textureLod(film, clamp(vec2(uv.x, uv.y), 0.12, 0.88), lod.y - 2.0).rgb * near * 0.075;
  float inside = gate(uv, vec2(0.9 + reel.y * 0.5) / box.zw);
  if (inside <= 0.0) return spill * reel.z;
  vec2 q = uv - 0.5;
  // Punto caliente al centro, y el negro del proyector, que nunca es negro.
  vec3 c = through(film, uv, box, reel, lod.x, spin) * (1.04 - 0.26 * dot(q, q)) + 0.0025;
  return (c * inside + spill * (1.0 - inside)) * reel.z;
}

/** La luz que cruza el cuarto a esa parte del camino (0 = lente, 1 = pared). */
vec3 slice(sampler2D film, vec2 p, float s, vec4 box, vec4 reel, float lod) {
  if (reel.z <= 0.0) return vec3(0.0);
  vec2 uv = (p - mix(lensAt, box.xy, s)) / (box.zw * s);
  float inside = gate(uv, vec2(0.012));
  if (inside <= 0.0) return vec3(0.0);
  float dark = s > 0.74 ? shade(box.xy + uv * box.zw) : 1.0;
  return textureLod(film, vec2(uv.x, uv.y + reel.x), lod).rgb * inside * reel.z * dark;
}

vec3 beam(vec2 p, float s) {
  return slice(filmA, p, s, boxes[0], reels[0], lods.y - 5.5) + slice(filmB, p, s, boxes[1], reels[1], lods.w - 5.5);
}

/** El haz: rebanadas de luz con humo que va pasando. */
vec3 haze(vec2 p, float spin) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < SLICES; i++) {
    // Más rebanadas cerca de la lente: ahí la luz va junta y es donde más se ve.
    float u = (float(i) + spin) / float(SLICES);
    float s = 0.02 + 0.98 * u * u;
    vec2 drift = vec2(time * 5.0 + s * 900.0, time * -3.0 + s * 300.0);
    float smoke = textureLod(wall, (p + drift) / mix(300.0, 1100.0, s), 3.5).b;
    sum += beam(p, s) * (0.3 + 1.2 * smoothstep(0.3, 0.72, smoke)) * u * 2.0 / (s * s + 0.016);
  }
  return sum / float(SLICES);
}

/** Polvo: tres capas de motas que flotan y solo se ven donde las toca la luz. */
vec3 dust(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float s = 0.3 + 0.28 * float(k);
    float cell = 58.0 - 13.0 * float(k);
    vec2 q = (p + vec2(time * (3.0 + float(k)), sin(time * 0.3 + float(k)) * 9.0 - time * 2.0)) / cell + float(k) * 7.3;
    vec2 id = floor(q);
    vec2 h = scatter(id);
    vec2 at = 0.2 + 0.6 * h + 0.12 * vec2(sin(time * 0.7 + h.x * 40.0), cos(time * 0.6 + h.y * 40.0));
    float size = (0.9 + 3.2 * h.y * h.y * h.y) * (1.5 - s) / cell;
    float d = length(fract(q) - at);
    float glow = (1.0 - smoothstep(size * 0.1, size, d)) * step(0.35, h.x);
    if (glow > 0.0) sum += beam(p, s) * glow * (0.55 + 0.45 * sin(time * 1.3 + h.x * 60.0));
  }
  return sum;
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, view.y / view.z - gl_FragCoord.y) * view.z;
  float spin = grain(gl_FragCoord.xy);
  // El yeso, a dos tamaños para que no se note que se repite.
  vec3 a = texture(wall, p / 560.0).rgb;
  vec3 b = texture(wall, p.yx / 1330.0 + 0.37).rgb;
  vec2 slope = (a.rg - 0.5) + (b.rg - 0.5) * 0.7;
  float stain = 1.0 + (a.b - 0.5) * 0.16 + (b.b - 0.5) * 0.3;
  vec2 way = (lensAt - p) / 1500.0;
  float relief = clamp(1.0 + dot(slope, way + vec2(-0.12, 0.1)) * 1.1, 0.5, 1.5);

  vec3 light = thrown(filmA, p, boxes[0], reels[0], lods.xy, spin) + thrown(filmB, p, boxes[1], reels[1], lods.zw, spin);
  light *= shade(p) * mix(relief, 1.0, 0.2) * (1.0 + (stain - 1.0) * 0.7);
  // Lo que rebota de la obra en el resto del cuarto.
  vec2 middle = boxes[0].xy + boxes[0].zw * 0.5;
  float reach = length((p - middle) / vec2(view.x, view.y));
  light += tint * 0.034 * exp(-reach * reach * 3.0) * relief * stain;
  vec3 c = light + ambient * stain * mix(1.0, relief, 0.5) * (1.12 - 0.55 * length(p / view.xy - vec2(0.62, 0.4)));

  c += haze(p, spin) * 0.02 + dust(p) * 1.5;
  float away = length((p - lensAt) * vec2(1.0, 1.25));
  c += tint * (0.9 * exp(-away / 26.0) + 0.16 * exp(-away / 120.0));

  vec2 uv = (p - table.xy) / table.zw;
  if (uv.y > 0.0) {
    vec4 near = texture(front, vec2(clamp(uv.x, 0.002, 0.998), min(uv.y, 0.998)));
    // Lo de enfrente toma el color de la parte de la obra que le queda más cerca.
    vec2 spot = vec2(clamp((p.x - boxes[0].x) / boxes[0].z, 0.1, 0.9), 0.8);
    vec3 local = mix(tint, textureLod(filmA, spot, lods.y - 2.0).rgb * reels[0].z, 0.45);
    c = mix(c, near.rgb * (local * 2.8 + ambient * 6.0), near.a);
  }
  vec2 rim = p / view.xy - 0.5;
  c *= 1.0 - 0.5 * dot(rim, rim);
  // El destello con el que se corta de una toma a la otra: blanco al centro y cálido en las orillas.
  c += flash * flash * vec3(1.5, 1.38, 1.16) * (1.25 - 0.8 * dot(rim, rim));
  // Ruido de menos de un escalón: sin él, lo oscuro se ve en franjas.
  vec2 h = scatter(gl_FragCoord.xy + fract(time) * 61.0);
  ink = vec4(encode(c) + (h.x + h.y - 1.0) / 255.0, 1.0);
}`;
