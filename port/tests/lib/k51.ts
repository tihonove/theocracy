// Этап 51, кусок К: сцена эталона k-wall (обрушение стены М11 кадрами) — work/51-verify-tails-2/k/scenes/k-wall/ (снимает
// stages/51-verify-tails-2/src/k_wall.py поверх съёмщика d_oracle.py этапа 41), срез в git —
// stages/51-verify-tails-2/out/records-k/k-wall.json. Событие `anim`: стоп-кадры игры (SIGSTOP во сне между кадрами) —
// счётчик кадров провинции pf, объект cWallDestruct из ufoList (счётчик +0x10, точка +0x14/+0x18; нет — null), камера, тайл
// (0x28, 0x60) [байт 0, тайл], люди у стены [номер, x, y, племя], файл кадра.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapEditsOf, type Command, type MapCellEdit } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from './data.ts';
import { replayScene, type SceneRecord, type SceneRun } from './late.ts';

export const K51_RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 …/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/k_wall.py k-wall && … slice';
export const kDir = (id: string): string => join(workDir(), '51-verify-tails-2/k/scenes', id);
const recPath = (id: string) => join(repoRoot, 'stages/51-verify-tails-2/out/records-k', `${id}.json`);
export const hasKRecord = (id: string): boolean => existsSync(recPath(id));
export const hasKScene = (id: string): boolean => existsSync(join(kDir(id), 'before.tsg'));

export interface KShot { pf: number; pf2: number; wall: { counter: number; x: number; y: number } | null; view: [number, number]; tile: [number, number]; near: [number, number, number, number][]; file: string; ufos: number[] }
export interface KEv { kind: string; frame: number; f0?: number; f1?: number; man?: number; cell?: number[]; shots?: KShot[]; path?: number[][]; view?: number[] }
export type KRecord = Omit<SceneRecord, 'events'> & { events: (SceneRecord['events'][number] & KEv)[] };
export const kRecord = (id: string): KRecord => JSON.parse(readFileSync(recPath(id), 'utf8')) as KRecord;
export const kShots = (r: KRecord): KShot[] => (r.events.find(e => e.kind === 'anim') as KEv | undefined)?.shots ?? [];

/** Порт в кадр эталона pf (после кадра pf): объект cWallDestruct и правки карты. */
export interface KPort { wall: { counter: number; x: number; y: number } | null; edits: readonly MapCellEdit[] }
export interface KRun extends SceneRun { at: Map<number, KPort>; path: number[][] }

/** Повтор сцены: приказ эталона «идти» (правый щелчок между кадрами f0 и f1) — командой manMove в кадр `orderAt` (по
 *  умолчанию f0 + 1, как replayD этапа 41; точный кадр щелчка не снят ❓); в кадры стоп-кадров — объект и правки карты порта. */
export async function replayK(id: string, orderAt?: number): Promise<KRun> {
  const rec = kRecord(id);
  const orders = rec.events.filter(e => e.kind === 'order');
  const want = new Set(kShots(rec).map(x => x.pf));
  const at = new Map<number, KPort>(), path: number[][] = [];
  const run = await replayScene(id, {
    dir: kDir(id), rec: rec as unknown as SceneRecord,
    onFrame: (s, prov, f) => {
      const p = s.save.game.realm.provinces.items[prov];
      if (want.has(f)) at.set(f, { wall: p.wallUfo ? { ...p.wallUfo } : null, edits: [...mapEditsOf(s, prov)] });
      for (const o of orders) if (f >= o.f0!) {
        const m = p.men.flatMap(l => l ? [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])] : []).find(x => x.index === o.man);
        const last = path[path.length - 1];
        if (m && (!last || last[1] !== m.x || last[2] !== m.y)) path.push([f, m.x, m.y]);
      }
      const cmds: Command[] = [];
      for (const o of orders) if ((orderAt ?? o.f0! + 1) - 1 === f) cmds.push({ type: 'manMove', tribe: s.save.game.playerTribe, province: prov, men: [o.man!], x: o.cell![0], y: o.cell![1] } as Command);
      return cmds;
    },
  });
  return { ...run, at, path };
}

/** Кадр щелчка эталона не снят (между f0 и f1): берём кадр из [f0 + 1, f1], при котором трасса носителя эталона (кадры входа в
 *  клетки, событие anim.path) совпала с портом; первая попытка — сдвиг по кадру создания объекта. Нет такого — null. */
export async function replayKAligned(id: string): Promise<{ run: KRun; orderAt: number; tried: number[] } | null> {
  const rec = kRecord(id), o = rec.events.find(e => e.kind === 'order')!, anim = rec.events.find(e => e.kind === 'anim')!;
  const created = kShots(rec).find(x => x.wall?.counter === 0)?.pf;
  const trace = (anim.path ?? []).slice(1); // первая точка — начало опроса, не вход в клетку
  const tried: number[] = [];
  const ok = (r: KRun) => trace.every(([f, x, y]) => r.path.find(p => p[1] === x && p[2] === y)?.[0] === f);
  const first = await replayK(id);
  tried.push(o.f0! + 1);
  if (ok(first)) return { run: first, orderAt: o.f0! + 1, tried };
  const portCreated = [...first.at].find(([, a]) => a.wall?.counter === 0)?.[0]
    ?? [...first.at].filter(([, a]) => a.wall).map(([f, a]) => f - a.wall!.counter)[0];
  const guess = created !== undefined && portCreated !== undefined ? o.f0! + 1 + created - portCreated : o.f0! + 1;
  const cand = [guess, ...Array.from({ length: o.f1! - o.f0! }, (_, i) => o.f0! + 1 + i).filter(f => f !== guess)];
  for (const f of cand) {
    if (f < o.f0! + 1 || f > o.f1! || tried.includes(f)) continue;
    tried.push(f);
    const r = await replayK(id, f);
    if (ok(r)) return { run: r, orderAt: f, tried };
  }
  return null;
}
