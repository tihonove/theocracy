// Полное состояние порта против сохранения эталона (вехи d1, d10, after): каждое поле .tsg.
//   node --import ./register.mjs compare-save.ts <сцена> <веха> [все]
// Печатает расхождения сводкой по полю (номера заменены на #): сколько мест и первые примеры.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readSave } from '../../../port/src/core/save/index.ts';
import { saveGame } from '../../../port/src/core/index.ts';
import { replayScene, type SceneRecord } from '../../../port/tests/lib/late.ts';
import { diffPaths } from '../../../port/tests/playthrough/lib/control.ts';

const [id, name] = process.argv.slice(2);
const DIR = join(homedir(), 'workspace/theocracy/work/104-save09-divergence/scenes', id);
const rec = JSON.parse(readFileSync(new URL(`../out/records/${id}.json`, import.meta.url), 'utf8')) as SceneRecord & { saves: { file: string; day: number }[] };
const day = rec.saves.find(s => s.file === `${name}.tsg`)!.day;
rec.steps = [{ ...rec.steps[0], step: ['days', 0], day }];
const run = await replayScene(id, { dir: DIR, rec });
const port = readSave(saveGame(run.s)), oracle = readSave(new Uint8Array(readFileSync(join(DIR, `${name}.tsg`))));
const all = diffPaths(port, oracle, '', [], 1e6); // число: без предела
const by = new Map<string, string[]>();
for (const d of all) { const k = d.split(': ')[0].replace(/\.\d+(?=\.|$)/g, '.#'); by.set(k, [...(by.get(k) ?? []), d]); }
console.log(`${id}/${name}, сутки ${day}: расхождений ${all.length}, полей ${by.size}`);
for (const [k, v] of by) console.log(`${String(v.length).padStart(6)}  ${k}\n          ${v.slice(0, process.argv[4] ? 40 : 3).join('\n          ')}`);
