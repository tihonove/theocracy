import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { menOf } from '../src/core/index.ts';
import { replayScene, sceneDir } from './lib/late.ts';
it('dbg3', async () => {
  const id = process.env.SCENE!, prov = +process.env.PROV!, tribe = +process.env.TRIBE!;
  const snap = JSON.parse(readFileSync(join(sceneDir(id), process.env.SNAP!), 'utf8'));
  const o = Object.values(snap.men as Record<string, any>).filter((m: any) => m.tribe === tribe).map((m: any) => `${m.caste}@${m.x},${m.y}#${m.index}`).sort();
  // повтор до входа: отдельный прогон с остановкой — через replayScene нельзя; берём состояние сразу после входа из visits нет — грубо: людей в провинции после сцены
  await replayScene(id, { onEnter: (s, p) => { const pv = s.save.game.realm.provinces.items[p]; const l = [...menOf(pv.men[tribe])].map(m => `${m.caste}@${m.x},${m.y}#${m.index}`).sort(); console.log('port', l.length, l.join(' ')); } });
  console.log('oracle', o.length, o.join(' '));
}, 600000);
