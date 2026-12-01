// Панели Realm против кадров эталона (этап 14, кусок Б; критерии 3, 10): сценарий съёмки каждого набора
// (stages/14-panels/src/frames_realm.py → work/14-panels/frames/<набор>/run.json) прогоняется на AppSession порта —
// те же клики и клавиши, тот же старт (Load сохранения каталога), — и кадр порта в каждой точке «shot» сравнивается с
// кадром эталона. Сравнение — экран без нижней полосы (y < 576: подсказки строки состояния — не реализованы видом
// этапа 6, stages/14-panels/out/scenarios.md, §4); маски — только там, где расхождение объяснено (см. EXPECT).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, MS_PER_DAY_AT_SCALE_1, paramsFromSelap, SELAP_PATH } from '../src/core/index.ts';
import { compareRgba, createFrame, LOCALE_SDB, paintRealm, paintRealmPointer, realmViewOf, type Rect } from '../src/view/index.ts';
import { MUSIC_AREA, SETTINGS_AT, answerKey, diplomacyPanel, dialogPanel, diplomacyFiles, diplomacyPressed, knownTribes, paintPanel, panelUiIdle, relationTo, STUB_VALUES, type DiplomacyUi, type PanelCtx } from '../src/view/panels/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { diffArea } from './lib/panel-frames.ts';
import { realmPanelFrame, setState } from './lib/realm-panel-frames.ts';
import { replay, setDir } from './lib/realm-replay.ts';
import { shellRes } from './lib/shell-frames.ts';

const AREA: Rect = { x: 0, y: 0, w: 800, h: 576 }; // число: экран без нижней полосы fopanel3.raw (24 пикс.)
/** Подсветка провинции под курсором (cBigMap, FUN_081f9300 → prov+0x40aac; серый пульс FUN_081f8ff0 по системному времени —
 *  этап 40, кусок Б, рисует её; фаза у эталона — реальное время, у порта — такты прогона); на кадрах режимов — город Halls of
 *  Freedom под курсором (421, 352). */
const TOWN_HOVER: Rect = { x: 404, y: 339, w: 69, h: 42 }; // число: прямоугольник расхождения (кадры info-mode, storage-mode)
/** Сумма JewelBox после трёх кликов: эталон считает разгон на каждое событие ввода за время удержания (cViewedSlider::Process) —
 *  число зависит от настоящего времени нажатия; поле cTextBox (2, 5, 0x2c, 0x14) от (361, 294). */
const JEWEL_FIELD: Rect = { x: 361 + 2, y: 294 + 5, w: 0x2c, h: 0x14 }; // число: cViewedSlider FUN_0816f7f0

type Expect = { masks?: Rect[]; area?: Rect; note?: string } | 'skip';
/** Что ждём от кадра (по умолчанию — 100 % без масок). 'skip' — кадр не этого куска / зависит от хода времени. */
const EXPECT: Record<string, Expect> = {
  'info-mode': { masks: [TOWN_HOVER], note: 'подсветка провинции под курсором' },
  'info-foreign-then-own-hover': { masks: [TOWN_HOVER], note: 'то же' },
  'storage-mode': { masks: [TOWN_HOVER], note: 'то же (мигает)' },
  'key-p': { masks: [TOWN_HOVER], note: 'то же' },
  // этап 40, кусок Б: подсветка под курсором теперь рисуется — серый пульс FUN_081f8ff0 по микросекундам системного времени
  // (у эталона в кадре key-i серый 0…3 — сложение не видно; у порта фаза тактов прогона — 20): фаза — реальное время
  'key-i': { masks: [TOWN_HOVER], note: 'подсветка под курсором: фаза пульса — реальное время (app/realm-help.ts)' },
  'dip-jewel-3': { masks: [JEWEL_FIELD], note: 'сумма — от времени удержания' },
  // Province Info — построитель 0x807b7e0 (кусок А): сверка его раскладки — tests/panels-frames.test.ts; здесь — только вход
  info: 'skip', 'info-after-limit': 'skip', 'key-i-info': 'skip',
  // Storage Limit поверх Province Info (кнопка Limit, FUN_081ac4b0(&{200,200}, …) → MoveToCenter): окно Storage — 100 %
  'info-limit': { area: { x: 245, y: 119, w: 311, h: 362 }, masks: [{ x: 251, y: 465, w: 1, h: 1 }], note: 'только окно Storage; 1 прозрачный пиксель pricea.raw — под ним Info куска А' }, // число: STORAGE_AT, размер pricea.raw; пиксель расхождения
  // окно выхода cVOExit (кусок В) — сверяется целиком; список Save (key-f5) — экран этапа 6 (saveload-view.test.ts)
  'key-f5': 'skip',
  // время пущено: дата и отряды двигались по настоящим секундам (проверка запирания — ниже)
  'run-0': 'skip', 'run-2': 'skip', 'after-dip-0': 'skip', 'after-dip-3': 'skip',
};
const SETS: [string, string?][] = [['realm-s3-built'], ['realm-s6-year'], ['hotkeys-s2-days'], ['settings-s3-built', 'realm-s3-built'], ['dip-s3-built']];

describe('сценарии съёмки на порте: кадр в кадр', () => {
  for (const [set, settingsFrom] of SETS) {
    it(`${set}: все кадры панелей Realm совпали (маски — только объяснённые)`, async () => {
      const got: string[] = [];
      await replay(set, s => {
        const ex = EXPECT[s.name] ?? {};
        if (ex === 'skip') return;
        // этап 22: окно Settings приложения — с ползунком музыки порта (MUSIC_AREA; у оригинала его нет — stages/22-music/out/assumptions.md)
        const music = s.app.shell.realmPanels?.settings ? [{ x: SETTINGS_AT.x + MUSIC_AREA.x, y: SETTINGS_AT.y + MUSIC_AREA.y, w: MUSIC_AREA.w, h: MUSIC_AREA.h }] : [];
        const d = diffArea(s.frame, realmPanelFrame(set, s.name), ex.area ?? AREA, [...(ex.masks ?? []), ...music]);
        expect(d.residual, `${set}/${s.name}: расхождение ${JSON.stringify(d.box)}`).toBe(0);
        got.push(s.name);
      }, settingsFrom);
      expect(got.length).toBeGreaterThanOrEqual(3);
      if (process.env.THEO_LIST_SHOTS) console.log(set, got.join(" "));
    }, 60000);
  }

  it('settings-s3-built: настройки после кликов = .gamesettings эталона (Trap Mouse, CD Tracks, скорости сообщений)', async () => {
    const app = await replay('settings-s3-built', () => {}, 'realm-s3-built');
    const ref = readFileSync(join(setDir('settings-s3-built'), 'gamesettings'));
    const mine = await app.saves.get('.gamesettings');
    expect(mine && Buffer.from(mine).equals(ref)).toBe(true);
  }, 60000);
});

describe('время после окон (эталон, dip-s3-built): Diplomacy запирает и не отпирает (📖 → ✅)', () => {
  it('дата за 2 с хода меняется, после закрытия Diplomacy за 3 с — нет; Pause снова нажата', () => {
    const f = (n: string) => realmPanelFrame('dip-s3-built', n);
    const DATE: Rect = { x: 400, y: 5, w: 90, h: 18 }, PAUSE: Rect = { x: 267, y: 3, w: 23, h: 23 }; // число: дата cVOTime (0x100+0x96, 10), кнопка Pause
    const same = (a: string, b: string, r: Rect) => { const x = compareRgba(blank(f(a)), f(b), r); return x.matched === x.total; };
    expect(same('run-0', 'run-2', DATE)).toBe(false); // время шло
    expect(same('after-dip-0', 'after-dip-3', DATE)).toBe(true); // стоит
    expect(same('realm', 'after-dip-3', PAUSE)).toBe(true); // кнопка Pause — как на паузе
    expect(same('realm', 'run-0', PAUSE)).toBe(false);
  });
});

/** Кадр эталона как Frame (для compareRgba). */
function blank(ref: { width: number; height: number; rgba: Uint8Array }) {
  const fr = createFrame();
  for (let i = 0; i < fr.px.length; i++) {
    const r = ref.rgba[i * 4], g = ref.rgba[i * 4 + 1], b = ref.rgba[i * 4 + 2]; // число: RGBA
    fr.px[i] = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3); // число: RGB565
  }
  return fr;
}

describe('Diplomacy: второе состояние — война с Axocopan (dipwar-s3-built, save02.tsg эталона)', () => {
  it.skipIf(!hasSet('dipwar-s3-built'))('строка «Wary», выбранная держава — Request Peace; JewelBox Request Peace; окно заново', async () => {
    const st = loadGame(new Uint8Array(readFileSync(join(setDir('dipwar-s3-built'), 'save/save02.tsg'))));
    expect(relationTo(st, 0, 1)).toBe(1); // война ✅ сохранение эталона
    const { res } = await shellRes();
    await res.load([LOCALE_SDB, ...diplomacyFiles()]);
    const gradient = paramsFromSelap(await diskFiles().read(SELAP_PATH)).MANA_GRADIENT;
    const frame = (u: DiplomacyUi) => {
      const f = createFrame(), sx = st;
      paintRealm(f, res, { ...realmViewOf(sx, { manaGradient: gradient, msAtScale1: MS_PER_DAY_AT_SCALE_1 }), focus: 'diplomacy' }); // окно открыто кнопкой — она в фокусе под окном
      const c: PanelCtx = { state: sx, province: 25, tribe: 0, res, values: STUB_VALUES, ui: { ...panelUiIdle(), pressed: diplomacyPressed(u) } };
      paintPanel(f, diplomacyPanel(u), c);
      const d = dialogPanel(u);
      if (d) paintPanel(f, d, c);
      paintRealmPointer(f, res, 760, 300); // число: курсор кадров (frames_realm.py REALM_PARK)
      return f;
    };
    const tribes = knownTribes(st, 0);
    const cases: [string, DiplomacyUi][] = [
      ['dip-war', { tribes, sel: 1, dialog: null }],
      ['dip-peace', { tribes, sel: 1, dialog: { action: 'requestPeace', jewels: 0, speed: 0, delay: 0 } }],
      ['dip-war-reopen', { tribes, sel: -1, dialog: null }],
    ];
    for (const [name, u] of cases) {
      const d = diffArea(frame(u), realmPanelFrame('dipwar-s3-built', name), AREA);
      expect(d.residual, `${name}: ${JSON.stringify(d.box)}`).toBe(0);
    }
    // ответ на Declare War (cDipTextBox) — ключ по отношению ДО объявления (нейтралитет: oracle/s3-built); под ним окно уже
    // с войной (эталон исполнил DeclareWar до показа ответа и перестроил кнопки FUN_0815f450) — состояние save02.tsg
    const ans = answerKey('declareWar', relationTo(setState('realm-s3-built'), 0, 1), 1);
    expect(ans).toBe('diplomacy_declarewar_answer_neutral_1');
    const d = diffArea(frame({ tribes: [1], sel: 1, dialog: null, answer: ans }), realmPanelFrame('dipwar-s3-built', 'dip-answer'), AREA);
    expect(d.residual, `dip-answer: ${JSON.stringify(d.box)}`).toBe(0);
  });
});

function hasSet(set: string): boolean {
  try { readFileSync(join(setDir(set), 'run.json')); return true; } catch { return false; }
}
