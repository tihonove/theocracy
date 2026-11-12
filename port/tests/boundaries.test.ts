// Границы импортов: правила — таблица src/modules.ts (слои, зависимости модулей, @loaders, node).
import { describe, expect, it } from 'vitest';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES, ROOT_MODULE, type ModuleRule } from '../src/modules.ts';
import { readText, scan, tsFiles } from './lib/scan.ts';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function moduleOf(file: string, mods: ModuleRule[] = MODULES): ModuleRule | undefined {
  let best: ModuleRule | undefined;
  for (const m of mods) if ((file === m.dir || file.startsWith(m.dir + '/')) && (!best || m.dir.length > best.dir.length)) best = m;
  if (!best && posix.dirname(file) === ROOT_MODULE.dir) return ROOT_MODULE;
  return best;
}

/** Нарушения правил для одного импорта файла `file` (путь от port/). Пусто — можно. */
export function violations(file: string, spec: string, mods: ModuleRule[] = MODULES): string[] {
  const from = moduleOf(file, mods);
  if (!from) return [`файл ${file} не принадлежит ни одному модулю (добавьте строку в src/modules.ts)`];
  const inNode = file.split('/').includes('node');
  const v: string[] = [];
  if (spec.startsWith('@loaders')) {
    if (!from.loaders) v.push(`${from.name}: @loaders запрещены`);
    if (/^@loaders\/node(\/|$)/.test(spec)) v.push(`${from.name}: @loaders/node — только node-код этапа 2`);
    return v;
  }
  if (!spec.startsWith('.')) { // node:* и пакеты (зависимостей в рантайме нет)
    if (!inNode) v.push(`${from.name}: «${spec}» — node и пакеты только в каталогах node/`);
    return v;
  }
  const target = posix.normalize(posix.join(posix.dirname(file), spec));
  const to = moduleOf(target, mods);
  if (!to) return [`${file}: импорт вне модулей ${target}`];
  if (to === from) {
    if (target.split('/').includes('node') && !inNode) v.push(`${from.name}: браузерный код импортирует node-файл ${target}`);
    return v;
  }
  if (from.layer === 'app') return v;
  if (!from.deps.includes(to.name)) v.push(`${from.name} (${from.layer}) не может импортировать ${to.name}: нет в deps`);
  if (from.layer === 'platform') v.push(`platform не знает игры: импорт ${to.name}`);
  if (from.layer === 'sim' && to.layer !== 'sim') v.push(`симуляция ${from.name} импортирует слой ${to.layer} (${to.name})`);
  if ((from.layer === 'view' || from.layer === 'input' || from.layer === 'sim') && to.layer === 'sim' && to.name !== 'core')
    v.push(`${from.name} (${from.layer}) импортирует модуль симуляции ${to.name} — только через core`);
  if (to.layer === 'app') v.push(`${from.name} импортирует сборку ${to.name}`);
  return v;
}

describe('границы импортов (src/modules.ts)', () => {
  const files = tsFiles(resolve(port, 'src'), port);

  it('таблица модулей корректна: имена уникальны, deps существуют, каталоги не совпадают', () => {
    const names = new Set(MODULES.map(m => m.name));
    expect(names.size).toBe(MODULES.length);
    expect(new Set(MODULES.map(m => m.dir)).size).toBe(MODULES.length);
    for (const m of MODULES) for (const d of m.deps) if (d !== '*') expect(names.has(d), `${m.name} → ${d}`).toBe(true);
    for (const m of MODULES) if (m.layer === 'sim' && m.name !== 'core') expect(m.deps).toEqual(['core']);
  });

  it('каждый файл src/ — в модуле, и все его импорты разрешены', () => {
    const errors: string[] = [];
    for (const f of files) {
      if (!moduleOf(f)) { errors.push(`${f}: не в модуле`); continue; }
      for (const imp of scan(readText(resolve(port, f))).imports)
        for (const e of violations(f, imp.spec)) errors.push(`${f}:${imp.line} ${e}`);
    }
    expect(errors).toEqual([]);
  });

  it('заявлены модули всех швов и вид/ввод/звук; следующему этапу — только создать каталог', () => {
    const by = Object.fromEntries(MODULES.map(m => [m.name, m]));
    for (const n of ['economy', 'combat', 'magic', 'realm', 'ai', 'missions'])
      expect(by[n], n).toMatchObject({ dir: `src/${n}`, layer: 'sim', deps: ['core'] });
    expect(by.view).toMatchObject({ layer: 'view', deps: ['core'] });
    expect(by.input).toMatchObject({ layer: 'input', deps: ['core'] });
    expect(by.sound).toMatchObject({ layer: 'view', deps: ['core'] });
    expect(violations('src/ai/original.ts', '../core/index.ts')).toEqual([]);
    expect(violations('src/ai/original.ts', '../realm/x.ts').join()).toMatch(/нет в deps/);
    expect(violations('src/input/keys.ts', '../ai/x.ts').join()).toMatch(/нет в deps/);
    expect(violations('src/sound/a.ts', '../platform/files.ts').join()).toMatch(/нет в deps/);
  });

  it('проверка ловит нарушения', () => {
    const mods: ModuleRule[] = MODULES;
    expect(violations('src/economy/a.ts', '../core/index.ts', mods)).toEqual([]);
    expect(violations('src/economy/a.ts', '../combat/x.ts', mods).join()).toMatch(/нет в deps/);
    expect(violations('src/view/a.ts', '../economy/x.ts', mods).join()).toMatch(/только через core/);
    expect(violations('src/core/a.ts', '../view/x.ts', mods).join()).toMatch(/нет в deps/);
    expect(violations('src/core/a.ts', '../platform/files.ts', mods).join()).toMatch(/нет в deps/);
    expect(violations('src/platform/files.ts', '../core/index.ts', mods).join()).toMatch(/platform не знает игры/);
    expect(violations('src/economy/a.ts', '@loaders/formats/ini.ts', mods).join()).toMatch(/@loaders запрещены/);
    expect(violations('src/core/a.ts', '@loaders/node/gamedata.ts', mods).join()).toMatch(/@loaders\/node/);
    expect(violations('src/core/a.ts', 'node:fs', mods).join()).toMatch(/только в каталогах node/);
    expect(violations('src/platform/node/disk.ts', 'node:fs', mods)).toEqual([]);
    expect(violations('src/platform/files.ts', './node/disk.ts', mods).join()).toMatch(/node-файл/);
    expect(violations('src/lab/main.ts', '../economy/x.ts', mods)).toEqual([]);
    expect(violations('src/core/a.ts', '../lab/main.ts', mods).join()).toMatch(/сборку/);
    expect(violations('src/zzz/a.ts', './b.ts', mods).join()).toMatch(/ни одному модулю/);
  });
});
