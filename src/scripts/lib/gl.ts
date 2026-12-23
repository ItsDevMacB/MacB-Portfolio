// Lo mínimo de WebGL2 que comparten las escenas: el corte del hero (bench/paper-gl.ts) y el teatro del splash.

export interface Shader {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
}

/** Manda a compilar y enlazar sin preguntar el resultado: preguntar es lo que congela la página. */
function build(gl: WebGL2RenderingContext, vs: string, fs: string): { program: WebGLProgram; shaders: WebGLShader[] } {
  const program = gl.createProgram();
  const shaders = (
    [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const
  ).map(([type, src]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('WebGL sin memoria');
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.bindAttribLocation(program, 0, 'uv');
  gl.linkProgram(program);
  return { program, shaders };
}

function finish(
  gl: WebGL2RenderingContext,
  { program, shaders }: ReturnType<typeof build>,
  uniforms: readonly string[],
): Shader {
  const ok = gl.getProgramParameter(program, gl.LINK_STATUS);
  const log = ok
    ? ''
    : [...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(program)].join('\n').trim();
  shaders.forEach((s) => gl.deleteShader(s));
  if (!ok) throw new Error(log || 'El sombreador no enlazó');
  return { program, at: Object.fromEntries(uniforms.map((u) => [u, gl.getUniformLocation(program, u)])) };
}

/** Compila y espera el resultado en el momento. */
export function compile(gl: WebGL2RenderingContext, vs: string, fs: string, uniforms: readonly string[]): Shader {
  return finish(gl, build(gl, vs, fs), uniforms);
}

/** Compila en segundo plano: la página sigue respondiendo mientras la tarjeta termina. */
export async function compileAsync(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  uniforms: readonly string[],
): Promise<Shader> {
  const built = build(gl, vs, fs);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(built.program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise((next) => setTimeout(next, 16));
  }
  return finish(gl, built, uniforms);
}

/** Malla de `cols` por `rows`: x es el número de columna y y va de 0 a 1. */
export function grid(cols: number, rows: number): { points: Float32Array; index: Uint16Array } {
  const points = new Float32Array((cols + 1) * (rows + 1) * 2);
  for (let j = 0, i = 0; j <= rows; j++) for (let k = 0; k <= cols; k++) points.set([k, j / rows], 2 * i++);
  const index = new Uint16Array(cols * rows * 6);
  for (let j = 0, i = 0; j < rows; j++) {
    for (let k = 0; k < cols; k++, i += 6) {
      const a = j * (cols + 1) + k;
      const b = a + cols + 1;
      index.set([a, b, a + 1, a + 1, b, b + 1], i);
    }
  }
  return { points, index };
}

/** Sube una malla a la tarjeta; sus puntos entran por el atributo 0 (`uv`). */
export function upload(
  gl: WebGL2RenderingContext,
  points: Float32Array,
  index?: Uint16Array,
): WebGLVertexArrayObject | null {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  if (index) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  }
  return array;
}

/** Textura sin repetir, lista para recibir su imagen. */
export function texture(gl: WebGL2RenderingContext, filter: number): WebGLTexture | null {
  const map = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return map;
}
