// Qué está haciendo la mascota cuando está en su lugar: descansa, va haciendo sus gracias, se duerme si nadie la pela y contesta si la
// tocan, si dan corazón o si hay música. Cuenta en cuadros (acts.ts, FPS); no sabe nada de la pantalla.
import { dance, dizzy, FPS, love, routineAt, sleep, stand, tricksAt, type Act, type Hour } from './acts';

/** Descanso entre una gracia y otra, y lo que aguanta sin que nadie se acerque antes de dormirse. */
const REST = FPS * 3.6;
const BORED = FPS * 60;
/** Tantos toques en tan poco tiempo la marean. */
const DIZZY_TAPS = 5;
const DIZZY_WINDOW = FPS * 4;

export interface Scene {
  act: Act;
  /** El cuadro en que empezó. */
  since: number;
}

export interface Brain {
  /** La escena del cuadro `f`. */
  at(f: number, hour: Hour, room: number, isPlaying: boolean): Scene;
  play(act: Act, f: number): void;
  tap(f: number, hour: Hour, room: number): void;
  love(f: number): void;
  /** Alguien anda cerca: se despierta. */
  notice(f: number): void;
}

export function createBrain(): Brain {
  let scene: Scene = { act: stand, since: 0 };
  let restUntil = FPS * 1.6;
  let seen = 0;
  let turn = 0;
  let trick = 0;
  let taps: readonly number[] = [];

  const play = (act: Act, f: number): void => {
    scene = { act, since: f };
  };
  /** La siguiente de la lista que le quepa a su derecha. */
  function next(list: readonly Act[], from: number, room: number): [Act, number] {
    for (let i = 0; i < list.length; i += 1) {
      const at = (from + i) % list.length;
      if (list[at].room <= room) return [list[at], at + 1];
    }
    return [stand, from];
  }

  return {
    play,
    at(f, hour, room, isPlaying) {
      if (scene.act !== stand && f - scene.since >= scene.act.frames) {
        play(stand, f);
        restUntil = f + REST;
      }
      const isIdle = scene.act === stand || scene.act === sleep;
      if (isPlaying) {
        if (isIdle) play(dance, f);
        seen = f;
      } else if (scene.act === dance && f - scene.since > 2) play(stand, f);
      else if (scene.act === stand && f - seen > BORED) play(sleep, f);
      else if (scene.act === stand && f >= restUntil) {
        const [act, then] = next(routineAt(hour), turn, room);
        turn = then;
        play(act, f);
      }
      return scene;
    },
    tap(f, hour, room) {
      const isAsleep = scene.act === sleep;
      seen = f;
      taps = [...taps.filter((t) => f - t < DIZZY_WINDOW), f];
      if (taps.length >= DIZZY_TAPS) {
        taps = [];
        return play(dizzy, f);
      }
      // Recién despierta: brinca del susto, que es la primera de sus gracias.
      const [act, then] = next(tricksAt(hour), isAsleep ? 0 : trick, room);
      trick = then;
      play(act, f);
    },
    love(f) {
      seen = f;
      play(love, f);
    },
    notice(f) {
      seen = f;
      if (scene.act === sleep) play(stand, f);
    },
  };
}
