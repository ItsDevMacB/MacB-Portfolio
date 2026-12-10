// Mar de nubes de Créditos en WebGL2: una capa de nubes volumétrica (raymarching) vista desde arriba, con luz
// del sol (de día) o de la luna (de noche) y neblina hacia el horizonte del color de --sky-hor.
// - La banda se pinta una vez (sin bucle): varias pasadas con un desfase distinto, promediadas en el mismo
//   lienzo, quitan el grano del muestreo. Cada pasada va en su propio cuadro para no trabar la GPU.
// - La subida (scripts/credits.ts) pinta un cuadro por frame moviendo la cámara.
// Sin WebGL2 (o si el shader no compila) createClouds devuelve null y Créditos usa la imagen de respaldo.

export interface View {
  /** Altura de la cámara (la capa de nubes va de 0 a 3,2). */
  alt: number;
  /** Inclinación de la mirada en radianes (negativo = hacia abajo). */
  pitch: number;
  /** Segundos: desplaza el viento. */
  time: number;
  night: boolean;
  /** 0..1: baja pasos y octavas cuando el equipo no alcanza. */
  quality: number;
  /** Dónde cae el horizonte, en fracción del alto desde arriba (solo la banda). */
  horizon?: number;
}

export interface Clouds {
  /** Pinta una pasada. `pass` 0 reemplaza; 1, 2… se promedian encima. Con `measure` espera a la GPU y devuelve
   * los ms que tardó (la subida no espera: mide entre cuadros). */
  render(v: View, pass?: number, measure?: boolean): number;
  /** Tamaño del lienzo en píxeles reales. */
  size(w: number, h: number): void;
  dispose(): void;
  readonly lost: boolean;
}

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec2 uRes;
uniform float uAlt, uPitch, uTime, uPass, uHorizon, uQ, uNight;
uniform vec3 uHaze;
out vec4 outColor;

const float BASE = 0.0;
const float TOP = 3.2;
const float FOCAL = 1.35;

// Ruido de valor en [-1, 1]: la textura (64³, REPEAT, LINEAR) interpola en línea recta; el suavizado cúbico
// dentro de la celda quita las aristas del trilineal.
float noise(vec3 x) {
	vec3 i = floor(x);
	vec3 f = fract(x);
	f = f * f * (3.0 - 2.0 * f);
	return texture(uNoise, (i + f + 0.5) / 64.0).r * 2.0 - 1.0;
}

float fbm(vec3 p, int oct) {
	float a = 0.5, s = 0.0;
	for (int k = 0; k < 7; k++) {
		if (k >= oct) break;
		s += a * noise(p);
		p = p * 2.02 + vec3(17.1, 3.7, 9.2);
		a *= 0.5;
	}
	return s;
}

// Densidad sin recortar: altura local del techo de nubes − altura del punto + ruido 3D. La superficie que deja
// el ruido tiene bultos y salientes como los cúmulos; abajo se desvanece en la neblina.
float field(vec3 p, int oct) {
	vec2 c = p.xz * 0.045;
	float cover = noise(vec3(c, 3.7)) * 0.6 + noise(vec3(c * 2.3, 9.1)) * 0.4;
	float ceilY = 1.75 + cover * 0.9;
	vec3 q = p * 0.42 + vec3(0.0, -uTime * 0.03, 0.0);
	return ((ceilY - p.y) * 0.95 + 1.75 * fbm(q, oct) - 0.25) * 1.7 * smoothstep(BASE, BASE + 0.6, p.y);
}

float density(vec3 p, int oct) {
	if (p.y < BASE || p.y > TOP) return 0.0;
	return clamp(field(p, oct), 0.0, 1.0);
}

void main() {
	vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / max(uRes.x, uRes.y) * 2.0;
	// Horizonte en su lugar (banda): corre la mirada en vertical sin cambiar la perspectiva.
	if (uHorizon >= 0.0) {
		float want = uRes.y * (0.5 - uHorizon) / max(uRes.x, uRes.y) * 2.0;
		uv.y += -FOCAL * tan(uPitch) - want;
	}
	float sp = sin(uPitch), cp = cos(uPitch);
	vec3 fwd = vec3(0.0, sp, cp);
	vec3 up = vec3(0.0, cp, -sp);
	vec3 rd = normalize(fwd * FOCAL + vec3(1.0, 0.0, 0.0) * uv.x + up * uv.y);
	vec3 ro = vec3(uTime * 0.35 + 40.0, uAlt, uTime * 0.6 + 12.0);

	bool night = uNight > 0.5;
	// Luz alta, a un lado y un poco detrás de la cámara: caras iluminadas hacia quien mira.
	vec3 sun = normalize(night ? vec3(0.55, 0.6, -0.35) : vec3(-0.6, 0.55, -0.35));
	// Iluminado = ambiente + sol ≈ blanco (sin quemarse); a la sombra queda el ambiente, azul claro.
	vec3 sunCol = night ? vec3(0.34, 0.37, 0.4) : vec3(0.34, 0.28, 0.16);
	vec3 amb = night ? vec3(0.21, 0.28, 0.46) : vec3(0.66, 0.73, 0.86);

	// Tramo del rayo dentro de la capa.
	float t0 = 0.0, t1 = -1.0;
	if (ro.y > TOP) {
		if (rd.y < 0.0) { t0 = (ro.y - TOP) / -rd.y; t1 = (ro.y - BASE) / -rd.y; }
	} else if (ro.y < BASE) {
		if (rd.y > 0.0) { t0 = (BASE - ro.y) / rd.y; t1 = (TOP - ro.y) / rd.y; }
	} else {
		t1 = rd.y > 0.001 ? (TOP - ro.y) / rd.y : rd.y < -0.001 ? (ro.y - BASE) / -rd.y : 120.0;
	}
	t1 = min(t1, 120.0);

	vec3 col = vec3(0.0);
	float T = 1.0;
	if (t1 > t0) {
		// Desfase por píxel (interleaved gradient noise) + otro por pasada: el promedio de pasadas queda liso.
		float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uPass * vec2(5.3, 9.7), vec2(0.06711056, 0.00583715))));
		float stepMul = mix(1.8, 1.0, uQ);
		int octDrop = uQ < 0.5 ? 2 : uQ < 0.8 ? 1 : 0;
		float t = t0 + max(0.04, 0.012 * t0) * stepMul * ign;
		for (int i = 0; i < 260; i++) {
			if (t > t1 || T < 0.01) break;
			float dt = max(0.04, 0.012 * t) * stepMul;
			vec3 p = ro + rd * t;
			int oct = (t < 6.0 ? 6 : t < 14.0 ? 5 : t < 30.0 ? 4 : 3) - octDrop;
			float raw = p.y < BASE || p.y > TOP ? 0.0 : field(p, max(oct, 2));
			float den = clamp(raw, 0.0, 1.0);
			if (den > 0.01) {
				// Luz: cuánto baja el campo hacia el sol (su derivada, sin recortar) funciona como la normal.
				float toward = field(p + 0.35 * sun, max(oct - 1, 2));
				float dif = clamp(0.3 + (raw - toward) * 0.6, 0.0, 1.0);
				float h = (p.y - BASE) / (TOP - BASE);
				vec3 c = amb * mix(0.8, 1.0, smoothstep(0.2, 0.7, h)) + sunCol * dif;
				c = mix(c, uHaze, 1.0 - exp(-0.00035 * t * t));
				float a = 1.0 - exp(-den * dt * 7.0);
				col += T * a * c;
				T *= 1.0 - a;
			}
			t += dt;
		}
	}
	// Neblina hasta el horizonte: lo que el rayo no alcanzó a cruzar (lejos) se llena del color del horizonte,
	// y justo debajo del horizonte entra suave desde el cielo CSS: sin franja ni línea dura.
	if (rd.y < 0.0 && ro.y > TOP) {
		float tTop = (ro.y - TOP) / -rd.y;
		float hz = (1.0 - exp(-0.00035 * tTop * tTop)) * smoothstep(0.0, 0.035, -rd.y);
		col += T * uHaze * hz;
		T *= 1.0 - hz;
	}
	// Alfa premultiplicado: el cielo CSS se ve donde no hay nube.
	outColor = vec4(col, 1.0 - T);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('clouds:', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/** Ruido de valor 64³ con semilla fija: la misma forma de nubes en cada visita. */
function noiseData() {
  const n = 64 * 64 * 64;
  const data = new Uint8Array(n);
  let a = 0x9e3779b9;
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    data[i] = ((t ^ (t >>> 14)) >>> 0) & 255;
  }
  return data;
}

/** Color de la neblina del horizonte: el mismo --sky-hor del CSS (MENTE / ALMA). */
const HAZE = { day: [0xa7 / 255, 0xc3 / 255, 0xea / 255], night: [0x2a / 255, 0x43 / 255, 0x74 / 255] } as const;

export function createClouds(canvas: HTMLCanvasElement): Clouds | null {
  let gl: WebGL2RenderingContext | null = null;
  try {
    // failIfMajorPerformanceCaveat: con render por software (sin GPU) mejor la imagen de respaldo.
    gl = canvas.getContext('webgl2', {
      premultipliedAlpha: true,
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: true,
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  // Si el shader no compila o no enlaza, se suelta el contexto (no queda uno vivo sin usar).
  const giveUp = () => {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  };
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return giveUp();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('clouds:', gl.getProgramInfoLog(prog));
    return giveUp();
  }

  // Triángulo que cubre la pantalla.
  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 64, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, noiseData());
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D, p, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const u = (name: string) => gl!.getUniformLocation(prog, name);
  const U = {
    res: u('uRes'),
    alt: u('uAlt'),
    pitch: u('uPitch'),
    time: u('uTime'),
    pass: u('uPass'),
    horizon: u('uHorizon'),
    q: u('uQ'),
    night: u('uNight'),
    haze: u('uHaze'),
    noise: u('uNoise'),
  };

  let lost = false;
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
  };
  canvas.addEventListener('webglcontextlost', onLost);
  const px = new Uint8Array(4);

  return {
    get lost() {
      return lost || !!gl?.isContextLost();
    },
    size(w, h) {
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
    },
    render(v, pass = 0, measure = true) {
      if (!gl || this.lost) return 0;
      const t0 = performance.now();
      // El búfer real (el navegador puede recortarlo si el lienzo es enorme).
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, tex);
      gl.uniform1i(U.noise, 0);
      gl.uniform2f(U.res, w, h);
      gl.uniform1f(U.alt, v.alt);
      gl.uniform1f(U.pitch, v.pitch);
      gl.uniform1f(U.time, v.time);
      gl.uniform1f(U.pass, pass);
      gl.uniform1f(U.horizon, v.horizon ?? -1);
      gl.uniform1f(U.q, v.quality);
      gl.uniform1f(U.night, v.night ? 1 : 0);
      gl.uniform3fv(U.haze, v.night ? HAZE.night : HAZE.day);
      // Promedio corrido: la pasada k pesa 1/(k+1) sobre lo que ya había.
      if (pass > 0) {
        gl.enable(gl.BLEND);
        gl.blendColor(0, 0, 0, 1 / (pass + 1));
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      } else gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
      // Leer un píxel obliga a terminar: así el tiempo medido incluye la GPU.
      if (measure) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return performance.now() - t0;
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost);
      if (!gl) return;
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      gl = null;
    },
  };
}

/**
 * Pinta la banda en `passes` pasadas, una por cuadro (la primera ya se ve; las demás quitan el grano).
 * Devuelve una función para cancelar (si cambia el tamaño o el tema a medias).
 */
export function paintBand(
  c: Clouds,
  v: View,
  passes = 6,
  onDone?: (ms: number) => void,
  from = 0,
  measure = true,
): () => void {
  let k = from;
  let total = 0;
  let raf = 0;
  const step = () => {
    total += c.render(v, k, measure);
    k++;
    if (k < passes && !c.lost) raf = requestAnimationFrame(step);
    else onDone?.(total);
  };
  step();
  return () => cancelAnimationFrame(raf);
}
