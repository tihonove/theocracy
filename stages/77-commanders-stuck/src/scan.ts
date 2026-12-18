// Этап 77: перебор пути человека в Node — сохранения × провинции с командирами × ближайшие чужие × варианты приказов × кадр
// приказа после входа. Пишет найденные «командир стоит» в work/77-commanders-stuck/scan-<время>.txt.
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/scan.ts [save01.tsg,...] [variants] [waits]
import { appendFileSync } from 'node:fs';
import { menOf } from '../../../port/src/core/index.ts';
import { arrive, attackRun, COMM, targets, WORK } from './probe-attack.ts';
import { open } from './probe-home.ts';

const saves = (process.argv[2] ?? 'save01.tsg,save02.tsg,save06.tsg,save07.tsg,save00.tsg,save03.tsg,save04.tsg,save05.tsg').split(',');
const variants = (process.argv[3] ?? 'comm-move,mix-move,comm-attack,mix-attack,one-move,comm-far,mix-bld,comm-move-f0,mix-move-prom,mix-attack-f1').split(',');
const waits = (process.argv[4] ?? '1,20,80').split(',').map(Number);
const NT = Number(process.env.NT ?? 2);
const out = process.env.OUT ?? `${WORK}/scan-${Date.now()}.txt`;
const w = (t: string) => { console.log(t); appendFileSync(out, t + '\n'); };
for (const save of saves) {
  const { state } = await open(save);
  const g = state.save.game, T = g.playerTribe;
  const froms = g.realm.provinces.items.map((p, i) => [i, p.men[T] ? menOf(p.men[T]).filter(m => COMM.has(m.caste) && !m.building && m.cur[0] > 0).length : 0] as const).filter(([, n]) => n > 0);
  for (const [from] of froms) {
    for (const { to } of [...(process.env.HOME_TOO ? [{ to: from }] : []), ...targets(state, from).slice(0, NT)]) {
      const a = await arrive(save, from, to).catch(e => { w(`${save} ${from}->${to}: ошибка прихода ${e}`); return null; });
      if (!a) { w(`${save} ${from}->${to}: не пришли`); continue; }
      if (process.env.ARRIVE_ONLY) { w(`${save} ${from}->${to}: пришли ${a.file}`); continue; }
      for (const v of variants) for (const wt of waits) {
        const r = await attackRun(a.file, to, v, wt).catch(e => ({ log: [`ошибка ${e?.stack ?? e}`], stuck: [], ok: false }));
        const sum = (r.log.find(l => l.startsWith('след')) ?? '') + ' ' + (r.log.find(l => l.startsWith('итог')) ?? r.log.at(-1));
        w(`${save} ${from}->${to} ${v} w${wt}: ${sum}`);
        for (const s of r.stuck) w(`  !!! ${s}`);
      }
    }
  }
}
w('готово');
