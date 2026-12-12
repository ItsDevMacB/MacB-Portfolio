// localStorage y sessionStorage con prefijo `macb:`. Si el navegador los bloquea
// (modo privado, cookies apagadas), se usan los valores por defecto sin romper nada.
const PREFIX = 'macb:';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* almacenamiento no disponible */
  }
  // La medición anónima (lib/track.ts) escucha esto para contar cambios de tema, ajustes, stickers y corazón.
  window.dispatchEvent(new CustomEvent('macb:save', { detail: { key, value } }));
}

export const session = {
  get(key: string): string | null {
    try {
      return sessionStorage.getItem(PREFIX + key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      sessionStorage.setItem(PREFIX + key, value);
    } catch {
      /* almacenamiento no disponible */
    }
  },
  remove(key: string): void {
    try {
      sessionStorage.removeItem(PREFIX + key);
    } catch {
      /* almacenamiento no disponible */
    }
  },
};
