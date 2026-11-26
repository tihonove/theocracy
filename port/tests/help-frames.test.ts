// Этап 24, кусок В, критерий 3: подсказка под курсором в полосе сообщений провинции против кадров эталона.
// 1) Кадры этапа 16 с курсором на кнопке (work/16-panels-rest/a/frames: pyr-empty-hint, pyr-in-hint — Ceremony NoPriest,
//    men-back-hint — emv): тест этапа 16 сверял только боковую панель, полосу — нет («полосу порт не рисует»). Здесь — вся
//    нижняя полоса (0, 0x240, 800×24): текст = button.help кнопки под курсором (тот же PanelCtx, что у теста этапа 16).
// 2) Кадры куска В (stages/24-ui-tails/src/help_frames.py → work/24-ui-tails/help): новая партия, провинция 25, курсор на
//    объектах экрана до первой подсказки обучения (сообщений нет — подсказка ставится каждый кадр); каждый кадр помечен по
//    памяти игры (+0x78 строка, +0x7c, +0x84). Полоса — 100 % при одном из значений +0x84 между метками до и после снимка;
//    строка из памяти — та же, что даёт provinceHelp порта в этой точке (для неподвижных объектов).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { msgBarLabFrame } from '../src/app/msgbar-lab.ts';
import { msgBarEmpty, msgBarHover, msgBarTick, paintMsgBar, type MsgBar } from '../src/app/msgbar.ts';
import { provinceHelp } from '../src/app/hover-help.ts';
import { AppSession } from '../src/app/session.ts';
import { LOCALE_SDB, type Frame, type Rect } from '../src/view/index.ts';
import { msgBarFiles, screenFiles, screenFromState } from '../src/view/province/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump } from './lib/panel-frames.ts';

const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw 800×24
const CURSOR = 40; // число: маска курсора 40×40 от точки наведения (как тест этапа 16) — только если курсор на самой полосе
const S16 = join(workDir(), '16-panels-rest/a/frames');
const DIR = join(workDir(), '24-ui-tails/help');
const RECREATE = 'python3 -I stages/24-ui-tails/src/help_frames.py shoot  (из корня репозитория; эталон под блокировкой)';
const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

/** Полоса с подсказкой `text` (сообщений нет), показанной `same` Process подряд. */
function barWith(text: string | null, same: number): MsgBar {
  let b = msgBarHover(msgBarEmpty(), text === null ? null : { id: text, text }, true);
  b = msgBarTick(b);
  return { ...b, same };
}

let base: Frame | null = null, app: AppSession | null = null;
async function setup(): Promise<{ base: Frame; app: AppSession }> {
  if (!base || !app) {
    const files = diskFiles(), state = loadGame(gameFile('data/campaign/init.dat'));
    app = await AppSession.open(files);
    await app.res.load([LOCALE_SDB, ...msgBarFiles()]);
    base = await msgBarLabFrame(files, state, {}, msgBarEmpty());
  }
  return { base, app };
}

/** Сравнить полосу кадра эталона с полосой порта при подсказке `text` и одном из `sames`; вернуть подошедшее +0x84. */
async function matchBar(ref: { width: number; rgba: Uint8Array }, text: string | null, sames: number[], name: string, masks: Rect[] = []): Promise<number | null> {
  const { base, app } = await setup();
  const f: Frame = { ...base, px: new Uint16Array(base.px) };
  for (const s of sames) {
    f.px.set(base.px);
    paintMsgBar(f, app.res, barWith(text, s));
    if (diffArea(f, ref, BAR, masks).residual === 0) { dump(`help-${name}`, f); return s; }
  }
  dump(`help-${name}-miss`, f);
  return null;
}

describe('подсказка под курсором: кадры этапа 16 (курсор на кнопке панели постройки)', () => {
  const CASES = [
    { set: 'a-pyr-empty', frame: 'pyr-empty-hint', text: 'No appropriate priest in the building' }, // Ceremony серая, NoPriest
    { set: 'a-pyr', frame: 'pyr-in-hint', text: 'No appropriate priest in the building' },
    { set: 'a-pyr', frame: 'men-back-hint', text: 'Back to the building info' }, // emv cVOBldMen
  ];
  for (const k of CASES) {
    it.skipIf(!existsSync(join(S16, k.set, `${k.frame}.png`)))(`${k.set}/${k.frame}: полоса 100 % — «${k.text}» (small_black, x = 0x96 + gomb + 5)`, async () => {
      const s = await matchBar(png(join(S16, k.set, `${k.frame}.png`)), k.text, [0, 30], k.frame); // число: строка короткая — сдвиг 5 при любом +0x84
      expect(s, k.frame).not.toBeNull();
    }, 120_000);
  }
});

interface Mem { pf: number; help?: string | null; helpT?: number; same?: number; msgs?: unknown[]; cur?: number; view?: [number, number]; hoverMan?: number }
interface Shot { png: string; tag: string; at: [number, number]; static: boolean; before: Mem; after: Mem }
const shots = (): Shot[] => {
  const p = join(DIR, 'index.json');
  if (!existsSync(p)) throw new Error(`Нет кадров эталона ${p}. Пересоздать: ${RECREATE}`);
  return JSON.parse(readFileSync(p, 'utf8')) as Shot[];
};

describe('подсказка под курсором: кадры куска В (help_frames.py)', () => {
  it.skipIf(!existsSync(join(DIR, 'index.json')))('строка в памяти игры = provinceHelp порта в той же точке (кнопки, поля, полосы, Circle of Birth, люди); +0x7c = 10', async () => {
    const { app } = await setup();
    const state: GameState = loadGame(gameFile('data/campaign/init.dat'));
    const sc = screenFromState(state, 0x19); // число: провинция 25
    await app.res.load(screenFiles(sc.province));
    const out: string[] = [];
    for (const x of shots()) {
      expect(x.before.msgs?.length ?? 0, x.png).toBe(0); // сообщений нет — подсказка ставится каждый кадр (FUN_080bb590: +0x90 = 0)
      expect(x.before.helpT, x.png).toBe(10); // число: +0x7c = 10 между кадрами (ставится после Process 0x40 прошлого кадра ❓ порядок)
      // люди: эталон в кадре ~170 провинции, порт — init.dat; трое у точек стоят на месте (имя под курсором то же) — сверка не строгая
      const view = x.before.view ? { x: x.before.view[0], y: x.before.view[1] } : sc.view;
      const h = provinceHelp(app.res, { province: sc.province, view, viewId: sc.viewId, panel: sc.panel, people: sc.people, mana: [0, 0, 0, 0, 0] }, null, { x: x.at[0], y: x.at[1] }); // число: маны в начале нет
      out.push(`${x.png}: эталон «${x.before.help}», порт «${h?.text}»`);
      expect(h?.text ?? null, out.join('\n')).toBe(x.before.help ?? null);
    }
  });

  it.skipIf(!existsSync(join(DIR, 'index.json')))('нижняя полоса — 100 % в каждом кадре (текст подсказки, шрифт, место, «маятник» длинной строки)', async () => {
    const out: string[] = [];
    let scrolled = 0;
    const texts = new Set<string>();
    for (const x of shots()) {
      const lo = Math.min(x.before.same ?? 0, x.after.same ?? 0), hi = Math.max(x.before.same ?? 0, x.after.same ?? 0);
      const sames: number[] = [];
      for (let s = (x.after.same ?? 0) < (x.before.same ?? 0) ? 0 : lo; s <= hi; s++) sames.push(s);
      const text = x.before.help ?? null;
      const cur: Rect = { x: x.at[0], y: x.at[1], w: CURSOR, h: CURSOR };
      const s = await matchBar(png(join(DIR, x.png)), text === 'NULL' ? null : text, sames, x.png.replace('.png', ''), [cur]);
      out.push(`${x.png}: «${text}» +0x84 ${s ?? 'нет'} (${lo}…${hi})`);
      expect(s, out.join('\n')).not.toBeNull();
      if (text && text !== 'NULL') texts.add(text);
      if (s! > 0x14) scrolled++; // число: прокрутка после 0x14 кадров
    }
    if (process.env.THEO_HELP_LOG) console.log(out.join('\n'));
    expect(texts.size, out.join('\n')).toBeGreaterThanOrEqual(4); // число: разных подсказок (кнопки, поля, карта)
    expect(scrolled, out.join('\n')).toBeGreaterThan(0); // Circle of Birth длиннее окна — «маятник» (Paint 0x818e4f0)
  }, 600_000);
});
