// Этап 70 (замечание человека 38: «немного мяса и побольше кукурузы, ламы, всем не хватает еды, а мясо копится»):
// пища провинции — Province_EatHealBirth 0x81db7e0 (stages/4-balance/out/balance/food.md; разбор —
// stages/70-food/out/research.md).
//  1. Правило выбора еды и случай человека в порте (без эталона): люди («оба») едят мясо, только если кукуруза·CORNSTRENGTH <
//     мясо·MEATSTRENGTH; ламы — только кукурузу; съедается не больше 1 единицы в сутки и только при сытости < 130.
//  2. Сцены против записей эталона (stages/70-food/src/food_oracle.py; work/70-food/scenes/<сцена>/; манифест
//     stages/70-food/out/manifest-food.sha256): порт от before.tsg по вехам эталона, сравнение полей экономики (как этап 7)
//     и посуточная трасса из памяти эталона (запас кукурузы/мяса, люди/ламы: число, Σ сытости, голодных, пустых желудков).
//     Нет записей в work/ — сверка пропускается (факты правила проверяются всегда).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CASTES, formatDay, loadGame, menOf, readSave, resolveModules, startNewGame, stepInPlace, type GameState } from '../src/core/index.ts';
import { chooseFood, foodBalance, MSG } from '../src/economy/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { parseManifest } from '../src/platform/files.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { buildFood70, FOOD70_PROV as PROV, FOOD70_SCENES, FOOD70_STATES, lamaStats } from '../states/built/food-70.ts';
import { gameFile, workDir } from './lib/data.ts';
import { compareEconomy, newbornsSeen, runDaysWithBirths, selapParams, showDiff } from './lib/economy-oracle.ts';

const params = selapParams();
const mods = resolveModules({ economy: 'original' }, REGISTRY);
const LAMA = CASTES.indexOf('Lama');
const HUNGRY = 100; // число: Man_IsHungry — 250 − 120 − 20·3/2 (food.md), для подсчёта голодных в срезе
const DOING_DYING = 2, DOING_GHOST = 10, CASTE_ITEM = 5; // число: cMan.doing «умирает»/«призрак», каста cMitemObj

/** Срез суток как трасса эталона (food_oracle.py food_watch): запас построек 25 по 7 ресурсам; живые люди племени 0 по
 *  группам «люди»/«ламы»: [число, Σ сытости, голодных (< 100), пустых желудков]. */
function watch(s: GameState): { stock: number[]; men: Record<string, number[]> } {
  const p = s.save.game.realm.provinces.items[PROV];
  const stock = new Array<number>(7).fill(0); // число: ресурсов
  for (const b of p.buildings) b.stock.forEach((x, r) => { stock[r] += x; });
  const men: Record<string, number[]> = {};
  for (const m of menOf(p.men[0])) {
    if (m.cur[0] <= 0 || m.doing === DOING_DYING || m.doing === DOING_GHOST || m.casteField === CASTE_ITEM) continue;
    const o = (men[m.casteField === LAMA ? 'lamas' : 'people'] ??= [0, 0, 0, 0]);
    o[0]++; o[1] += m.food; o[2] += m.food < HUNGRY ? 1 : 0; o[3] += m.food === 0 ? 1 : 0;
  }
  return { stock, men };
}

/** Порт: n суток Realm (сутки за кадр); посуточные срезы и сообщения провинции (код → сутки). */
function runPort(s: GameState, n: number): { days: Map<number, ReturnType<typeof watch>>; msgs: Map<number, number[]> } {
  const days = new Map<number, ReturnType<typeof watch>>(), msgs = new Map<number, number[]>();
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, params);
  const end = s.save.game.realm.day + n;
  while (s.save.game.realm.day < end) {
    const ev = stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, params); // число: мс → мкс
    for (const e of ev) if (e.type === 'economyMessage') (msgs.get(e.code) ?? msgs.set(e.code, []).get(e.code)!).push(s.save.game.realm.day);
    days.set(s.save.game.realm.day, watch(s));
  }
  return { days, msgs };
}

const newGame = (): GameState => startNewGame(loadGame(gameFile('data/campaign/init.dat')));
const scene = (id: string): GameState => buildFood70(newGame(), FOOD70_SCENES[id], mods, params);

describe('правило выбора еды (Province_EatHealBirth 0x81db7e0; food.md) 📖 ✅ famine этапа 28: кукуруза ≈ 2·мясо', () => {
  it('«оба» (люди): мясо, только если кукуруза·60 < мясо·120; иначе кукуруза; нет кукурузы — мясо; лама — только кукуруза', () => {
    expect(params.CORNSTRENGTH).toBe(60); // число: selap CORNSTRENGTH
    expect(params.MEATSTRENGTH).toBe(120); // число: selap MEATSTRENGTH
    const both = 2, corn = 0, meat = 1; // число: Diet «оба» и ресурсы
    expect(chooseFood(both, 600, 0, params)).toBe(corn);
    expect(chooseFood(both, 600, 299, params)).toBe(corn); // 600·60 = 36000 ≥ 299·120 = 35880
    expect(chooseFood(both, 600, 300, params)).toBe(corn); // 36000 < 36000 — нет: при равенстве кукуруза
    expect(chooseFood(both, 600, 301, params)).toBe(meat);
    expect(chooseFood(both, 0, 1, params)).toBe(meat);
    expect(chooseFood(0, 0, 500, params)).toBe(null); // лама без кукурузы голодает при любом мясе
    expect(chooseFood(1, 500, 0, params)).toBe(null); // ягуар без мяса — тоже
  });
});

describe('случай человека (замечание 38) в порте: мясо копится, окно еды красное — так у оригинала', () => {
  it('human: фермы 4+4, ранчо 2, 10 лам, кукуруза 600 — за 200 суток мясо 0 → больше, кукуруза убывает, все сыты', () => {
    const s = scene('human');
    const [people, lamas] = foodBalance(s.save.game.realm.provinces.items[PROV], params);
    expect(people).toBeLessThan(1); // строка людей красная: выработка < потребности
    expect(lamas).toBeLessThan(1); // строка лам красная
    const r = runPort(s, 200); // число: сутки
    const first = [...r.days.values()][0], last = [...r.days.values()].at(-1)!;
    console.log(`human: окно еды люди ${people.toFixed(3)}, ламы ${lamas.toFixed(3)}; кукуруза ${first.stock[0]} → ${last.stock[0]}, ` +
      `мясо ${first.stock[1]} → ${last.stock[1]}; голодных ${JSON.stringify(last.men)}`);
    expect(last.stock[1]).toBeGreaterThan(first.stock[1]); // мясо копится
    expect(last.stock[0]).toBeLessThan(first.stock[0]); // кукуруза убывает
    expect(last.stock[0]).toBeGreaterThanOrEqual(2 * last.stock[1]); // пока кукурузы ≥ 2·мясо, люди едят кукурузу
    expect(last.men.people[2] + last.men.lamas[2]).toBe(0); // голодных нет: пока есть кукуруза, едят все
    expect(r.msgs.get(MSG.starving)).toBeUndefined();
  });
  it('lamas-meat: ламы голодают при мясе в складах (лама ест только кукурузу) — Starving, люди сыты', () => {
    const r = runPort(scene('lamas-meat'), 120); // число: сутки
    const last = [...r.days.values()].at(-1)!;
    expect(last.stock[1]).toBeGreaterThan(0);
    expect(last.men.lamas[2]).toBeGreaterThan(0);
    expect(last.men.people[2]).toBe(0);
    expect(r.msgs.get(MSG.starving)?.length).toBeGreaterThan(0);
  });
  it('состояния каталога этапа: 10, собираются', () => {
    expect(FOOD70_STATES.length).toBeGreaterThanOrEqual(10); // число: не меньше 10 состояний на аспект
  });
});

// ------------------------------------------------------------------ против эталона
const SCENES_DIR = join(workDir(), '70-food/scenes');
const MANIFEST = join(repoRoot, 'stages/70-food/out/manifest-food.sha256');
const has = (id: string) => existsSync(join(SCENES_DIR, id, 'meta.json'));
const bytes = (p: string) => { const b = readFileSync(p); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };
interface Meta { saves: { file: string; mark: number; day: number }[]; log: string[]; err: string | null }

describe('манифест записей эталона (stages/70-food/out/manifest-food.sha256)', () => {
  it.skipIf(!existsSync(MANIFEST) || !existsSync(SCENES_DIR))('файлы на месте и с тем sha256 (иначе: python3 -I stages/70-food/src/food_oracle.py all)', () => {
    const m = parseManifest(readFileSync(MANIFEST, 'utf8'));
    const bad = m.filter(e => !existsSync(join(workDir(), '..', e.path)) ||
      createHash('sha256').update(bytes(join(workDir(), '..', e.path))).digest('hex') !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});

describe('сцены пищи против эталона: вехи (поля экономики) и посуточная трасса (запас еды, сытость, голодные)', () => {
  it.each(Object.keys(FOOD70_SCENES))('%s', id => {
    if (!has(id)) { console.log(`${id}: записи эталона нет (${SCENES_DIR}) — пропуск`); return; }
    const dir = join(SCENES_DIR, id);
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as Meta;
    expect(meta.err).toBeNull();
    const before = bytes(join(dir, 'before.tsg'));
    const s = loadGame(before);
    lamaStats(s); // эталон при Load ставит ламам (рабам с правленой кастой) характеристики касты — то же делает и сборка сцены
    const afters = meta.saves.map(sv => readSave(bytes(join(dir, sv.file))));
    const seen = newbornsSeen(readSave(before), afters);
    const at = new Map(afters.map(a => [a.game.realm.day, a]));
    // посуточная трасса эталона: day → срез (снимок с датой D — после суток D−1, как у порта после шага на D)
    const trace = new Map<number, ReturnType<typeof watch>>(readFileSync(join(dir, 'day.jsonl'), 'utf8').trim().split('\n')
      .map(l => JSON.parse(l) as { day: number } & ReturnType<typeof watch>).map(o => [o.day, { stock: o.stock, men: o.men }]));
    const out: string[] = [];
    let traceBad = 0, traceN = 0;
    const bad: string[] = [], births: string[] = [];
    for (const [k, after] of afters.entries()) {
      while (s.save.game.realm.day < after.game.realm.day) {
        const born = runDaysWithBirths(s, s.save.game.realm.day + 1, seen, params, [], at);
        const o = trace.get(s.save.game.realm.day);
        if (!o) continue;
        // начальная сытость новорождённого — ГСЧ эталона (не восстановить по сохранению, этап 7): берётся из трассы суток
        // рождения — разница Σ сытости людей (остальные совпадают); без трассы — выбор runDaysWithBirths по вехе
        if (born.length === 1) {
          const nb = menOf(s.save.game.realm.provinces.items[PROV].men[0]).find(m => m.index === born[0].index)!;
          nb.food += o.men.people[1] - watch(s).men.people[1];
          births.push(`№${nb.index} ${formatDay(s.save.game.realm.day)}: сытость ${nb.food}`);
        }
        traceN++;
        const p = watch(s);
        if (JSON.stringify(p) !== JSON.stringify(o)) { if (traceBad++ < 3) out.push(`сутки ${formatDay(s.save.game.realm.day)}: порт ${JSON.stringify(p)} эталон ${JSON.stringify(o)}`); }
      }
      const d = compareEconomy(s.save, after);
      const w = watch(s);
      out.push(`${meta.saves[k].file} ${formatDay(after.game.realm.day)}: кукуруза ${w.stock[0]}, мясо ${w.stock[1]}, ${JSON.stringify(w.men)}; разница ${Object.keys(d).length}`);
      if (Object.keys(d).length) out.push(showDiff(d, 8));
      bad.push(...Object.keys(d).map(x => `${meta.saves[k].file}${x}`));
    }
    out.push(`рождения (сытость из трассы эталона): ${births.join(', ') || 'нет'}`);
    out.push(`трасса: сверено суток ${traceN}, расходятся ${traceBad}`);
    console.log(`${id}: ${FOOD70_SCENES[id].desc}\n` + out.join('\n'));
    expect(bad).toEqual([]);
    expect(traceN).toBeGreaterThan(0);
    expect(traceBad).toBe(0);
  });
});
