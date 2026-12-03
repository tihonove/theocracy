// Этап 51, кусок Т, критерий 13: человек под курсором (cProvince FUN_081dd510 ближний вид, вызов 0x81dd942; FUN_081dd990
// дальний, 0x81dddc2) берётся, только если Man_IsVisibleToPlayer ≠ 2 — эталон против порта. Сцена t-hover (t_oracle.py):
// провинция 25 «чужая» (люди племени 3), глаз игрока — жрец; курсор на чужих в тумане и на виду, затем F2 — то же в дальнем
// виде; запись — +0x40e44 после 3 кадров. Порт: view/province/hit.ts manAtNear / manAtFar с видимостью экрана (screenPeople
// sight — живой туман симуляции) в том же кадре. Без видимости порт взял бы людей в тумане — проверка, что читатель нужен.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame } from '../src/core/index.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { manAtFar, manAtNear, screenFiles, screenFromState, screenPeople } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { hasT51, loadT51, provOf, runT51 } from './lib/t51.ts';

const WIN_Y = 30; // число: окно карты провинции — с y = 30

interface Hover { kind: string; f: number; man: number; screen: [number, number]; view: [number, number]; selMan: number; frame: number }

describe.skipIf(!hasT51('t-hover'))('этап 51, кр. 13: человек под курсором — только видимый', () => {
  it('t-hover: +0x40e44 эталона = выбор порта в том же кадре (ближний и дальний вид); в тумане — никого', async () => {
    const sc = loadT51('t-hover');
    const evs = sc.steps.filter(s => s.kind === 'hover' || s.kind === 'farHover') as unknown as Hover[];
    const pick = sc.steps.find(s => s.kind === 'pick') as unknown as { fog: number[][]; seen: number[][] };
    expect(pick.fog.length).toBeGreaterThan(0);
    expect(pick.seen.length).toBeGreaterThan(0);
    const fogMen = new Set(pick.fog.map(x => x[0]));
    const { res } = await provRes();
    await res.load(screenFiles(provOf(loadGame(new Uint8Array(readFileSync(sc.start))), sc.prov)));
    const rows: string[] = [], bad: string[] = [];
    let blindPick = 0;
    const byF = new Map<number, Hover[]>();
    for (const e of evs) byF.set(e.frame, [...(byF.get(e.frame) ?? []), e]);
    await runT51(sc, (p, f) => {
      for (const e of byF.get(f) ?? []) {
        const s = screenFromState(p.s, sc.prov), prov = provOf(p.s, sc.prov);
        const pe = screenPeople(res, { ...s, people: { ...s.people, pose: combatPose } })!;
        const w = { x: e.screen[0] + e.view[0], y: e.screen[1] - WIN_Y + e.view[1] };
        const o = { pose: combatPose, sight: pe.sight };
        const got = (e.kind === 'hover' ? manAtNear(w, prov, o) : manAtFar(w, prov, o))?.index ?? 0;
        const blind = (e.kind === 'hover' ? manAtNear(w, prov, { pose: combatPose }) : manAtFar(w, prov, { pose: combatPose }))?.index ?? 0;
        if (fogMen.has(e.man) && blind === e.man) blindPick++;
        rows.push(`${e.kind} ${e.man}${fogMen.has(e.man) ? ' (туман)' : ''}: эталон ${e.selMan} порт ${got}`);
        if (got !== e.selMan) bad.push(rows.at(-1)!);
      }
    }, Math.max(...evs.map(e => e.frame)));
    console.log(rows.join('\n'));
    expect(rows).toHaveLength(evs.length);
    expect(bad).toEqual([]);
    expect(evs.filter(e => fogMen.has(e.man)).every(e => e.selMan === 0)).toBe(true); // ✅ эталон: в тумане — никого
    expect(blindPick).toBeGreaterThan(0); // без видимости порт взял бы человека в тумане
  }, 300_000);
});
