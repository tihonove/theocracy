// Этап 74, п. 5 (stages/74-tails/out/research.md, «5. Счётчик предмета»): счётчик кадра предмета на земле (cMitemObj +0x210,
// Man.mitem.unk) крутится только в открытой провинции — +1 за кадр провинции (cMan::Process → vslot53); в Realm и пока открыта
// другая провинция стоит. ✅ эталон (oracle74.py run, work/74-tails/oracle/save02/meta.json): save02 человека, 16 предметов
// столицы 25 — в 25 за 263 кадра провинции у всех +263 mod 20 = +3; в Realm 165 дней (время пущено) и в 32 184 кадра — без
// изменений; в .tsg, сохранённом в Realm, — те же числа. Порт — так же (этот тест).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { menOf, type Province } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';

const HOME = 25, OTHER = 32, FRAMES = 20; // число: столица, провинция с жрецами save02, кадров предмета (vslot53)
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const HAS_HUMAN = existsSync(`${HUMAN}/save02.tsg`);
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === 'save02.tsg' && HAS_HUMAN ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null),
};
const cat = buildCatalog(readOracleDescs(), HAS_HUMAN ? ['save02.tsg'] : []);
const items = (p: Province) => menOf(p.men[9]!).filter(m => m.caste === 5).map(m => m.mitem!.unk); // число: «племя» 9, каста cMitemObj
const prov = (s: Session, i: number) => s.state.save.game.realm.provinces.items[i]!;
const steps = (s: Session, n: number) => { for (let i = 0; i < n; i++) s.step(); };

/** Путь эталона: вход в 25 → N кадров → Realm (время пущено, `realm` тактов) → [другая провинция, `other` тактов]. */
async function path(state: string, n: number, realm: number, other?: number) {
  const s = await openSession(cat, src, parseAddress(`view=play&state=${state}&modules=${PLAY_MODULES}&t=0`));
  const u0 = items(prov(s, HOME));
  await s.send({ type: 'enterProvince', province: HOME }); steps(s, n);
  const inside = items(prov(s, HOME));
  await s.send({ type: 'leaveProvince' }); s.step(); await s.send({ type: 'resume' });
  const day0 = s.state.save.game.realm.day; steps(s, realm);
  const realmDays = s.state.save.game.realm.day - day0, afterRealm = items(prov(s, HOME));
  let afterOther: number[] | undefined;
  if (other !== undefined) { await s.send({ type: 'enterProvince', province: OTHER }); steps(s, other); afterOther = items(prov(s, HOME)); }
  return { u0, inside, realmDays, afterRealm, afterOther };
}

describe('этап 74, п. 5: счётчик кадра предмета на земле крутится только в открытой провинции', () => {
  it('built/fb71-mitem: в 25 +1 за кадр; в Realm (время идёт) — стоит', async () => {
    const r = await path('built/fb71-mitem', 7, 150); // число: кадров в 25 и тактов Realm
    expect(r.u0.length).toBe(4); // число: предметов состояния
    expect(r.inside).toEqual(r.u0.map(u => (u + 7) % FRAMES)); // число: кадров в 25
    expect(r.realmDays).toBeGreaterThan(0);
    expect(r.afterRealm).toEqual(r.inside);
  }, 300_000);

  it.skipIf(!HAS_HUMAN)('save02 человека — путь эталона: 25 → Realm (дни идут) → 32: счётчики 16 предметов 25 стоят', async () => {
    const r = await path('human/save02.tsg', 3, 150, 184); // число: кадров в 25 (как +3 у эталона), тактов Realm, кадров в 32 (как у эталона)
    expect(r.u0.length).toBe(16); // число: предметов в 25 save02
    expect(r.inside).toEqual(r.u0.map(u => (u + 3) % FRAMES)); // число: как у эталона — 263 кадра = +3 mod 20
    expect(r.realmDays).toBeGreaterThan(100); // число: дней Realm (у эталона 165)
    expect(r.afterRealm).toEqual(r.inside);
    expect(r.afterOther).toEqual(r.inside);
    // те же числа, что эталон записал (meta.json, realm-a…in32-b — по номерам предметов в порядке списка): 5→8, 16→19, 17→0 …
    const oracle = `${process.env.HOME}/workspace/theocracy/work/74-tails/oracle/save02/meta.json`;
    if (existsSync(oracle)) {
      const m = JSON.parse(readFileSync(oracle, 'utf8')) as { items: { tag: string; items: Record<string, { c210: number }> }[] };
      const ids = menOf(prov(await openSession(cat, src, parseAddress('view=play&state=human/save02.tsg&t=0')), HOME).men[9]!).filter(x => x.caste === 5).map(x => x.index);
      for (const tag of ['realm-a', 'realm-c', 'in32-b']) {
        const rec = m.items.find(x => x.tag === tag)!;
        expect(ids.map(i => rec.items[String(i)]!.c210), tag).toEqual(r.afterOther);
      }
    }
  }, 300_000);
});
