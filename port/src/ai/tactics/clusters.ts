// Кластеры людей игрока (cEnemyGroup) — notes-battleai.md §4.1: сбор (состояние 1, 0x805f970), «рядом» (0x805d500),
// добавление со случайной вставкой (0x805d8d0, 1 Rnd), волна по фронту (0x80607c0), пересев/сопровождение/номера
// (0x805fe20, 0x8060190, 0x8060450), новые кластеры (0x8060600).

import { rndScaled, type Man, type Province, type RngState } from '../../core/index.ts';
import { alive, type AiNode, type BattleAi, type EnemyCluster } from './state.ts';

const NEAR2 = 0xe2; // число: порог dx² + dy² < 226 (FUN_0805d500)
const NEW = 0, FRONT = 1, OLD = 2; // число: флаг cAIMan +0x10 в кластере

/** InsertRandom (0x8054840 / хвост 0x805d8d0) 📖: r = ⌊Rnd·(n+1)⌋; после r-го узла (с 0), r ≥ n — в конец. */
export function insertRandom<T>(list: T[], node: T, rng: RngState): void {
  const r = rndScaled(rng, list.length + 1);
  if (r < list.length) list.splice(r + 1, 0, node); else list.push(node);
}

/** Позиция человека для кластеров: в здании — центр здания в клетках людей (3·bx + (~yc & 1), 3·yc), yc = by + (bh >> 1). */
export function clusterPos(m: Man, p: Province): { x: number; y: number } {
  if (m.building) {
    const b = p.buildings.find(q => q.index === m.building);
    if (b) { const yc = b.y + (b.h >> 1); return { x: b.x * 3 + (~yc & 1), y: yc * 3 }; } // число: клетка карты = 3 клетки людей
  }
  return { x: m.x, y: m.y };
}

/** cEnemyGroup::Near 0x805d500 📖: пустой — да; иначе есть живой член-фронт (flag 1) с dx² + dy² < 226. */
export function near(e: EnemyCluster, m: Man, man: (i: number) => Man | null, p: Province): boolean {
  if (!e.men.length) return true;
  const a = clusterPos(m, p);
  for (const n of e.men) {
    const x = man(n.man);
    if (!alive(x) || n.flag !== FRONT) continue;
    const b = clusterPos(x, p);
    if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 < NEAR2) return true; // число: квадрат расстояния
  }
  return false;
}

/** cEnemyGroup::Add 0x805d8d0 📖: рамка (при уменьшении x/y ширина не растёт — так в коде), случайная вставка, flag 0. */
export function clusterAdd(e: EnemyCluster, node: AiNode, m: Man, rng: RngState): void {
  const x = m.x, y = m.y;
  if (!e.men.length) { e.x = x; e.y = y; e.w = 0; e.h = 0; }
  else {
    if (x < e.x) e.x = x;
    if (y < e.y) e.y = y;
    if (((e.x + e.w) >>> 0) < (x >>> 0)) e.w = x - e.x;
    if (((e.y + e.h) >>> 0) < (y >>> 0)) e.h = y - e.y;
  }
  insertRandom(e.men, node, rng);
  node.flag = NEW;
}

/** FUN_0805dae0: 0 → 1 (было новое — true), 1 → 2. */
export function advance(e: EnemyCluster): boolean {
  let any = false;
  for (const n of e.men) { if (n.flag === NEW) { any = true; n.flag = FRONT; } else n.flag = OLD; }
  return any;
}

/** Центр кластера (GetCenter 0x805df60): x + (w >> 1), y + (h >> 1) (беззнаково). */
export const center = (e: EnemyCluster): { x: number; y: number } => ({ x: e.x + ((e.w >>> 0) >>> 1), y: e.y + ((e.h >>> 0) >>> 1) });

/** Состояние 1 (0x805f970) 📖: люди игрока заново — живые и не в здании: лидер, его подчинённые, затем одиночки. */
export function collectEnemies(ai: BattleAi, p: Province): void {
  ai.enemies = [];
  const l = p.men[ai.player];
  if (!l) return;
  const take = (m: Man) => { if (alive(m) && !m.building) ai.enemies.push({ man: m.index, flag: OLD }); };
  for (const g of l.groups) { take(g.leader); for (const m of g.members) take(m); }
  for (const m of l.singles) take(m);
}

/** Grow 0x80607c0 📖: волна по фронту из списка людей игрока; мёртвые узлы выбрасываются. */
export function grow(ai: BattleAi, e: EnemyCluster, man: (i: number) => Man | null, p: Province, rng: RngState): void {
  for (const n of e.men) n.flag = FRONT; // FUN_0805dab0
  do {
    for (const n of [...ai.enemies]) {
      const m = man(n.man);
      if (!alive(m)) { ai.enemies.splice(ai.enemies.indexOf(n), 1); continue; }
      if (near(e, m, man, p)) { ai.enemies.splice(ai.enemies.indexOf(n), 1); clusterAdd(e, n, m, rng); }
    }
  } while (advance(e));
}

/** Состояние 6 (0x8060600) 📖: пока есть люди — новый кластер с номером nextGroupId++, рост; пустой — удалить. */
export function newClusters(ai: BattleAi, man: (i: number) => Man | null, p: Province, rng: RngState): void {
  while (ai.enemies.length) {
    const e: EnemyCluster = { id: ai.nextGroupId++, x: 0, y: 0, w: 0, h: 0, men: [] };
    ai.clusters.push(e);
    grow(ai, e, man, p, rng);
    if (!e.men.length) ai.clusters.splice(ai.clusters.indexOf(e), 1);
  }
}

/** Ближайший к центру живой член (0x805dc60; при равенстве — первый). */
function nearestToCenter(e: EnemyCluster, man: (i: number) => Man | null): AiNode | null {
  const c = center(e);
  let best: AiNode | null = null, bd = 0;
  for (const n of e.men) {
    const m = man(n.man);
    if (!alive(m)) continue;
    const d = (c.x - m.x) ** 2 + (c.y - m.y) ** 2; // число: квадрат расстояния
    if (!best || d < bd) { best = n; bd = d; }
  }
  return best;
}
const dropEnemy = (ai: BattleAi, idx: number) => { const k = ai.enemies.findIndex(n => n.man === idx); if (k >= 0) ai.enemies.splice(k, 1); };

/** Состояние 2 (0x805fe20) 📖: старые → +0x694, столько же новых; seed каждого старого переезжает в новый. */
export function reseed(ai: BattleAi, man: (i: number) => Man | null, rng: RngState): void {
  ai.old = ai.clusters;
  ai.clusters = ai.old.map(() => ({ id: 0, x: 0, y: 0, w: 0, h: 0, men: [] }));
  ai.old.forEach((o, i) => {
    const seed = nearestToCenter(o, man);
    if (!seed) return;
    o.men.splice(o.men.indexOf(seed), 1);
    clusterAdd(ai.clusters[i], seed, man(seed.man)!, rng);
    dropEnemy(ai, seed.man);
    advance(ai.clusters[i]);
  });
}

/** Состояние 3 (0x8060190, параметр 0) 📖: живые члены старого, «рядом» с новым — переезжают; узел в списке людей
 *  игрока удаляется в любом случае; повторять, пока что-то переехало. */
export function track(ai: BattleAi, man: (i: number) => Man | null, p: Province, rng: RngState): void {
  let moved: boolean;
  do {
    moved = false;
    ai.old.forEach((o, i) => {
      const e = ai.clusters[i];
      if (!e.men.length) return; // у оригинала пара без живого seed пропускается (пустой новый)
      for (const n of [...o.men]) {
        const m = man(n.man);
        if (!alive(m)) { o.men.splice(o.men.indexOf(n), 1); continue; }
        if (near(e, m, man, p)) { o.men.splice(o.men.indexOf(n), 1); clusterAdd(e, n, m, rng); moved = true; }
        dropEnemy(ai, n.man);
      }
      advance(e);
    });
  } while (moved);
}

/** Состояние 4 (0x8060450) 📖: |старый| < |новый| — номер переходит; иначе цели групп с этим номером := 0; старые и пустые
 *  новые удаляются. */
export function commit(ai: BattleAi): void {
  ai.old.forEach((o, i) => {
    const e = ai.clusters[i];
    if (o.men.length < e.men.length) e.id = o.id;
    else for (const g of ai.groups) if (g.type === 1 && g.target === o.id) g.target = 0;
  });
  ai.old = [];
  ai.clusters = ai.clusters.filter(e => e.men.length);
}
