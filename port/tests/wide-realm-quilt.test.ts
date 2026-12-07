// Этап 57 (stages/57-realm-wide/out/differences.md, perf.md): камень боков широкого Realm — синтез лоскутами (synth.ts).
// Проверяется: синтез детерминирован (повтор — тот же хэш; зерно — другое; по шагам с любой нарезкой — те же пиксели); бок не
// зеркален сам себе, левый не копия правого; шов с краем картинки не резче обычного соседства столбцов в настоящем камне;
// время сборки — с запасом; сессия собирает камень заранее, кусками, один раз; пока не готов — Realm с чёрными полями.
import { beforeAll, describe, expect, it } from 'vitest';
import { centerShift, REALM_FILL } from '../src/app/web-mode.ts';
import { AppSession } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { Resources } from '../src/view/resources.ts';
import { buildQuiltStone, buildRealmWide, buildRealmWideSteps, quiltStoneSteps, realmWideFiles, type QuiltStone, type RealmWide } from '../src/view/realm/wide.ts';
import { rng } from '../src/view/realm/synth.ts';
import type { Frame } from '../src/view/index.ts';

const spec = REALM_FILL.wide;
const MAP_H = 546; // число: высота terkep.raw
const lum = (p: number): number => (p >> 11) * 2 + ((p >> 5) & 63) + (p & 31) * 2; // число: каналы 565 к общей шкале
let res: Resources;
let qs: QuiltStone;
let buildMs = 0;

function hashSide(f: (d: number, r: number) => number, n: number): number {
  let h = 2166136261; // число: FNV-1a
  for (let r = 0; r < MAP_H; r++) for (let d = 0; d < n; d++) h = Math.imul(h ^ f(d, r), 16777619) >>> 0; // число: FNV-1a
  return h;
}

beforeAll(async () => {
  res = new Resources(diskFiles());
  await res.load(realmWideFiles());
  const t0 = performance.now();
  qs = buildQuiltStone(res, spec)!;
  buildMs = performance.now() - t0;
}, 60_000); // число: мс на загрузку

describe('ГСЧ', () => {
  it('ГСЧ: то же зерно — та же последовательность, другое — другая', () => {
    const a = rng(57), b = rng(57), c = rng(58); // число: зёрна
    const sa = Array.from({ length: 8 }, a), sb = Array.from({ length: 8 }, b), sc = Array.from({ length: 8 }, c); // число: длина
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    for (const v of sa) expect(v >= 0 && v < 1).toBe(true);
  });
});

describe('синтез камня', () => {
  it('нет terkep.raw — null', () => {
    expect(buildQuiltStone(new Resources(diskFiles()), spec)).toBeNull();
  });

  it('детерминирован: повторная сборка — тот же хэш; другое зерно — другой камень', () => {
    const again = buildQuiltStone(res, spec)!;
    expect(hashSide(again.left, qs.maxSide)).toBe(hashSide(qs.left, qs.maxSide));
    expect(hashSide(again.right, qs.maxSide)).toBe(hashSide(qs.right, qs.maxSide));
    const other = buildQuiltStone(res, { ...spec, quilt: { ...spec.quilt, params: { ...spec.quilt.params, seed: spec.quilt.params.seed + 7 } } })!; // число: другое зерно
    expect(hashSide(other.left, qs.maxSide)).not.toBe(hashSide(qs.left, qs.maxSide));
  });

  it('левый бок — не копия и не отражение правого', () => {
    let same = 0, n = 0;
    for (let r = 0; r < MAP_H; r += 3) for (let d = 0; d < qs.maxSide; d += 3) { n++; if (qs.left(d, r) === qs.right(d, r)) same++; } // число: подвыборка
    expect(same / n).toBeLessThan(0.1); // число: доля совпадений
  });

  it('бок не зеркален сам себе: ни около одной оси столбцы не повторяются отражённо', () => {
    for (const side of [qs.left, qs.right]) {
      const col = (d: number, r: number): number => lum(side(d, r));
      // обычная разность двух столбцов на расстоянии 40 пикс.
      let typ = 0, tn = 0;
      for (let d = 0; d + 40 < qs.maxSide; d += 5) for (let r = 0; r < MAP_H; r += 2) { typ += Math.abs(col(d, r) - col(d + 40, r)); tn++; } // число: шаг, подвыборка
      typ /= tn;
      for (let a = 8; a + 8 < qs.maxSide; a++) { // число: полоса у оси
        let e = 0, m = 0;
        for (let k = 0; k < 8; k++) for (let r = 0; r < MAP_H; r += 2) { e += Math.abs(col(a - k, r) - col(a + 1 + k, r)); m++; } // число: подвыборка
        expect(e / m).toBeGreaterThan(typ * 0.3); // число: зеркало дало бы ≈ 0
      }
    }
  });

  it('шов у края картинки не резче соседства столбцов в настоящем камне', () => {
    const W = 1440, wide = buildRealmWide(res, spec, W, 600, qs)!; // число: наибольшая ширина, высота кадра
    const bg: Frame = wide.bg, cx = wide.cx;
    // строки карты — между верхней полосой и нижней: берём середину (строки 100…440 кадра) — там нет рамок MAP_FRAME
    const pair = (x: number): number => { let e = 0, n = 0; for (let y = 100; y < 440; y++) { e += Math.abs(lum(bg.px[y * W + x]) - lum(bg.px[y * W + x + 1])); n++; } return e / n; }; // число: строки
    let typ = 0, tn = 0;
    for (let x = cx + 40; x < cx + 90; x++) { typ += pair(x); tn++; } // число: настоящий камень левой кромки terkep
    for (let x = cx + 800 - 90; x < cx + 800 - 40; x++) { typ += pair(x); tn++; } // число: то же справа
    typ /= tn;
    const O = qs.overlap;
    for (let x = cx - O - 4; x < cx + O + 4; x++) expect(pair(x)).toBeLessThan(typ * 1.6); // число: запас к обычному
    for (let x = cx + 800 - O - 4; x < cx + 800 + O + 4; x++) expect(pair(x)).toBeLessThan(typ * 1.6); // число: то же
  });

  it('сборка — один раз, время с запасом', () => {
    expect(buildMs).toBeLessThan(5000); // число: мс, с большим запасом (замер в spike.md)
  });
});

describe('сборка по шагам и в сессии', () => {
  it('по шагам — те же пиксели, что сразу; шагов много (куски между кадрами)', () => {
    const g = quiltStoneSteps(res, spec);
    let n = 0, r = g.next();
    for (; !r.done; r = g.next()) n++;
    expect(n).toBeGreaterThan(100); // число: лоскутов на бок ~84 — куски мелкие
    expect(hashSide(r.value.left, qs.maxSide)).toBe(hashSide(qs.left, qs.maxSide));
    expect(hashSide(r.value.right, qs.maxSide)).toBe(hashSide(qs.right, qs.maxSide));
  });

  it('сессия: камень собирается заранее (с меню), кусками; пока не готов — Realm с чёрными полями; готов — тот же камень', async () => {
    const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    a.resize(1422); // число: W окна 2560×1080
    a.realmFill = 'wide';
    a.render(); // меню: сборка начинается (terkep.raw догружается)
    await a.res.load(realmWideFiles());
    a.render();
    const st = a.quiltStats;
    for (let i = 0; i < 2000 && st.wallMs === 0; i++) await new Promise(r => setTimeout(r, 1)); // число: ждать конца сборки
    expect(st.wallMs).toBeGreaterThan(0);
    expect(st.slices).toBeGreaterThan(3); // число: не одним куском
    expect(st.busyMs / st.slices).toBeLessThan(200); // число: мс — кусок короткий (в среднем; холодный JIT — с запасом)
    const q = (a as unknown as { quiltStone: QuiltStone }).quiltStone;
    expect(hashSide(q.left, qs.maxSide)).toBe(hashSide(qs.left, qs.maxSide));
  });

  it('сессия: Realm до готовности камня — чёрные поля, после — широкий (без ожидания в кадре)', async () => {
    const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    a.resize(1066); // число: W окна 1280×720
    a.realmFill = 'wide';
    await a.res.load(realmWideFiles());
    (a.shell as { screen: string }).screen = 'realm'; // вид экрана Realm без партии — только для проверки полей
    const side = (): number => { const f = a.render(); let n = 0; for (let y = 100; y < 400; y++) for (let x = 0; x < centerShift(1066) - 30; x++) if (f.px[y * f.width + x]) n++; return n; }; // число: строки и столбцы камня
    const black = side(); // первый кадр: сборка только начата — полей нет, рисуется сразу
    expect(black).toBe(0);
    await a.realmReady();
    expect(side()).toBeGreaterThan(0);
  });

  it('широкий фон по шагам — тот же, что сразу', () => {
    const g = buildRealmWideSteps(res, spec, 1066, 600, qs); // число: W; высота кадра
    let n = 0, r = g.next();
    for (; !r.done; r = g.next()) n++;
    expect(n).toBeGreaterThan(5); // число: шагов
    const a = r.value!, b = buildRealmWide(res, spec, 1066, 600, qs)!; // число: то же
    expect(a.bg.px.join() === b.bg.px.join() && a.zone.join() === b.zone.join() && a.dst.join() === b.dst.join()).toBe(true);
  });

  it('сессия: широкий фон собирается заранее (с меню, после камня), кусками; смена ширины — заново; Realm до конца — достраивает сразу', async () => {
    type In = { realmWideBg: { key: string; wide: RealmWide | null } | null; realmBgJob: { key: string } | null };
    const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    const s = a as unknown as In;
    a.resize(1066); // число: W окна 1920×1080
    a.realmFill = 'wide';
    await a.res.load(realmWideFiles());
    await a.realmReady();
    a.render(); // меню: камень готов — начата сборка фона на 1066
    expect(s.realmBgJob?.key).toBe('1066');
    expect(s.realmWideBg).toBeNull();
    for (let i = 0; i < 2000 && s.realmBgJob; i++) await new Promise(r => setTimeout(r, 1)); // число: ждать конца сборки
    expect(s.realmWideBg?.key).toBe('1066');
    expect(s.realmWideBg?.wide?.w).toBe(1066); // число: то же
    // смена ширины: сборка заново; Realm сразу — достраивается в кадре, сборка снята
    a.resize(1422); a.render(); // число: W окна 2560×1080
    expect(s.realmBgJob?.key).toBe('1422');
    (a.shell as { screen: string }).screen = 'realm'; // вид экрана Realm без партии — только для проверки фона
    a.render();
    expect(s.realmBgJob).toBeNull();
    expect(s.realmWideBg?.wide?.w).toBe(1422); // число: то же
    a.resize(1066); a.render(); // число: то же
    expect(s.realmWideBg?.wide?.w).toBe(1066); // на Realm — сразу
  });
});
