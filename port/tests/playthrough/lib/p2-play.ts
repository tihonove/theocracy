// Сквозная партия этапа 30: общее тестов состояния (p2-*.test.ts). Кадры действий c0 — из ввода сеанса эталона по кадрам
// (срез звука c0.sound.log, строки «# in … pf=»: событие, пришедшее в кадр pf, игра разбирает до кадра pf+1).
import { soundRec } from './p2-sound.ts';

/** Кадры провинции действий c0 (как C0_AT этапа 13): лагерь — «down» щелчка после клавиши L, приказ — «down» правой кнопки. */
export function c0Frames(): { tent: number; cmd: number } {
  const ins = soundRec('c0').inputs;
  const l = ins.findIndex(i => i.kind === 'keydown' && i.k === 'l');
  const tent = ins.slice(l).find(i => i.kind === 'down' && i.b === 1)!; // число: левая кнопка X
  const cmd = ins.slice(l).find(i => i.kind === 'down' && i.b === 3)!; // число: правая кнопка X
  return { tent: tent.pf, cmd: cmd.pf };
}
