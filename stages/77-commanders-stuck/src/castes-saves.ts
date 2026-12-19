// Этап 77: какие «особые» касты есть у игрока в сохранениях человека (провинция → каста → сколько; командир ли, с отрядом ли).
//   node --import ./src/alias.ts src/castes-saves.ts
import { CASTES, menOf, loadGame } from '../../../port/src/core/index.ts';
import { readFileSync } from 'node:fs';
import { HUMAN } from './probe-home.ts';
console.log(CASTES.map((c, i) => `${i}:${c}`).join(' '));
const SPECIAL = /Hero|Priest|Lama|Rider|Horse|Cav|Jaguar|Shadow|Cortes/i;
for (const f of ['save00', 'save01', 'save02', 'save03', 'save04', 'save05', 'save06', 'save07', 'save08', 'save09']) {
  const s = loadGame(new Uint8Array(readFileSync(`${HUMAN}/${f}.tsg`)));
  const T = s.save.game.playerTribe, out: string[] = [];
  s.save.game.realm.provinces.items.forEach((p, i) => {
    const l = p.men[T]; if (!l) return;
    const lead = new Map(l.groups.map(g => [g.leader, g.members.length]));
    const c: Record<string, number> = {};
    for (const m of menOf(l)) if (SPECIAL.test(CASTES[m.caste] ?? '') && m.cur[0] > 0) { const k = CASTES[m.caste] + (lead.get(m) ? `+${lead.get(m)}` : ''); c[k] = (c[k] ?? 0) + 1; }
    for (const e of p.enterPositions ?? []) for (const m of [...e.men.singles, ...e.men.groups.flatMap(g => [g.leader, ...g.members])]) if (SPECIAL.test(CASTES[m.caste] ?? '')) { const k = 'вход:' + CASTES[m.caste]; c[k] = (c[k] ?? 0) + 1; }
    if (Object.keys(c).length) out.push(`${i}: ${Object.entries(c).map(([k, v]) => `${k}×${v}`).join(' ')}`);
  });
  console.log(f, '|', out.join(' | '));
}
