// Этап 50, реализатор К, п. 15 (stages/50-province-enter-2/out/feedback-15.md): PlaceInferior FUN_081cdb20 при входе — отряд
// с подчинёнными. Записи эталона (src/oracle50.py реализатора Р): sqenter (основная ветка — клетка строя от новой клетки
// командира) и sqblock2 (клетка строя занята мечником — FUN_08151160 от неё). Сценарий: Load exit.tsg → правый щелчок по 25 →
// первый кадр провинции = первая строка trace2 эталона: у всех людей 25 — клетка (x, y), постройка. Нет записи — пропуск.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const HOME = 25; // число: Halls of Freedom
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: меню Load, слот 1, 25 на Realm
const SQUAD = [280, 281, 284, 285, 286, 287]; // число: командир 280 и мечники (сохранение этапа 8 squad/start.tsg)
function click(app: AppSession, p: Pt, button = 0) { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0); }
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const rec = (id: string, f: string) => join(workDir(), '50-province-enter-2', id, f);
const log = (s: string) => process.stderr.write(`\n${s}\n`);

async function enterFrom(save: Uint8Array): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(save, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
  expect(app.shell.province).toBe(HOME);
  return app;
}

describe('этап 50 (К), п. 15: PlaceInferior при входе — отряд по клеткам строя ✅ sqenter, sqblock2', () => {
  it.each([
    ['sqenter', 'подчинённые — в клетках строя от новой клетки командира (128, 234)', 0],
    ['sqblock2', 'командир (128, 236); 285 и 286 — клетка строя занята мечником, FUN_08151160 от неё: (129, 237), (127, 233)', 12], // число: мечников-помех
  ] as const)('%s: Load exit.tsg → вход — %s; все люди 25 по клеткам = первый кадр trace2', async (id, _what, blockers) => {
    if (!existsSync(rec(id, 'exit.tsg')) || !existsSync(rec(id, 'trace2.jsonl'))) return;
    const first = JSON.parse(readFileSync(rec(id, 'trace2.jsonl'), 'utf8').split('\n')[0]) as { f: number; men: Record<string, { x: number; y: number; building: number; doing: number; tribe: number }> };
    const app = await enterFrom(new Uint8Array(readFileSync(rec(id, 'exit.tsg'))));
    const p = app.game!.state.save.game.realm.provinces.items[HOME];
    const live = allMen(p).filter(m => m.doing !== 10 && first.men[m.index]?.doing !== 10); // число: призраки (doing 10) — не на карте
    const at = (m: { x: number; y: number; building: number }) => (m.building ? `b${m.building}` : `${m.x},${m.y}`);
    const d = live.filter(m => !first.men[m.index] || at(m) !== at(first.men[m.index])).map(m => `${m.index}:${at(m)}≠${first.men[m.index] ? at(first.men[m.index]) : '-'}`);
    log(`С-${id} (п. 15): кадр входа ${first.f}; живых ${live.length}, расхождений ${d.length} ${d.slice(0, 6).join(' ')}`);
    expect(d).toEqual([]);
    const squad = SQUAD.map(i => allMen(p).find(m => m.index === i)!);
    expect(squad.map(m => `${m.x},${m.y}`)).toEqual(SQUAD.map(i => `${first.men[i].x},${first.men[i].y}`));
    expect(live.filter(m => m.tribe === 0 && m.caste === 26 && !SQUAD.includes(m.index) && m.building === 0).length).toBeGreaterThanOrEqual(blockers); // число: мечник
  }, 300_000);
});
