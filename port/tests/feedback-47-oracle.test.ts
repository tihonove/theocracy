// Этап 47, замечание 21: сценарии против записей эталона (stages/47-feedback-9/src/oracle21.py; выжимки — tests/data/feedback-47-<id>.json,
// пишет stages/47-feedback-9/src/digest21.py). Сохранения начала фаз — в work/47-feedback-9/<id>/ (вне git, sha256 в выжимке); нет
// файла — фаза пропускается (сверка — check:full на машине с эталоном).
//   Realm: от сохранения начала фазы те же сутки экономикой порта (runDays: economy=original + заглушки) → «события» (сутки, где
//          менялось логово или его люди, или менялся ход таймеров обучения/рождения) — как digest21.py → равенство с эталоном.
//   Провинция: сохранение → Load на странице (AppSession, все модули) → вход → действие фазы (то, что шлёт «+» панели) → столько же
//          кадров → первый/последний снимок и кадр, когда раб вошёл.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, saveGame, type GameState, type Man, type Params, type Province } from '../src/core/index.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import type { GameFiles } from '../src/platform/files.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workFileStatus } from '../src/lab/node/work-plugin.ts';
import { runDays, selapParams } from './lib/economy-oracle.ts';
import { fromPatchedSelap, patchedSelap } from './lib/economy.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';

type Rec = { inside: number; slots: number[]; as: Record<string, number>; men: number[][]; learnTimer: number | null; birthTimer: number | null };
type Phase = { kind: 'realm' | 'prov'; save: { file: string; sha256: string }; from?: number; to?: number; events?: ({ d: number } & Rec)[];
  act?: string | null; enterDay?: number; frames?: number; firstAssigned?: number | null; firstInside?: number | null; first?: Rec; last?: Rec };
type Digest = { id: string; province: number; lair: number; selap: Record<string, number>; phases: Phase[] };

const DATA = join(import.meta.dirname, 'data');
const DIGESTS: Digest[] = readdirSync(DATA).filter(f => /^feedback-47-.*\.json$/.test(f)).map(f => JSON.parse(readFileSync(join(DATA, f), 'utf8')) as Digest);
const WORKERS = new Set([25, 29, 30]); // число: касты cWorker с полем +0x20c (раб, хозяин ягуаров, погонщик)
const KEEP = new Set([28, 30]); // число: касты лама, погонщик — как снимок эталона (olib21.snap)
const SLAVE = 25, DRIVER = 30; // число: касты
const FRAME = 83_334; // число: кадр провинции, мкс
const ESC = 1; // число: eKeyCode Escape

/** Снимок логова и его людей — как rec() digest21.py. */
function rec(p: Province, lair: number): Rec {
  const b = p.buildings.find(x => x.index === lair)!;
  const as: Record<string, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[String(c)] = v; });
  const men: number[][] = [];
  const l = p.men[0];
  const put = (m: Man, leader: number) => {
    if (m.cur[0] <= 0) return;
    if (!KEEP.has(m.caste) && m.building !== lair && m.workBuilding !== lair) return;
    men.push([m.index, m.caste, m.building, leader, WORKERS.has(m.caste) ? m.workBuilding ?? 0 : 0, m.voidPosReason]);
  };
  for (const m of l.singles) put(m, 0);
  for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  men.sort((a, c) => a[0] - c[0]);
  return { inside: b.menInside, slots: b.workers.filter(x => x), as, men, learnTimer: b.school?.learnTimer ?? null, birthTimer: b.birthTimer ?? null };
}
const body = (r: Rec) => ({ inside: r.inside, slots: r.slots, as: r.as, men: r.men });

/** События фазы Realm — как realm_events() digest21.py. */
function realmEvents(s: GameState, d: Digest, ph: Phase, params: Params): ({ d: number } & Rec)[] {
  const P = () => s.save.game.realm.provinces.items[d.province];
  const out: ({ d: number } & Rec)[] = [];
  let prev: Rec | null = null, pdelta: string | null = null;
  for (let day = ph.from!; ; day++) {
    if (day > ph.from!) runDays(s, day, params);
    const x = rec(P(), d.lair);
    const delta = prev ? JSON.stringify([(x.learnTimer ?? 0) - (prev.learnTimer ?? 0), (x.birthTimer ?? 0) - (prev.birthTimer ?? 0)]) : null;
    if (!prev || JSON.stringify(body(x)) !== JSON.stringify(body(prev)) || delta !== pdelta || day === ph.to) out.push({ d: day - ph.from!, ...x });
    prev = x; pdelta = delta;
    if (day === ph.to) return out;
  }
}

function bytesOf(f: { file: string; sha256: string }): Uint8Array | null {
  const { status, path } = workFileStatus(f);
  return status === 'ok' ? new Uint8Array(readFileSync(path)) : null;
}
function filesWith(selap: Record<string, number>): GameFiles {
  const disk = diskFiles();
  if (!Object.keys(selap).length) return disk;
  const patched = patchedSelap(selap as never);
  return { origin: disk.origin, list: () => disk.list(), has: p => disk.has(p), read: async p => (p === 'data/selap.txt' ? patched : disk.read(p)) };
}

/** Фаза провинции в приложении: Load → вход → действие → кадры. */
async function provPhase(d: Digest, ph: Phase, bytes: Uint8Array) {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(filesWith(d.selap), PLAY_MODULES, REGISTRY, saves);
  const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
  click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0);
  const st = app.game!.state, P = () => st.save.game.realm.provinces.items[d.province];
  const first = rec(P(), d.lair);
  const plus = (caste: number) => { app.game!.runner.send({ type: 'assignWorkers', tribe: 0, province: d.province, building: d.lair, caste, count: P().buildings.find(b => b.index === d.lair)!.assignedMen[caste] + 1, stop: true }); app.tick(0); };
  const n = /^slaves(\d+)$/.exec(ph.act ?? '');
  if (n) for (let i = 0; i < Number(n[1]); i++) plus(SLAVE);
  if (ph.act === 'act_driver') plus(DRIVER);
  let firstInside: number | null = first.inside ? 0 : null;
  for (let i = 1; i <= ph.frames!; i++) {
    app.tick(FRAME);
    if (firstInside === null && P().buildings.find(b => b.index === d.lair)!.menInside) firstInside = i;
  }
  const last = rec(P(), d.lair);
  key(app, ESC); await app.settled();
  return { first, last, firstInside };
}

describe('замечание 21: сценарии против записей эталона', () => {
  it('выжимки есть', () => { expect(DIGESTS.map(d => d.id)).toContain('a1'); });
  for (const d of DIGESTS) {
    const params = Object.keys(d.selap).length ? fromPatchedSelap(d.selap as never) : selapParams();
    d.phases.forEach((ph, k) => {
      const title = `${d.id}, фаза ${k} (${ph.kind}${ph.act ? `, ${ph.act}` : ''})`;
      it.skipIf(workFileStatus(ph.save).status !== 'ok')(title, async () => {
        const bytes = bytesOf(ph.save)!;
        if (ph.kind === 'realm') {
          const s = loadGame(bytes);
          expect(s.save.game.realm.day).toBe(ph.from);
          expect(realmEvents(s, d, ph, params)).toEqual(ph.events);
          return;
        }
        // после сохранения начала фазы у эталона время Realm шло до входа (окно Save снимает паузу) — те же сутки экономикой
        const s = loadGame(bytes);
        if (ph.enterDay! > s.save.game.realm.day) runDays(s, ph.enterDay!, params);
        const r = await provPhase(d, ph, saveGame(s));
        // первый снимок: эталон снимает после первого кадра провинции — расстановка входа уже сделана
        expect(body(r.first)).toEqual(body(ph.first!));
        // кадр, когда назначенный раб вошёл: у эталона «+» исполнен в кадре firstAssigned (в нём же первый шаг) — шагов
        // firstInside − firstAssigned + 1; у порта команда исполнена до первого кадра
        if (ph.firstAssigned != null && ph.firstInside != null && ph.firstInside > ph.firstAssigned)
          expect(r.firstInside).toBe(ph.firstInside - ph.firstAssigned + 1);
        expect(body(r.last)).toEqual(body(ph.last!));
        expect([r.last.learnTimer, r.last.birthTimer]).toEqual([ph.last!.learnTimer, ph.last!.birthTimer]);
      }, 600_000);
    });
  }
});
