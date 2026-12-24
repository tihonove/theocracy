// Сводка стартового состояния сценариев Chronicles (init.dat): дата, племя игрока, казна/мана племён,
// по провинциям — карта, владелец, люди по племенам и кастам, постройки по классам, отряды Realm.
// Только чтение файлов игры; разбор — загрузчиком этапа 2 (stages/2-resources/out/loaders).
// Запуск: node stages/99-chronicles-research/src/initdat_summary_5_8.ts 5 6 7 8
import { readFileSync } from 'node:fs';
import { parseSaveState } from '../../2-resources/out/loaders/src/formats/initdat.ts';

const ROOT = process.env.THEO_DATA ?? `${process.env.HOME}/workspace/theocracy/raw/installed/data`;
const date = (d: number) => `${Math.floor(d / 365)}/${String(Math.floor((d % 365) / 20) + 1).padStart(2, '0')}/${String((d % 365) % 20 + 1).padStart(2, '0')}`;

function men(ml: any): any[] {
  const out: any[] = [];
  for (const g of ml.groups) { out.push(g.leader, ...g.members); }
  out.push(...ml.singles);
  return out;
}
function castes(list: any[]): string {
  const m = new Map<string, number>();
  for (const x of list) { const k = `${x.caste}:${x.cls}`; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].sort().map(([k, v]) => `${k}×${v}`).join(' ');
}

for (const n of process.argv.slice(2)) {
  const path = n === '0' ? `${ROOT}/campaign/init.dat` : `${ROOT}/scenario/scn${n}/init.dat`;
  const st = parseSaveState(new Uint8Array(readFileSync(path)));
  const g: any = st.game;
  console.log(`=== scn${n}: scenarioId=${g.scenarioId} unknown2d(playerTribe?)=${g.unknown2d} scenarioFlag=${g.scenarioFlag}`);
  console.log(`  дата Realm ${date(g.realm.time)} (${g.realm.time}); missions.time=${g.missions.time}; title='${g.realm.title}'`);
  console.log(`  таймеры: ${JSON.stringify(g.missions.timers)}  миссии: ${JSON.stringify(g.missions.missions)}`);
  g.players.forEach((p: any, i: number) => {
    const mana = p.slots5.map((s: any) => s.value);
    if (p.unknown1 || mana.some((v: number) => v)) console.log(`  племя ${i}: jewel=${p.unknown1} mana=${mana.join(',')} hiPriest=${p.slots5.map((s: any) => +s.flag).join('')}`);
  });
  g.playerTails.forEach((t: any, i: number) => { if (t) console.log(`  ИИ племени ${i}: есть`); });
  g.realm.provinces.items.forEach((o: any, i: number) => {
    const p = o.data;
    const owner = p.tail?.[3];
    console.log(`  пров ${i}: ${p.map} владелец=${owner} +0x40a31=${p.tail?.[1]}`);
    p.manLists.forEach((ml: any, t: number) => { const l = men(ml); if (l.length) console.log(`    люди племени ${t}: ${l.length} — ${castes(l)}`); });
    const b = new Map<string, number>();
    for (const x of p.buildings) b.set(`${x.cls}`, (b.get(`${x.cls}`) ?? 0) + 1);
    if (p.buildings.length) console.log(`    постройки ${p.buildings.length}: ${[...b].map(([k, v]) => `${k}×${v}`).join(' ')}`);
    if (p.enterPositions.length) console.log(`    точки входа: ${p.enterPositions.length}`);
  });
  g.realm.realmUnits.items.forEach((o: any, i: number) => {
    const u = o.data;
    const l = men(u.men);
    console.log(`  отряд Realm ${i}: пров=${u.province} людей=${l.length} ${castes(l)}`);
  });
}
