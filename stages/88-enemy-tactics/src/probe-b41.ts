// Этап 88: сцены b41 (этап 41, кусок Б) — в каком кадре окна f0…f1 исполнена консольная команда / приказ эталона: перебор.
//   node --import ./register.mjs probe-b41.ts [сцена…]
import { bRecord, killtribe } from '../../../port/tests/lib/b41.ts';
import { replayScene } from '../../../port/tests/lib/late.ts';
import { workDir } from '../../../port/tests/lib/data.ts';
for (const id of process.argv.length > 2 ? process.argv.slice(2) : ['b-m2', 'b-m4', 'b-m10', 'b-m11w', 'b-m8']) {
  const rec = bRecord(id), con = rec.events.find(e => e.kind === 'pconsole'), ord = rec.events.find(e => e.kind === 'order'), w = con ?? ord;
  for (let at = w ? w.f0! : 0; at <= (w ? w.f1! + 1 : 0); at++) {
    const r = await replayScene(id, { dir: `${workDir()}/41-verify-tails/b/scenes/${id}`, rec, onFrame: (s, prov, f, body) => {
      if (con && f === at) killtribe(s, prov, con.cmd!.split(' ')[1] === 'all' ? 'all' : Number(con.cmd!.split(' ')[1]), body);
      return ord && f === at ? [{ type: 'manToBuilding', tribe: 0, province: prov, men: ord.men!, building: ord.building! } as never] : [];
    } });
    console.log(id, 'кадр', at, 'расхождений суток', r.daily.length, r.daily[0]?.diff.slice(0, 5).join('; ') ?? '', '|', r.rngTrace.slice(1).map(t => `${t[0].split(':')[1]} ${t[1] - t[2]}`).join(' '));
  }
}
