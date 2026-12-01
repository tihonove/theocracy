// Виды лаборатории этапа 9 (критерий 4): `magic` — применение заклинания в провинции и `magic-pyramid` — пирамида.
//   magic: кадр провинции (вид этапа 6 с позой людей, снарядами и анимациями заклинаний — app/magic-view.ts) с боковой
//     панелью этапа 14 — панель жреца cVOSelectedMan с панелью заклинаний cVOSpellPanel (нажата выбранная кнопка — место
//     'man.spellNo'); кувшины маны — верхняя полоса. Рядом: мана племени по сферам, кнопки заклинаний выделенного жреца
//     (имя, цена, тип цели), живые заклинания провинции (Province.magic: номер, фаза, кадр, точка, урон), люди с полями
//     магии (HP, XP, сопротивления, верховный, племя), журнал событий магии.
//     Действия — как у оригинала (app/magic-orders.ts): кнопка заклинания (на панели кадра или в таблице) — выбор
//     выделенному; без цели — сразу приказ cast; затем ПРАВАЯ кнопка по врагу/своему/клетке — приказ cast (курсор
//     spellcast), иначе — обычный приказ этапа 8; левая — выделение. Команды пишутся в адрес (`cmd=`).
//     Жрец-заклинатель живёт в автомате человека модуля боя: на заглушке боя (или магии) приказ не исполняется —
//     вид открывается, показывает состояние и ссылку на тот же адрес с `modules=combat=original,magic=original`.
//   magic-pyramid: кадр панели постройки (panel-bld) с выделенной пирамидой — cVOBldPyramid с кнопками Ceremony / Sacrifice
//     (места 'bld.pyramid.*' — app/magic-values.ts); рядом — мана по сферам, пирамиды провинции (приток, часы, очередь
//     жертв, рабы, кандидат, нехватка драгоценностей) и кнопки sacrifice / ceremony. Ход Realm (пуск, «шаг: сутки»)
//     показывает приток маны. Работает на заглушках всех модулей, кроме магии (без магии — числа и кнопки пусты).
// Адрес: как у вида combat (prov, men, x, y) + `bld` (пирамида; нет — первая пирамида провинции).
// Слой app: модули не правятся, читаются их типы и функции.

import { BUILDING_TYPES, CASTES, PROVINCE_FRAME_US, type Command, type GameEvent, type GameState, type Man, type Province } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { panelAction, panelRegions, provincePanelFiles, type PanelValues } from '../view/panels/index.ts';
import { boundView, buildingRect, manAt, menOnMap, sceneMap, screenFiles, WIN_PANEL, worldPx, type Pt } from '../view/province/index.ts';
import { aimOf, AIM, knowsSpell, spellInfo, spellOfButton, type ActiveSpell, type SpellInfo } from '../magic/index.ts';
import type { Params } from '../core/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { formatAddress } from '../lab/address.ts';
import { panelLabCtx, panelLabFrame, type PanelLabOpts } from './panel-lab.ts';
import { provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';
import { AppSession } from './session.ts';
import { combatLabOpts, combatProvince, defaultSelection, liveSelection, playerOf, sendAndStep } from './combat-lab.ts';
import { ordersAt, type OrderCtx } from './combat-orders.ts';
import { combatPose } from './combat-view.ts';
import { panelValuesFor } from './economy-panels.ts';
import { magicReal, manaRow, pyramidRows, SPHERE_NAMES, withMagicValues } from './magic-values.ts';
import { selectedSpell, spellButton, spellOrderAt, type SpellSelection } from './magic-orders.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const td = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const TRIBE_ITEMS = 9; // число: племя 9 — предметы
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing
const alive = (m: Man) => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;
const SPELLS_MAX = 6; // число: кнопок панели заклинаний верховного (SpellPanel_Build)
const NO_SPHERE = 5; // число: Man.sphere = 5 — не жрец
const AIM_NAMES: Readonly<Record<number, string>> = { 1: 'без цели — сразу', 2: 'по врагу', 3: 'по своему', 4: 'в клетку' }; // число: коды vslot32
const PHASE_NAMES: Readonly<Record<number, string>> = { 0: 'ждёт (жрец колдует)', 1: 'мана списана', 2: 'действие', 3: 'действие 2', 4: 'конец' }; // число: фазы +0x3c4
const EVENTS_SHOWN = 60; // число: строк журнала (своё)

/** События магии в журнале вида. */
export const MAGIC_EVENTS: ReadonlySet<string> = new Set(['spellStarted', 'spellCast', 'spellCancelled', 'spellEnded', 'manHit', 'manDied', 'manCaste',
  'sacrificeStarted', 'highPriest', 'warning', 'unhandled', 'enteredProvince', 'leftProvince', 'battleBegin', 'battleEnd', 'days']);

/** Модули адреса, при которых приказ заклинания исполняется (жрец — автомат человека модуля боя). */
export const MAGIC_MODULES = 'combat=original,magic=original';
export const castReady = (s: Session): boolean => magicReal(s.modules) && s.modules.combat.impl !== 'stub';

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource): Promise<AppSession> => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

const provOf = (s: GameState, i: number): Province | undefined => s.save.game.realm.provinces.items[i];
const isCaster = (m: Man): boolean => m.sphere !== NO_SPHERE && !!spellInfo(spellOfButton(m.caste, 0)); // жрец сферы / вампир / иезуит

/** Выделение по умолчанию: свои живые колдуны на карте — первый; нет — как у вида combat. */
export function magicSelection(s: GameState, prov: number): number[] {
  const p = provOf(s, prov);
  const c = p ? menOnMap(p).find(m => m.tribe === playerOf(s) && alive(m) && isCaster(m)) : undefined;
  return c ? [c.index] : defaultSelection(s, prov);
}

/** Кнопки заклинаний человека: номер, имя, цена (панель), тип цели (знает — по кнопке, как SpellPanel_Build). */
export function spellButtonsOf(m: Man, s: Session): { button: number; no: number; name: string; cost: number; aim: number }[] {
  const out: { button: number; no: number; name: string; cost: number; aim: number }[] = [];
  for (let b = 0; b < SPELLS_MAX; b++) {
    const no = spellOfButton(m.caste, b), sp = spellInfo(no);
    if (!sp || !knowsSpell(m, sp) || out.some(x => x.no === no)) continue;
    out.push({ button: b, no, name: sp.name, cost: panelCost(sp, s.params), aim: aimOf(no) });
  }
  return out;
}

/** Контекст приказов (как app/combat-lab.ts frameClick). */
async function orderCtxOf(s: Session, prov: number): Promise<OrderCtx | null> {
  const app = await appOf(s.files), p = provOf(s.state, prov);
  if (!p) return null;
  await app.res.load(screenFiles(p));
  return { res: app.res, province: p, index: prov, playerTribe: playerOf(s.state), grid: sceneMap(app.res, p).grid };
}

/** Числа панелей сессии: экономика (если настоящая) и магия (если настоящая) с выбором заклинаний `sel`. */
export const labValues = (s: Session, sel?: SpellSelection): PanelValues => withMagicValues(panelValuesFor(s.modules, s.params), s.modules, s.params, sel);

/** Кадр вида magic: провинция с заклинаниями + панель жреца (один) / группы / пусто. */
export async function magicLabFrame(s: Session, prov: number, sel: readonly number[], spellSel: SpellSelection, o: ProvinceLabOpts = {}): Promise<Frame> {
  const men = liveSelection(s.state, prov, sel);
  const view = men.length === 0 ? 'panel-side' : men.length === 1 ? 'panel-man' : 'panel-men';
  return panelLabFrame(s.files, view, s.state, { ...(await combatLabOpts(s.files, s.state, prov, sel, o)), men, values: labValues(s, spellSel) });
}

/** Щелчок по кадру вида magic: левая — кнопка панели (заклинание → выбор/приказ) или выделение; правая — приказ
 *  заклинания (выбрано и курсор spellcast) или обычный приказ этапа 8. */
export async function magicFrameClick(s: Session, prov: number, sel: readonly number[], spellSel: SpellSelection, pt: Pt, button: number, shift: boolean,
  o: ProvinceLabOpts = {}): Promise<{ sel: number[]; cmds: Command[] }> {
  const ctx = await orderCtxOf(s, prov);
  if (!ctx) return { sel: [...sel], cmds: [] };
  const oo = await combatLabOpts(s.files, s.state, prov, sel, o), cam = { x: oo.x!, y: oo.y! }, live = liveSelection(s.state, prov, sel);
  if (button === 2) { // число: правая кнопка
    const orders = ordersAt(ctx, live, pt, cam, WIN_PANEL); // FUN_081e0510: обычный приказ, за ним — заклинание (этап 40, кусок Г)
    return { sel: [...sel], cmds: magicReal(s.modules) ? [...orders, ...spellOrderAt(ctx, live, pt, cam, WIN_PANEL, spellSel)] : orders };
  }
  // кнопка панели людей (панель кадра — та же, что рисует panelLabFrame)
  const app = await appOf(s.files);
  const pv = live.length === 1 ? 'panel-man' : 'panel-men';
  const pc = panelLabCtx(app, s.state, pv, { ...oo, men: live, values: labValues(s, spellSel) } as PanelLabOpts);
  await app.res.load(provincePanelFiles(pc, app.panels));
  const hit = panelRegions(app.panels.men, pc).find(r => pt.x >= r.rect.x && pt.y >= r.rect.y && pt.x < r.rect.x + r.rect.w && pt.y < r.rect.y + r.rect.h);
  if (hit && live.length) {
    const a = panelAction(app.panels.men, pc, hit.id);
    const c = a?.command;
    if (c && c.type === 'cast' && c.caster === undefined) return { sel: [...sel], cmds: magicReal(s.modules) ? spellButton(ctx, live, c.spell, spellSel) : [c] };
    return { sel: [...sel], cmds: c ? [c] : [] };
  }
  const m = manAt(pt, ctx.province, cam, WIN_PANEL, { pose: combatPose });
  if (!m || m.tribe !== playerOf(s.state) || !alive(m)) return { sel: shift ? [...sel] : [], cmds: [] };
  if (!shift) return { sel: [m.index], cmds: [] };
  return { sel: sel.includes(m.index) ? sel.filter(i => i !== m.index) : [...sel, m.index], cmds: [] };
}

// ---------------------------------------------------------------- таблицы

/** Цена на панели заклинаний (cVOSelectedMan: *_MannaCost — panelCostKey). */
const panelCost = (sp: SpellInfo, P: Params): number => (sp.panelCostKey ? P[sp.panelCostKey] : 0);
const spellName = (no: number): string => spellInfo(no)?.name ?? `№${no}`;

/** Живые заклинания провинции. */
export function spellsTableHtml(p: Province): string {
  const rows = (p.magic?.spells ?? []).map((sp: ActiveSpell) => `<tr data-sp="${sp.id}">${td('id', sp.id)}${td('no', sp.no)}${td('name', spellName(sp.no))}` +
    `${td('caster', sp.caster)}${td('target', sp.target || '')}${td('phase', `${sp.phase} ${PHASE_NAMES[sp.phase] ?? ''}`.trim())}` +
    `${td('frame', `${sp.frame}/${sp.animFrames}`)}${td('pos', `${sp.posX},${sp.posY}`)}${td('aimAt', `${sp.targetX},${sp.targetY}`)}${td('inserted', sp.inserted ? 'да' : 'нет')}` +
    `${td('cancelled', sp.cancelled ? 'да' : '')}${td('damage', sp.totalDamage)}${td('men', sp.men.length || '')}</tr>`);
  return `<table id="mg-spells">${head(['id', '№', 'заклинание', 'жрец', 'цель', 'фаза', 'кадр', 'точка', 'цель (пикс.)', 'в ufoList', 'отменено', 'урон', 'людей'])}${rows.join('') ||
    '<tr><td colspan="13">нет — заклинаний в провинции нет</td></tr>'}</table>`;
}

/** Люди вида: свои и чужие на карте (без предметов) — поля магии. */
export function magicMenHtml(s: GameState, prov: number, sel: readonly number[]): string {
  const p = provOf(s, prov);
  if (!p) return '';
  const want = new Set(sel);
  const men = p.men.flatMap((l, t) => (t === TRIBE_ITEMS || !l ? [] : [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]))
    .filter(m => m.doing !== DOING_GHOST && !m.building).sort((a, b) => a.tribe - b.tribe || a.index - b.index);
  const sb = (v: number) => (v << 24) >> 24; // число: знаковый байт (meleeRes/missileRes +0x92/+0x93)
  const sw = (v: number) => (v << 16) >> 16; // число: знаковое short (magicRes +0x88)
  return `<table id="mg-men">${head(['#', 'племя', 'каста', 'клетка', 'HP', 'XP', 'сфера', 'верх.', 'magicRes', 'melee', 'missile', 'doing'])}${men.map(m =>
    `<tr data-m="${m.index}"${want.has(m.index) ? ' class="sel"' : ''}>${td('index', m.index)}${td('tribe', m.tribe)}${td('caste', CASTES[m.caste] ?? String(m.caste))}` +
    `${td('cell', `${m.x},${m.y}`)}${td('hp', `${m.cur[0]}/${m.max[0]}`)}${td('xp', m.xp)}${td('sphere', m.sphere === NO_SPHERE ? '' : SPHERE_NAMES[m.sphere] ?? m.sphere)}` +
    `${td('high', m.isHighPriest ? 'да' : '')}${td('magicRes', m.magicRes.map(sw).join('/'))}${td('melee', sb(m.meleeRes))}${td('missile', sb(m.missileRes))}${td('doing', m.doing)}</tr>`).join('')}</table>`;
}

const manaHtml = (s: GameState, tribe: number) =>
  `<table id="mg-mana">${head(['племя', ...SPHERE_NAMES])}<tr>${td('tribe', tribe)}${manaRow(s, tribe).map((n, i) => td(`mana-${i}`, n)).join('')}</tr></table>`;

export function magicEventText(e: GameEvent): string {
  const { type, ...rest } = e as GameEvent & Record<string, unknown>;
  return `${type} ${Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' ')}`.trim();
}
const eventsHtml = (s: Session) => {
  const ev = s.log.flatMap(r => r.events.filter(e => MAGIC_EVENTS.has(e.type) && (e.type !== 'manHit' || (e as { kind?: string }).kind === 'spell')).map(e => ({ tick: r.tick, e })));
  return `<ul id="mg-events">${ev.slice(-EVENTS_SHOWN).reverse().map(x => `<li>такт ${x.tick}: ${esc(magicEventText(x.e))}</li>`).join('')}</ul>`;
};

/** Адрес того же вида с настоящими боем и магией (и входом в провинцию), если их нет. */
export function realAddress(s: Session, prov: number): string {
  const a = s.address, mods = { ...a.modules, combat: 'original', magic: 'original' };
  const enter = (a.cmds ?? []).some(c => c.cmd.type === 'enterProvince') ? a.cmds : [{ tick: 0, cmd: { type: 'enterProvince' as const, province: prov } }, ...(a.cmds ?? [])];
  return formatAddress({ ...a, view: 'magic', modules: mods, cmds: enter, t: 0 });
}

/** Таблицы и кнопки вида magic (чистая функция — тестируется в node). */
export function magicTablesHtml(s: Session, prov: number, sel: readonly number[], spellSel: SpellSelection, status = ''): string {
  const st = s.state, p = provOf(st, prov);
  if (!p) return `<p id="mg-error" class="err">нет провинции ${prov}</p>`;
  const open = st.screen.kind === 'province' && st.screen.province === prov;
  const ready = castReady(s);
  const top = `<p id="mg-head">провинция <b id="mg-prov">${prov}</b>; бой <b id="mg-combat">${esc(s.modules.combat.impl)}</b>, магия <b id="mg-magic">${esc(s.modules.magic.impl)}</b>; ` +
    `такт <b id="mg-tick">${st.tick}</b>; ${open ? 'провинция открыта' : '<b id="mg-closed">провинция не открыта</b> (кнопка «войти»)'}</p>` +
    (ready ? '' : `<p id="mg-stub" class="err">Заглушка ${magicReal(s.modules) ? 'боя' : 'магии'}: приказ заклинания не исполнится (жрец — автомат человека модуля боя). ` +
      `<a id="mg-real" href="${esc(realAddress(s, prov))}">открыть с ${MAGIC_MODULES}</a></p>`);
  const live = liveSelection(st, prov, sel);
  const one = live.length === 1 ? menOnMap(p).find(m => m.index === live[0]) : undefined;
  let spells = '<p id="mg-spellbar">выделите одного жреца (левая кнопка по нему)</p>';
  if (one && isCaster(one)) {
    const cur = selectedSpell(one, spellSel);
    spells = `<p id="mg-spellbar">заклинания жреца ${one.index} (${esc(CASTES[one.caste] ?? '')}${one.isHighPriest ? ', верховный' : ''}): ` +
      spellButtonsOf(one, s).map(b => `<button data-spell="${b.button}"${b.no === cur ? ' class="sel"' : ''}>${b.button + 1}. ${esc(b.name)} — ${b.cost} маны, ${AIM_NAMES[b.aim] ?? b.aim}</button>`).join(' ') +
      `</p><p id="mg-selected">выбрано: <b>${cur ? esc(spellName(cur)) : '—'}</b>${cur && aimOf(cur) !== AIM.none ? ' — правая кнопка по цели на кадре' : ''}</p>`;
  }
  const controls = `<p id="mg-controls">${open ? '<button data-act="leave">выйти в Realm</button>' : `<button data-act="enter">войти в провинцию ${prov}</button>`}
 · <button data-act="selDefault">выделить жреца</button> <button data-act="selNone">снять выделение</button></p>
<p><small>Кадр: левая кнопка — выделить своего / кнопка панели заклинаний; правая — приказ: с выбранным заклинанием по цели — cast,
иначе — как в виде combat (идти, атаковать).</small></p><p id="mg-action-status">${esc(status)}</p>`;
  return `${top}${controls}${spells}<h3>мана племени ${playerOf(st)}</h3>${manaHtml(st, playerOf(st))}<h3>заклинания в провинции</h3>${spellsTableHtml(p)}` +
    `<h3>люди</h3>${magicMenHtml(st, prov, live)}<h3>события магии</h3>${eventsHtml(s)}`;
}

// ---------------------------------------------------------------- пирамида

/** Пирамида вида: адрес `bld`, иначе первая пирамида провинции. */
export function pyramidOfView(s: GameState, prov: number, bld?: number): number | null {
  const p = provOf(s, prov);
  const rows = p ? p.buildings.filter(b => b.pyramid && (bld === undefined || b.index === bld)) : [];
  return rows[0]?.index ?? null;
}

/** Камера на пирамиду (ближний вид, в границах карты). */
async function pyramidCamera(files: FileSource, s: GameState, prov: number, bld: number | null): Promise<Pt | null> {
  const p = provOf(s, prov), b = p?.buildings.find(x => x.index === bld);
  if (!p || !b) return null;
  const app = await appOf(files);
  await app.res.load(screenFiles(p));
  const r = buildingRect(b);
  return boundView({ x: r.x + (r.w >> 1) - (WIN_PANEL.w >> 1), y: r.y + (r.h >> 1) - (WIN_PANEL.h >> 1) }, WIN_PANEL, worldPx(sceneMap(app.res, p).grid, false), false);
}

export async function pyramidLabOpts(s: Session, prov: number, bld: number | null, o: ProvinceLabOpts = {}): Promise<PanelLabOpts> {
  const cam = o.x !== undefined && o.y !== undefined ? { x: o.x, y: o.y } : await pyramidCamera(s.files, s.state, prov, bld);
  return { ...o, prov, v: 0, panel: 1, ...(cam ?? {}), bld: bld ?? undefined, values: labValues(s) }; // число: вид 0 — ближний
}

export async function pyramidLabFrame(s: Session, prov: number, bld: number | null, o: ProvinceLabOpts = {}): Promise<Frame> {
  return panelLabFrame(s.files, 'panel-bld', s.state, await pyramidLabOpts(s, prov, bld, o));
}

/** Команда кнопки вида пирамиды. */
export function pyramidCommand(s: Session, act: string, prov: number, bld: number | null): Command | null {
  if (bld === null || (act !== 'sacrifice' && act !== 'ceremony')) return null;
  return { type: act, tribe: playerOf(s.state), province: prov, building: bld };
}

/** Щелчок по кадру вида пирамиды: кнопка панели постройки → её команда (sacrifice / ceremony / прочие этапа 14–15). */
export async function pyramidFrameClick(s: Session, prov: number, bld: number | null, pt: Pt, o: ProvinceLabOpts = {}): Promise<Command[]> {
  const app = await appOf(s.files), oo = await pyramidLabOpts(s, prov, bld, o);
  const pc = panelLabCtx(app, s.state, 'panel-bld', oo);
  await app.res.load(provincePanelFiles(pc, app.panels));
  const hit = panelRegions(app.panels.bld, pc).find(r => pt.x >= r.rect.x && pt.y >= r.rect.y && pt.x < r.rect.x + r.rect.w && pt.y < r.rect.y + r.rect.h);
  const c = hit ? panelAction(app.panels.bld, pc, hit.id)?.command : null;
  return c ? [c] : [];
}

const typeName = (t: number): string => BUILDING_TYPES[t] ?? `bld${t}`;

export function pyramidTablesHtml(s: Session, prov: number, bld: number | null, status = ''): string {
  const st = s.state;
  const rows = pyramidRows(st, prov, s.params, typeName);
  const yes = (x: boolean) => (x ? 'да' : 'нет');
  const top = `<p id="py-head">провинция <b id="py-prov">${prov}</b>; магия <b id="py-magic">${esc(s.modules.magic.impl)}</b>` +
    `${magicReal(s.modules) ? '' : ' — заглушка: приток, жертва и церемония не идут, кнопки панели — поля todo'}; такт <b id="py-tick">${st.tick}</b>; ` +
    `дата день ${st.save.game.realm.day}; драгоценностей племени <b id="py-jewels">${st.save.game.tribes[playerOf(st)]?.jewel ?? 0}</b>; пирамида <b id="py-bld">${bld ?? '—'}</b></p>`;
  const table = `<table id="py-pyramids">${head(['#', 'тип', 'сфера', 'High', 'готова', 'с на +1 ману', 'накоплено, с', 'жертва идёт', 'очередь (каста: n×мана)', 'часы жертвы, с', 'период жертвы, с',
    'внутри', 'рабов учить', 'Sacrifice', 'кандидат', 'нехватка драгоц.', 'Ceremony'])}${rows.map(r => `<tr data-b="${r.index}"${r.index === bld ? ' class="sel"' : ''}>` +
    `${td('index', r.index)}${td('type', r.type)}${td('sphere', r.sphere)}${td('high', yes(r.high))}${td('ready', yes(r.ready))}${td('manaPeriod', r.manaPeriod)}${td('manaClock', r.manaClock)}` +
    `${td('sacrificing', yes(r.sacrificing))}${td('queue', r.queue)}${td('sacrificeClock', r.sacrificeClock)}${td('sacrificePeriod', r.sacrificePeriod)}${td('inside', r.inside)}` +
    `${td('slaves', r.slavesNeeded)}${td('canSacrifice', yes(r.canSacrifice))}${td('candidate', r.candidate ?? '')}${td('jewelsMissing', r.jewelsMissing)}` +
    `${td('ceremony', r.ceremony === null ? 'нет кнопки' : r.ceremony ? 'доступна' : 'недоступна')}</tr>`).join('') || '<tr><td colspan="17">пирамид нет</td></tr>'}</table>`;
  const controls = `<p id="py-controls"><button data-act="sacrifice">Sacrifice (sacrifice)</button> <button data-act="ceremony">Ceremony (ceremony)</button>
 · ход Realm — «▶ пуск» / «шаг: сутки» лаборатории (время Realm идёт при game=run)</p><p><small>Кадр: кнопки панели пирамиды работают щелчком.</small></p>
<p id="py-action-status">${esc(status)}</p>`;
  return `${top}${controls}<h3>мана племени ${playerOf(st)}</h3>${manaHtml(st, playerOf(st))}<h3>пирамиды провинции</h3>${table}<h3>события</h3>${eventsHtml(s)}`;
}

// ---------------------------------------------------------------- виды лаборатории

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');
const menParam = (q: URLSearchParams): number[] | undefined => {
  const v = q.get('men');
  return v ? v.split(',').map(Number).filter(n => Number.isInteger(n)) : undefined;
};
const canvasPt = (ev: MouseEvent, c: HTMLCanvasElement): Pt => {
  const r = c.getBoundingClientRect();
  return { x: Math.floor(((ev.clientX - r.left) * c.width) / r.width), y: Math.floor(((ev.clientY - r.top) * c.height) / r.height) };
};
const statusOf = (cmds: readonly Command[], ev: readonly GameEvent[]): string => {
  const bad = ev.filter(e => e.type === 'unhandled');
  return cmds.length ? `${cmds.map(c => c.type).join(', ')}: ${bad.length ? magicEventText(bad[0]!) : 'исполнено'}` : 'нечего слать';
};

export function magicView(frameInto: FrameInto): LabView {
  const sels = new WeakMap<Session, number[]>(), spells = new WeakMap<Session, SpellSelection>(), said = new WeakMap<Session, string>();
  const bound = new WeakSet<HTMLElement>();
  const view: LabView = {
    id: 'magic',
    title: 'магия: заклинания в провинции (жрец, панель заклинаний, приказ)',
    render(el, s) {
      const q = query(), o = provinceLabOpts(q), prov = combatProvince(s.state, o.prov);
      if (!sels.has(s)) sels.set(s, menParam(q) ?? magicSelection(s.state, prov));
      if (!spells.has(s)) spells.set(s, new Map());
      const sel = () => sels.get(s)!, sp = spells.get(s)!;
      if (!bound.has(el)) {
        bound.add(el);
        el.innerHTML = '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start"><div id="mg-frame"></div><div id="mg-side"></div></div>';
        const done = (cmds: Command[], ev: GameEvent[]) => {
          said.set(s, statusOf(cmds, ev));
          el.dispatchEvent(new CustomEvent('lab:changed', { bubbles: true }));
          view.render(el, s);
        };
        const send = (cmds: Command[]) => void sendAndStep(s, cmds).then(e => done(cmds, e)).catch(e => { said.set(s, String(e)); view.render(el, s); });
        el.addEventListener('click', ev => {
          const t = ev.target as HTMLElement, b = t.closest<HTMLElement>('[data-act],[data-spell]');
          if (!b) return;
          if (b.dataset.spell !== undefined) {
            void orderCtxOf(s, prov).then(ctx => {
              if (!ctx) return;
              const cmds = magicReal(s.modules) ? spellButton(ctx, liveSelection(s.state, prov, sel()), Number(b.dataset.spell), sp) : [];
              if (cmds.length) send(cmds); else view.render(el, s);
            });
            return;
          }
          const act = b.dataset.act!;
          if (act === 'selDefault') { sels.set(s, magicSelection(s.state, prov)); view.render(el, s); return; }
          if (act === 'selNone') { sels.set(s, []); view.render(el, s); return; }
          send(act === 'enter' ? [{ type: 'enterProvince', province: prov }] : act === 'leave' ? [{ type: 'leaveProvince' }] : []);
        });
        el.addEventListener('mousedown', ev => {
          const c = (ev.target as HTMLElement).closest('canvas#frame') as HTMLCanvasElement | null;
          if (!c || (ev.button !== 0 && ev.button !== 2)) return; // число: кнопки мыши
          ev.preventDefault();
          void magicFrameClick(s, prov, sel(), sp, canvasPt(ev, c), ev.button, ev.shiftKey, o).then(r => {
            sels.set(s, r.sel);
            if (r.cmds.length) send(r.cmds); else view.render(el, s);
          });
        });
        el.addEventListener('contextmenu', ev => { if ((ev.target as HTMLElement).closest('canvas')) ev.preventDefault(); });
      }
      const cur = liveSelection(s.state, prov, sel());
      el.querySelector<HTMLElement>('#mg-side')!.innerHTML = magicTablesHtml(s, prov, cur, sp, said.get(s) ?? '');
      void frameInto(el.querySelector<HTMLElement>('#mg-frame')!, async () => ({
        f: await magicLabFrame(s, prov, cur, sp, o),
        status: `провинция ${prov}; выделено ${cur.length ? cur.join(',') : '—'}; такт ${s.state.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})`,
        screen: 'magic',
      }));
    },
  };
  return view;
}

export function magicPyramidView(frameInto: FrameInto): LabView {
  const said = new WeakMap<Session, string>(), bound = new WeakSet<HTMLElement>();
  const view: LabView = {
    id: 'magic-pyramid',
    title: 'магия: пирамида (приток маны, Sacrifice, Ceremony)',
    render(el, s) {
      const q = query(), o = provinceLabOpts(q), prov = o.prov ?? PROPHECY_START_PROVINCE;
      const b = q.get('bld'), bld = pyramidOfView(s.state, prov, b ? Number(b) : undefined);
      if (!bound.has(el)) {
        bound.add(el);
        el.innerHTML = '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start"><div id="py-frame"></div><div id="py-side"></div></div>';
        const send = (cmds: Command[]) => void sendAndStep(s, cmds).then(ev => {
          said.set(s, statusOf(cmds, ev));
          el.dispatchEvent(new CustomEvent('lab:changed', { bubbles: true }));
          view.render(el, s);
        });
        el.addEventListener('click', ev => {
          const x = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
          if (!x) return;
          const c = pyramidCommand(s, x.dataset.act!, prov, bld);
          send(c ? [c] : []);
        });
        el.addEventListener('mousedown', ev => {
          const c = (ev.target as HTMLElement).closest('canvas#frame') as HTMLCanvasElement | null;
          if (!c || ev.button !== 0) return;
          void pyramidFrameClick(s, prov, bld, canvasPt(ev, c), o).then(cmds => { if (cmds.length) send(cmds); });
        });
      }
      el.querySelector<HTMLElement>('#py-side')!.innerHTML = pyramidTablesHtml(s, prov, bld, said.get(s) ?? '');
      void frameInto(el.querySelector<HTMLElement>('#py-frame')!, async () => ({
        f: await pyramidLabFrame(s, prov, bld, o),
        status: `провинция ${prov}; пирамида ${bld ?? '— (нет)'}; такт ${s.state.tick}`,
        screen: 'magic-pyramid',
      }));
    },
  };
  return view;
}
