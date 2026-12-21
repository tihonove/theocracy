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
import { charPanel, charPanelFiles, CHARINFO_BUTTON, CHARPANEL_BG, CHARPANEL_RECT, paintPanel, paintSide, panelUiIdle, provincePanelFiles, sidePanels, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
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
export async function windowDiff(s: GameState, man: number, name: string, province = HOME): Promise<{ total: number; bad: number; first: string[] }> {
  const { res, params } = await provRes();
  const m = manIn(s, man);
  await res.load([...charPanelFiles(m), LOCALE_SDB]);
  const c: PanelCtx = { state: s, province, tribe: 0, res, values: STUB_VALUES, params, ui: panelUiIdle() };
  const f = createFrame();
  paintPanel(f, charPanel(man), c);
  const bg = res.image(CHARPANEL_BG), r = ref(name), q = frameToRgba(f), R = CHARPANEL_RECT;
  let total = 0, bad = 0;
  const first: string[] = [];
  for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) {
    if (bg.pixels[y * bg.width + x] === 0) continue; // прозрачная рамка alapos.raw — карта под окном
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
  // K: сеанс C без сохранения — состояние собрано кодом (built/fb85-hero7-items: герой 7, предметы 5 и 9 надеты, числа maninfo)
  for (const name of ['K02-hero7-win', 'K06-item1-leave2', 'K10-item0-on-park']) it(`${name}: герой 7 с предметами 5 и 9 (built/fb85-hero7-items)`, async () => {
    const s = await cat.find(e => e.id === 'built/fb85-hero7-items')!.load(src);
    const man = [...s.save.game.realm.provinces.items[HOME]!.men.flatMap(menOf)].find(m => m.unkF8 & 0x80)!.index; // число: бит выделения
    const r = await windowDiff(s, man, name);
    expect(r.bad, `${name}: не совпало ${r.bad} из ${r.total}; первые: ${r.first.join(' ')}`).toBe(0);
  }, 120_000);
});
