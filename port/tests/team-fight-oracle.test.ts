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
import { loadNormalize, menOf, readSave, saveTitle, withTitle, writeSave, type Man } from '../src/core/index.ts';
import { diffFrom } from './lib/oracle.ts';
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
const have = ['trace.jsonl', 'steps.json', 'teamfight.tsg'].every(f => existsSync(join(DIR, f)));

describe.skipIf(!have)('построение из окна в деле: люди по кадрам = эталону', () => {
  const rows: Row[] = have ? readFileSync(join(DIR, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row) : [];
  const steps: Step[] = have ? JSON.parse(readFileSync(join(DIR, 'steps.json'), 'utf8')) as Step[] : [];

  it('каждый кадр: клетки и ST людей племени 0, ГСЧ, отряд и строй героя', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) replay(app, ['key space']);
    expect(fixBarrierMen(app, rows, PROV)).toEqual([]); // этап 36: 55, 56, 762 на барьерах init.dat при входе переносит FUN_081cd500 — в клетки первого снимка эталона (до этапа 36 — [55, 56, 762])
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

  it('teamfight.tsg (сохранение после действий окна: сетка 3 с шаблоном 2, поворот 1, места): readSave → writeSave побайтно; ' +
    'строй героя в .tsg = памяти эталона перед сохранением; цикл загрузки порта не теряет полей строя (критерий 11)', () => {
    const X = new Uint8Array(readFileSync(join(DIR, 'teamfight.tsg')));
    const sv = readSave(X);
    const out = writeSave(withTitle(sv, saveTitle(sv)));
    expect(out.length).toBe(X.length);
    expect(diffFrom(out, X)).toBe(0); // число: с 0x40 (заголовок — имя позиции)
    const last = steps.at(-1) as Step & { men: Record<string, { grid: number; orient: number; places: number[]; leader?: number; formationLeading?: number; grids?: ({ template: number; cells: number[] } | null)[] }> };
    const p = sv.game.realm.provinces.items[PROV]!, all = menOf(p.men[0]!), hero = all.find(m => m.index === HERO)!;
    const oh = last.men[String(HERO)]!;
    expect([hero.unk1bc, hero.unk1bd, hero.formationLeading]).toEqual([oh.grid, oh.orient, oh.formationLeading]);
    expect([hero.unk1bc, hero.unk1bd]).toEqual([2, 1]); // число: строй 3 (окно), поворот j
    oh.grids!.forEach((g, k) => {
      expect(((hero.grids!.tail[k] ?? 0) << 16) >> 16).toBe(g!.template); // число: s16 шаблона
      expect(hero.grids!.cells[k]).toEqual(g!.cells);
    });
    expect(((hero.grids!.tail[2] ?? 0) << 16) >> 16).toBe(2); // число: сетка 3 — шаблон 2 (кнопка шаблона окна)
    const members = p.men[0]!.groups.find(g => g.leader === hero)!.members;
    expect(members.length).toBe(42); // число: 42 бойца
    for (const m of members) expect(m.unk1be.map(v => v | 0)).toEqual(last.men[String(m.index)]!.places);
    const again = readSave(writeSave(withTitle(loadNormalize(readSave(X)), saveTitle(sv))));
    const key = (m: Man) => JSON.stringify([m.index, m.unkFa, m.unk1bc, m.unk1bd, m.unk1be, m.formationLeading, m.grids]);
    expect(menOf(again.game.realm.provinces.items[PROV]!.men[0]!).map(key).sort()).toEqual(all.map(key).sort());
  });

  it('запись = манифесту stages/32-teamhandler/out/manifest-teamfight.sha256', () => {
    const m = parseManifest(readFileSync(join(repoRoot, 'stages/32-teamhandler/out/manifest-teamfight.sha256'), 'utf8'));
    expect(m.length).toBeGreaterThanOrEqual(2); // число: steps.json, trace.jsonl
    const bad = m.filter(e => createHash('sha256').update(readFileSync(join(workDir(), e.path))).digest('hex') !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});
describe('запись teamfight', () => { it('есть', () => { if (!have) console.warn(`нет записи ${DIR} — снять: ${RECREATE}`); }); });
