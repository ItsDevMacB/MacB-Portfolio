// Interruptores de lo que ya está abierto al público. `false` = «próximamente»: el botón se ve pero no hace nada.
// Las páginas siguen existiendo (se llega escribiendo la URL); para abrir una función, cámbiala a `true`.
export const LIVE = {
  /** Mi rincón: la esquina doblada del footer (y la capa del despegue de la hoja en la home). */
  corner: false,
  /** Créditos: el hombrecito del globo en el footer. */
  credits: false,
  /** Sonido (llega en la v3): los botones del splash, la barra y el menú, y el interruptor del panel. */
  sound: false,
  /** Botones de cada hoja de la agenda (Ver proyecto, Código, APK, Ver sitio): apagados con «pronto» hasta tener URL. */
  projects: false,
} as const;
