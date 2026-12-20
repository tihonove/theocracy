// Этап 79, критерий 2: сторож набора `npm run check:sim` (tests/sim-set.ts). Идёт в check:ci — только читает исходники
// тестов (файлов игры и work/ не нужно). Набор вычисляется на лету по признаку сверки, поэтому новый файл сверки сам попадает
// в check:sim; сторож ловит то, что на лету не видно:
//   - разбиение: каждый файл tests/**/*.test.ts (кроме tests/full/) — ровно в одном из check:sim, check:sim:all, «только
//     check:ci» (без признака), вне наборов; файл с признаком сверки — в check:sim ∪ check:sim:all, даже если он в CI_SET
//     (check:ci прячет файлы игры, сверки там пропускаются по skipIf/runIf);
//   - файл CI_SET с условным пропуском (skipIf/runIf) — в check:sim(:all): иначе его пропуски не идут нигде, кроме полного check;
//   - записи tests/data/*.json и снимки tests/__snapshots__/* читает хоть один файл check:ci / check:sim (иначе тест читает
//     запись так, что признак его не видит, — сверка вне наборов);
//   - набор-шаблон из sprints/sprint-8.md (до этапа 79) целиком в check:ci ∪ check:sim;
//   - явные списки (SLOW, NO_PROPAGATE): файлы есть, у каждой строки причина, SLOW — только файлы с признаком вне check:ci;
//   - точные числа состава (таблица research.md) сторож НЕ сверяет: новый тест соседнего этапа не должен ронять check:ci;
//     актуальный состав — `npm run check:sim -- --list`, таблица — `node stages/79-check-sim/src/report.ts`.
//   - команды check:sim и check:sim:all в package.json, vitest.sim.config.ts берёт набор из tests/sim-set.ts.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CI_SET } from './ci-set.ts';
import { entry, NO_PROPAGATE, SIGNS, simSets, SLOW } from './sim-set.ts';
import { scan } from './lib/scan.ts';

const port = resolve(import.meta.dirname, '..');
const sets = simSets();
const ci = new Set(CI_SET), fast = new Set(sets.fast), slow = new Set(sets.slow);
const inSets = (f: string) => ci.has(f) || fast.has(f) || slow.has(f);
const inSim = (f: string) => fast.has(f) || slow.has(f);
const HOW = 'набор и признак — tests/sim-set.ts; как устроено — stages/79-check-sim/out/research.md';

/** Набор-шаблон sprints/sprint-8.md «Набор перед досрочной выкладкой» (как был до этапа 79), шаблонами имён. */
const TEMPLATE = [/^tests\/playthrough\/.+\.test\.ts$/, /^tests\/late-.+\.test\.ts$/, /^tests\/b41-.+\.test\.ts$/, /^tests\/r51-.+\.test\.ts$/,
  /^tests\/[^/]+-lab\.test\.ts$/, /^tests\/lab-catalog\.test\.ts$/, /^tests\/perf72-states\.test\.ts$/, /^tests\/combat[^/]*\.test\.ts$/,
  /^tests\/economy[^/]*\.test\.ts$/, /^tests\/magic[^/]*\.test\.ts$/, /^tests\/ai[^/]*\.test\.ts$/, /^tests\/save\.test\.ts$/];

/** Строки и регулярные выражения кода файла и его локальных библиотек (как в tests/sim-set.ts). */
function codeStrings(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  const { tokens, imports } = scan(readFileSync(join(port, file), 'utf8'));
  const own = tokens.filter(t => t.kind === 'str').map(t => t.text);
  const libs = imports.map(i => i.spec).filter(s => s.startsWith('.'))
    .map(s => resolve(join(port, file, '..'), s).slice(port.length + 1)).filter(f => f.startsWith('tests/') && existsSync(join(port, f)));
  return [...own, ...libs.flatMap(l => codeStrings(l, seen))];
}
const asRegex = (s: string) => { const m = /^\/(.+)\/([a-z]*)$/.exec(s); try { return m ? new RegExp(m[1], m[2]) : null; } catch { return null; } };
/** Кто из наборов упоминает имя (подстрокой строки кода или регулярным выражением в коде). */
const claimed = (() => {
  const strs = [...new Set([...CI_SET, ...sets.fast, ...sets.slow])].map(f => ({ f, s: codeStrings(f) }));
  // регулярное выражение засчитывается, только если в нём есть начало имени (feedback-47-… ← /^feedback-47-.*\.json$/), не /\.json$/
  const head = (name: string) => name.split('/').pop()!.split(/[-.]/)[0];
  const byRegex = (x: string, name: string) => head(name).length >= 2 && x.includes(head(name)) && asRegex(x)?.test(name) === true;
  return (name: string) => strs.filter(({ s }) => s.some(x => x.includes(name) || byRegex(x, name)))
    .map(({ f }) => f);
})();

describe('набор check:sim (tests/sim-set.ts)', () => {
  it('разбиение: каждый файл тестов — ровно в одном из check:sim, check:sim:all, только check:ci, вне наборов', () => {
    const ciOnly = new Set(sets.ciOnly), outside = new Set(sets.outside);
    const bad = sets.all.filter(f => [fast.has(f), slow.has(f), ciOnly.has(f), outside.has(f)].filter(Boolean).length !== 1);
    expect(bad, `файл не в одной части (${HOW})`).toEqual([]);
    expect(sets.ciOnly.every(f => ci.has(f)) && sets.outside.every(f => !ci.has(f))).toBe(true);
    expect(sets.both, 'файлы CI_SET с признаком — и в check:sim(:all)').toEqual(sets.signed.map(e => e.file).filter(f => ci.has(f)));
    expect(sets.all.every(f => !f.startsWith('tests/full/')), 'tests/full/ (живой эталон) — не в наборах').toBe(true);
  });

  it('файл с признаком сверки — в check:sim ∪ check:sim:all (в том числе из CI_SET); вне наборов — только без признака', () => {
    const lost = sets.signed.map(e => e.file).filter(f => !inSim(f));
    expect(lost, `файлы с признаком сверки вне check:sim и check:sim:all (${HOW})`).toEqual([]);
    const wrong = sets.outside.concat(sets.ciOnly).filter(f => entry(f).signs.length);
    expect(wrong, 'вне check:sim — файл с признаком').toEqual([]);
  });

  it('файл CI_SET с условным пропуском (skipIf/runIf) — и в check:sim(:all): в check:ci (без файлов игры) он не идёт', () => {
    const cond = (f: string) => scan(readFileSync(join(port, f), 'utf8')).tokens.some(t => t.kind === 'id' && /^(skipIf|runIf)$/.test(t.text));
    const lost = CI_SET.filter(cond).filter(f => !inSim(f));
    expect(lost, `файл CI_SET с skipIf/runIf не в check:sim — его пропущенные в check:ci сверки не идут нигде, кроме полного check (${HOW})`).toEqual([]);
  });

  it('записи tests/data/*.json читает файл check:ci / check:sim', () => {
    const data = readdirSync(join(port, 'tests/data')).filter(f => f.endsWith('.json'));
    const orphan = data.filter(d => !claimed(d).length);
    expect(orphan, `запись tests/data/<файл> не читает ни один файл check:ci / check:sim: тест читает её так, что признак сверки `
      + `его не видит (сверка вне наборов) — назвать файл записи строкой в коде теста или дополнить SIGNS (${HOW})`).toEqual([]);
  });

  it('снимки tests/__snapshots__/* — у файлов check:ci / check:sim', () => {
    const snaps = readdirSync(join(port, 'tests/__snapshots__'));
    const owner = (s: string) => s.endsWith('.test.ts.snap')
      ? [`tests/${s.slice(0, -'.snap'.length)}`].filter(inSets) : claimed(`__snapshots__/${s}`).concat(claimed(s).filter(f => entry(f).signs.includes('snapshot')));
    const orphan = snaps.filter(s => !owner(s).length);
    expect(orphan, `снимок tests/__snapshots__/<имя> без файла в check:ci / check:sim — сверка снимка вне наборов (${HOW})`).toEqual([]);
  });

  it('набор-шаблон sprint-8 (до этапа 79) — весь в check:ci ∪ check:sim', () => {
    const tpl = sets.all.filter(f => TEMPLATE.some(r => r.test(f)));
    expect(tpl.length).toBeGreaterThan(100);
    expect(tpl.filter(f => !inSets(f)), `файл набора-шаблона вне check:ci и check:sim (${HOW})`).toEqual([]);
  });

  it('явные списки: файлы есть, у строки — причина; SLOW — только файлы с признаком вне check:ci', () => {
    const bad: string[] = [];
    for (const [f, why] of Object.entries(SLOW)) {
      if (!existsSync(join(port, f))) bad.push(`SLOW: нет файла ${f}`);
      else if (!entry(f).signs.length) bad.push(`SLOW: ${f} без признака сверки — убрать из SLOW`);
      if (ci.has(f)) bad.push(`SLOW: ${f} уже в check:ci (tests/ci-set.ts) — убрать из SLOW`);
      if (why.trim().length < 10) bad.push(`SLOW: ${f} — нет причины`);
    }
    for (const [f, why] of Object.entries(NO_PROPAGATE)) {
      if (!existsSync(join(port, f)) || !f.startsWith('tests/lib/')) bad.push(`NO_PROPAGATE: нет библиотеки ${f}`);
      if (why.trim().length < 10) bad.push(`NO_PROPAGATE: ${f} — нет причины`);
    }
    expect(bad, HOW).toEqual([]);
    expect(Object.keys(SLOW)).toEqual(Object.keys(SLOW).sort());
    expect(new Set(SIGNS.map(s => s.name)).size).toBe(SIGNS.length);
    expect(SIGNS.every(s => s.why.length > 10 && (s.str || s.id || s.imports))).toBe(true);
  });

  it('признак видит сверку: строка пути записи, имя из work/, снимок, AppSession, skipIf (свой пример)', () => {
    const sign = (code: string) => {
      const { tokens } = scan(code);
      return SIGNS.filter(s => tokens.some(t => (t.kind === 'str' ? s.str : t.kind === 'id' ? s.id : undefined)?.test(t.text))).map(s => s.name);
    };
    expect(sign("const R = join(repoRoot, 'stages/9-magic/out/records', 'm.json');")).toEqual(['records']);
    expect(sign("readFileSync(join(HERE, '../../stages/51-verify-tails-2/out/records-r', `${id}.json`))")).toEqual(['records']);
    expect(sign("import { workFile } from './lib/data.ts'; workFile('5-core/saves/s0-start/X.tsg');")).toEqual(['work']);
    expect(sign("new URL('../../stages/24-ui-tails/out/manifest-food.sha256', import.meta.url)")).toEqual(['manifest']);
    expect(sign("JSON.parse(readFileSync(new URL('./data/perf72-before.json', import.meta.url), 'utf8'))")).toEqual(['data']);
    expect(sign('expect(frame).toMatchSnapshot();')).toEqual(['snapshot']);
    expect(sign("// stages/9-magic/out/records — только в комментарии\nconst x = 1;")).toEqual([]);
    expect(sign("gameFile('data/campaign/init.dat'); it('records сверены', () => {});")).toEqual([]);
    expect(sign("const app = await AppSession.open(diskFiles());")).toEqual(['app']);
    expect(sign("it.skipIf(!existsSync(f))('порт = эталон', () => {});")).toEqual(['skipif']);
    expect(sign("describe.runIf(has)('кадры', () => {});")).toEqual(['skipif']);
  });

  it('команды: check:sim и check:sim:all в package.json; vitest.sim.config.ts — из tests/sim-set.ts', () => {
    const pkg = JSON.parse(readFileSync(join(port, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['check:sim']).toBe('node scripts/check-sim.ts');
    expect(pkg.scripts['check:sim:all']).toBe('node scripts/check-sim.ts --all');
    const cfg = readFileSync(join(port, 'vitest.sim.config.ts'), 'utf8');
    expect(cfg).toContain("from './tests/sim-set.ts'");
    expect(cfg).toMatch(/exclude: \[\]/);
  });
});
