// Этап 39, реализатор В: состояния воспроизведения (states/built/feedback-39c.ts) в каталоге и лаборатории — открываются по
// адресу с командами (как в description) и дают то, что описано. Приказ и Escape «в одном такте» лаборатория (ядро) не
// воспроизводит: «труба» — у оболочки (app/session.ts); её проверяют tests/feedback-39c-oracle.test.ts и e2e.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB39C_HUT, FB39C_ITEM, FB39C_SLAVES, FB39C_STATES } from '../states/built/feedback-39c.ts';

const files = diskFiles();
const HOME = 25; // число: Halls of Freedom
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (id: string, cmd: string, t: number) => openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}${cmd}&t=${t}`));
const list = (xs: number[]) => xs.map(x => `${x}.`).join('');
// рамка march новой партии — 41 человек (✅ трасса c/hut-miss, кадр исполнения приказа)
const MARCH = [756, 757, 759, 760, 761, 764, 765, 766, 767, 768, 769, 770, 771, 772, 773, 774, 775, 776, 777, 778, 779, 780, 781, 785, 786, // число: номера людей эталона
  787, 788, 789, 790, 791, 792, 1609, 1612, 1618, 1619, 1620, 1621, 1622, 1624, 1638, 1639]; // число: номера людей эталона

describe('состояния воспроизведения этапа 39 (В): каталог и лаборатория', () => {
  it('в каталоге — три', () => { expect(FB39C_STATES.length).toBe(3); for (const b of FB39C_STATES) expect(BUILT_STATES).toContain(b); }); // число: состояний
  it('fb39c-mitem: вход, «подобрать» копейщиком, через три такта Escape — у предмета и с ним, предмет — призрак', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb39c-mitem')!.load(src);
    const men0 = allMen(s0.save.game.realm.provinces.items[HOME]);
    const it0 = men0.find(m => m.caste === 5 && m.mitem?.item?.type === FB39C_ITEM)!; // число: cMitemObj
    const sp0 = men0.find(m => m.caste === 1 && m.tribe === 0 && m.y === it0.y && m.x === it0.x + 6)!; // число: копейщик в шести клетках правее
    expect(sp0).toBeDefined();
    const s = await open('fb39c-mitem', `&cmd=1@manPickUp:tribe=0,province=${HOME},men=${sp0.index}.,item=${it0.index}&cmd=4@leaveProvince`, 5); // число: такты
    const men = allMen(s.state.save.game.realm.provinces.items[HOME]);
    const sp = men.find(m => m.index === sp0.index)!, it = men.find(m => m.index === it0.index)!;
    expect(s.state.screen.kind).toBe('realm');
    expect(sp.items.map(x => x.type)).toEqual([FB39C_ITEM]);
    expect([sp.x, sp.y, sp.voidPosReason]).toEqual([it.x, it.y, 3]); // число: «стоит»
    expect(it.doing).toBe(10); // число: призрак
  }, 300_000);
  it('fb39c-hut: вход, 41 человек march — в хижину 462, через два такта Escape — внутри 8', async () => {
    const s = await open('fb39c-hut', `&cmd=1@manToBuilding:tribe=0,province=${HOME},men=${list(MARCH)},building=${FB39C_HUT}&cmd=3@leaveProvince`, 4); // число: такты
    const hut = s.state.save.game.realm.provinces.items[HOME].buildings.find(b => b.index === FB39C_HUT)!;
    expect(s.state.screen.kind).toBe('realm');
    expect([hut.workers.length, hut.menInside]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE; до этапа 39 — 41
  }, 300_000);
  it('fb39c-esc-site: вход — 8 рабов назначены на стройку, идут по карте (основа сценария «приказ и Escape в одном такте»)', async () => {
    const s = await open('fb39c-esc-site', '', 30); // число: такты — вышли и идут
    const p = s.state.save.game.realm.provinces.items[HOME];
    const site = p.buildings.find(b => b.underConstruction)!;
    const slaves = allMen(p).filter(m => m.workBuilding === site.index);
    expect(slaves.length).toBe(FB39C_SLAVES);
    expect(slaves.some(m => m.building === 0 && m.x !== 0xffff)).toBe(true); // число: «нет места»
  }, 300_000);
});
