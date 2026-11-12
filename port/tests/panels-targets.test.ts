// Точки щелчков для съёмки панелей провинции в эталоне (stages/14-panels/src/frames_province.py): своя постройка, свой
// одиночный человек и рамка вокруг группы своих — по камере кадра (как в тестах этапа 6: вход из сохранения, ближний
// вид — новая партия при входе, сохранения — после «ближний» + щелчок ZOOM). Точки считаются кодом порта (попадание —
// view/province/hit.ts) и проверяются здесь же: щелчок порта по точке выделяет ровно то, что ждёт сценарий.
// THEO_WRITE_TARGETS=1 — записать work/14-panels/targets.json (вход скрипта съёмки). Без переменной файл не трогается
// (его читают другие тесты — параллельные прогоны не должны его перезаписывать): точки сверяются с лежащим файлом.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Building, Man } from '../src/core/index.ts';
import { buildingAt, manAt, menInRect, peopleOnScreen, WIN_PANEL, type Rect } from '../src/view/province/index.ts';
import { workDir } from './lib/data.ts';
import { PANEL_SETS, setScreen, type Targets } from './lib/panel-cases.ts';

const own = (m: Man) => m.tribe === 0 && (m.cur[0] ?? 0) > 0 && m.doing !== 2 && m.doing !== 10; // число: племя игрока 0; живые (province-input ALIVE)

describe('точки щелчков для кадров панелей', () => {
  const all: Record<string, Targets> = {};
  for (const set of PANEL_SETS) {
    it(set.id, async () => {
      const { res, sc, zoom } = await setScreen(set);
      const panelOpen = sc.panel;
      const win = WIN_PANEL, view = sc.view, prov = sc.province;
      const men = peopleOnScreen(prov, view, win);
      const manHere = (x: number, y: number) => manAt({ x, y }, prov, view, win);
      // постройка: своя, точка — середина её непрозрачных пикселей, где нет человека
      let bld: Targets['bld'] = null;
      const cands: { b: Building; x: number; y: number; d: number }[] = [];
      for (let y = win.y + 20; y < win.y + win.h - 20; y += 4) for (let x = 20; x < win.w - 20; x += 4) { // число: сетка поиска 4 пикс., отступ 20 от края окна
        const b = buildingAt({ x, y }, res, prov, view, win);
        if (!b || b.tribe !== 0 || manHere(x, y)) continue;
        const ok = [[-8, 0], [8, 0], [0, -8], [0, 8]].every(([dx, dy]) => buildingAt({ x: x + dx, y: y + dy }, res, prov, view, win) === b); // число: запас 8 пикс. вокруг точки
        if (ok) cands.push({ b, x, y, d: Math.abs(x - 320) + Math.abs(y - 300) }); // число: ближе к середине окна карты
      }
      cands.sort((a, b) => a.d - b.d);
      if (cands[0]) bld = { x: cands[0].x, y: cands[0].y, index: cands[0].b.index, type: cands[0].b.type };
      // одиночка: свой, точка в его рамке, не в рамке другого и не на постройке
      let man: Targets['man'] = null;
      for (const { man: m, c } of men) {
        if (!own(m)) continue;
        const p = { x: c.x, y: c.y - 10 }; // число: чуть выше центра клетки — на теле (frames.py SELECT_MAN: центр − 10)
        if (p.x < 10 || p.x > win.w - 10 || p.y < win.y + 10 || p.y > win.y + win.h - 10) continue; // число: отступ от края окна
        if (manHere(p.x, p.y) !== m) continue;
        if (men.filter(o => o.man !== m && Math.abs(o.c.x - c.x) < 40 && Math.abs(o.c.y - c.y) < 50).length) continue; // число: никого рядом
        man = { x: p.x, y: p.y, index: m.index };
        break;
      }
      // группа: прямоугольник 120×90 с наибольшим числом своих
      let group: Targets['group'] = null;
      for (let y = win.y + 10; y < win.y + win.h - 100; y += 10) for (let x = 10; x < win.w - 130; x += 10) { // число: шаг перебора 10 пикс.
        const r: Rect = { x, y, w: 120, h: 90 }; // число: размер рамки
        const got = menInRect(r, prov, view, win);
        if (got.some(m => !own(m))) continue;
        if (got.length >= 2 && (!group || got.length > group.men.length)) group = { x0: x, y0: y, x1: x + r.w, y1: y + r.h, men: got.map(m => m.index) };
      }
      all[set.id] = { bld, man, group, zoom: zoom && { x: zoom.x, y: zoom.y + WIN_PANEL.y }, panelOpen };
      expect(bld, 'своя постройка в окне').not.toBeNull();
      expect(group, 'группа своих').not.toBeNull();
    });
  }
  it('записать targets.json (THEO_WRITE_TARGETS) или сверить с лежащим', () => {
    const d = join(workDir(), '14-panels'), f = join(d, 'targets.json');
    if (!process.env.THEO_WRITE_TARGETS) {
      if (!existsSync(f)) return;
      const onDisk = JSON.parse(readFileSync(f, 'utf8')) as Record<string, Targets>;
      for (const id of Object.keys(all)) if (onDisk[id]) expect(all[id], `${id}: точки порта = targets.json (кадры сняты по нему)`).toEqual(onDisk[id]);
      return;
    }
    mkdirSync(d, { recursive: true });
    writeFileSync(f, JSON.stringify(all, null, 1) + '\n');
  });
});
