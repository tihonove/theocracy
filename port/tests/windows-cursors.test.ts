// Рамка выделения и курсоры провинции (этап 14, кусок В; критерии 9, 10): src/view/panels/windows/selbox.ts (cProvince::Paint
// 0x81d93b0), src/app/panels/cursors.ts (FUN_081e76e0), notes/windows-cursors.md.
// Кадры эталона: сценарии drag-new (новая партия) и drag-s3-built (s3-built, своя провинция) прогоняются на AppSession кадр в
// кадр. Провинция под рамкой живёт (люди ходят, Д-39) — сверяются: (1) пиксели цвета SELECTBOX в окне карты — то же
// множество, что у эталона; (2) непрозрачные пиксели указателя (вид и кадр анимации нажатия) — 100 %.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createFrame, frameToRgba, rgb565, type Rect } from '../src/view/index.ts';
import { paintSelectBox } from '../src/view/panels/windows/index.ts';
import { mapWindow } from '../src/view/province/index.ts';
import { canAttack, paintProvincePointer, pointerFiles, provincePointerOf, spellTargetOf, type ProvPointer } from '../src/app/panels/cursors.ts';
import { CASTES, loadGame, type Man } from '../src/core/index.ts';
import { screenFromState } from '../src/view/province/index.ts';
import { realmPanelFrame } from './lib/realm-panel-frames.ts';
import { replay, setDir } from './lib/realm-replay.ts';
import { shellRes } from './lib/shell-frames.ts';
import { readFileSync } from 'node:fs';
import { workDir } from './lib/data.ts';
import { withForeigners } from './lib/windows.ts';

const BOX = rgb565(48, 48, 192); // число: SELECTBOX_R/G/B selap.txt (значения по умолчанию; тест ниже берёт из параметров)

describe('рамка выделения: раскладка по коду (cProvince::Paint 0x81d93b0)', () => {
  it('две вложенные рамки толщиной 1 = 2 пикс.; 80×70 → 296 + 288 пикселей ✅ (кадр drag-a: 584)', () => {
    const f = createFrame();
    paintSelectBox(f, { x: 300, y: 380, w: 80, h: 70 }, { x: 0, y: 0, w: 800, h: 600 }, [48, 48, 192]); // число: рамка кадра drag-a
    expect(f.px.filter(c => c === BOX).length).toBe(584);
    expect(f.px[380 * 800 + 300]).toBe(BOX);
    expect(f.px[381 * 800 + 301]).toBe(BOX);
    expect(f.px[382 * 800 + 302]).not.toBe(BOX);
    expect(f.px[449 * 800 + 379]).toBe(BOX);
    expect(f.px[450 * 800 + 380]).not.toBe(BOX);
  });
  it('отсечение окном карты; нулевая ширина — нет рамки; маленькая (1×1) — один пиксель', () => {
    const f = createFrame();
    paintSelectBox(f, { x: 10, y: 10, w: 100, h: 100 }, { x: 50, y: 50, w: 100, h: 100 }, [48, 48, 192]); // число: рамка частично вне окна
    expect(f.px[10 * 800 + 10]).not.toBe(BOX);
    expect(f.px[50 * 800 + 109]).toBe(BOX);
    const g = createFrame();
    paintSelectBox(g, { x: 10, y: 10, w: 0, h: 5 }, { x: 0, y: 0, w: 800, h: 600 }, [48, 48, 192]); // число: w = 0
    expect(g.px.some(c => c === BOX)).toBe(false);
  });
});

describe('курсоры провинции: выбор по ситуации (FUN_081e76e0) 📖', async () => {
  const { res } = await shellRes();
  const st = withForeigners(loadGame(new Uint8Array(readFileSync(join(workDir(), '5-core/saves/s3-built/X.tsg')))), 25, 1, 3); // число: провинция 25, племя 1
  await res.load([...(await import('../src/view/province/index.ts')).screenFiles(st.save.game.realm.provinces.items[25])]);
  const sc = screenFromState(st, 25); // число: провинция 25
  const own = sc.province.men[0].singles.concat(sc.province.men[0].groups.flatMap(g => [g.leader, ...g.members]));
  const pick = (k: ProvPointer | null, sel: number[], pointer = { x: 400, y: 300 }, mouse = 0, drag: Rect | null = null) => // число: точка середины экрана
    expect(provincePointerOf(res, { screen: sc, pointer, selected: sel, mouse, drag, state: st })).toBe(k);
  it('вне окна карты, рамка ≥ 10×10, режим выбора точки (2…4) — move / lens; mouseState 1 — patrol', () => {
    pick('move', [], { x: 400, y: 5 }); // число: верхняя полоса
    pick('move', [own[0].index], undefined, 0, { x: 0, y: 0, w: 10, h: 10 }); // число: порог ближнего вида
    pick('lens', [], undefined, 2); // число: mouseState 2
    pick('patrol', [], undefined, 1); // число: mouseState 1
    pick(null, [], undefined, 5); // число: mouseState > 4 — не трогать
  });
  it('своих выбранных нет — move2 (тот же move.spn); воины и вампиры — «может бить» / тип цели 2', () => {
    pick('move2', []);
    const by = (n: string) => ({ caste: CASTES.indexOf(n) }) as Man;
    expect(canAttack(by('Spearman'))).toBe(true);
    expect(canAttack(by('Farmer'))).toBe(false);
    expect(spellTargetOf(by('Vampire'))).toBe(2);
    expect(spellTargetOf(by('Farmer'))).toBe(0);
  });
});

// ---------------------------------------------------------------- кадры эталона
const hasSet = (s: string) => existsSync(join(setDir(s), 'run.json'));

/** Маска непрозрачных пикселей указателя в точке. */
function pointerMask(res: Parameters<typeof paintProvincePointer>[1], kind: ProvPointer, x: number, y: number, frame: number): Uint8Array {
  const f = createFrame();
  f.px.fill(1);
  paintProvincePointer(f, res, kind, x, y, frame);
  return Uint8Array.from(f.px, c => (c !== 1 ? 1 : 0));
}

describe('кадры эталона: рамка выделения и указатель (drag-new, drag-s3-built)', () => {
  for (const set of ['drag-new', 'drag-s3-built']) {
    it.skipIf(!hasSet(set))(`${set}: рамка — то же множество пикселей SELECTBOX, указатель — 100 %`, async () => {
      const got: string[] = [];
      await replay(set, s => {
        if (s.name === 'province' || s.name.startsWith('edge-') || s.name === 'far') return; // без рамки и особых указателей; edge-* — указатель у края (прокрутка)
        const ref = realmPanelFrame(set, s.name), mine = frameToRgba(s.frame);
        const prov = s.app.shell.prov!, win = mapWindow(prov.panel), p = s.app.shell.pointer;
        const kind = s.app.shell.provPointer ?? 'move';
        const mask = pointerMask(s.app.res, kind, p.x, p.y, s.app.shell.cursor.frame);
        const isBox = (a: ArrayLike<number>, i: number) => a[i] === 49 && a[i + 1] === 48 && a[i + 2] === 197; // число: 565 (6, 12, 24) → 8 бит
        let boxRef = 0, boxMine = 0, diff = 0, ptr = 0, ptrDiff = 0;
        for (let k = 0; k < mask.length; k++) if (mask[k]) {
          const i = k * 4; // число: RGBA
          ptr++; if (mine[i] !== ref.rgba[i] || mine[i + 1] !== ref.rgba[i + 1] || mine[i + 2] !== ref.rgba[i + 2]) ptrDiff++;
        }
        for (let y = win.y; y < win.y + win.h; y++) for (let x = win.x; x < win.x + win.w; x++) {
          const k = y * 800 + x, i = k * 4; // число: RGBA
          if (mask[k]) continue;
          const a = isBox(ref.rgba, i), b = isBox(mine, i);
          if (a) boxRef++;
          if (b) boxMine++;
          if (a !== b) diff++;
        }
        expect(diff, `${set}/${s.name}: рамка (эталон ${boxRef}, порт ${boxMine})`).toBe(0);
        expect(ptrDiff, `${set}/${s.name}: указатель ${kind} кадр ${s.app.shell.cursor.frame}`).toBe(0);
        expect(ptr).toBeGreaterThan(0);
        got.push(`${s.name}:${boxRef}`);
      });
      if (process.env.THEO_LIST_SHOTS) console.log(set, got.join(' '));
      for (const n of ['drag-a', 'drag-b', 'drag-small', 'drag-back', 'far-drag']) expect(got.find(g => g.startsWith(n + ':'))?.split(':')[1], n).not.toBe('0');
      for (const n of ['drag-released', 'far-released']) expect(got.find(g => g.startsWith(n + ':'))?.split(':')[1], n).toBe('0');
    }, 120000);
  }
});

// Особые указатели (набор cursors-new: новая партия; выбран свой мечник / вампир, чужие — консолью эталона): сверка
// непрозрачных пикселей спрайта указателя в точке мыши. cur-no — весь путь на AppSession (клик по мечнику, наведение).
const SPECIAL: [string, ProvPointer, number, number][] = [
  ['cur-no', 'no', 60, 50], ['cur-attack', 'attack', 400, 420], ['cur-lens', 'lens', 400, 300], // число: точки сценария
  // spellcast не воспроизвёлся: вампир, созданный консолью `man vampire 0 1`, кликом не выделился (на кадре его нет у (600, 400)) —
  // выделения нет → move2 (тот же move.spn); spellcast остаётся 📖 (out/assumptions.md, «Окна»)
  ['cur-spell', 'move2', 400, 420], // число: точка сценария
];
describe('кадры эталона: особые указатели провинции (cursors-new)', () => {
  it.skipIf(!hasSet('cursors-new'))('cur-no на AppSession: выбран мечник, клетка непроходима — no.spn, 100 % пикселей указателя', async () => {
    let seen = false;
    await replay('cursors-new', s => {
      if (s.name !== 'cur-no') return;
      expect(s.app.shell.provPointer).toBe('no');
      const ref = realmPanelFrame('cursors-new', 'cur-no'), mine = frameToRgba(s.frame);
      const mask = pointerMask(s.app.res, 'no', 60, 50, 0); // число: точка сценария
      let n = 0, bad = 0;
      for (let k = 0; k < mask.length; k++) if (mask[k]) { n++; const i = k * 4; if (mine[i] !== ref.rgba[i] || mine[i + 1] !== ref.rgba[i + 1] || mine[i + 2] !== ref.rgba[i + 2]) bad++; } // число: RGBA
      expect(n).toBeGreaterThan(100); // число: спрайт no.spn 28×28
      expect(bad).toBe(0);
      seen = true;
    }, undefined, 'cur-no', true); // этап 50 (п. 12): паузы — с кадром провинции (выделение — трубой)
    expect(seen).toBe(true);
  }, 60000);
  for (const [name, kind, x, y] of SPECIAL) {
    it.skipIf(!hasSet('cursors-new'))(`${name}: спрайт ${kind} в точке мыши (${x}, ${y})`, async () => {
      const { res } = await shellRes();
      await res.load(pointerFiles());
      const ref = realmPanelFrame('cursors-new', name);
      const f = createFrame();
      paintProvincePointer(f, res, kind, x, y, 0);
      const mine = frameToRgba(f), mask = pointerMask(res, kind, x, y, 0);
      // spellcast: вторая картинка — сложением с фоном (фон провинции живой) — сверяются пиксели первой, не тронутые второй
      const addMask = kind === 'spellcast' ? addPixels(res, x, y) : null;
      let n = 0, bad = 0;
      for (let k = 0; k < mask.length; k++) if (mask[k] && !addMask?.[k]) { n++; const i = k * 4; if (mine[i] !== ref.rgba[i] || mine[i + 1] !== ref.rgba[i + 1] || mine[i + 2] !== ref.rgba[i + 2]) bad++; } // число: RGBA
      if (process.env.THEO_LIST_SHOTS) console.log(name, kind, n, bad);
      expect(n).toBeGreaterThan(50); // число: непрозрачных пикселей спрайта
      expect(bad).toBe(0);
    });
  }
});

/** Пиксели второй картинки spellcast (spellcast_add.spn, сложение). */
function addPixels(res: Awaited<ReturnType<typeof shellRes>>['res'], x: number, y: number): Uint8Array {
  const f = createFrame(); f.px.fill(0);
  const a = res.sprite('data/pointer/spellcast_add.spn'), fa = a.sprite.frames[0];
  for (let yy = 0; yy < fa.height; yy++) for (let xx = 0; xx < fa.width; xx++) {
    const X = x + fa.x + xx, Y = y + fa.y + yy;
    if (fa.pixels[yy * fa.width + xx] && X >= 0 && Y >= 0 && X < 800 && Y < 600) f.px[Y * 800 + X] = 1; // число: экран 800×600
  }
  return Uint8Array.from(f.px);
}
