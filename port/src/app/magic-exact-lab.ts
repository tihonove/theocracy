// Вид лаборатории `magic-exact` (этап 27, критерий 4): сцена заклинания эталона, порт ведёт её от Load и сверяет каждый кадр.
// Состояние — `magic/<сцена>` (port/states/battles/magic-*.json: start.tsg эталона + срез stages/27-verify-magic/src/lab-slice.ts).
// Поверх вида `battle-exact` этапа 26 (кадр провинции, пометки расходящихся людей, ГСЧ, первый расходящийся кадр):
//  • наблюдатель шага (ставится до первого такта, раньше сверки) после кадра f ставит людей консоли эталона этого кадра и
//    кладёт приказы/выделение эталона этого кадра в команды следующего такта (адрес их запоминает: cmd=<такт>@cast:…; при
//    открытии адреса с ними — не дублирует);
//  • панель — заклинания ufoList порта и эталона текущего кадра (номер, фаза, кадр фазы, totalDamage, отмена, жрец, цель,
//    пиксель цели, позиция, цена) и «совпадают / расходятся».
// Адрес (stages/27-verify-magic/out/how-to-run.md):
//   ?view=magic-exact&state=magic/sun1&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original
//    &game=pause&cmd=enterProvince:province=25&t=0
// Слой app: применяет записанное (консоль и ввод человека у эталона), правил игры не знает.

import type { Command } from '../core/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { portFrameOf } from '../lab/battle-exact.ts';
import { applyPoke, applySpawn, parseMagicRecord, portSpells, recordSpells, type MagicRecord } from '../lab/magic-exact.ts';
import { attachBattle, battleExactFrame, battleExactHtml, battleProvince, loadBattleRecord, type BattleLab } from './battle-exact-lab.ts';
import { provinceLabOpts } from './lab-views.ts';

export const MAGIC_VIEW = 'magic-exact';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Состояние вида: запись сцены (или почему её нет) и сверка кадров вида battle-exact. */
export interface MagicLab { record: MagicRecord | null; why: string; battle: BattleLab }
const labs = new WeakMap<Session, Promise<MagicLab>>();

const sameCmd = (a: Command, b: Command) => JSON.stringify(a) === JSON.stringify(b);

/** Наблюдатель шага: после кадра f — люди консоли кадра f и ввод кадра f в команды следующего такта. */
export function replayObserver(rec: MagicRecord): (s: Session) => void {
  return s => {
    const f = portFrameOf(s.state, rec.prov);
    if (f < 0) return;
    for (const sp of rec.spawns) if (sp.frame === f) applySpawn(s.state, rec.prov, sp, { params: s.params, rng: s.state.rng.main, emit: () => {} });
    for (const k of rec.pokes ?? []) if (k.frame === f && !k.late) applyPoke(s.state, rec.prov, k); // этап 41: hp := 0 (подмостки эталона)
    for (const i of rec.inputs) {
      if (i.frame !== f) continue;
      if (!s.cmds.some(c => c.tick === s.ticks && sameCmd(c.cmd, i.cmd))) s.cmds.push({ tick: s.ticks, cmd: i.cmd });
    }
  };
}

/** Записи в память, сделанные эталоном после снимка кадра f (до тела f + 1): наблюдатель после сверки кадра. */
function latePokes(rec: MagicRecord): (s: Session) => void {
  return s => {
    const f = portFrameOf(s.state, rec.prov);
    for (const k of rec.pokes ?? []) if (k.late && k.frame === f) applyPoke(s.state, rec.prov, k);
  };
}

/** Подключить сцену к сессии (до первого такта): наблюдатель воспроизведения раньше сверки. Повторно — то же. */
export function attachMagic(s: Session): Promise<MagicLab> {
  let p = labs.get(s);
  if (!p) {
    p = loadBattleRecord(s).then(async ({ record, why }) => {
      let rec: MagicRecord | null = null;
      if (record) {
        try { rec = parseMagicRecord(JSON.stringify(record)); } catch (e) { why = `запись сцены не читается: ${e instanceof Error ? e.message : String(e)}`; }
      }
      if (rec) s.observers.push(replayObserver(rec));
      const battle = await attachBattle(s);
      if (rec?.pokes?.some(k => k.late)) s.observers.push(latePokes(rec)); // после сверки кадра (этап 41)
      return { record: rec, why: rec ? '' : why || `у состояния ${s.entry.id} нет записи сцены (сцены — magic/…)`, battle };
    });
    labs.set(s, p);
  }
  return p;
}

/** Панель заклинаний текущего кадра: порт против эталона. */
export function magicSpellsHtml(s: Session, lab: MagicLab, prov: number): string {
  if (!lab.record) return `<p id="me-norecord" class="err">${esc(lab.why)}</p>`;
  const f = portFrameOf(s.state, prov);
  const a = portSpells(s.state, prov), b = recordSpells(lab.record, f);
  if (!b) return `<h3>заклинания ufoList, кадр ${f}: <b id="me-status" data-v="norecord">кадра нет в записи</b></h3>`;
  const same = a.join('|') === b.join('|');
  const row = (who: string, xs: string[]) => `<tr><td>${who}</td><td data-k="${who === 'порт' ? 'port' : 'oracle'}">${xs.length ? xs.map(esc).join('<br>') : '—'}</td></tr>`;
  const inputs = lab.record.inputs.map(i => `${i.frame}: ${esc(i.cmd.type)} ${esc(JSON.stringify({ ...i.cmd, type: undefined }))}`).join('<br>');
  return `<h3>заклинания ufoList, кадр ${f}: <b id="me-status" data-v="${same ? 'match' : 'diverge'}" class="${same ? 'ok' : 'err'}">${same ? 'совпадают' : 'расходятся'}</b></h3>` +
    `<table id="me-spells"><tr><th></th><th>номер, фаза, кадр фазы, урон, отмена, жрец, цель, цель x/y, позиция x/y, цена</th></tr>${row('порт', a)}${row('эталон', b)}</table>` +
    `<p id="me-inputs"><small>ввод эталона (после кадра): ${inputs || '—'}; люди консоли — после кадров ${lab.record.spawns.map(x => x.frame).join(', ') || '—'}</small></p>`;
}

type FrameInto = Parameters<typeof import('./battle-exact-lab.ts').battleExactView>[0];

/** Вид `magic-exact`. */
export function magicExactView(frameInto: FrameInto): LabView {
  return {
    id: MAGIC_VIEW,
    title: 'заклинание против записи эталона кадр в кадр (magic/…)',
    async open(s) { await attachMagic(s); },
    render(el, s) {
      if (!el.querySelector('#me-wrap'))
        el.innerHTML = '<div id="me-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="me-frame-box"></div><div id="me-side"></div></div>';
      const side = el.querySelector<HTMLElement>('#me-side')!, box = el.querySelector<HTMLElement>('#me-frame-box')!;
      const o = provinceLabOpts(query());
      void attachMagic(s).then(lab => {
        const prov = battleProvince(s, lab.battle.record, o);
        side.innerHTML = battleExactHtml(s, lab.battle, prov) + magicSpellsHtml(s, lab, prov);
        return frameInto(box, async () => ({
          f: await battleExactFrame(s.files, s.state, prov, lab.battle.record, o),
          status: `заклинание против эталона; провинция ${prov}; кадр ${portFrameOf(s.state, prov)}; такт ${s.state.tick}`,
          screen: MAGIC_VIEW,
        }));
      });
    },
  };
}
