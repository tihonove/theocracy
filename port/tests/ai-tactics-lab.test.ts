// Лаборатория этапа 17 (критерий 4): «бой против ИИ в провинции» — вид `combat` этапа 8 (src/app/combat-lab.ts) на
// состояниях states/built/ai-tactics.ts с модулями `combat=original,ai=original`; экономика, магия, Realm, миссии — заглушки.
// Каждое состояние: открывается, кадр не пуст; после входа — боевой ИИ создан и инициализирован (Comm1, отряды); за N тактов
// люди ИИ идут к людям игрока (среднее расстояние уменьшается) или бой/сдача уже случились.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { AI_TACTICS_STATES } from '../states/built/ai-tactics.ts';
import { combatLabFrame, combatProvince, combatTablesHtml, defaultSelection } from '../src/app/combat-lab.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const PROV: Record<string, number> = { 'ai-small': 31, 'ai-medium': 31, 'ai-full': 31, 'ai-surrender': 25, 'ai-raid': 25, 'ai-patrol': 25 }; // число: провинции входа
const MODS = 'modules=combat=original,ai=original';
const addr = (id: string, t = 0) => `view=combat&state=built/${id}&${MODS}&cmd=enterProvince:province=${PROV[id]}&t=${t}`;
const open = (q: string) => openSession(cat, src, parseAddress(q));
const IDS = AI_TACTICS_STATES.map(b => b.id);
const COMM1 = 10; // число: каста Comm1
const alive = (m: Man) => m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10; // число: 2 умирает, 10 призрак
const menT = (s: Session, p: number, t: number) => { const l = s.state.save.game.realm.provinces.items[p].men[t]; return l ? [...menOf(l)].filter(alive) : []; };
/** Среднее расстояние (по клеткам людей) от людей ИИ на карте до ближайшего человека игрока. */
function gap(s: Session, p: number): number {
  const ai = menT(s, p, 1).filter(m => m.x !== 0xffff && !m.building), own = menT(s, p, 0).filter(m => m.x !== 0xffff && !m.building); // число: нет на карте
  if (!ai.length || !own.length) return 0;
  return ai.reduce((a, m) => a + Math.min(...own.map(o => Math.abs(o.x - m.x) + Math.abs(o.y - m.y) / 2)), 0) / ai.length; // число: y — шаг 2
}

describe('лаборатория «бой против ИИ» (вид combat, combat=original, ai=original; остальное — заглушки)', () => {
  it('состояний этапа не меньше 5, все в каталоге, вид combat есть', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(5);
    expect([...IDS].sort()).toEqual(['ai-full', 'ai-medium', 'ai-patrol', 'ai-raid', 'ai-small', 'ai-surrender']);
    expect(findView('combat')?.title).toMatch(/бой/);
    const doc = readFileSync(new URL('../../stages/17-ai-tactics/out/how-to-run.md', import.meta.url), 'utf8');
    expect(IDS.filter(id => !doc.includes(`state=built/${id}`))).toEqual([]);
  });
  it.each(IDS)('%s: открывается на заглушках, кадр не пуст; после входа — боевой ИИ: Comm1, отряды; ИИ идёт к игроку', async id => {
    const s = await open(addr(id, 0));
    const ev = s.step(); // такт 1: вход (команда адреса) и первый кадр
    expect(s.modules.combat.impl).toBe('original');
    expect(s.modules.ai.impl).toBe('original');
    for (const a of ['economy', 'magic', 'realm', 'missions'] as const) expect(s.modules[a].impl, a).toBe('stub');
    const p = PROV[id];
    expect(combatProvince(s.state)).toBe(p);
    expect(s.state.battleAi?.aiTribe).toBe(1); // число: Axocopan
    const l = s.state.save.game.realm.provinces.items[p].men[1]!;
    const comm = l.groups.filter(g => g.leader.caste === COMM1 && alive(g.leader));
    if (id !== 'ai-surrender') {
      expect(comm.length, 'Comm1').toBeGreaterThan(0);
      expect(comm.some(g => g.members.length > 0), 'отряд Comm1 + члены').toBe(true);
    }
    const sel = defaultSelection(s.state, p);
    const f = await combatLabFrame(s.files, s.state, p, sel);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 500); // число: кадр почти весь не чёрный
    expect(combatTablesHtml(s, p, sel)).toContain('<b id="cb-impl">original</b>');
    if (id === 'ai-surrender') {
      for (let i = 0; i < 3; i++) ev.push(...s.step()); // число: тактов
      expect(ev.some(e => e.type === 'surrender'), '«Enemy surrenders.»').toBe(true);
      return;
    }
    const g0 = gap(s, p);
    for (let i = 0; i < 300; i++) ev.push(...s.step()); // число: тактов — ИИ сближается
    const g1 = gap(s, p);
    const fought = ev.some(e => e.type === 'manHit' || e.type === 'manDied');
    expect(fought || g1 < g0, `сближение ${g0.toFixed(1)} → ${g1.toFixed(1)}`).toBe(true);
  }, 300_000);
});
