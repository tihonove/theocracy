// Этап 50, реализатор Н, п. 13 (stages/50-province-enter-2/out/feedback-13.md): ход носильщиков после входа — у порта старт
// на 2–3 кадра раньше эталона. Сценарии против трасс эталона этапа 39 (rndshim: work/39-province-enter/a/s3, a/s6 — Load
// X.tsg → вход в 25 → ≈ 4 с → Escape; трасса людей по кадрам, ProvTracer). Нет записи — сверка пропускается.
// Звенья (📖, ✅ этими трассами):
//   1. ворота cMan::Process 0x80a0c60 (cMan.c 8765): стоящий в простое (mode 6 status 0xd) без приказа — логика (vslot52 →
//      Man_CmdToBuilding) только в кадр, где (номер + кадр анимации) & 3 = 0, или когда анимация стояния кончилась
//      (economy/work.ts manFrame; длина анимации — шов ядра SimContext.animLength, таблица у модуля боя);
//   2. Man_CmdToBuilding → mode 1 status 3, запрос пути; путь из очереди — в конце кадра, status 2 — в следующем кадре, и в нём
//      человек ещё не идёт (combat/frame.ts stepToward: «путь пришёл — status 2 и break»);
//   3. поворот на 45° за кадр, шаг — когда смотрит куда надо (WalkToTarget, было и раньше);
//   4. касание цели носильщиком (FUN_08250cd0 / FUN_08250d40) и неудачный вход — TryStep 0: Man_GoToWork (простой; новая цель —
//      vslot52 в кадр ворот) и упор (unk_164 + 1: идущий следом не ждёт, а перезапрашивает путь); удачный вход — шаг (анимация
//      ходьбы доигрывает внутри);
//   5. шаг — подклетка +0xf8 по новой клетке (cProvince::Step vslot34 0x81d20c0).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { liveOf } from '../src/combat/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: меню Load, слот 1, 25 на карте
const CARRIERS = ['976', '1634', '1636', '1637']; // число: носильщики s3 (feedback-13.md)
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
type TMan = { x: number; y: number; building: number; dir: number; doing: number; mode: number; status: number; realMode: number };
type Row = { f: number; men: Record<string, TMan> };
const trace = (run: string): Row[] | null => {
  const p = join(workDir(), '39-province-enter/a', run, 'trace.jsonl');
  return existsSync(p) ? readFileSync(p, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter((r: Partial<Row>) => r.men) : null;
};
async function loadAndEnter(save: string): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(new Uint8Array(readFileSync(join(workDir(), save))), 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
  return app;
}
const where = (m: { x: number; y: number; building: number; dir: number; doing: number }) =>
  (m.building ? `b${m.building}` : `${m.x},${m.y} d${m.dir} g${m.doing}`);

/** Кадры провинции 1…last (кадр порта N = кадр трассы N; после входа порт уже в кадре 1): у всех людей 25 — клетка, постройка,
 *  направление, doing; у носильщиков в кадрах 1…10 — ещё mode/status. Возврат — расхождения «кадр номер: порт≠эталон». */
async function compare(save: string, rows: Row[], last: number): Promise<string[]> {
  const app = await loadAndEnter(save);
  const byF = new Map(rows.map(r => [r.f, r.men]));
  const bad: string[] = [];
  for (let f = 1; f <= last; f++) {
    if (f > 1) app.tick(FRAME);
    expect(app.game!.state.screen).toMatchObject({ kind: 'province', frames: f });
    const o = byF.get(f);
    if (!o) continue; // кадр не снят
    const port = new Map(allMen(prov(app)).map(m => [String(m.index), m]));
    for (const [k, t] of Object.entries(o)) {
      if (t.x === -1 && !t.building) continue; // не на карте
      const m = port.get(k);
      if (!m) { bad.push(`${f} ${k}: нет`); continue; }
      if (where(m) !== where(t)) bad.push(`${f} ${k}: ${where(m)}≠${where(t)}`);
      if (f <= 10 && CARRIERS.includes(k)) { // число: кадры 1…10 — критерий п. 13
        const rt = liveOf(m).rt;
        if (rt.mode !== t.mode || rt.status !== t.status) bad.push(`${f} ${k}: m${rt.mode}s${rt.status}≠m${t.mode}s${t.status}`);
      }
    }
  }
  return bad;
}
/** Последний кадр в провинции: все люди ещё в реальном режиме (cMan +0x94 = 1). */
const lastIn = (rows: Row[]) => rows.filter(r => r.f > 0 && Object.values(r.men).every(m => m.realMode === 1)).pop()!.f;

describe('п. 13: ход носильщиков после входа — покадрово против трасс эталона (✅ a/s3, a/s6)', () => {
  it('a/s3 (s3-built): кадры 1…10 — 976, 1634, 1636, 1637 по mode/status, клетке, направлению и doing; все 112 людей — до выхода', async () => {
    const rows = trace('s3');
    if (!rows) return;
    // кадр логики k = первый кадр, где (номер + k) & 3 = 0: 1634 — 2, 1637 — 3, 976 и 1636 — 4 (feedback-13.md, gate_check.py)
    const at = (k: string, f: number) => rows.find(r => r.f === f)!.men[k];
    expect([at('1637', 3).status, at('976', 4).status, at('1636', 4).status]).toEqual([3, 3, 3]); // число: mode 1 status 3 — запрос пути
    const bad = await compare('5-core/saves/s3-built/X.tsg', rows, lastIn(rows));
    expect(bad).toEqual([]); // до правки — с кадра 1 (порт: все четверо в mode 1 в кадре 1, первые шаги на 2–4 кадра раньше)
  }, 600_000);

  it('a/s6 (s6-year): все люди 25 по кадрам до выхода', async () => {
    const rows = trace('s6');
    if (!rows) return;
    expect(await compare('5-core/saves/s6-year/X.tsg', rows, lastIn(rows))).toEqual([]);
  }, 600_000);
});
