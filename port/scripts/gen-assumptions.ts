// Перечень «❓ в коде» для out/assumptions.md этапов: каждая строка port/src/**/*.ts и port/states/**/*.ts с пометкой ❓
// попадает в документ этапа-владельца модуля (src/modules.ts, поле stage; файлы вне модулей — этап 5):
// stages/<этап>/out/assumptions.md, блок между маркерами. Из port/tests/ — только файлы с префиксами TEST_STAGE (тесты этапа,
// где ❓ — поправки сверки и «показ»).
// Запуск: `npm run gen:assumptions` — переписывает блок в документе каждого этапа, у которого есть ❓ в коде.
// Тест tests/assumptions.test.ts падает, если блок отстал от кода (новое ❓ без записи в допущениях).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES } from '../src/modules.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const PORT = resolve(here, '..');
/** Этап по умолчанию (ядро, платформа, лаборатория, корневые файлы src/). */
export const DEFAULT_STAGE = '5-core';
/** Документ допущений этапа. */
export const assumptionsOf = (stage: string) => resolve(PORT, `../stages/${stage}/out/assumptions.md`);
/** Документ этапа 5 (для совместимости). */
export const ASSUMPTIONS = assumptionsOf(DEFAULT_STAGE);
export const BEGIN = '<!-- ❓ в коде: начало (npm run gen:assumptions) -->';
export const END = '<!-- ❓ в коде: конец -->';
const DIRS = ['src', 'states'];

/** Тесты, чьи ❓ идут в допущения этапа: префикс пути от port/ → этап. */
export const TEST_STAGE: Readonly<Record<string, string>> = { 'tests/ai-tactics': '17-ai-tactics', 'tests/lib/ai-tactics': '17-ai-tactics', 'tests/ai-': '11-ai', 'tests/lib/ai': '11-ai' };

function walk(d: string, out: string[]): void {
  for (const e of readdirSync(d).sort()) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
  }
}

/** Этап-владелец файла (путь от port/): модуль с самым длинным совпавшим каталогом; вне модулей — этап 5. */
/** Файлы внутри чужого модуля, которые написал другой этап (правка ядра/приложения по правилам «Этапы реализации»):
 *  их ❓ — в допущения этого этапа. */
export const FILE_STAGE: Readonly<Record<string, string>> = {
  'src/app/battle-button.ts': '69-hotkeys', 'src/view/panels/windows/pause.ts': '69-hotkeys', 'states/built/hotkeys-69.ts': '69-hotkeys', // этап 69
  'states/built/group-g.ts': '69-hotkeys', 'states/built/feedback-69.ts': '69-hotkeys',
  'states/built/perf-72.ts': '72-perf', // этап 72: состояния «тысячи юнитов в бою» (замечание 42)
  'src/core/msgbar.ts': '68-realm-events', 'src/app/realm-msg.ts': '68-realm-events', 'src/app/realm-events-lab.ts': '68-realm-events', // этап 68
  'src/view/panels/realm/msghist.ts': '68-realm-events', 'src/view/realm/letter.ts': '68-realm-events', 'states/built/realm-events.ts': '68-realm-events',
  'src/core/newgame.ts': '7-economy', 'src/core/placemen.ts': '7-economy', 'src/app/terrain.ts': '7-economy',
  'states/built/economy.ts': '7-economy', 'src/app/economy-lab.ts': '7-economy', 'src/app/economy-values.ts': '7-economy',
  'src/lab/world.ts': '7-economy', 'src/lab/build-env.ts': '7-economy',
  'src/app/combat-lab.ts': '8-combat', 'src/app/combat-orders.ts': '8-combat', 'src/app/combat-stat.ts': '8-combat',
  'src/app/combat-view.ts': '8-combat', 'states/built/combat.ts': '8-combat', 'src/core/gameend.ts': '8-combat',
  'src/view/province/missiles.ts': '8-combat',
  'states/built/realm.ts': '10-realm', 'src/app/realm-world.ts': '10-realm', 'src/app/realm-lab.ts': '10-realm',
  'src/view/panels/realm/unitcmd.ts': '16-panels-rest', 'src/view/panels/realm/unitreq.ts': '16-panels-rest', // этап 16, кусок Б
  'src/app/panels/realm-orders.ts': '16-panels-rest', 'states/built/trade.ts': '16-panels-rest',
  'src/app/panels/job-lock.ts': '16-panels-rest', 'src/app/panels/patrol.ts': '16-panels-rest', 'src/app/panels/men-slider.ts': '16-panels-rest', // этап 16, кусок В1
  'states/built/ai.ts': '11-ai', 'src/app/ai-lab.ts': '11-ai',
  'states/built/playthrough.ts': '13-playthrough', 'src/app/playthrough-lab.ts': '13-playthrough', // этап 13
  'src/app/sound.ts': '21-sound', 'src/platform/webaudio.ts': '21-sound', 'src/app/sound-lab.ts': '21-sound', 'states/built/sound.ts': '21-sound', // этап 21
  'src/economy/armoury.ts': '23-mechanics', 'src/app/armoury-lab.ts': '23-mechanics', 'states/built/wonderbow.ts': '23-mechanics', // этап 23: Wonderbow
  'src/combat/dragon.ts': '23-mechanics', 'src/app/dragon-view.ts': '23-mechanics', 'src/app/dragon-lab.ts': '23-mechanics', // этап 23: дракон М6
  'states/built/dragon.ts': '23-mechanics', 'src/missions/descr/m06.ts': '23-mechanics',
  'src/missions/punt.ts': '23-mechanics', 'src/app/punt-view.ts': '23-mechanics', 'src/app/punt-lab.ts': '23-mechanics', // этап 23: лодка
  'states/built/punt.ts': '23-mechanics',
  'src/combat/lightning.ts': '23-mechanics', 'src/app/lightning-view.ts': '23-mechanics', 'src/app/lightning-lab.ts': '23-mechanics', // этап 23: молния
  'states/built/lightning.ts': '23-mechanics',
  'src/sound/music.ts': '22-music', 'src/sound/music.gen.ts': '22-music', // этап 22: музыка (cCDPlayer)
  'src/app/music.ts': '22-music', 'src/app/music-lab.ts': '22-music', 'src/app/music-page.ts': '22-music', 'states/built/music.ts': '22-music', // этап 22: сборка
  'src/platform/music.ts': '22-music', 'src/platform/music-formats.ts': '22-music', 'src/platform/music-image.ts': '22-music', // этап 22: источник музыки
  'src/platform/music-import.ts': '22-music', 'src/platform/music-idb.ts': '22-music', 'src/platform/music-open.ts': '22-music',
  'src/combat/team.ts': '32-teamhandler', 'src/app/keygroups.ts': '32-teamhandler', // этап 32: команды строя и клавиши групп
  'src/app/teamhandler.ts': '32-teamhandler', 'src/app/teamhandler-lab.ts': '32-teamhandler', 'states/built/team.ts': '32-teamhandler', // этап 32, кусок Б: окно построений
  'src/view/panels/windows/teamhandler.ts': '32-teamhandler',
  'src/platform/webmusic.ts': '22-music', 'src/platform/node/music-manifest.ts': '22-music', 'src/platform/node/music-plugin.ts': '22-music',
};

export function stageOf(rel: string): string {
  if (FILE_STAGE[rel]) return FILE_STAGE[rel];
  const t = Object.keys(TEST_STAGE).find(k => rel.startsWith(k));
  if (t) return TEST_STAGE[t];
  const m = MODULES.filter(x => rel.startsWith(x.dir + '/')).sort((a, b) => b.dir.length - a.dir.length)[0];
  return m && /^\d/.test(m.stage) ? m.stage : DEFAULT_STAGE;
}

/** Файлы для просмотра: всё .ts из DIRS и тесты с префиксами TEST_STAGE. */
function sources(): string[] {
  const files: string[] = [];
  for (const d of DIRS) walk(join(PORT, d), files);
  const tests: string[] = [];
  walk(join(PORT, 'tests'), tests);
  const pre = Object.keys(TEST_STAGE);
  return [...files, ...tests.filter(f => pre.some(k => relative(PORT, f).split(sep).join('/').startsWith(k)))];
}

/** Строки с ❓: «`файл` — текст строки» (без номера строки, чтобы правки выше не ломали перечень); stage — только этого этапа. */
export function codeMarks(stage?: string): string[] {
  const out: string[] = [];
  for (const f of sources()) {
    const rel = relative(PORT, f).split(sep).join('/');
    if (stage && stageOf(rel) !== stage) continue;
    for (const line of readFileSync(f, 'utf8').split('\n'))
      if (line.includes('❓')) out.push(`- \`port/${rel}\` — \`${line.trim().replace(/`/g, "'")}\``);
  }
  return out;
}

/** Этапы, у которых есть ❓ в коде (и всегда этап 5). */
export function markStages(): string[] {
  const all = new Set([DEFAULT_STAGE]);
  for (const f of sources()) if (readFileSync(f, 'utf8').includes('❓')) all.add(stageOf(relative(PORT, f).split(sep).join('/')));
  return [...all].sort();
}

export function block(stage = DEFAULT_STAGE): string { return [BEGIN, ...codeMarks(stage), END].join('\n'); }

/** Блок из файла допущений (между маркерами включительно) или null. */
export function blockIn(text: string): string | null {
  const a = text.indexOf(BEGIN), b = text.indexOf(END);
  return a < 0 || b < a ? null : text.slice(a, b + END.length);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const stage of markStages()) {
    const path = assumptionsOf(stage);
    const text = readFileSync(path, 'utf8');
    const old = blockIn(text);
    if (!old) throw new Error(`в ${path} нет маркеров ${BEGIN} … ${END}`);
    writeFileSync(path, text.replace(old, block(stage)));
    console.log(`${codeMarks(stage).length} строк с ❓ → ${path}`);
  }
}
