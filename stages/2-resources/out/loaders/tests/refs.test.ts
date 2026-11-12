// Уровень 4 (критерий 5): опорные картинки совпадают с кадрами эталона пиксель в пиксель после приведения к RGB565.
// Ресурс декодируется загрузчиком, рисуется в RGBA, приводится к экрану (src/screen.ts) и сравнивается с прямоугольником
// кадра. Сравниваются только непрозрачные пиксели; закрытые более поздними записями того же кадра — не сравниваются.
// Кадров нет — тест падает с подсказкой, как их получить (src/node/refsdata.ts).
import { beforeAll, describe, expect, test } from 'vitest';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';
import { readRefFrame } from '../src/node/refsdata.ts';
import { REFS, compareFrame, frameCoverage } from '../src/refs.ts';

beforeAll(() => { requireGameDir(); });

const frames = [...new Set(REFS.map(r => r.frame))];

describe('опорные картинки против кадров эталона', () => {
  test('опорных записей не меньше 5, разных файлов не меньше 6, есть mhwanh, SPN, SPR без палитры, шрифт', () => {
    expect(REFS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(REFS.map(r => r.file)).size).toBeGreaterThanOrEqual(6);
    const sub = REFS.map(r => r.subtype).join(' | ');
    for (const s of ['SPN', 'SPR1', 'шрифт']) expect(sub).toContain(s);
    expect(REFS.some(r => r.format === 'mhwanh')).toBe(true);
  });

  for (const name of frames) {
    test(`кадр ${name}`, () => {
      const frame = readRefFrame(name);
      const specs = REFS.filter(r => r.frame === name);
      const res = compareFrame(frame, specs, readGameFile);
      for (const r of res) {
        const c = r.result;
        expect(c.total, `${r.spec.id}: нечего сравнивать`).toBeGreaterThan(0);
        expect(c.matched, `${r.spec.id} (${r.spec.file}) на ${name} @${r.spec.x},${r.spec.y}: совпало ${c.matched} из ${c.total}, первое расхождение ${JSON.stringify(c.firstDiff)}`)
          .toBe(c.total);
      }
      if (name === 'menu') {
        // меню собирается из опорных записей целиком: фон + 9 пунктов + курсор = все 800×600 пикселей
        const cov = frameCoverage(frame, res);
        expect(cov).toEqual({ covered: 480000, matched: 480000, total: 480000 });
      }
    });
  }
});
