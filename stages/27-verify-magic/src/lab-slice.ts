// Этап 27, критерий 4: покадровый срез сцен заклинаний эталона для лаборатории (вид `magic-exact`).
//   cd stages/27-verify-magic/src && node --import ./register.mjs lab-slice.ts [<сцена> …]   # по умолчанию — все снятые
// Вход — записи work/27-verify-magic/spells/<сцена>/ (magic_oracle.py run; манифест out/manifest-magic.sha256).
// Разбор записи и кадры приказов/выделения (окно ввода, сверкой) — тот же код, что у строгого теста: port/tests/lib/magic-exact.ts.
// Выход (вне git): work/27-verify-magic/lab/<сцена>.json (формат src/lab/magic-exact.ts MagicRecord: кадры как у боя этапа 26 —
// ГСЧ порта после кадра f и люди [x, y, hp]; люди консоли; приказы; заклинания ufoList по кадрам);
// port/states/battles/magic-<сцена>.json — описание состояния лаборатории (start.tsg + срез, sha256);
// out/manifest-lab.sha256 — sha256 срезов и start.tsg.
// Выравнивание ГСЧ (как stages/26-battle-exact/src/lab_slice.py): вызовы с pf = k — тело кадра k и контрольная сумма кадра
// k + 1; порт после кадра k ещё не делал контрольную сумму k + 1, значит его ГСЧ = состояние эталона перед последним вызовом pf = k.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fitCasts, hasScene, loadScene, oracleSpells, SCENES } from '../../../port/tests/lib/magic-exact.ts';
import type { MagicRecord } from '../../../port/src/lab/magic-exact.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WORK = join(homedir(), 'workspace/theocracy/work');
const LAB = join(WORK, '27-verify-magic/lab');
const DESCS = join(REPO, 'port/states/battles');
const MANIFEST = join(REPO, 'stages/27-verify-magic/out/manifest-lab.sha256');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

/** Вызовы RandomServer после последнего сброса (Load: count 1): [count, x, pf]. */
function calls(dir: string): [number, number, number][] {
  let rows: [number, number, number][] = [];
  for (const l of readFileSync(join(dir, 'rnd.jsonl'), 'utf8').trim().split('\n')) {
    const r = JSON.parse(l) as { obj: string; count: number; x: number; pf: number };
    if (r.obj !== 'S') continue;
    if (r.count === 1) rows = [];
    rows.push([r.count, r.x >>> 0, r.pf]);
  }
  return rows;
}

async function slice(name: string): Promise<MagicRecord> {
  const sc = loadScene(name);
  await fitCasts(sc);
  const cs = calls(sc.dir), lastOf = new Map<number, number>();
  cs.forEach(([, , pf], i) => lastOf.set(pf, i));
  const last = sc.trace.at(-1)!.f - 1;
  const frames: MagicRecord['frames'] = [];
  const spells: MagicRecord['spells'] = [];
  let prev = '';
  for (const r of sc.trace) {
    const sp = oracleSpells(r), key = sp.join('|');
    if (key !== prev) { spells.push([r.f, sp]); prev = key; }
    const i = lastOf.get(r.f);
    if (r.f < 1 || r.f > last || i === undefined || i < 1) continue;
    const [c, x] = cs[i - 1];
    frames.push({ f: r.f, rng: [c, x], men: Object.fromEntries(Object.entries(r.men).map(([k, m]) => [k, [m.x, m.y, m.hp] as [number, number, number]])) });
  }
  return {
    battle: name, scene: name, prov: sc.prov, last, source: `stages/27-verify-magic/src/lab-slice.ts из work/27-verify-magic/spells/${name}`,
    frames, spawns: sc.spawns, inputs: sc.casts.map(c => ({ frame: c.frame, cmd: c.cmd })), spells,
  };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES).filter(hasScene);
mkdirSync(LAB, { recursive: true });
for (const n of names) {
  if (!hasScene(n)) { console.log(`${n}: нет записи — пропуск (снять: magic_oracle.py run ${n})`); continue; }
  const rec = await slice(n);
  const out = join(LAB, `${n}.json`);
  writeFileSync(out, JSON.stringify(rec));
  const start = join(WORK, `27-verify-magic/spells/${n}/start.tsg`);
  const desc = {
    name: `magic/${n}`,
    description: `Этап 27: сцена ${n} — Load start.tsg эталона (старт этапа 9 + мана), вход в 25; вид magic-exact ставит людей консоли ` +
      `и отдаёт приказы эталона в те же кадры, ведёт порт и сверяет каждый кадр с записью (ГСЧ, позиции, жизни, заклинания ufoList). ` +
      `Кадров в записи ${rec.frames.length}.`,
    origin: 'oracle',
    recreate: `python3 -I stages/27-verify-magic/src/magic_oracle.py run ${n} && (cd stages/27-verify-magic/src && node --import ./register.mjs lab-slice.ts ${n})`,
    files: { X: { file: `27-verify-magic/spells/${n}/start.tsg`, sha256: sha(start) } },
    records: { frames: { file: `27-verify-magic/lab/${n}.json`, sha256: sha(out) } },
    prov: rec.prov,
  };
  writeFileSync(join(DESCS, `magic-${n}.json`), JSON.stringify(desc, null, 1) + '\n');
  console.log(`${n}: кадров ${rec.frames.length} (1…${rec.last}), людей консоли ${rec.spawns.reduce((a, s) => a + s.men.length, 0)}, ввод ${rec.inputs.length}`);
}
const lines: string[] = [];
for (const f of readdirSync(DESCS).filter(x => x.startsWith('magic-') && x.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(join(DESCS, f), 'utf8')) as { files: Record<string, { file: string; sha256: string }>; records: Record<string, { file: string; sha256: string }> };
  for (const x of [...Object.values(d.files), ...Object.values(d.records)]) if (existsSync(join(WORK, x.file))) lines.push(`${x.sha256}  ${x.file}`);
}
writeFileSync(MANIFEST, [...new Set(lines)].sort((a, b) => a.split('  ')[1].localeCompare(b.split('  ')[1])).join('\n') + '\n');
console.log(`манифест ${MANIFEST}: ${lines.length}`);
