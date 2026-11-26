// Этап 32, кусок В (критерий 9): построение, выбранное в окне TeamHandler, в деле — люди по кадрам против эталона
// (stages/32-teamhandler/src/teamfight_oracle.py → work/32-teamhandler/teamfight, манифест
// stages/32-teamhandler/out/manifest-teamfight.sha256). Новая партия Prophecy, провинция 25: Alt+h, Shift+Alt+f, GROUP
// (42 бойца к герою №768), пауза; t — окно героя: радио строя 3 (+0x1bc := 2), шаблон 2 (0x2e(2, 2)), Exit (0x33 — сбор);
// пауза; j на панели строя (0x31 — поворот); пауза; правый щелчок по карте (приказ идти — отряд идёт строем); пауза.
// Эталон снят трассировщиком: снимок памяти на каждый кадр провинции (ГСЧ RandomServer, у людей племени 0 — клетка, doing,
// mode, status, командир, сетка, поворот, цель; у героя — шаблоны 4 сеток).
//
// Кадр ввода (след команды в трассе: командир — GROUP; +0x1bc — радио строя, прямая запись окна; шаблон сетки — кнопка
// шаблона; mode 10 подчинённых — сбор при Exit; +0x1bd — поворот; цель героя — приказ) и люди на барьерах init.dat —
// tests/lib/team-trace.ts. Сверка: каждый кадр трассы — клетка и ST каждого человека племени 0, ГСЧ (count RandomServer),
// отряд героя, его сетка, поворот, шаблоны 4 сеток.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { parseManifest } from '../src/platform/files.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { newGame } from './lib/port-saves.ts';
import { fixBarrierMen, planOf, replay, TraceRun, type Row } from './lib/team-trace.ts';

const DIR = join(workDir(), '32-teamhandler/teamfight');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/teamfight_oracle.py shoot';
const HERO = 768, PROV = 25; // число: герой №768, провинция 25
/** Прямая запись цикла окна (не «труба»): радио строя — +0x1bc (FUN_08180230). */
const DIRECT = new Set(['form-3']);
interface Step { tag: string; keys: string[]; pf: number; pfBefore?: number }
const have = existsSync(join(DIR, 'trace.jsonl')) && existsSync(join(DIR, 'steps.json'));

describe.skipIf(!have)('построение из окна в деле: люди по кадрам = эталону', () => {
  const rows: Row[] = have ? readFileSync(join(DIR, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row) : [];
  const steps: Step[] = have ? JSON.parse(readFileSync(join(DIR, 'steps.json'), 'utf8')) as Step[] : [];

  it('каждый кадр: клетки и ST людей племени 0, ГСЧ, отряд и строй героя', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) replay(app, ['key space']);
    expect(fixBarrierMen(app, rows, PROV)).toEqual([55, 56, 762]); // число: люди на барьерах init.dat
    const plan = planOf(steps.slice(1), rows, HERO, DIRECT);
    console.log('кадры ввода:', plan.map(p => `${p.tag}@${p.at}`).join(', '));
    // у каждого шага окна и приказа — след в трассе (иначе план не по эталону)
    for (const t of ['group', 'form-3', 'tpl-2', 'exit', 'turn-j', 'order']) expect(plan.find(p => p.tag === t)?.e ?? null).not.toBeNull();
    const run = new TraceRun(app, rows, plan, PROV, HERO);
    run.advance(rows.at(-1)!.f);
    console.log(`кадров сверено: ${run.checked} (${rows[0].f}…${rows.at(-1)!.f}); первый с расхождением: ${run.firstBad < 0 ? 'нет' : run.firstBad}; снимков до контрольной суммы: ${run.noSleep}`);
    expect(run.checked).toBe(rows.length);
    expect(run.noSleep).toBeLessThanOrEqual(Math.ceil(rows.length / 100)); // число: не больше 1 % кадров
    expect(run.report).toEqual([]);
  }, 900_000);

  it('запись = манифесту stages/32-teamhandler/out/manifest-teamfight.sha256', () => {
    const m = parseManifest(readFileSync(join(repoRoot, 'stages/32-teamhandler/out/manifest-teamfight.sha256'), 'utf8'));
    expect(m.length).toBeGreaterThanOrEqual(2); // число: steps.json, trace.jsonl
    const bad = m.filter(e => createHash('sha256').update(readFileSync(join(workDir(), e.path))).digest('hex') !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});
describe('запись teamfight', () => { it('есть', () => { if (!have) console.warn(`нет записи ${DIR} — снять: ${RECREATE}`); }); });
