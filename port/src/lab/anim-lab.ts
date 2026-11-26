// Виды лаборатории этапа 25 «живая карта»: по виду на каждую анимацию — вода, анимации карты (cMapAnim), птицы (cBird),
// анимации построек, вспышки и взрывы (cAnimUFO), жрец в фазе 0 заклинания. Кадр — экран провинции (тот же код, что
// provinceLabFrame) плюс узлы cAnimUFO живого состояния боя (в игру их подключает этап 24 — app/magic-view.ts ufoSprites;
// здесь — без правки app/), рядом таблица того, что анимирует вид, в этом такте. Часы — кадры провинции (Screen.frames):
// шаг лаборатории с dt = 83 333 мкс — один кадр; пауза/шаг/скорость — общие кнопки лаборатории. Вид состояние не меняет.
// Адрес: `view=anim-<вид>&state=built/anim-…&modules=…&cmd=enterProvince:province=<p>&t=<такты>`; `prov`, `x`, `y`, `v` — как
// у вида province (нет x/y — камера из сохранения; у видов bld/boom/priest — на том, что анимируется).

import { menOf, PROVINCE_FRAME_US, type GameState, type Man, type Province } from '../core/index.ts';
import { cellPx, provLive } from '../combat/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame } from '../view/frame.ts';
import {
  animUfoFiles, animUfoSprites, birdAt, birdBounds, buildingImagePos, codeEnabled, layerInWindow, mapAnimFrame, paintProvinceScreen,
  sceneLive, sceneMap, waterStep, type ProvinceScreen,
} from '../view/province/index.ts';
import { BLD_ANIM_CLASSES } from '../view/province/anim-tables.gen.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import { AppSession } from '../app/session.ts';
import { provinceLabOpts, provinceLabScreen, PROVINCE_PARK, type ProvinceLabOpts } from '../app/lab-views.ts';
import type { Session } from './session.ts';
import type { LabView } from './views.ts';

export type AnimKind = 'water' | 'map' | 'birds' | 'bld' | 'boom' | 'priest';
/** Вид → заголовок и адрес по умолчанию (состояние этапа, модули, команды). */
export const ANIM_KINDS: Readonly<Record<AnimKind, { title: string; address: string }>> = {
  water: { title: 'живая карта: вода (тайлы tablejo, счётчик воды)', address: 'state=built/anim-water-25&modules=combat=original&cmd=enterProvince:province=25&t=12' },
  map: { title: 'живая карта: анимации карты cMapAnim (ключ, Alfa)', address: 'state=built/anim-swarm-25&modules=combat=original&cmd=enterProvince:province=25&t=12' },
  birds: { title: 'живая карта: птицы cBird («ящерицы/змеи» — вид 5)', address: 'state=built/anim-edge-25&modules=combat=original&cmd=enterProvince:province=25&t=12' },
  bld: { title: 'живая карта: анимации построек (cBuilding::vslot6)', address: 'state=built/anim-build-25&modules=economy=original,combat=original&cmd=enterProvince:province=25&t=12' },
  boom: { title: 'живая карта: вспышки и взрывы cAnimUFO (пушка, мушкет)', address: 'state=built/anim-cannon&modules=combat=original&cmd=enterProvince:province=25&t=272' },
  priest: { title: 'живая карта: жрец в фазе 0 заклинания (doing 7, *_cast)', address: 'state=built/anim-priest&modules=combat=original,magic=original&cmd=enterProvince:province=25&t=12' },
};
export const ANIM_VIEW_IDS = (Object.keys(ANIM_KINDS) as AnimKind[]).map(k => `anim-${k}`);

const HOME = 25; // число: провинция по умолчанию (Halls of Freedom)
const DOING_CAST = 7; // число: doing 7 — заклинание (anim-ufo.md §3)
const PRIEST_SPHERES = 5; // число: сферы жрецов 0…4 (sphere 5 — не жрец)
const HALF_W = 400, HALF_H = 273; // число: пол-окна карты 800×546

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const td = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;

/** Провинция вида: адрес `prov`, иначе открытая, иначе 25. */
export function animProvince(s: GameState, o: ProvinceLabOpts): number {
  return o.prov ?? (s.screen.kind === 'province' ? s.screen.province : HOME);
}
const menAll = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
/** Жрец, что колдует (doing 7), иначе первый жрец игрока. */
export function castingPriest(p: Province): Man | undefined {
  const pr = menAll(p).filter(m => m.sphere < PRIEST_SPHERES && m.cur[0] > 0);
  return pr.find(m => m.doing === DOING_CAST) ?? pr[0];
}

/** Точка, на которую ставить камеру вида (нет — камера из сохранения). */
function focus(kind: AnimKind, p: Province, sc: ProvinceScreen): { x: number; y: number } | null {
  if (kind === 'bld') {
    const on = codeEnabled(p);
    for (const [bi, b] of p.buildings.entries())
      for (let k = 0; k < (BLD_ANIM_CLASSES[b.type]?.layers.length ?? 0); k++) if (on(b, bi, k)) return buildingImagePos(b);
    return null;
  }
  if (kind === 'priest') { const m = castingPriest(p); if (!m) return null; const [x, y] = cellPx(m.x, m.y); return { x, y }; }
  if (kind === 'boom') { const a = p.combat?.anims?.[0]; return a ? { x: a.x, y: a.y } : null; }
  void sc;
  return null;
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
/** Экран вида: провинция по адресу, узлы cAnimUFO поверх ufoList (после снарядов и заклинаний), камера на предмете вида. */
export async function animLabScreen(files: FileSource, state: GameState, kind: AnimKind, o: ProvinceLabOpts = {}): Promise<{ app: AppSession; sc: ProvinceScreen }> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const prov = animProvince(state, o);
  let sc = await provinceLabScreen(app, state, { ...o, prov });
  await app.res.load(animUfoFiles());
  sc = { ...sc, missiles: [...(sc.missiles ?? []), ...animUfoSprites(sc.province.combat?.anims)] };
  if (o.x === undefined && o.y === undefined) {
    const at = focus(kind, sc.province, sc);
    if (at) sc = { ...sc, view: { x: Math.max(0, at.x - HALF_W), y: Math.max(0, at.y - HALF_H) } };
  }
  return { app, sc };
}

/** Кадр вида (не меняет состояние). */
export async function animLabFrame(files: FileSource, state: GameState, kind: AnimKind, o: ProvinceLabOpts = {}): Promise<Frame> {
  const { app, sc } = await animLabScreen(files, state, kind, o);
  const f = createFrame();
  paintProvinceScreen(f, app.res, sc, app.params);
  paintRealmPointer(f, app.res, o.px ?? PROVINCE_PARK.x, o.py ?? PROVINCE_PARK.y, 0);
  return f;
}

const inWin = (x: number, y: number, v: { x: number; y: number }) => x >= v.x && y >= v.y && x < v.x + 2 * HALF_W && y < v.y + 2 * HALF_H;

/** Таблица вида — что анимируется в этом такте (чистая функция от экрана; тестируется в node). */
export function animTablesHtml(s: Session, kind: AnimKind, scr: { app: AppSession; sc: ProvinceScreen } | null, prov: number): string {
  const st = s.state, p = st.save.game.realm.provinces.items[prov];
  if (!p) return `<p id="an-error" class="err">нет провинции ${prov}</p>`;
  const open = st.screen.kind === 'province' && st.screen.province === prov;
  const frames = open && st.screen.kind === 'province' ? st.screen.frames : 0;
  const top = `<p id="an-head">провинция <b>${prov}</b>; ${open ? `открыта, кадров провинции <b id="an-frames">${frames}</b>` :
    `<b id="an-closed">не открыта</b> (cmd=enterProvince:province=${prov}) — часов анимаций нет, карта неподвижна`}; такт ${st.tick} ` +
    `(шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})</p>`;
  if (!scr) return top;
  const { app, sc } = scr, clock = sc.anim, v = sc.view;
  let body = '';
  if (kind === 'water') {
    body = `<p id="an-water">счётчик воды <b>${clock?.water ?? '—'}</b>, сдвиг тайла (DAT_084c76c3[счётчик & 15]) <b>${clock ? waterStep(clock.water) : '—'}</b>; ` +
      `вид ${sc.viewId === 0 ? 'ближний' : 'дальний — вода не идёт'}</p>`;
  } else if (kind === 'map' && clock) {
    const rows = sceneLive(app.res, p, clock).anims.filter(a => inWin(a.x, a.y, v))
      .map(a => `<tr>${td('file', a.file.replace('data/mapanim/', ''))}${td('mode', ['ключ', 'Add', 'Sub', 'Alfa'][a.mode] ?? a.mode)}${td('pos', `${a.x},${a.y}`)}${td('frame', mapAnimFrame(a, frames))}${td('n', a.n)}</tr>`);
    body = `<table id="an-map">${head(['спрайт', 'режим', 'точка', 'кадр', 'кадров'])}${rows.join('')}</table>`;
  } else if (kind === 'birds' && clock) {
    const live = sceneLive(app.res, p, clock), edge = birdBounds(sceneMap(app.res, p).grid);
    const rows = live.birds.map(b => ({ b, at: birdAt(b, frames, edge) })).filter(x => inWin(x.at.x, x.at.y, v))
      .map(({ b, at }) => `<tr>${td('kind', b.kind)}${td('dir', b.dir)}${td('frame', at.frame)}${td('pos', `${at.x},${at.y}`)}</tr>`);
    body = `<p id="an-birds">птиц всего <b>${live.birds.length}</b> (⌊W·H/100⌋), край мира ${edge.x}×${edge.y}; в окне:</p>` +
      `<table id="an-birdrows">${head(['вид', 'направление', 'кадр', 'точка'])}${rows.join('')}</table>`;
  } else if (kind === 'bld') {
    const on = codeEnabled(p), rows: string[] = [];
    p.buildings.forEach((b, bi) => (BLD_ANIM_CLASSES[b.type]?.layers ?? []).forEach((_l, k) => {
      if (on(b, bi, k)) rows.push(`<tr>${td('bld', b.index)}${td('type', b.type)}${td('layer', k)}${td('win', layerInWindow(b, k, v, sc.panel ? { x: 0, y: 0, w: 640, h: 546 } : { x: 0, y: 0, w: 800, h: 546 }) ? 'да' : 'нет')}</tr>`); // число: окно карты 640/800 × 546
    }));
    body = `<p id="an-bld">включённых слоёв: <b>${rows.length}</b>${clock?.hostiles ? ' (враги в провинции — проход 2 не рисует)' : ''}</p>` +
      `<table id="an-layers">${head(['постройка', 'тип', 'слой', 'в окне'])}${rows.join('')}</table>`;
  } else if (kind === 'boom') {
    const pc = p.combat ? provLive(p) : undefined, list = pc?.anims ?? [];
    body = `<p id="an-boom">узлов cAnimUFO <b>${list.length}</b>, снарядов/заклинаний ufoList ${pc?.ufos?.length ?? 0}</p>` +
      `<table id="an-anims">${head(['спрайт', 'кадр', 'шаг', 'режим', 'точка', 'ждёт'])}${list.map(a =>
        `<tr>${td('fx', a.fx)}${td('frame', a.frame)}${td('step', a.step)}${td('mode', a.mode)}${td('pos', `${a.x},${a.y}`)}${td('hold', a.hold ? 'да' : '')}</tr>`).join('')}</table>`;
  } else if (kind === 'priest') {
    const m = castingPriest(p), sp = m ? (p.magic?.spells ?? []).filter(x => x.caster === m.index) : [];
    body = m ? `<p id="an-priest">жрец №${m.index} (каста ${m.caste}): doing <b>${m.doing}</b>${m.doing === DOING_CAST ? ' — колдует (*_cast)' : ''}, ` +
      `кадр анимации <b>${m.combat?.mv.frame ?? '—'}</b>; заклинания: ${sp.map(x => `№${x.no} фаза ${x.phase}`).join(', ') || 'нет'}</p>` : '<p id="an-priest">жреца нет</p>';
  }
  return top + body;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `anim-<kind>`. */
export function animView(kind: AnimKind, frameInto: FrameInto): LabView {
  return {
    id: `anim-${kind}`,
    title: ANIM_KINDS[kind].title,
    render(el, s) {
      if (!el.querySelector('#an-wrap'))
        el.innerHTML = '<div id="an-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="an-frame"></div><div id="an-side"></div></div>';
      const o = provinceLabOpts(query()), prov = animProvince(s.state, o);
      const side = el.querySelector<HTMLElement>('#an-side')!;
      void frameInto(el.querySelector<HTMLElement>('#an-frame')!, async () => {
        const scr = await animLabScreen(s.files, s.state, kind, o);
        side.innerHTML = animTablesHtml(s, kind, scr, prov);
        const f = createFrame();
        paintProvinceScreen(f, scr.app.res, scr.sc, scr.app.params);
        paintRealmPointer(f, scr.app.res, o.px ?? PROVINCE_PARK.x, o.py ?? PROVINCE_PARK.y, 0);
        return { f, status: `${ANIM_KINDS[kind].title}; провинция ${prov}; такт ${s.state.tick}`, screen: `anim-${kind}` };
      });
    },
  };
}

/** Все виды этапа (строкой в реестр lab/views.ts). */
export const animViews = (frameInto: FrameInto): LabView[] => (Object.keys(ANIM_KINDS) as AnimKind[]).map(k => animView(k, frameInto));
