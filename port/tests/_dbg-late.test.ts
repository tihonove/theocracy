import { it } from 'vitest';
import { replayScene, sceneRecord, alive } from './lib/late.ts';
it('dbg', async () => {
  const id = process.env.SCENE!;
  const r = sceneRecord(id);
  console.log(r.events.map(e => `${e.kind} d${e.day} f${e.frame} rng${e.rng?.count}`).join('\n'));
  const run = await replayScene(id);
  console.log(JSON.stringify(run.visits.map(v => ({ ...v, byPort: alive(v.byPort), byOracle: alive(v.byOracle ?? {}), mhInside: undefined, mhInsideOracle: undefined, mhAfter: undefined, mhAfterOracle: undefined, ownersAfter: undefined, ownersAfterOracle: undefined }))));
  console.log(run.ev.filter(e => ['unhandled', 'autobattle', 'missionInfo', 'enteredProvince', 'leftProvince', 'provinceOwner'].includes(e.type)).map(e => JSON.stringify(e).slice(0, 200)).join('\n'));
  console.log(JSON.stringify(run.rngTrace));
  console.log(run.daily.slice(0, 2).map(d => d.day + ' ' + d.diff.join('; ')).join('\n'));
}, 600000);
