// Этап 27: заклинание эталона против порта кадр в кадр — ГСЧ, люди (с полями магии), объекты заклинаний ufoList, мана.
// Записи — stages/27-verify-magic/src/magic_oracle.py: work/27-verify-magic/spells/<сцена>/{start.tsg, rnd.jsonl,
// trace.jsonl, meta.json} (манифест out/manifest-magic.sha256), срез — out/records/magic-exact.json (в git).
// Сцена: Load start.tsg (старт этапа 9 + мана правкой кодеком) → вход в 25 → люди консолью эталона (`man <каста> <племя> n`;
// порт ставит их тем же cProvince::CreateMan после тела кадра — как spawnConsole этапа 26) → приказы каста (порт — команда
// cast после тела кадра, в котором эталон принял приказ: userCmd жреца сменился) → кадры до тишины.
// Выравнивание кадров и ГСЧ — tests/lib/rng-battles.ts (этап 26): count эталона «после кадра f» = count порта после f + 1.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { menOf, type Command, type GameState, type Man } from '../../src/core/index.ts';
import { liveOf } from '../../src/combat/index.ts';
import { applySpawn, portSpells, type MagicSpawn } from '../../src/lab/magic-exact.ts';
import { ctxOf } from './economy.ts';
import { selapParams } from './economy-oracle.ts';
import { workDir } from './data.ts';
import { countAfter, oracleCalls, portEnter, portFrame, portFrameNo, srvDiff, type Call, type PortSim } from './rng-battles.ts';
import { stepInPlace, PROVINCE_FRAME_US } from '../../src/core/index.ts';

/** Поля человека в трассе эталона (olib27.py MAN_FIELDS). */
export interface OMan {
  x: number; y: number; hp: number; mhp: number; mst?: number; st: number; att: number; matt: number; def: number; mdef: number; xp: number;
  tribe: number; caste: number; doing: number; dir: number; mode: number; status: number; food: number; frame: number; endFrame: number;
  bonus: number[]; magicRes: number[]; meleeRes: number; missileRes: number; stun: number; blind: number; hide: number;
  curSpell: number; effSpell: number; spellNo: number; sphere: number; userCmd: string; target: number; atkTarget: number;
  /** +0xf8 posFlags (записи с 2026-11-26): бит 0x80 — выделен. */
  posFlags?: number;
}
/** Объект ufoList эталона (cSpell; не-заклинания — {no: 0}). */
export interface OSpell { no: number; phase: number; pf: number; total: number; cancelled: number; caster: number; target: number;
  tx: number; ty: number; px: number; py: number; cost: number; sphere: number; tribe: number }
export interface MRow { f: number; rng: [number, number]; men: Record<string, OMan>; ufo: OSpell[]; mana: [number[], number[]];
  /** Сервер шага 18 (записи с 2026-11-26): цены DAT_0865aa84/88 и очередь осмотра. */
  rs?: number; la?: number; queue?: (number | string)[] }
export interface MStep { kind: string; f: number; men?: number[]; button?: number; target?: { kind: string; ref: number | null; cell: number[] } | null;
  tries?: { actual: number[][]; accepted: boolean; frameKey: number[]; frameClick: number }[] }
/** Люди, поставленные консолью: кадр (после тела которого) и поля из записи (src/lab/magic-exact.ts). */
export type MSpawn = MagicSpawn;
/** Приказ каста: кадр (после тела которого порт отдаёт команду), окно возможных кадров [lo, hi] и команда. */
export interface MCast { frame: number; lo: number; hi: number; cmd: Command; kind?: 'select' | 'cast' }
export interface MScene { name: string; dir: string; prov: number; priest: number; calls: Call[]; trace: MRow[]; start: string;
  spawns: MSpawn[]; casts: MCast[];
  /** Записи в память эталона между кадрами (этап 41: hp жреца := 0) — после снимка кадра `frame`, до тела следующего. */
  pokes?: { frame: number; apply(s: GameState): void;
    /** Снимок эталона кадра `frame` снят уже после записи (запись — между телом кадра и снимком). */
    early?: boolean }[] }

/** Сцены этапа 27 (stages/27-verify-magic/src/magic_oracle.py SCENES): заклинание сцены и номера заклинаний по кнопкам
 *  приказов (кнопка 0…5 жреца → номер 1…33; охрана кнопкой 0 приказа не требует). Новая сцена — строка здесь. */
export const SCENES: Record<string, { no: number; buttons: Record<number, number>;
  /** Объект живёт внутри одного кадра (ChPriest: создан BloodThirst/Cast и удалён своим же первым тактом — в снимках его нет):
   *  заклинание в записи доказывают вызовы ГСЧ этой функции (бросок) и отмены (`cancelled`) чужих заклинаний. */
  transient?: string }> = {
  sun1: { no: 1, buttons: {} },
  sun2: { no: 2, buttons: { 1: 2 } },
  sun3: { no: 3, buttons: { 2: 3 } },
  sun4: { no: 4, buttons: { 3: 4 } },
  sun5: { no: 5, buttons: { 4: 5 } },
  sun6: { no: 6, buttons: { 5: 6 } },
  // Природа: кнопка 3 — класс Nature5 (№23), кнопка 4 — Nature4 (№22) (mechanics.md §2.2)
  nature1: { no: 19, buttons: { 0: 19 } },
  nature2: { no: 20, buttons: { 1: 20 } },
  nature3: { no: 21, buttons: { 2: 21 } },
  nature4: { no: 22, buttons: { 4: 22 } },
  nature5: { no: 23, buttons: { 3: 23 } },
  nature6: { no: 24, buttons: { 5: 24 } },
  soul1: { no: 25, buttons: {} },
  soul2: { no: 26, buttons: { 1: 26 } },
  soul3: { no: 27, buttons: { 2: 27 } },
  soul4: { no: 28, buttons: { 3: 28 } },
  soul5: { no: 29, buttons: { 4: 29 } },
  soul6: { no: 30, buttons: { 5: 30 } },
  moon1: { no: 7, buttons: {} },
  moon2: { no: 8, buttons: { 1: 8 } },
  moon3: { no: 9, buttons: { 2: 9 } },
  moon4: { no: 10, buttons: { 3: 10 } },
  moon5: { no: 11, buttons: { 4: 11 } },
  moon6: { no: 12, buttons: { 5: 12 } },
  stars1: { no: 13, buttons: {} },
  stars2: { no: 14, buttons: { 1: 14 } },
  stars3: { no: 15, buttons: { 2: 15 } },
  stars4: { no: 16, buttons: { 3: 16 } },
  stars5: { no: 17, buttons: { 4: 17 } },
  stars6: { no: 18, buttons: { 5: 18 } },
  moon2b: { no: 8, buttons: { 1: 8 } }, // родной meleeRes жреца 30 (MOON2_MELEE_SUB)
  moon5b: { no: 11, buttons: { 4: 11 } }, // невидимый мечник рядом с врагом
  moon6b: { no: 12, buttons: { 5: 12 } }, // без врагов: воины живут 2880 кадров
  stars5b: { no: 17, buttons: { 4: 17 } }, // жрец выделен до врагов: оглушение
  // вне сфер: колдуют сами (вампир/король вампиров племени 0, иезуит врага) — приказов нет
  vampire1: { no: 31, buttons: {} },
  vampire2: { no: 32, buttons: {} },
  chpriest: { no: 33, buttons: {}, transient: 'cSpell_ChPriest::vslot8' },
  // вторые сцены куска Г (❓ этапа 9)
  vampire1b: { no: 31, buttons: {} }, // 2 всадника: второй каст после VAMPIRE_GUARD_DELAY
  chpriest2: { no: 33, buttons: {}, transient: 'cSpell_ChPriest::vslot8' }, // иезуит своего племени (CHPRIEST_ANY_TRIBE)
  soul2b: { no: 26, buttons: { 1: 26 } }, // родной missileRes жреца 30 (SOUL2_MISSILE)
  sun2b: { no: 2, buttons: { 1: 2 } }, // жрец на нечётной строке (SUN2_PARITY)
  stars2b: { no: 14, buttons: { 1: 14 } }, // врагов нет: объект до Star2_EndTime
};

export const magicDir = (name: string): string => join(workDir(), '27-verify-magic/spells', name);
export const hasScene = (name: string): boolean => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(magicDir(name), f)));

const CTOR = 'FUN_081beb80'; // cProvince::CreateMan (консоль) — конструкторы cMan вне cProvince::Do
const DO = 'FUN_081da420'; // cProvince::Do
const CONSOLE = 'cProvinceShell::ProcessCommand'; // консоль разработчика (`man <каста> <племя> n`)
const CREATE_AT = 'cProvince::vslot55'; // CreateManAt консоли (FUN_081beb80 ← vslot55 ← ProcessCommand)

/** Сцена эталона: трасса, ГСЧ, люди консоли и приказы каста по кадрам. */
export function loadScene(name: string, spells: Record<number, number> = SCENES[name]?.buttons ?? {}, dir = magicDir(name)): MScene {
  const trace = readFileSync(join(dir, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as MRow);
  const calls = oracleCalls(dir);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { prov: number; priest: number; steps: MStep[] };
  // кадры консоли: вызовы конструкторов вне Do, по кадру — по порядку шагов spawn
  const frames: number[] = [];
  // (создание из заклинания — Nature6, Moon6, лама Nature4 — глубже Do: цепочка из 6 вызовов до Do не доходит; консоль — из
  // cProvinceShell::ProcessCommand, её и ищем)
  // (этап 41: у жреца консоли цепочка длиннее — cWorker, класс, FUN_… — и до ProcessCommand 6 вызовов не доходят: видна
  // cProvince::vslot55, через неё консоль и зовёт конструктор)
  const viaConsole = (a: string[]) => a.some(x => x?.startsWith(CONSOLE)) || !!a.at(-1)?.startsWith(CREATE_AT); // vslot55 последней: дальше не видно (у заклинаний за ней — cSpell_…)
  for (const c of calls) if (c.at.some(a => a?.startsWith(CTOR)) && viaConsole(c.at) && !c.at.some(a => a?.startsWith(DO)) && frames.at(-1) !== c.pf) frames.push(c.pf);
  const sp = meta.steps.filter(s => s.kind === 'spawn');
  if (frames.length !== sp.length) throw new Error(`${name}: кадров консоли ${frames.length}, шагов spawn ${sp.length}`);
  const spawns = sp.map((s, i) => spawnOf(trace, frames[i], [...(s.men ?? [])].sort((a, b) => a - b)));
  const casts = [...castsOf(name, trace, meta, spells), ...selectsOf(trace)].sort((a, b) => a.lo - b.lo);
  return { name, dir, prov: meta.prov, priest: meta.priest, calls, trace, start: join(dir, 'start.tsg'), spawns, casts };
}

/** Выделение (щелчок по жрецу): набор SelectedMen племени 0 виден в снимках сразу (posFlags +0xf8, бит 0x80 — исполнения
 *  телом кадра не нужно), значит щелчок обработан после тела одного из кадров [снимок k − 1, k] — окно, кадр — сверкой
 *  (fitCasts). Порт — команда manSelect (combat/orders.ts). Записи без posFlags (до 2026-11-26) — выделения нет. */
function selectsOf(trace: MRow[]): MCast[] {
  const SEL = 0x80; // число: бит posFlags «выделен» (combat/live.ts SELECTED)
  const sel = (r: MRow) => Object.entries(r.men).filter(([, m]) => m.tribe === 0 && ((m.posFlags ?? 0) & SEL)).map(([k]) => +k).sort((a, b) => a - b).join(',');
  const out: MCast[] = [];
  for (let k = 1; k < trace.length; k++) {
    const a = sel(trace[k - 1]), b = sel(trace[k]);
    if (a === b) continue;
    const men = b ? b.split(',').map(Number) : [];
    out.push({ kind: 'select', frame: trace[k - 1].f, lo: trace[k - 1].f, hi: trace[k].f, cmd: { type: 'manSelect', tribe: 0, province: 25, men } });
  }
  return out;
}

/** Приказы каста: эталон принимает правый щелчок (или клавишу «на себя») в обработчике ввода оболочки — вне cProvince::Do,
 *  между кадрами: CastAt/CastAtPoint/CastSelf пишут userCmd жреца (+0x98: код 0xa/0xb/0xc, +0xa0/+0xa2 клетка), тело
 *  следующего кадра его исполняет (castOrder: старое заклинание удалить, vslot29 — новый cSpell в currentSpell, mode 11),
 *  если жрец не занят анимацией (тогда userCmd ждёт и виден в снимках). Снимок k — первый после клавиши, где видно приказ:
 *  код userCmd стал ненулевым (ждёт — приказ отдан после тела одного из кадров [снимок k − 1, k]) или currentSpell сменился
 *  (исполнен — [снимок k − 1, k − 1]). В момент ввода игра догоняет кадры без сна — снимков у щелчка часто нет, поэтому
 *  кадр выбирается из окна сверкой (fitCasts). Порт отдаёт команду cast после тела выбранного кадра (stepInPlace: команды,
 *  затем следующий кадр). Клетка «в точку» — из userCmd (у журнала «Actual position MM» клетка другая: (130,242) → 244). */
function castsOf(name: string, trace: MRow[], meta: { priest: number; steps: MStep[] }, spells: Record<number, number>): MCast[] {
  const out: MCast[] = [];
  const pr = String(meta.priest), WINDOW = 60; // число: кадров после щелчка, в которые приказ точно виден
  const code = (u?: string) => (u ? parseInt(u.slice(0, 2), 16) : 0); // число: младший байт кода userCmd
  const u16 = (u: string, o: number) => parseInt(u.slice(2 * o + 2, 2 * o + 4) + u.slice(2 * o, 2 * o + 2), 16); // число: u16 LE по смещению
  let from = 0;
  for (const s of meta.steps.filter(x => x.kind === 'cast')) {
    const tr = s.tries?.at(-1);
    if (!tr?.accepted) continue;
    const spell = spells[s.button ?? -1];
    if (!spell) throw new Error(`${name}: кнопка ${s.button} — номер заклинания не задан`);
    const key = tr.frameKey[0], hiF = tr.frameClick + WINDOW;
    let i = -1, pending = false;
    for (let k = Math.max(1, from); k < trace.length && trace[k].f <= hiF; k++) {
      if (trace[k].f <= key) continue;
      const a = trace[k - 1].men[pr], b = trace[k].men[pr];
      if (!a || !b) continue;
      if (code(b.userCmd) && b.userCmd !== a.userCmd) { i = k; pending = true; break; }
      if (b.curSpell && b.curSpell !== a.curSpell) { i = k; break; }
    }
    if (i < 0) throw new Error(`${name}: не найден кадр приказа (шаг @${s.f})`);
    from = i + 1;
    const t = s.target, u = trace[i].men[pr].userCmd;
    const cell = pending || u16(u, 8) ? [u16(u, 8), u16(u, 10)] : t?.cell ?? [0, 0]; // число: +0xa0/+0xa2 от +0x98
    const cmd: Command = t?.kind === 'man' ? { type: 'cast', tribe: 0, spell, caster: meta.priest, target: t.ref ?? 0 }
      : t?.kind === 'cell' ? { type: 'cast', tribe: 0, spell, caster: meta.priest, x: cell[0], y: cell[1] }
        : { type: 'cast', tribe: 0, spell, caster: meta.priest };
    const hi = trace[i].f - (pending ? 0 : 1), lo = Math.min(hi, trace[i - 1].f);
    out.push({ kind: 'cast', frame: hi, lo, hi, cmd });
  }
  return out;
}

/** Люди консоли из записи: поля — из первого снимка с человеком, кадр анимации — на момент создания (снимок позже на
 *  row.f − frame кадров; у этапа 26 «+ 256·8» — верно только при endFrame | 2048). */
function spawnOf(trace: MRow[], frame: number, ids: number[]): MagicSpawn {
  return {
    frame, men: ids.map(id => {
      const row = trace.find(r => r.men[String(id)])!;
      const t = row.men[String(id)], e = t.endFrame || 1;
      return { id, caste: t.caste, tribe: t.tribe, x: t.x, y: t.y, dir: t.dir, xp: t.xp, food: t.food, cur: [t.hp, t.st, t.att, t.def],
        max: [t.mhp, t.mst ?? -1, t.matt, t.mdef], bonus: [...t.bonus], mode: t.mode, status: t.status,
        frame: (((t.frame - (row.f - frame)) % e) + e) % e, endFrame: t.endFrame };
    }),
  };
}

const s16 = (v: number) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const s8 = (v: number) => ((v & 0xff) ^ 0x80) - 0x80;
/** Поля человека порта в единицах трассы эталона. */
export function portManFields(m: Man): Record<string, number | string> {
  const lv = m.combat ? liveOf(m) : null;
  const ft = (lv as { ft?: { spell?: number; spellNo?: number } } | null)?.ft;
  return {
    x: m.x === 0xffff ? -1 : m.x, y: m.y === 0xffff ? -1 : m.y, hp: m.cur[0], st: m.cur[1], att: m.cur[2], def: m.cur[3],
    mhp: m.max[0], matt: m.max[2], mdef: m.max[3], xp: m.xp, tribe: m.tribe, caste: m.caste, doing: m.doing, dir: m.dir,
    mode: lv?.rt.mode ?? 6, status: lv?.rt.status ?? 0xd, bonus: m.bonus.join(','), magicRes: m.magicRes.map(s16).join(','),
    meleeRes: s8(m.meleeRes), missileRes: s8(m.missileRes), stun: s16(lv?.rt.stunTimer ?? 0), blind: s16(lv?.rt.blindTimer ?? 0),
    hide: lv?.rt.hideTime ?? 0, spell: (ft?.spell ?? 0) ? 1 : 0,
  };
}
const oracleManFields = (o: OMan): Record<string, number | string> => ({
  x: o.x, y: o.y, hp: o.hp, st: o.st, att: o.att, def: o.def, mhp: o.mhp, matt: o.matt, mdef: o.mdef, xp: o.xp, tribe: o.tribe,
  caste: o.caste, doing: o.doing, dir: o.dir, mode: o.mode, status: o.status, bonus: o.bonus.join(','), magicRes: o.magicRes.join(','),
  meleeRes: o.meleeRes, missileRes: o.missileRes, stun: o.stun, blind: o.blind, hide: o.hide, spell: o.curSpell ? 1 : 0,
});
export const MAN_KEYS = ['x', 'y', 'hp', 'st', 'att', 'def', 'mhp', 'matt', 'mdef', 'xp', 'tribe', 'caste', 'doing', 'dir', 'mode', 'status',
  'bonus', 'magicRes', 'meleeRes', 'missileRes', 'stun', 'blind', 'hide', 'spell'] as const;

export function portMen(s: GameState, prov: number): Map<number, Man> {
  const out = new Map<number, Man>();
  for (const l of s.save.game.realm.provinces.items[prov].men) if (l) for (const m of menOf(l)) out.set(m.index, m);
  return out;
}
/** Отличия людей кадра (живые у эталона и все у порта; мёртвые с обеих сторон не сверяются). */
export function menDiff(s: GameState, prov: number, row: MRow, keys: readonly string[] = MAN_KEYS): string[] {
  const men = portMen(s, prov), out: string[] = [];
  for (const [id, o] of Object.entries(row.men)) {
    const m = men.get(+id);
    if (!m) { if (o.hp > 0 && o.x >= 0) out.push(`${id}: нет у порта`); continue; }
    if (o.hp <= 0 && m.cur[0] <= 0) continue;
    const p = portManFields(m), q = oracleManFields(o);
    const d = keys.filter(k => p[k] !== q[k]);
    if (d.length) out.push(`${id}:${d.map(k => `${k} ${p[k]}/${q[k]}`).join(',')}`);
  }
  return out;
}

export const oracleSpells = (row: MRow): string[] =>
  row.ufo.filter(u => u.no).map(u => [u.no, u.phase, u.pf, u.total, u.cancelled, u.caster, u.target, u.tx, u.ty, u.px, u.py, u.cost].join(','));
export function spellsDiff(s: GameState, prov: number, row: MRow): string | null {
  const a = portSpells(s, prov), b = oracleSpells(row);
  return a.join(' | ') === b.join(' | ') ? null : `порт [${a.join(' | ')}] ≠ эталон [${b.join(' | ')}]`;
}
/** Мана племён 0 и 1 (5 сфер). */
export function manaDiff(s: GameState, row: MRow): string | null {
  const a = [0, 1].map(t => s.save.game.tribes[t].mana.map(v => v | 0).join(',')).join(' / ');
  const b = row.mana.map(m => m.join(',')).join(' / ');
  return a === b ? null : `${a} ≠ ${b}`;
}

/** «Расхождения нет до конца записи». */
export const END = Number.POSITIVE_INFINITY;

/** Сцена → кадры, до которых порт совпадает с эталоном (END — до конца записи; число — не раньше этого кадра). Номера
 *  заклинаний сцен — SCENES (tests/lib/magic-exact.ts). */
export const EXPECT: Record<string, { rng: number; men: number; spells: number; mana: number; srv: number }> = {
  sun1: { rng: END, men: END, spells: END, mana: END, srv: END }, // охрана: приказов нет
  sun2: { rng: END, men: END, spells: END, mana: END, srv: END },
  sun3: { rng: END, men: END, spells: END, mana: END, srv: END },
  sun4: { rng: END, men: END, spells: END, mana: END, srv: END },
  sun5: { rng: END, men: END, spells: END, mana: END, srv: END },
  sun6: { rng: END, men: END, spells: END, mana: END, srv: END },
  nature1: { rng: END, men: END, spells: END, mana: END, srv: END },
  nature2: { rng: END, men: END, spells: END, mana: END, srv: END },
  nature3: { rng: END, men: END, spells: END, mana: END, srv: END },
  nature4: { rng: END, men: END, spells: END, mana: END, srv: END },
  nature5: { rng: END, men: END, spells: END, mana: END, srv: END },
  nature6: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul1: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul2: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul3: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul4: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul5: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul6: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon1: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon2: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon3: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon4: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon5: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon6: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars1: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars2: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars3: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars4: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars5: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars6: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon2b: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon5b: { rng: END, men: END, spells: END, mana: END, srv: END },
  moon6b: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars5b: { rng: END, men: END, spells: END, mana: END, srv: END },
  vampire1: { rng: END, men: END, spells: END, mana: END, srv: END },
  vampire2: { rng: END, men: END, spells: END, mana: END, srv: END },
  chpriest: { rng: END, men: END, spells: END, mana: END, srv: END },
  vampire1b: { rng: END, men: END, spells: END, mana: END, srv: END },
  chpriest2: { rng: END, men: END, spells: END, mana: END, srv: END },
  soul2b: { rng: END, men: END, spells: END, mana: END, srv: END },
  sun2b: { rng: END, men: END, spells: END, mana: END, srv: END },
  stars2b: { rng: END, men: END, spells: END, mana: END, srv: END },
};
/** Сцены, которые сходятся с эталоном до конца записи по всему. */
export const EXPECT_END = Object.entries(EXPECT).filter(([, e]) => Object.values(e).every(v => v === END)).map(([n]) => n);
export interface MagicExact { enterPort: number; enterOracle: number; last: number; rng: number; men: number; spells: number; mana: number; srv: number; why: string[];
  /** Сверено снимков; из них с заклинаниями в ufoList эталона; номера заклинаний, бывших в записи; ударов по людям (Δhp < 0). */
  frames: number; spellFrames: number; seen: number[]; hpDrops: number }

/** Порт против записи: первый кадр расхождения ГСЧ / людей / заклинаний / маны (last — кадр конца сверки). `onRow` — на каждом
 *  снимке записи (состояние порта после тела кадра f). */
export async function magicRun(sc: MScene, until = Number.POSITIVE_INFINITY, onRow?: (s: GameState, f: number, r: MRow) => void): Promise<MagicExact> {
  const ca = countAfter(sc.calls);
  const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
  const enterOracle = ca.get(0)! - 1;
  const byF = new Map(sc.trace.map(r => [r.f, r]));
  const last = Math.min(until, sc.trace.at(-1)!.f - 1); // последний снимок — во время выхода
  let rng = 0, men = 0, spells = 0, mana = 0, srv = 0, frames = 0, spellFrames = 0, hpDrops = 0;
  const why: string[] = [], seen = new Set<number>();
  let prevHp = new Map<string, number>();
  for (;;) {
    const f = portFrameNo(p.s);
    if (f < 0 || f > last) break;
    for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams())); // консоль — после тела кадра, до контрольной суммы следующего
    for (const k of sc.pokes ?? []) if (k.frame === f && k.early) k.apply(p.s);
    const o = ca.get(f);
    if (!rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
    const r = byF.get(f);
    if (r) {
      frames++;
      if (r.ufo.some(u => u.no)) spellFrames++;
      for (const u of r.ufo) if (u.no) seen.add(u.no);
      for (const [id, m] of Object.entries(r.men)) { if ((prevHp.get(id) ?? m.hp) > m.hp) hpDrops++; }
      prevHp = new Map(Object.entries(r.men).map(([id, m]) => [id, m.hp]));
    }
    if (r) onRow?.(p.s, f, r); // этап 71: свои сверки на каждом снимке (вид — эффект заклинания на людях)
    if (r && !men) { const d = menDiff(p.s, sc.prov, r); if (d.length) { men = f; why.push(`люди @${f}: ${d.slice(0, 3).join(' | ')}`); } }
    if (r && !spells) { const d = spellsDiff(p.s, sc.prov, r); if (d) { spells = f; why.push(`заклинания @${f}: ${d}`); } }
    if (r && !mana) { const d = manaDiff(p.s, r); if (d) { mana = f; why.push(`мана @${f}: ${d}`); } }
    if (r && !srv) { const d = srvDiff(p.s, sc.prov, r as never); if (d) { srv = f; why.push(`сервер @${f}: ${d}`); } }
    if ((rng && men && spells && mana && srv) || f === last) break;
    for (const k of sc.pokes ?? []) if (k.frame === f && !k.early) k.apply(p.s); // запись в память — после снимка кадра f, до тела f + 1
    const cmds = sc.casts.filter(c => c.frame === f).map(c => c.cmd); // приказ — между кадрами f и f + 1 (castsOf)
    if (cmds.length) p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
    else portFrame(p);
  }
  return { enterPort: p.enterCount ?? -1, enterOracle, last, rng: rng || END, men: men || END, spells: spells || END, mana: mana || END, srv: srv || END, why,
    frames, spellFrames, seen: [...seen].sort((a, b) => a - b), hpDrops };
}

/** Кадр каждого приказа из окна [lo, hi] (castsOf): первый, при котором порт совпадает с эталоном (ГСЧ, люди, заклинания,
 *  сервер осмотра — этап 27, stars4: выделение в 333 и 334 одинаково по людям, но очередь осмотра жреца — только при 334)
 *  до снимка, где приказ уже виден, + 5 кадров. Ни один не подошёл — остаётся hi (расхождение покажет сверка). */
export async function fitCasts(sc: MScene): Promise<string[]> {
  const notes: string[] = [];
  for (const [k, c] of sc.casts.entries()) {
    if (c.lo === c.hi) continue;
    let pick = c.hi;
    for (let f = c.lo; f <= c.hi; f++) {
      c.frame = f;
      const r = await magicRun({ ...sc, casts: sc.casts.slice(0, k + 1) }, c.hi + 6); // число: 5 кадров после снимка со сменой
      if (r.rng === END && r.men === END && r.spells === END && r.srv === END) { pick = f; break; }
    }
    c.frame = pick;
    notes.push(`${c.kind === 'select' ? 'выделение' : 'приказ'} ${k + 1}: окно ${c.lo}…${c.hi}, кадр ${pick}`);
  }
  return notes;
}
