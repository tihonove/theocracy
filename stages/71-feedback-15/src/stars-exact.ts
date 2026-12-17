// Этап 71, замечание 40: звёзды Stars1 порта против записи эталона кадр в кадр (положения звёзд px/py, скорости vx/vy,
// задержка рисования delay, общий счётчик урона wound) — по записям stars_oracle.py (work/71-feedback-15/spells/<сцена>).
//   cd stages/71-feedback-15/src && node --import ./register.mjs stars-exact.ts stars1x3 [stars1r]
// Ход порта — как magicRun port/tests/lib/magic-exact.ts (этап 27): Load start.tsg, люди консоли, приказы, кадры; плюс на каждом
// снимке эталона — сверка звёзд объектов Stars1 (по порядку в ufoList). Приказов в сценах нет (охрана кнопкой 0).
// Это черновик сценария для port/tests (реализатору — перенести в тест), port/ не правит.
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadScene, menDiff, spellsDiff, type MRow } from '../../../port/tests/lib/magic-exact.ts';
import { countAfter, portEnter, portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
import { applySpawn } from '../../../port/src/lab/magic-exact.ts';
import { ctxOf } from '../../../port/tests/lib/economy.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { stepInPlace, PROVINCE_FRAME_US } from '../../../port/src/core/index.ts';

type OStars = { px: number[]; py: number[]; vx: number[]; vy: number[]; delay: number[]; wound: number };
const STARS1 = 13; // число: номер cSpell_Stars1
const KEYS = ['px', 'py', 'vx', 'vy', 'delay'] as const;

for (const name of process.argv.slice(2)) {
  const dir = join(homedir(), 'workspace/theocracy/work/71-feedback-15/spells', name);
  const sc = loadScene(name, {}, dir);
  const ca = countAfter(sc.calls);
  const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
  const byF = new Map(sc.trace.map(r => [r.f, r]));
  const last = sc.trace.at(-1)!.f - 1;
  let rng = 0, men = 0, spells = 0, stars = 0, starFrames = 0, starsCompared = 0;
  const why: string[] = [];
  for (;;) {
    const f = portFrameNo(p.s);
    if (f < 0 || f > last) break;
    for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams()));
    const o = ca.get(f);
    if (!rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
    const r = byF.get(f) as (MRow & { ufo: (MRow['ufo'][number] & { stars?: OStars })[] }) | undefined;
    if (r && !men) { const d = menDiff(p.s, sc.prov, r); if (d.length) { men = f; why.push(`люди @${f}: ${d.slice(0, 2).join(' | ')}`); } }
    if (r && !spells) { const d = spellsDiff(p.s, sc.prov, r); if (d) { spells = f; why.push(`заклинания @${f}: ${d}`); } }
    if (r && !stars) {
      const os = r.ufo.filter(u => u.no === STARS1 && u.phase === 3).sort((a, b) => a.caster - b.caster || a.pf - b.pf); // пары — по жрецу и кадру (порядок ufoList порта и эталона у одновременных кастов разный ❓) // фаза 3: звёзды заданы (в фазах 0–2 поля — мусор/нули)
      const ps = (p.s.save.game.realm.provinces.items[sc.prov]!.magic?.spells ?? []).filter(x => x.no === STARS1 && x.phase === 3).sort((a, b) => a.caster - b.caster || a.frame - b.frame);
      if (os.length) starFrames++;
      if (os.length !== ps.length) { stars = f; why.push(`звёзды @${f}: объектов Stars1 в фазе 3 эталон ${os.length}, порт ${ps.length}`); }
      else for (let k = 0; k < os.length && !stars; k++) {
        const S = os[k].stars!;
        for (const key of KEYS) {
          const a = S[key], b = ps[k].data[key] as number[];
          const i = a.findIndex((v, j) => v !== b[j]);
          if (i >= 0) { stars = f; why.push(`звёзды @${f}: объект ${k} ${key}[${i}] эталон ${a[i]}, порт ${b[i]}`); break; }
        }
        if (!stars && S.wound !== ps[k].data.wound) { stars = f; why.push(`звёзды @${f}: wound эталон ${S.wound}, порт ${ps[k].data.wound}`); }
        starsCompared += 50; // число: звёзд в объекте
      }
    }
    if (f === last) break;
    const cmds = sc.casts.filter(c => c.frame === f).map(c => c.cmd);
    if (cmds.length) p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
    else portFrame(p);
  }
  const ok = (v: number) => (v ? `расходится с @${v}` : 'до конца');
  console.log(`${name}: кадров ${sc.trace[0].f}…${last}; ГСЧ ${ok(rng)}; люди ${ok(men)}; заклинания ${ok(spells)}; звёзды ${ok(stars)} ` +
    `(снимков со звёздами ${starFrames}, звёздо-снимков сверено ${starsCompared})`);
  for (const w of why) console.log('  ' + w);
}
