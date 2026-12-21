// Этап 85, замечание 56: окно Character Info (cVOCharPanel) против кадров эталона (stages/85-char-info/src/oracle85.py; кадры —
// work/85-char-info/oracle, не в git, хеши — stages/85-char-info/out/manifest-oracle.sha256). Нет записи — тесты пропускаются.
// Сверка — до пикселя в прямоугольнике окна (40, 55, 563×486), кроме прозрачных пикселей рамки alapos.raw (индекс 0 — там карта
// провинции под окном: она живёт — люди ходят, анимации построек; research.md §5). Больше ничего не маскируется: внутри окна всё
// статично (портрет, тексты, числа, слоты — полупрозрачные слоты лежат на фоне окна, не на карте), курсор — вне окна (400, 590).
// Человек — из сохранения сеанса (a-save00 — сеанс A, b-save00 — сеанс B: сняты в конце сеанса, числа людей — те же, что в окне:
// боя не было) или собранный кодом (герой 7 с предметами 5 и 9 — сеанс C без сохранения: числа maninfo эталона).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { encodePng } from '@loaders/node/png.ts';
import { menOf, type GameState, type Man } from '../src/core/index.ts';
import { createFrame, frameToRgba, LOCALE_SDB } from '../src/view/index.ts';
import { charPanel, charPanelFiles, CHARINFO_BUTTON, CHARPANEL_BG, ITEMS_AT, MIBOR, CHARPANEL_RECT, paintPanel, paintSide, panelUiIdle, provincePanelFiles, sidePanels, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
import { loadSave, provRes } from './lib/province-frames.ts';
import { POINTER_FILE, pointerFiles } from '../src/app/panels/cursors.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { workDir } from './lib/data.ts';

const DIR = join(workDir(), '85-char-info/oracle');
const has = existsSync(join(DIR, 'A06-open-park.png')) && existsSync(join(DIR, 'saves/a-save00.tsg'));
const OUT = join(workDir(), '85-char-info/port-frames');
const HOME = 25; // число: провинция сеансов (своя на старте Prophecy)
const HERO_B = 287; // число: Index героя 7 сеанса B (b-game.log, maninfo)
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());

const ref = (name: string) => { const b = readFileSync(join(DIR, `${name}.png`)); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const manIn = (s: GameState, index: number): Man => {
  for (const p of s.save.game.realm.provinces.items) for (const l of p.men) for (const m of menOf(l)) if (m.index === index) return m as Man;
  throw new Error(`нет человека ${index}`);
};

/** Окно порта поверх пустого кадра и сверка с эталоном в непрозрачных пикселях окна. */
/** Прямоугольник спрайта курсора move.spn (все кадры) с горячей точкой в `at` — курсор эталона над окном (кадры наведения и щелчков
 *  по слоту): единственное, что в окне меняется не от окна. */
async function cursorRect(at: { x: number; y: number }): Promise<{ x: number; y: number; w: number; h: number }> {
  const { res } = await provRes();
  await res.load(pointerFiles());
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const fr of res.sprite(POINTER_FILE.move).sprite.frames) if (fr.width) {
    x0 = Math.min(x0, at.x + fr.x); y0 = Math.min(y0, at.y + fr.y); x1 = Math.max(x1, at.x + fr.x + fr.width); y1 = Math.max(y1, at.y + fr.y + fr.height);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export async function windowDiff(s: GameState, man: number, name: string, province = HOME, o: { shown?: number | null; cursor?: { x: number; y: number } } = {}):
  Promise<{ total: number; bad: number; first: string[] }> {
  const { res, params } = await provRes();
  const m = manIn(s, man);
  await res.load([...charPanelFiles(m), LOCALE_SDB]);
  const c: PanelCtx = { state: s, province, tribe: 0, res, values: STUB_VALUES, params, ui: panelUiIdle() };
  const f = createFrame();
  paintPanel(f, charPanel(man, o.shown ?? null), c);
  const bg = res.image(CHARPANEL_BG), r = ref(name), q = frameToRgba(f), R = CHARPANEL_RECT;
  const cur = o.cursor ? await cursorRect(o.cursor) : null;
  let total = 0, bad = 0;
  const first: string[] = [];
  for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) {
    if (bg.pixels[y * bg.width + x] === 0) continue; // прозрачная рамка alapos.raw — карта под окном
    if (cur && R.x + x >= cur.x && R.y + y >= cur.y && R.x + x < cur.x + cur.w && R.y + y < cur.y + cur.h) continue; // курсор эталона
    total++;
    const i = ((R.y + y) * 800 + R.x + x) * 4; // число: ширина кадра 800
    if (q[i] !== r.rgba[i] || q[i + 1] !== r.rgba[i + 1] || q[i + 2] !== r.rgba[i + 2]) { bad++; if (first.length < 8) first.push(`${R.x + x},${R.y + y}`); }
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${name}.png`), encodePng({ width: f.width, height: f.height, rgba: new Uint8Array(q.buffer) })); // для глаз
  return { total, bad, first };
}

describe.skipIf(!has)('окно Character Info против кадров эталона (до пикселя вне прозрачной рамки)', () => {
  const A: [string, number][] = [['A06-open-park', 1612], ['A07-open-3s', 1612], ['A12-key-c', 1612], ['A17-open-again', 1612], ['A18c-hidden-key-c', 1612]]; // число: Comm1 1612
  for (const [name, man] of A) it(`${name}: командир ${man} (a-save00)`, async () => {
    const r = await windowDiff(loadSave('85-char-info/oracle/saves/a-save00.tsg'), man, name);
    expect(r.total).toBeGreaterThan(200_000);
    expect(r.bad, `${name}: не совпало ${r.bad} из ${r.total}; первые: ${r.first.join(' ')}`).toBe(0);
  }, 120_000);
  const C: [string, number][] = [['C1-slave-win', 275], ['C2-farmer-win', 276], ['C3-sunpriest-win', 280], ['C4-swordsman-win', 281], ['C5-lama-win', 284], ['C6-archer-win', 285]]; // число: Index людей (maninfo сеанса B)
  for (const [name, man] of C) it(`${name}: человек ${man} (b-save00)`, async () => {
    const r = await windowDiff(loadSave('85-char-info/oracle/saves/b-save00.tsg'), man, name);
    expect(r.bad, `${name}: не совпало ${r.bad} из ${r.total}; первые: ${r.first.join(' ')}`).toBe(0);
  }, 120_000);
  // H2: герой 7 Koloth (консоль `hero 7 0 27`, Index 287 сеанса B) с копьём — не надето (мечнику-герою нельзя): слот 0 — large/spep
  // Alfa; щелчки по слотам только предупреждают (полоса — вне окна), окно то же
  const H: string[] = ['H2-hero7-item-win', 'H2-hero7-item-item0-click1-park', 'H2-hero7-item-item0-click2-park', 'H2-hero7-item-item1-click2-park'];
  for (const name of H) it(`${name}: герой 7 с копьём (b-save00, человек 287)`, async () => {
    const s = loadSave('85-char-info/oracle/saves/b-save00.tsg');
    const m = manIn(s, HERO_B);
    expect([m.heroId, m.items.map(i => [i.type, i.flag])]).toEqual([7, [[27, 0]]]); // число: heroId 7, предмет 27 не надет
    const r = await windowDiff(s, HERO_B, name);
    expect(r.bad, `${name}: не совпало ${r.bad} из ${r.total}; первые: ${r.first.join(' ')}`).toBe(0);
  }, 120_000);
  // Портрет панели одного: A02 (не нажат — bg/0.raw), A04 (нажат левой — bg/0b.raw, окна ещё нет) — прямоугольник портрета (655, 210)
  // 44×60 до пикселя, кроме курсора (A04: курсор над портретом в (676, 240) — рамка спрайта move.spn в этой точке не сравнивается)
  for (const [name, down] of [['A02-sel-commander', false], ['A04-pic-down', true]] as const) it(`${name}: портрет ${down ? 'нажат' : 'не нажат'}`, async () => {
    const s = loadSave('85-char-info/oracle/saves/a-save00.tsg');
    const { res, params } = await provRes();
    const c: PanelCtx = { state: s, province: HOME, tribe: 0, res, values: STUB_VALUES, params, ui: { ...panelUiIdle(), selectedMen: [1612], down: down ? CHARINFO_BUTTON : null } }; // число: Comm1 1612
    await res.load([...provincePanelFiles(c), LOCALE_SDB]);
    const f = createFrame();
    paintSide(f, c, { open: true, child: 'men' }, sidePanels(params));
    const q = frameToRgba(f), r = ref(name), P = { x: 655, y: 210, w: 44, h: 60 }; // число: портрет (0x280 + 0xf, 0x1e + 0x89 + 0x2b), размер bg
    await res.load(pointerFiles());
    const CUR = { x: Infinity, y: Infinity, w: 0, h: 0 }, at0 = { x: 676, y: 240 }; // число: курсор кадров A03/A04
    let x1 = -Infinity, y1 = -Infinity;
    for (const fr of res.sprite(POINTER_FILE.move).sprite.frames) if (fr.width) { CUR.x = Math.min(CUR.x, at0.x + fr.x); CUR.y = Math.min(CUR.y, at0.y + fr.y); x1 = Math.max(x1, at0.x + fr.x + fr.width); y1 = Math.max(y1, at0.y + fr.y + fr.height); }
    CUR.w = x1 - CUR.x; CUR.h = y1 - CUR.y;
    let bad = 0, total = 0;
    const at: string[] = [];
    for (let y = P.y; y < P.y + P.h; y++) for (let x = P.x; x < P.x + P.w; x++) {
      if (down && x >= CUR.x && y >= CUR.y && x < CUR.x + CUR.w && y < CUR.y + CUR.h) continue;
      total++;
      const i = (y * 800 + x) * 4; // число: ширина кадра
      if (q[i] !== r.rgba[i] || q[i + 1] !== r.rgba[i + 1] || q[i + 2] !== r.rgba[i + 2]) { bad++; at.push(`${x},${y}: порт ${q[i]},${q[i + 1]},${q[i + 2]} эталон ${r.rgba[i]},${r.rgba[i + 1]},${r.rgba[i + 2]}`); }
    }
    expect(total).toBeGreaterThan(1500);
    expect(bad, `${name}: не совпало ${bad} из ${total}: ${at.slice(0, 4).join('; ')}`).toBe(0);
  }, 120_000);
  // K: сеанс C без сохранения — состояния собраны кодом (states/built/feedback-85.ts): герой 7 с предметами 5 и 9 (оба надеты — K02…K06,
  // K10, K11; маска снята — K07…K09; щит снят — K12), герой 2 с масками 5 и 6 (вторая не надета — K15…K18); числа — прибавки героя и
  // предметов (= maninfo эталона). Наведение (shown) — по сценарию oracle85.py: два движения внутри слота — описание предмета, два
  // наружу — снова человека; одно движение и щелчок описание не меняют. Курсор эталона над окном (наведение, щелчок) — его
  // прямоугольник move.spn не сравнивается (горячая точка — из oracle85.py: hover — середина слота + (3, 3), щелчок — середина слота).
  const SLOT = [{ x: 375, y: 177 }, { x: 497, y: 177 }], HOVER = SLOT.map(p => ({ x: p.x + 3, y: p.y + 3 })); // число: ITEM oracle85.py, второе движение +3
  const K: [string, string, number | null, { x: number; y: number } | undefined][] = [
    ['K02-hero7-win', 'fb85-hero7-items', null, undefined],
    ['K03-item0-hover2', 'fb85-hero7-items', 0, HOVER[0]], // DESC_MI_MDL
    ['K04-item0-leave2', 'fb85-hero7-items', null, undefined],
    ['K05-item1-hover2', 'fb85-hero7-items', 1, HOVER[1]], // DESC_MI_SI
    ['K06-item1-leave2', 'fb85-hero7-items', null, undefined],
    ['K07-item0-down', 'fb85-hero7-maskoff', null, SLOT[0]], // нажатие — маска снята, Defense 56
    ['K08-item0-up', 'fb85-hero7-maskoff', null, SLOT[0]], // отпускание — ничего
    ['K09-item0-off-park', 'fb85-hero7-maskoff', null, undefined],
    ['K10-item0-on-park', 'fb85-hero7-items', null, undefined], // второй щелчок — надета
    ['K11-item1-rclick-park', 'fb85-hero7-items', null, undefined], // правый щелчок — ничего
    ['K12-item1-off-park', 'fb85-hero7-half', null, undefined], // щит снят
    ['K15-hero2-win', 'fb85-hero2-masks', null, undefined],
    ['K16-item1-hover2', 'fb85-hero2-masks', 1, HOVER[1]], // DESC_MI_MP
    ['K17-item1-click', 'fb85-hero2-masks', 1, SLOT[1]], // «another of this type» — в полосе, окно то же
    ['K18-park', 'fb85-hero2-masks', null, undefined],
  ];
  for (const [name, state, shown, cursor] of K) it(`${name}: ${state}${shown !== null ? `, описание предмета слота ${shown}` : ''}${cursor ? ', курсор над окном' : ''}`, async () => {
    const s = await cat.find(e => e.id === `built/${state}`)!.load(src);
    const man = [...s.save.game.realm.provinces.items[HOME]!.men.flatMap(menOf)].find(m => m.unkF8 & 0x80)!.index; // число: бит выделения
    const r = await windowDiff(s, man, name, HOME, { shown, cursor });
    expect(r.total).toBeGreaterThan(200_000);
    expect(r.bad, `${name}: не совпало ${r.bad} из ${r.total}; первые: ${r.first.join(' ')}`).toBe(0);
  }, 120_000);
  // Панель одного под окном не обновляется (её дети перерисовываются на событии 0x40 — cVOMagicItemPanel::vslot2 0x80d2a20 и др., а его
  // под модальным окном получает только окно): у эталона боковая панель K09 (маска снята, Defense 56) и K12 (щит снят) — та же, что
  // K02 (открытие), а K13 (окно закрыто) — уже по состоянию. Порт: PanelUi.frozenMan — снимок на открытии (app/panels/windows.ts).
  // Сверка с эталоном — рамки предметов (mibor с кнопкой, FUN_080d2430: (0, 0) и (0x46, 0) от (0x16, 0xcf) панели одного) до пикселя;
  // вся панель порта под окном (снимок) = панель на открытии.
  const sideOf = async (state: string, frozen: string | null) => {
    const s = await cat.find(e => e.id === `built/${state}`)!.load(src), man = [...s.save.game.realm.provinces.items[HOME]!.men.flatMap(menOf)].find(m => m.unkF8 & 0x80)!; // число: бит выделения
    const { res, params } = await provRes();
    let fz = {};
    if (frozen) { const s0 = await cat.find(e => e.id === `built/${frozen}`)!.load(src), m0 = manIn(s0, man.index); fz = { frozenMan: { man: man.index, cur: m0.cur, max: m0.max, xp: m0.xp, flags: m0.items.map(i => i.flag) } }; }
    const c: PanelCtx = { state: s, province: HOME, tribe: 0, res, values: STUB_VALUES, params, ui: { ...panelUiIdle(), selectedMen: [man.index], ...fz } };
    await res.load([...provincePanelFiles(c), LOCALE_SDB]);
    const f = createFrame();
    paintSide(f, c, { open: true, child: 'men' }, sidePanels(params));
    return { q: frameToRgba(f), mibor: res.image(MIBOR) };
  };
  const SIDE = { x: 640, y: 0x1e, w: 160, h: 570 }; // число: боковая панель (0x280, 0x1e), до низа кадра
  const diff = (a: Uint8Array | Uint8ClampedArray, b: Uint8Array | Uint8ClampedArray, R: { x: number; y: number; w: number; h: number }) => {
    let bad = 0;
    for (let y = R.y; y < R.y + R.h; y++) for (let x = R.x; x < R.x + R.w; x++) { const i = (y * 800 + x) * 4; if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) bad++; } // число: ширина кадра
    return bad;
  };
  it('эталон: боковая панель под окном — как на открытии (K02 = K09 = K12), после закрытия — по состоянию (K13 ≠ K12)', () => {
    const k02 = ref('K02-hero7-win').rgba;
    for (const n of ['K07-item0-down', 'K09-item0-off-park', 'K10-item0-on-park', 'K12-item1-off-park']) expect(diff(k02, ref(n).rgba, SIDE), n).toBe(0);
    expect(diff(ref('K12-item1-off-park').rgba, ref('K13-closed').rgba, SIDE)).toBeGreaterThan(0);
  });
  for (const [name, state, frozen] of [['K09-item0-off-park', 'fb85-hero7-maskoff', 'fb85-hero7-items'], ['K12-item1-off-park', 'fb85-hero7-half', 'fb85-hero7-items'], ['K13-closed', 'fb85-hero7-half', null]] as const)
    it(`${name}: панель одного ${frozen ? 'под окном — снимок на открытии' : 'после закрытия — по состоянию'}; рамки предметов до пикселя`, async () => {
      const { q, mibor } = await sideOf(state, frozen), r = ref(name).rgba;
      for (const dx of [0, 0x46]) expect(diff(q, r, { x: SIDE.x + ITEMS_AT.x + dx, y: SIDE.y + ITEMS_AT.y, w: mibor.width, h: mibor.height }), `${name} рамка ${dx}`).toBe(0); // число: рамки (0, 0), (0x46, 0)
      if (frozen) expect(diff(q, (await sideOf(frozen, null)).q, SIDE), `${name}: снимок = панель на открытии`).toBe(0);
      else expect(diff(q, (await sideOf(state, 'fb85-hero7-items')).q, SIDE)).toBeGreaterThan(0);
    }, 120_000);
});
