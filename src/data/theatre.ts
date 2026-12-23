// Papeles del teatro del splash: el color de cada hoja de día (MENTE) y de noche (ALMA). Los usan el sombreador
// (scripts/lib/splash/theatre-shader.ts) y, como variables --th-*, la versión sin WebGL (styles/splash.css).
export const PAPERS = {
  light: ['#fbe9b4', '#d6def2'],
  beam: ['#f8d98a', '#5a74b0'],
  skyFar: ['#c6dde2', '#455c98'],
  skyMid: ['#8eb5d6', '#2f4276'],
  skyNear: ['#5587c4', '#1f2a50'],
  cloud: ['#fbf6e9', '#7384b4'],
  peak: ['#8f8fbd', '#37446f'],
  snow: ['#fffaf0', '#b9c5e6'],
  pine: ['#4c6b57', '#26304f'],
  wall: ['#f3c65c', '#4a5688'],
  hillFar: ['#d58a66', '#2a3359'],
  hill: ['#b56b37', '#1f2543'],
  hillNear: ['#74401f', '#131628'],
  core: ['#f7efdc', '#8790b3'],
  kraft: ['#c69c6d', '#3b302a'],
  rear: ['#cfa878', '#4a3d33'],
} as const;

export type Paper = keyof typeof PAPERS;
