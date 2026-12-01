// Этап 40, кусок В: состояния каталога built/t40-* (states/built/tails3.ts) и виды лаборатории на них — список отрядов с
// прокруткой (realm-unitreq&scroll=), TeamHandler с бегунками (teamhandler&ldry=&lonelyy=). Снимки кадров (sha256) — регрессия.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { loadGame, menOf, type GameState } from '../src/core/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { realmPanelLabFrame, realmPanelLabState } from '../src/app/panels/realm-lab.ts';
import { teamLabOpts, teamLabRender } from '../src/app/teamhandler-lab.ts';
import { teamViewOf } from '../src/app/teamhandler.ts';
import { education } from '../src/view/panels/province/info-windows.ts';
import { TAILS3_STATES } from '../states/built/tails3.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { gameFile } from './lib/data.ts';

const files = diskFiles();
const PROV = 25; // число: Halls of Freedom
const built = async (id: string): Promise<GameState> => TAILS3_STATES.find(b => b.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')), await buildEnv(files));
const sha = (f: { px: Uint16Array }) => createHash('sha256').update(Buffer.from(f.px.buffer)).digest('hex').slice(0, 16);

describe('built/t40-* и виды лаборатории (этап 40, кусок В)', () => {
  it('состояния в каталоге, каждое даёт обещанное', async () => {
    expect(TAILS3_STATES.length).toBeGreaterThanOrEqual(4); // число: не меньше 4 от куска
    for (const b of TAILS3_STATES) expect(BUILT_STATES.some(x => x.id === b.id)).toBe(true);
    expect((await built('t40-units-six')).save.game.realm.realmUnits.items.length).toBe(6); // число: 6 отрядов
    const sl = await built('t40-slaves-many'), sl0 = loadGame(gameFile('data/campaign/init.dat'));
    const slaves = (s: GameState) => menOf(s.save.game.realm.provinces.items[PROV]!.men[0]!).filter(m => m.caste === 25).length; // число: каста раба
    expect(slaves(sl) - slaves(sl0)).toBe(40); // число: man slave 0 40
    const tc = await built('t40-team-commanders'), tl = await built('t40-team-lonely');
    const W = { leader: 0, drag: 0, blink: false, ldrScroll: 0, lonelyScroll: 0 };
    expect(teamViewOf(tc, PROV, 0, W).leaders.length).toBe(13); // число: 13 командиров, как e40-team
    expect(teamViewOf(tl, PROV, 0, W).lonely.length).toBeGreaterThan(170); // число: больше 170 «одиноких»
    const ep = (await built('t40-edu-governor')).save.game.realm.provinces.items[PROV]!;
    const edu = education(ep);
    expect(edu.some(e => e.enabled)).toBe(true);
  });
  it('вид realm-unitreq: прокрутка scroll= двигает бегунок; teamhandler: ldry=, lonelyy= — прокрутка как у эталона', async () => {
    const six = await built('t40-units-six');
    expect(realmPanelLabState('realm-unitreq', six, { scroll: 1 }).unitReq?.scroll).toBe(1);
    const f0 = await realmPanelLabFrame(files, 'realm-unitreq', six, {}), f1 = await realmPanelLabFrame(files, 'realm-unitreq', six, { scroll: 1 });
    expect(sha(f0)).not.toBe(sha(f1));
    const tl = await built('t40-team-lonely');
    const r = await teamLabRender(files, tl, teamLabOpts(new URLSearchParams('ldry=160&lonelyy=400'))); // число: y бегунков (e40-team)
    expect([r.win.ldrScroll, r.win.lonelyScroll]).toEqual([133, 76]); // число: ✅ память эталона e40-team
    expect(sha(r.f)).toMatchSnapshot();
  });
});
