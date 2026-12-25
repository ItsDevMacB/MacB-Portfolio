// La música de Créditos: el final instrumental de «5 Dollar Pony Rides», de Mac Miller (sus derechos se dicen en el aviso de la página). Se
// baja solo cuando alguien la pide, entra de a poco y al acabarse se apaga: no da vueltas. Empieza apagada y se calla si la pestaña se
// esconde y al bajar de regreso a la home.

export interface Music {
  toggle(): void;
  /** Se va callando. */
  stop(): void;
  /** En qué tiempo va; `null` = no suena. Con esto baila la mascota. */
  beat(): number | null;
  /** Cambió el idioma: el botón llegó como si no estuviera sonando. */
  reread(): void;
}

const BPM = 95.46;
const VOLUME = 0.8;
const [FADE_IN, FADE_OUT] = [1.4, 0.45];

/** Ogg si el navegador lo sabe leer; si no, AAC. */
const pick = ([ogg, aac]: readonly [string, string]): string =>
  document.createElement('audio').canPlayType('audio/ogg; codecs=opus') ? ogg : aac;

export function createMusic(root: HTMLElement): Music {
  const found = root.querySelector<HTMLButtonElement>('.sky-disc');
  const button = found ?? document.createElement('button');
  let context: AudioContext | null = null;
  let song: Promise<AudioBuffer> | null = null;
  let playing: { source: AudioBufferSourceNode; gain: GainNode; from: number } | null = null;
  let isWanted = false;

  function show(): void {
    button.setAttribute('aria-pressed', String(isWanted));
    const words = JSON.parse(button.dataset.t ?? '[]') as string[];
    const label = words[Number(isWanted)];
    if (label) button.setAttribute('aria-label', label);
    button.title = label ?? '';
  }

  async function load(audio: AudioContext): Promise<AudioBuffer> {
    const file = await fetch(pick(JSON.parse(button.dataset.src ?? '[]') as [string, string]));
    if (!file.ok) throw new Error(`No se pudo traer la música: ${file.status}`);
    return audio.decodeAudioData(await file.arrayBuffer());
  }

  async function start(): Promise<void> {
    // Se crea dentro del toque: si no, el navegador no lo deja sonar.
    const audio = (context ??= new AudioContext());
    void audio.resume();
    try {
      const buffer = await (song ??= load(audio));
      if (!isWanted || playing) return;
      const gain = new GainNode(audio, { gain: 0 });
      const source = new AudioBufferSourceNode(audio, { buffer });
      source.connect(gain).connect(audio.destination);
      gain.gain.linearRampToValueAtTime(VOLUME, audio.currentTime + FADE_IN);
      source.start();
      const mine = { source, gain, from: audio.currentTime };
      playing = mine;
      // Se acabó la canción: el botón queda listo para ponerla otra vez. Si la quitaron antes, `playing` ya es otra cosa.
      source.onended = () => {
        if (playing !== mine) return;
        playing = null;
        isWanted = false;
        show();
      };
    } catch (error: unknown) {
      console.error('La música no se pudo tocar', error);
      song = null;
      isWanted = false;
      show();
    }
  }

  function stop(): void {
    isWanted = false;
    show();
    if (!playing || !context) return;
    const { source, gain } = playing;
    playing = null;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_OUT);
    source.stop(now + FADE_OUT);
  }

  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    if (document.hidden) void context.suspend();
    else if (isWanted) void context.resume();
  });

  return {
    toggle() {
      if (isWanted) return stop();
      isWanted = true;
      show();
      void start();
    },
    stop,
    beat: () => (playing && context ? ((context.currentTime - playing.from) * BPM) / 60 : null),
    reread: show,
  };
}
