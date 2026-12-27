// Этап 105, замечание 70: ползунки работ в Province Info, открытом с Realm, против эталона (запись e105-sliders —
// stages/105-sliders-commander/src/oracle70.py; кадры, steps.json и сохранения — work/105-sliders-commander/oracle70/, в git их
// нет — без них тест пропущен). Порт повторяет те же события мыши (steps.json) на том же сохранении человека save02:
//   p10 — нажатие без движения, щелчок по дорожке; p0 — каждый включённый ползунок; p6 — запертые в сохранении работы и замок
//   правой кнопкой; p16 — то же окно из Transportation Panel. Сверка: окно работ и таблица работ кадра окна = кадру эталона
//   после каждого шага (маска — курсор); в сохранениях эталона — веса, замки и вся экономика провинций игрока (compareEconomy).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { readSave, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Rect } from '../src/view/index.ts';
import { JOB_WIN } from '../src/view/panels/index.ts';
import { paintRealmPanels } from '../src/app/panels/realm.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { compareEconomy, showDiff } from './lib/economy-oracle.ts';
import { diffArea, dump } from './lib/panel-frames.ts';

const DIR = `${process.env.HOME}/workspace/theocracy/work/105-sliders-commander/oracle70`;
const HAS = ['steps.json', 'saves/save00.tsg', 't4.tsg'].every(f => existsSync(`${DIR}/${f}`));
type Step = { ev?: 'move' | 'down' | 'up'; x: number; y: number; button: number; shot?: string; ptr?: [number, number] | null; save?: number };
type Pt = { x: number; y: number };
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: Load, слот 1
const AREAS: Rect[] = [{ x: JOB_WIN.x, y: JOB_WIN.y, w: JOB_WIN.w, h: JOB_WIN.h }, { x: 0x7f + 0x9a, y: 0x104, w: 0x121 + 40 - 0x9a, h: 0x118 }]; // число: окно работ; таблица работ cVOStatisticPanel (0x7f, 0x104) — столбцы Capacity…Stored (Slaves / Workers — раздача людей в compareEconomy; красный цвет их чисел cJob +0x1c порт не рисует — допущение этапа 14)
const CURSOR = 40; // число: маска курсора (как этап 78)
const ref = (n: string) => { const b = readFileSync(`${DIR}/${n}.png`); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
async function click(app: AppSession, p: Pt) {
  ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button: 0 }); ev(app, { kind: 'up', ...p, button: 0 }); await app.settled(); app.tick(0);
}
const jobs = (s: SaveData) => s.game.realm.provinces.items.map((p, i) => [i, p] as const).filter(([, p]) => p.owner === s.game.playerTribe && p.governorOn)
  .map(([i, p]) => `${i}: ${p.jobs.map(j => `${j.type}:${j.value}${j.flag ? 'з' : ''}`).join(' ')}`);

describe.runIf(HAS)('замечание 70 против эталона e105-sliders (save02 человека)', () => {
  it('те же события мыши: кадры окна и сохранения — как у эталона', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await app.importSave(new Uint8Array(readFileSync(`${DIR}/saves/save00.tsg`)), 0);
    await click(app, LOAD); await click(app, SLOT1);
    expect(app.shell.screen).toBe('realm');
    const steps = JSON.parse(readFileSync(`${DIR}/steps.json`, 'utf8')) as Step[], out: string[] = [];
    let shots = 0, saves = 0;
    for (const s of steps) {
      if (s.ev) {
        const button = s.button - 1; // число: кнопки X (1, 3) → MouseEvent.button (0, 2)
        ev(app, s.ev === 'move' ? { kind: 'move', x: s.x, y: s.y } : { kind: s.ev, x: s.x, y: s.y, button });
        await app.settled(); app.tick(0);
      } else if (s.shot) {
        const f = createFrame(), rp = app.shell.realmPanels!;
        paintRealmPanels(f, rp, app.realmPanelCtx()!, null, app.shell.buttons.focus);
        dump(s.shot, f);
        const masks = s.ptr ? [{ x: s.ptr[0] - 4, y: s.ptr[1] - 4, w: CURSOR, h: CURSOR }] : []; // число: курсор — от точки указателя
        AREAS.forEach((a, i) => { const d = diffArea(f, ref(s.shot!), a, masks); out.push(`${s.shot}/${i}: ${d.matched}/${d.total}${d.box ? ' ' + JSON.stringify(d.box) : ''}`); expect.soft(d.matched, `${s.shot}, область ${i}`).toBe(d.total); });
        shots++;
      } else if (s.save) {
        const want = readSave(new Uint8Array(readFileSync(`${DIR}/t${s.save}.tsg`))), got = app.game!.state.save;
        expect.soft(jobs(got), `веса, сохранение ${s.save}`).toEqual(jobs(want));
        expect.soft(showDiff(compareEconomy(got, want)), `экономика, сохранение ${s.save}`).toBe('');
        saves++;
      }
    }
    if (process.env.THEO_PANEL_DUMP) console.log(out.join('\n'));
    expect([shots > 40, saves]).toEqual([true, 4]); // число: кадров и сохранений в записи
  }, 600_000);
});
