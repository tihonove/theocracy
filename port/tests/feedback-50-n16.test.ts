// Этап 50, реализатор Н, п. 16 (stages/50-province-enter-2/out/feedback-16.md): «−» касты выводит первого вошедшего — 834 у
// эталона, 835 у порта. Правило «−» (первый занятый слот) у порта было верное; расходились (а) ввод старого теста (три «+» в одном
// кадре вместо кадров 117/132/147), (б) ход носильщиков (п. 13: ворота cMan::Process, путь через кадр, поворот), (в) слоты людей
// постройки: у оригинала — tPtrStorage с «дырами» (AddMan 0x81b40d0 — в первую дыру; выход FUN_081b4250 — слот := 0), у порта
// был плотный список (push / splice). Плюс «+» панели — Man_CmdStop(1): ворота открыты, приказ к постройке — в том же кадре.
// Запись эталона plus3t (src/oracle50.py): Load save00 e37-school → вход → школа 629 → «+» раба ×3 → «−» → Escape; трасса — люди
// и слоты школы (bslots) по кадрам. Нет записи — сценарий пропускается (юнит-тесты слотов идут всегда).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { mibDismissMan } from '../src/app/economy-panels.ts';
import { addToSlots, insideCountOf, insideOf, loadGame, menOf, removeFromSlots, saveGame, type Man, type Province } from '../src/core/index.ts';
import { liveOf } from '../src/combat/index.ts';
import { addMan } from '../src/economy/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL } from '../src/view/panels/province/index.ts';
import { workDir } from './lib/data.ts';
import { restSide } from './lib/side-rest.ts';
import { ctxOf, start } from './lib/economy.ts';

const files = diskFiles();
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25, SCHOOL = 629; // число: Halls of Freedom, школа записи
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }, SITE = { x: 291, y: 422 }; // число: экранные точки plus3.py
const MIB_ADD = 'mib-202', MIB_SUB = 'mib-203'; // число: «+» / «−» строки раба cVOBldMIB (0xc6 / 0xc7 + 2·2)
const REC = join(workDir(), '50-province-enter-2/plus3t');
const WATCH = ['794', '834', '835']; // число: назначенные «+» (b39-plus3)
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const trim = (a: readonly number[]) => { const b = [...a]; while (b.length && b[b.length - 1] === 0) b.pop(); return b; };
type TMan = { x: number; y: number; building: number; mode: number; status: number; work: number; realMode: number };
type Row = { f: number; men: Record<string, TMan>; bslots: Record<string, { slots: number[] }> };

describe('п. 16: «−» выводит первого вошедшего — слоты школы по кадрам против эталона (✅ plus3t)', () => {
  it.skipIf(!existsSync(join(REC, 'trace.jsonl')))('«+» в кадрах эталона, «−» — выведен 834; слоты 629 и люди 794, 834, 835 по кадрам = трассе', async () => {
    const rows = readFileSync(join(REC, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row).filter(r => r.men);
    // кадры ввода — по трассе: «+» — кадр, где назначенный (work = 629) уже получил приказ (Man_CmdStop открыл ворота: mode 1 status 3
    // в том же кадре); «−» — кадр, где 834 снят с работы и вне школы
    const fPlus = WATCH.map(k => rows.find(r => r.men[k].work === SCHOOL)!.f).sort((a, b) => a - b);
    expect(fPlus).toEqual([117, 132, 147]); // число: кадры трассы (meta fPlus 125/140/156 — другой счётчик скрипта)
    const fMinus = rows.find(r => r.f > fPlus[2] && r.men['834'].work === 0)!.f;
    expect(fMinus).toBe(619); // число: кадр трассы
    const last = rows.filter(r => Object.values(r.men).every(m => m.realMode === 1)).pop()!.f;
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await app.importSave(new Uint8Array(readFileSync(join(REC, 'start.tsg'))), 0);
    click(app, LOAD); await app.settled(); app.tick(0);
    click(app, SLOT1); await app.settled(); app.tick(0);
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    click(app, SITE);
    expect(app.shell.prov!.selectedBuilding).toBe(SCHOOL);
    const school = prov(app).buildings.find(b => b.index === SCHOOL)!;
    const region = (id: string) => { restSide(app); return panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === id)!; };
    const byF = new Map(rows.map(r => [r.f, r]));
    const bad: string[] = [];
    let dismissed: number[] = [];
    for (let f = 1; f <= last; f++) {
      if (fPlus.includes(f)) click(app, center(region(MIB_ADD).rect));
      if (f === fMinus) { const before = insideOf(school); click(app, center(region(MIB_SUB).rect)); dismissed = before; }
      if (f > 1) app.tick(FRAME);
      const o = byF.get(f);
      if (!o) continue;
      const os = trim(o.bslots[SCHOOL].slots);
      if (JSON.stringify(school.workers) !== JSON.stringify(os)) bad.push(`${f} слоты ${JSON.stringify(school.workers)}≠${JSON.stringify(os)}`);
      const men = new Map(allMen(prov(app)).map(m => [String(m.index), m]));
      for (const k of WATCH) {
        const m = men.get(k)!, t = o.men[k], rt = liveOf(m).rt;
        const a = [m.x, m.y, m.building, rt.mode, rt.status, m.workBuilding], b = [t.x, t.y, t.building, t.mode, t.status, t.work];
        if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${f} ${k} ${JSON.stringify(a)}≠${JSON.stringify(b)}`);
      }
    }
    expect(bad).toEqual([]); // до правки: 794 — приказ на 2 кадра позже; после «−» слоты [835, 794] (плотный список), а у эталона [0, 835, 794]
    expect(dismissed).toEqual([834, 835, 794]); // число: вошли в порядке 834 (кадр 139), 835 (152), 794 (153)
    expect(school.workers).toEqual([0, 835, 794]); // число: «−» — первый занятый слот (834), его слот — дыра
  }, 600_000);
});

describe('п. 16: слоты людей постройки с дырами (AddMan 0x81b40d0, FUN_081b4250) 📖, ✅ ranchfull2', () => {
  it('выход оставляет дыру; вход — в первую дыру; хвостовые дыры отбрасываются; счёт — по занятым', () => {
    const b = { workers: [788, 781] };
    addToSlots(b, 5); // число: человек 5 — в конец (дыр нет)
    expect(b.workers).toEqual([788, 781, 5]);
    expect(removeFromSlots(b, 781)).toBe(true);
    expect(b.workers).toEqual([788, 0, 5]); // число: дыра в середине
    expect(removeFromSlots(b, 5)).toBe(true);
    expect(b.workers).toEqual([788]); // число: хвост — прочь
    expect(removeFromSlots(b, 999)).toBe(false); // число: не было
    expect(removeFromSlots(b, 0)).toBe(false);
    const h = { workers: [0, 5] }; // число: дыра и человек 5
    expect(removeFromSlots(h, 0)).toBe(false); // дыра — не человек
    expect(h.workers).toEqual([0, 5]);
    // ranchfull2 (ранчо 480): [788, 0, 781] → вышел 788 → [0, 0, 781] → вошёл 1618 → [1618, 0, 781] (не в конец)
    const r = { workers: [788, 0, 781] };
    removeFromSlots(r, 788);
    expect(r.workers).toEqual([0, 0, 781]);
    addToSlots(r, 1618);
    expect(r.workers).toEqual([1618, 0, 781]);
    expect([insideOf(r), insideCountOf(r)]).toEqual([[1618, 781], 2]);
  });

  it('экономика: addMan — в первую дыру; «−» (mibDismissMan) — первый занятый слот касты', () => {
    const s = start(), ctx = ctxOf(s), p = s.save.game.realm.provinces.items.find(x => x.buildings.length && x.men[x.buildings[0].tribe]?.singles.length)!;
    const b = p.buildings[0], men = p.men[b.tribe].singles.slice(0, 3);
    b.workers = [men[0].index, 0, men[1].index]; b.menInside = 2; // число: дыра в слоте 1
    expect(addMan(b, men[2], ctx)).toBe(true);
    expect(b.workers).toEqual([men[0].index, men[2].index, men[1].index]);
    b.workers = [0, men[1].index, men[2].index];
    expect(mibDismissMan(p, b, men[1].caste)).toBe(men[1].index); // слот 0 — дыра, пропуск
  });

  it('.tsg: пишутся только занятые слоты по порядку (n × u16) — байт в байт как плотный список; читается плотно', () => {
    const s = start();
    const b = s.save.game.realm.provinces.items.flatMap(p => p.buildings)[0];
    b.workers = [11, 22]; b.menInside = 2; // число: номера людей
    const dense = saveGame(s);
    b.workers = [0, 11, 0, 22]; // число: те же с дырами
    const holes = saveGame(s);
    expect(Buffer.from(holes).equals(Buffer.from(dense))).toBe(true);
    const back = loadGame(holes).save.game.realm.provinces.items.flatMap(p => p.buildings)[0];
    expect(back.workers).toEqual([11, 22]); // число: загрузка — AddMan подряд (0x81b5419)
  });
});
