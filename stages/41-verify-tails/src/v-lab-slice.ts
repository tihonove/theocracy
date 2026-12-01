// Этап 41, кусок В: покадровый срез сцен эталона куска для лаборатории (вид `magic-exact` этапа 27).
//   cd stages/41-verify-tails/src && node --import ./register.mjs v-lab-slice.ts [<сцена> …]   # по умолчанию — все снятые
// Вход — work/41-verify-tails/v/spells/<сцена>/ (v_oracle.py run). Разбор записи и кадры ввода — тот же код, что у строгого
// теста: port/tests/lib/v41-magic.ts (стенд этапа 27 + «идти» и hp := 0).
// Выход: work/41-verify-tails/v/lab/<сцена>.json (MagicRecord, с pokes), port/states/battles/v41-<сцена>.json (состояние
// `v41/<сцена>`); манифест — v_oracle.py manifest. Выравнивание ГСЧ — как lab-slice.ts этапа 27 (копия логики, чужой src не правим).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oracleSpells } from '../../../port/tests/lib/magic-exact.ts';
import { V41, fitV41, hasV41, loadV41 } from '../../../port/tests/lib/v41-magic.ts';
import type { MagicRecord } from '../../../port/src/lab/magic-exact.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WORK = join(homedir(), 'workspace/theocracy/work');
const LAB = join(WORK, '41-verify-tails/v/lab');
const DESCS = join(REPO, 'port/states/battles');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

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
  const sc = loadV41(name);
  await fitV41(sc);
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
    battle: name, scene: name, prov: sc.prov, last, source: `stages/41-verify-tails/src/v-lab-slice.ts из work/41-verify-tails/v/spells/${name}`,
    frames, spawns: sc.spawns, inputs: sc.casts.map(c => ({ frame: c.frame, cmd: c.cmd })), spells,
    pokes: (sc.pokes ?? []).map(k => ({ frame: k.frame, man: sc.priest, hp: 0, late: !k.early })),
  };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(V41).filter(hasV41);
mkdirSync(LAB, { recursive: true });
for (const n of names) {
  if (!hasV41(n)) { console.log(`${n}: нет записи — пропуск (снять: v_oracle.py run ${n})`); continue; }
  const rec = await slice(n);
  const out = join(LAB, `${n}.json`);
  writeFileSync(out, JSON.stringify(rec));
  const start = join(WORK, `41-verify-tails/v/spells/${n}/start.tsg`);
  const meta = JSON.parse(readFileSync(join(WORK, `41-verify-tails/v/spells/${n}/meta.json`), 'utf8')) as { desc: string };
  const desc = {
    name: `v41/${n.slice('v41-'.length)}`,
    description: `Этап 41 (кусок В): ${meta.desc}. Load start.tsg эталона, вход в 25; вид magic-exact ставит людей консоли, отдаёт ` +
      `приказы эталона (и hp := 0 подмостков) в те же кадры и сверяет каждый кадр с записью. Кадров в записи ${rec.frames.length}.`,
    origin: 'oracle',
    recreate: `python3 -I stages/41-verify-tails/src/v_oracle.py run ${n} && (cd stages/41-verify-tails/src && node --import ./register.mjs v-lab-slice.ts ${n})`,
    files: { X: { file: `41-verify-tails/v/spells/${n}/start.tsg`, sha256: sha(start) } },
    records: { frames: { file: `41-verify-tails/v/lab/${n}.json`, sha256: sha(out) } },
    prov: rec.prov,
  };
  writeFileSync(join(DESCS, `v41-${n.slice('v41-'.length)}.json`), JSON.stringify(desc, null, 1) + '\n');
  console.log(`${n}: кадров ${rec.frames.length}, ввод ${rec.inputs.length}, консоль ${rec.spawns.length}, hp := 0 ${rec.pokes?.length ?? 0}`);
}
// манифест (start.tsg, записи, срезы) — python3 -I stages/41-verify-tails/src/v_oracle.py manifest
