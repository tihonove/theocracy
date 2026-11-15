// Окна миссий: текст → фон и накладка (аргументы MissionInfo_Show 0x820e7f0 / FUN_0820f500) 📖 formulas.md §7.1.
// Имена — файлы data/mission/<имя>.raw. Ветки *_e1/*_f1 у М1, М2, М7 — тем же вызовом, что e0/f0 ❓. Текст —
// ключ english.sdb (запись — имя файла data/mission/text/english/…).

import type { SimContext } from '../core/index.ts';

const W: Readonly<Record<string, readonly [string, string]>> = {
  mission01_info: ['n1', 'lib'], mission01_text_s: ['n1', 'la1b'], mission01_text_e: ['n1', 'lv1b'], mission01_text_f: ['t1', 'll1b'],
  mission02_info: ['n1', 'jib'], mission02_text_s: ['n1', 'jsb'], mission02_text_e: ['m1', 'jv2'], mission02_text_f: ['n1', 'jeb'],
  mission03_info: ['h1', 'scb'], mission03_text_s: ['n1', 'ss3b'], mission03_text_e: ['n1', 'se1b'], mission03_text_f: ['t1', 'sl2b'],
  mission04_text_s: ['n1', 'ss2b'], mission04_text_e: ['n1', 'se1b'], mission04_text_f: ['n1', 'sl2b'],
  // М5: e0 — n1 + v1b, f0 — t1 + sl2b (heb/jeb/jvsb/ll1b — тот же файл) ✅ кадры enter-23-win/outcome, enter-23/outcome-0 (этап 12, кусок Г;
  // по коду e0 не разобран, f0 читался как vlb — кадром не подтверждено)
  mission05_text_s: ['n1', 'vs'], mission05_text_e: ['n1', 'v1b'], mission05_text_f: ['t1', 'sl2b'],
  mission06_info: ['n1', 'di'], mission06_text_s: ['d1', 'db'], mission06_text_e: ['n1', 'dv'], mission06_text_f: ['d1', 'db'],
  mission07_info: ['hi', 'hib'], mission07_text_s: ['h1', 'h1b'], mission07_text_e: ['heb1', 'heb1b'], mission07_text_f: ['he', 'heb'],
  mission08_text_s: ['l1', 'tws'], mission08_text_e: ['l1', 'twe'], mission08_text_f: ['l1', 'twf'],
  mission09_text_i: ['n1', 'ji'], mission09_text_s: ['j1', 'js'],
  mission10_text_s: ['j1', 'j1b'], mission10_text_e: ['n1', 'ji'], mission10_text_f: ['jvs', 'jvsb'],
  mission11_info: ['fbi', 'fbib'], mission11_text_s: ['fbs', 'fbsb'], mission11_text_e: ['fbe', 'fbeb'], mission11_text_f: ['fbf', 'fbfb'],
  missionSpain_info_: ['n1', 'sp2'],
  // конец игры (§5): ключ текста → фон, накладка
  gameover_1: ['gameover_2', 'gameover_2b'], gameover_2: ['gameover_3', 'gameover_3b'], gameover_0: ['gameover_1', 'gameover_1b'],
};

/** Фон и накладка окна по ключу текста: точный ключ, иначе без последней цифры (`mission01_text_s1` → `mission01_text_s`). */
export function windowOf(text: string): readonly [string, string] {
  return W[text] ?? W[text.slice(0, -1)] ?? ['', ''];
}

/** Окно cVOMissionInfo (событие для вида). */
export function showInfo(ctx: SimContext, mission: number, text: string): void {
  const [bg, overlay] = windowOf(text);
  ctx.emit({ type: 'missionInfo', mission, text, bg, overlay });
}

/** Ключ текста миссии: `missionNN_<kind><0|1>` (1 — начата входом раньше срока, initialized = 0) 📖 §2.0. */
export function textKey(n: number, kind: string, early: boolean): string {
  return `mission${String(n).padStart(2, '0')}_${kind}${early ? '1' : '0'}`; // число: ширина номера в ключе «missionNN»
}
export function infoKey(n: number): string { return `mission${String(n).padStart(2, '0')}_info`; } // число: ширина номера
