// Досверка автобоя Е1×2, Е2 этапа 10 (вход отряда игрока в 31 Axocopan с её армией) — теперь, когда известен порядок людей
// в списках провинции: этап 11 снял его из памяти (work/11-ai/scenarios/enter-31-*/province.json, кадр ~100: списки по
// племенам — отряды [лидер, члены…] и одиночки по порядку). Вход детерминирован (ГСЧ кадра 3 = 105107 в Е1 и в С7/С8), так что
// порядок тот же, что у прогонов этапа 10. Люди и ГСЧ — из кадра «до» записей этапа 10 (records/battles.json, preFrame).
import { rngNext, type GameEvent, type GameState, type Man } from '../../src/core/index.ts';
import { emulatedBattle, emulatedEscape, realmCtx, sweep } from '../../src/realm/index.ts';
import { aiJson } from './ai-oracle.ts';
import { frameMan, scenState, type BattleRec } from './realm-oracle.ts';
import { ctxOf, selap } from './realm.ts';

export interface Lists { groups: number[][]; singles: number[] }
/** Списки людей провинции из памяти эталона (последний снимок province.json этапа 11). */
export const oracleLists = (id11: string): Record<string, Lists> => {
  const snaps = aiJson<{ lists: Record<string, Lists> }[]>(id11, 'province.json');
  return snaps[snaps.length - 1].lists;
};

/** Состояние боя: «до» этапа 10 + люди кадра «до» в порядке списков эталона (мёртвых в кадре нет — пропускаются) + ГСЧ. */
export function e1Setup(id10: string, r: BattleRec, prov: number, lists: Record<string, Lists>, shift: number): { s: GameState; made: Map<number, Man> } {
  const s = scenState(id10), p = s.save.game.realm.provinces.items[prov];
  for (const e of p.enterPositions) e.men = { groups: [], singles: [] };
  const made = new Map<number, Man>();
  const get = (i: number): Man | null => {
    const fm = r.preFrame.men[String(i)];
    if (!fm) return null;
    const m = frameMan(i, fm);
    made.set(i, m);
    return m;
  };
  for (const [t, l] of Object.entries(lists)) {
    const dst = p.men[+t];
    for (const [lead, ...mem] of l.groups) {
      const L = get(lead);
      const ms = mem.map(get).filter((m): m is Man => !!m);
      if (L) dst.groups.push({ leader: L, members: ms });
      else dst.singles.push(...ms);
    }
    for (const i of l.singles) { const m = get(i); if (m) dst.singles.push(m); }
  }
  s.rng.main = { ...r.preFrame.rng };
  for (let k = 0; k < shift; k++) rngNext(s.rng.main);
  return { s, made };
}

/** Автобой Е1 по порядку списков эталона: ходы, HP всех людей кадра «после», ГСЧ. */
export function e1Fight(id10: string, r: BattleRec, prov: number, lists: Record<string, Lists>, shift: number) {
  const { s, made } = e1Setup(id10, r, prov, lists, shift), ev: GameEvent[] = [];
  const rc = realmCtx(s, ctxOf(s, selap(), ev));
  if (r.how === 'escape') emulatedEscape(rc, prov); else emulatedBattle(rc, prov);
  sweep(rc);
  const turns = ev.filter(e => e.type === 'battleTurn').map(e => [(e as { player: number }).player, (e as { enemy: number }).enemy]);
  const seen = [...made].filter(([i]) => r.lastFrame.men[String(i)]);
  return { s, turns, hp: seen.map(([i, m]) => [i, m.cur[0]]), want: seen.map(([i]) => [i, r.lastFrame.men[String(i)].hp]), count: s.rng.main.count };
}
