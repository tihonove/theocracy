// Адрес лаборатории задаёт всё: вид, состояние, такт, набор модулей, шаг, скорость, пауза.
// Один адрес → одна картинка: состояние берётся из каталога, затем `t` тактов по `dt` мкс (часы лаборатории управляемые,
// настенное время в симуляцию не попадает). Формат — stages/5-core/out/how-to-run.md.
//
//   ?view=table&state=oracle/s3-built@X&t=120&dt=83333&modules=economy=stub,ai=stub&game=run&scale=6&speed=4&play=0&tribe=0
//
// Без `view` — главная (список «вид × состояние»).

import { formatModuleSpec, parseModuleSpec, PROVINCE_FRAME_US, clampTimeScale, type Command, type ModuleSpec } from '../core/index.ts';

/** Команда ядра, посланная перед тактом `tick` (сделано тактов = tick): адрес `cmd=[tick@]тип[:поле=число,…]` (этап 7). */
export interface TimedCommand { tick: number; cmd: Command }

export interface LabAddress {
  /** Вид (реестр views.ts); нет — главная. */
  view?: string;
  /** Состояние каталога, `id` или `id@вариант`. */
  state: string;
  /** Сколько тактов прокрутить от состояния перед показом. */
  t: number;
  /** Шаг такта, мкс (по умолчанию — кадр провинции 83 333). */
  dt: number;
  /** Набор модулей (формат parseModuleSpec); чего нет — заглушка. */
  modules: ModuleSpec;
  /** Игра на старте: run — команда `resume` в первом такте (время Realm идёт), pause — как загрузилось (заперто). */
  game: 'run' | 'pause';
  /** Шкала времени 1…100 (команда `timeScale` в первом такте); нет — как в сохранении. */
  scale?: number;
  /** Тактов за кадр лаборатории при проигрывании. */
  speed: number;
  /** Проигрывать (1) или стоять на паузе лаборатории (0). */
  play: boolean;
  /** Племя, чью казну и ману показывать. */
  tribe: number;
  /** Команды по тактам (`cmd=`, можно несколько): сценарий воспроизводим ссылкой. */
  cmds?: TimedCommand[];
}

export const DEFAULT_ADDRESS: LabAddress = {
  state: 'init', t: 0, dt: PROVINCE_FRAME_US, modules: {}, game: 'run', speed: 1, play: false, tribe: 0,
};

export const SPEEDS = [1, 2, 4, 12, 60, 240] as const; // число: множители скорости лаборатории (не игры)

export class AddressError extends Error {}

function int(v: string | null, name: string, min: number, max = Number.MAX_SAFE_INTEGER): number | undefined {
  if (v === null || v === '') return undefined;
  if (!/^\d+$/.test(v)) throw new AddressError(`адрес: ${name}=«${v}» — нужно целое`);
  const n = Number(v);
  if (n < min || n > max) throw new AddressError(`адрес: ${name}=${n} вне ${min}…${max}`);
  return n;
}

/** Разбор строки запроса (`?…` или без `?`). */
export function parseAddress(search: string): LabAddress {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const d = DEFAULT_ADDRESS;
  const game = q.get('game') ?? d.game;
  if (game !== 'run' && game !== 'pause') throw new AddressError(`адрес: game=«${game}» — run или pause`);
  const play = q.get('play') ?? '0';
  if (play !== '0' && play !== '1') throw new AddressError(`адрес: play=«${play}» — 0 или 1`);
  const scale = int(q.get('scale'), 'scale', 1);
  const cmds = q.getAll('cmd').filter(Boolean).map(parseTimedCommand);
  return {
    view: q.get('view') || undefined,
    state: q.get('state') || d.state,
    t: int(q.get('t'), 't', 0) ?? d.t,
    dt: int(q.get('dt'), 'dt', 0) ?? d.dt,
    modules: parseModuleSpec(q.get('modules') ?? ''),
    game,
    scale: scale === undefined ? undefined : clampTimeScale(scale),
    speed: int(q.get('speed'), 'speed', 1) ?? d.speed,
    play: play === '1',
    tribe: int(q.get('tribe'), 'tribe', 0) ?? d.tribe,
    ...(cmds.length ? { cmds } : {}),
  };
}

/** `[tick@]тип[:поле=значение,…]`: значения — целые, true/false или список целых «1.2.3.» (точка после каждого — этап 8:
 *  люди приказа `men`), или слово (этап 109: `order=stop`; formatTimedCommand его и так писал). */
export function parseTimedCommand(v: string): TimedCommand {
  const m = /^(?:(\d+)@)?([A-Za-z]\w*)(?::(.*))?$/.exec(v);
  if (!m) throw new AddressError(`адрес: cmd=«${v}» — нужно [такт@]тип[:поле=число,…]`);
  const cmd: Record<string, unknown> = { type: m[2] };
  for (const kv of (m[3] ?? '').split(',').filter(Boolean)) {
    const [k, x] = kv.split('=');
    if (!k || x === undefined) throw new AddressError(`адрес: cmd=«${v}»: «${kv}» — нужно поле=значение`);
    if (x === 'true' || x === 'false') cmd[k] = x === 'true';
    else if (/^-?\d+$/.test(x)) cmd[k] = Number(x);
    else if (/^(-?\d+\.)+$/.test(x)) cmd[k] = x.slice(0, -1).split('.').map(Number);
    else if (/^[A-Za-z]\w*$/.test(x)) cmd[k] = x;
    else throw new AddressError(`адрес: cmd=«${v}»: ${k}=«${x}» — целое, true/false, слово или список «1.2.»`);
  }
  return { tick: m[1] === undefined ? 0 : Number(m[1]), cmd: cmd as unknown as Command };
}

export function formatTimedCommand(t: TimedCommand): string {
  const { type, ...f } = t.cmd as unknown as Record<string, unknown>;
  const fields = Object.entries(f).map(([k, v]) => `${k}=${Array.isArray(v) ? v.map(x => `${String(x)}.`).join('') : String(v)}`).join(',');
  return `${t.tick ? `${t.tick}@` : ''}${String(type)}${fields ? `:${fields}` : ''}`;
}

/** Канонический адрес: только отличия от умолчаний, порядок полей постоянный. */
export function formatAddress(a: Partial<LabAddress>): string {
  const x = { ...DEFAULT_ADDRESS, ...a };
  const d = DEFAULT_ADDRESS;
  const q: [string, string][] = [];
  if (x.view) q.push(['view', x.view]);
  q.push(['state', x.state]);
  if (x.t !== d.t) q.push(['t', String(x.t)]);
  if (x.dt !== d.dt) q.push(['dt', String(x.dt)]);
  const m = formatModuleSpec(x.modules);
  if (m) q.push(['modules', m]);
  if (x.game !== d.game) q.push(['game', x.game]);
  if (x.scale !== undefined) q.push(['scale', String(x.scale)]);
  if (x.speed !== d.speed) q.push(['speed', String(x.speed)]);
  if (x.play) q.push(['play', '1']);
  if (x.tribe !== d.tribe) q.push(['tribe', String(x.tribe)]);
  for (const c of x.cmds ?? []) q.push(['cmd', formatTimedCommand(c)]);
  // `=` и `,` внутри modules оставляем читаемыми
  return '?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%3D/g, '=').replace(/%2C/g, ',').replace(/%2F/g, '/').replace(/%40/g, '@').replace(/%3A/g, ':')}`).join('&');
}
