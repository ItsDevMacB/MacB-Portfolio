// Interruptores de lo que ya está abierto al público. `false` = «próximamente»: el botón se ve pero no hace nada.
// Las páginas siguen existiendo (se llega escribiendo la URL); para abrir una función, cámbiala a `true`.
export const LIVE = {
  /** Mi rincón: la esquina doblada del footer (y la capa del despegue de la hoja en la home). */
  corner: false,
  /** Créditos: el hombrecito del globo en el footer. */
  credits: false,
  /** Sonido (llega en la v3): los botones del splash, la barra y el menú, y el interruptor del panel. */
  sound: false,
} as const;

/**
 * Enlaces de los botones de cada hoja de la agenda (Work.astro → ProjectButton.astro). Sin URL, el botón queda en
 * boceto a lápiz con su aviso escrito a mano: «pronto» o, para NoteTify, «en rework» (lo están rehaciendo).
 */
export const PROJECT_LINKS = {
  socio: {
    view: 'https://ti.utpuebla.edu.mx/sociograma/',
    code: 'https://github.com/ItsDevMacB/SociogramaUTP-Front-End',
  },
  note: { apk: '', code: '' },
  k3: {
    site: 'https://3k.software/',
    code: 'https://github.com/ItsDevMacB/3k-website',
  },
} as const;
