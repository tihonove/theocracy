// Обзор сохранений: провинции ИИ — владелец, армия-число, точки входа с людьми игрока. node --import ./register.mjs survey.ts <файлы.tsg>
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const cnt = (l: any): number => l ? l.singles.length + l.groups.reduce((a: number, g: any) => a + 1 + g.members.length, 0) : 0;
for (const f of process.argv.slice(2)) {
  const d: any = readSave(new Uint8Array(readFileSync(f)));
  const g = d.game, P = g.realm.provinces.items;
  console.log(`== ${f.split('/').slice(-2).join('/')} игрок ${g.playerTribe} день ${JSON.stringify(g.realm.date ?? g.realm.day ?? '')}`);
  P.forEach((p: any, i: number) => {
    if (!p) return;
    const ai = g.empireAI?.[p.owner];
    const army = ai?.provinces?.[i]?.army;
    const men = (p.men as any[]).map((l, t) => [t, cnt(l), l?.groups.length ?? 0]).filter(x => x[1]);
    const ent = (p.enterPositions as any[]).map(e => { const n = cnt(e.men); if (!n) return ''; const m = e.men.groups[0]?.leader ?? e.men.singles[0]; return `(${e.x},${e.y}) т${m.tribe} n${n} отр${e.men.groups.length}`; }).filter(Boolean);
    if (p.owner === g.playerTribe || ent.length || men.length) console.log(`  ${i} вл ${p.owner} армия ${army ?? '-'} люди ${men.map(x => `т${x[0]}:${x[1]}/${x[2]}`).join(' ')} входы ${ent.join('; ')} ${p.underAttack ? 'АТАКА' : ''}`);
  });
  console.log('  ИИ: ' + P.map((p: any, i: number) => p && p.owner !== g.playerTribe ? `${i}:т${p.owner}=${g.empireAI?.[p.owner]?.provinces?.[i]?.army}` : '').filter(Boolean).join(' '));
}
