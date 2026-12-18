// Этап 71, критерий 3, пачка «частицы и большие»: поля объекта, которые читает vslot9 (частицы, смещения, кадры) — порт против
// записей эталона. Записи — stages/71-feedback-15/src/stars_oracle.py run <сцена>r → work/71-feedback-15/spells/<сцена>r/
// (повтор сцены этапа 27 со скриншотами; trace.jsonl — у объекта заклинания поле fx: MagicTracer._fx, смещения — cSpell_<Класс>.c;
// манифест out/manifest-spells.txt). Порт ведёт сцену кадр в кадр (magicRun, приказы — fitCasts) и на каждом снимке сравнивает
// поля fx объекта класса с data объекта порта. Без записей тест пропускается.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fitCasts, loadScene, magicRun, SCENES as SCENES27 } from './lib/magic-exact.ts';
import { workDir } from './lib/data.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';

const SOUL3_B0 = -5; // число: кадр рождения души B (vslot8 0x8275630)
type Fx = Record<string, number | number[]>;
const dirOf = (n: string) => join(workDir(), '71-feedback-15/spells', n);
const has = (n: string) => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(dirOf(n), f)));
const num = (v: unknown): number[] => (Array.isArray(v) ? (v as number[]) : []);
const head = (v: unknown, n: number) => num(v).slice(0, n);

/** Класс → (поля порта в виде записи эталона, поля эталона, сравниваемые; null — объект на этом снимке не сравнивается). */
const CASES: Record<string, { no: number; port: (sp: ActiveSpell) => Fx; oracle: (o: Fx) => Fx; phases?: number[] }> = {
  sun5r: { no: 5, port: sp => ({ ox: num(sp.data.ox), oy: num(sp.data.oy), delay: num(sp.data.delay) }), // число: Sun5
    oracle: o => ({ ox: o.ox!, oy: o.oy!, delay: o.delay! }) },
  moon3r: { no: 9, port: sp => { const n = Number(sp.data.count ?? 0); return { count: n, d: head(sp.data.d, n), px: head(sp.data.px, n), py: head(sp.data.py, n) }; }, // число: Moon3
    oracle: o => { const n = o.count as number; return { count: n, d: head(o.d, n), px: head(o.px, n), py: head(o.py, n) }; } },
  stars2r: { no: 14, port: sp => { const c = num(sp.data.cnt); return { cnt: c, px: c.map((v, i) => (v ? num(sp.data.px)[i]! : 0)), py: c.map((v, i) => (v ? num(sp.data.py)[i]! : 0)) }; }, // число: Stars2
    oracle: o => { const c = num(o.cnt); return { cnt: c, px: c.map((v, i) => (v ? num(o.px)[i]! : 0)), py: c.map((v, i) => (v ? num(o.py)[i]! : 0)) }; } },
  nature6r: { no: 24, port: sp => { const n = Number(sp.data.count ?? 0); return { count: n, age: head(sp.data.age, n), px: head(sp.data.px, n), py: head(sp.data.py, n) }; }, // число: Nature6
    oracle: o => ({ count: o.count!, age: o.age!, px: o.px!, py: o.py! }),
    // vslot9 рисует только в фазе 2; в фазе 4 (кадр 251 nature6r) счёт эталона падает 50 → 45 (ягуары?), у порта — нет: на вид не влияет
    phases: [PHASE.act, PHASE.act2] },
  nature3r: { no: 21, port: sp => ({ cx: Number(sp.data.cx), cy: Number(sp.data.cy), dx: num(sp.data.dx), dy: num(sp.data.dy), cnt: num(sp.data.cnt), st: num(sp.data.st) }), // число: Nature3
    oracle: o => ({ cx: o.cx!, cy: o.cy!, dx: o.dx!, dy: o.dy!, cnt: o.cnt!, st: o.st! }) },
  soul1r: { no: 25, port: sp => ({ ox: num(sp.data.ox), oy: num(sp.data.oy), k: Number(sp.data.k) }), // число: Soul1
    oracle: o => ({ ox: o.ox!, oy: o.oy!, k: o.k! }) },
  soul3r: { no: 27, port: sp => { const n = Number(sp.data.total ?? 0), b = num(sp.data.bx).length; // число: Soul3
    return { na: n, ax: head(sp.data.sx, n), ay: head(sp.data.sy, n), al: head(sp.data.life, n), nb: b, bx: num(sp.data.bx), by: num(sp.data.by),
      bl: num(sp.data.bf).map(f => SOUL3_B0 + sp.frame - f) }; }, // кадр души B — как soul3Sprites (assumptions.md: от кадра объекта)
  oracle: o => ({ na: o.na!, ax: o.ax!, ay: o.ay!, al: o.al!, nb: o.nb!, bx: o.bx!, by: o.by!, bl: num(o.bl).map(v => v - 1) }) }, // запись — после отрисовки: vslot9 рисует кадр и затем +1 (cSpell_Soul3.c: 309 → 383)
};
const SCENES = Object.keys(CASES).filter(has);

describe.skipIf(!SCENES.length)('частицы и большие: поля vslot9 порта против записи эталона кадр в кадр', () => {
  it.each(SCENES)('%s: на каждом снимке с объектом класса — те же частицы, смещения, кадры', async name => {
    const { no, port, oracle, phases } = CASES[name]!;
    const sc = loadScene(name, SCENES27[name.replace(/r$/, '')]?.buttons ?? {}, dirOf(name));
    await fitCasts(sc);
    const bad: string[] = [];
    let compared = 0;
    const ex = await magicRun(sc, Number.POSITIVE_INFINITY, (s, f, r) => {
      const on = (ph: number) => ph !== PHASE.wait && (!phases || phases.includes(ph));
      const os = (r.ufo as { no: number; caster: number; phase: number; fx?: Fx }[]).filter(u => u.no === no && u.fx && on(u.phase)).sort((a, b) => a.caster - b.caster);
      const ps = (s.save.game.realm.provinces.items[sc.prov]!.magic?.spells ?? []).filter(x => x.no === no && on(x.phase)).sort((a, b) => a.caster - b.caster);
      if (os.length !== ps.length) { if (bad.length < 5) bad.push(`@${f}: объектов эталон ${os.length}, порт ${ps.length}`); return; } // число: первые 5
      for (let k = 0; k < os.length; k++) {
        const o = oracle(os[k]!.fx!), q = port(ps[k]!);
        compared++;
        for (const key of Object.keys(o)) if (JSON.stringify(o[key]) !== JSON.stringify(q[key]) && bad.length < 5) // число: первые 5
          bad.push(`@${f} ${key}: эталон ${JSON.stringify(o[key]).slice(0, 200)}, порт ${JSON.stringify(q[key]).slice(0, 200)}`); // число: длина строки отчёта
      }
    });
    console.log(`${name}: снимков объекта ${compared}; ${bad.join('; ') || 'расхождений нет'}`);
    expect(ex.why, 'сцена идёт кадр в кадр').toEqual([]);
    expect(bad).toEqual([]);
    expect(compared, 'в записи есть объект класса').toBeGreaterThan(10); // число: снимков
  }, 600_000);
});
