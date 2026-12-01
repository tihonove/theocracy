// Вид лаборатории этапа 21 (критерий 4): «звук» — для любого состояния каталога список событий такта и что играет.
//   Вид ведёт свой прогон того же адреса (то же состояние, модули, команды, такты), но со звуком оригинала (sound=original —
//   при любом наборе модулей адреса): прогон сессии лаборатории уже сделан с первого такта, а звук должен слышать его с
//   начала. Прогон догоняет сессию по числу тактов после каждого шага (пуск, шаг, сутки) — тот же код, что в node.
//   Состояния этапа (states/built/sound.ts) несут сценарий звука: команды (вход в провинцию), заготовленные события такта и
//   звуки интерфейса — модули-заглушки событий не шлют, сценарий подаёт их так, как прислала бы симуляция.
//   Показ (HTML): камера звука и громкости; занятость 2×16 каналов (сервер 0 — интерфейс, 1 — игра: сэмпл, L/R, приоритет,
//   петля); по тактам — события (симуляции и сценария), звуки интерфейса, строки журнала звуков порта (вид журнала эталона:
//   ev, srv, ch, file, L, R, pri, key, evict — вытесненный сэмпл, was).
//   Длина сэмплов — из заголовков wav (frames / rate) — каналы освобождаются одинаково в node и в браузере.
//   В браузере вид ещё и звучит: WebAudio после первого щелчка/клавиши на странице (autoplay); адрес `mute` — без звука.
//   В node — записывающий микшер (кадр и журнал считаются без звука).
// Слой app: модули не правятся, читаются их типы и функции.

import type { GameEvent, GameState, SoundFrame, SoundListener, SoundModule, UiSound } from '../core/index.ts';
import { parseWav } from '@loaders/formats/wav.ts';
import { formatLine, listenerFromSave, originalSound, type Sound, type SoundLogLine, type SoundMixer } from '../sound/index.ts';
import { openSession, type Session } from '../lab/session.ts';
import { enteredProvinces } from '../lab/world.ts';
import type { LabView } from '../lab/views.ts';
import { REGISTRY } from '../registry.ts';
import { SOUND_SCRIPTS, type SoundScript } from '../../states/built/sound.ts';
import { SOUND40_SCRIPTS } from '../../states/built/sound-40.ts';
import { webAudioMixer, MIX_RATE, type AudioCtx, type WebAudioMixer } from '../platform/webaudio.ts';
import { decodeWav } from './sound.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const SOUNDS_DIR = 'data/sounds/';
const SERVERS = 2, CHANNELS = 16; // число: серверы звука 0 (интерфейс) и 1 (игра) по 16 каналов (FUN_08144ca0, cApplication::Start)
const KEEP_TICKS = 400; // число: тактов журнала вида в памяти (своё)
const SHOWN_TICKS = 60; // число: тактов в таблице (своё)
const US_PER_S = 1e6; // число: мкс в секунде

/** Что звучало в такте прогона вида. */
export interface SoundTick {
  /** Такт = сделано шагов до него (как `cmd=` адреса). */
  tick: number;
  /** Кадр провинции (pf журнала); в Realm — прежний. */
  pf: number;
  screen: string;
  /** События такта от симуляции. */
  events: GameEvent[];
  /** События из сценария состояния. */
  scripted: GameEvent[];
  ui: UiSound[];
  lines: SoundLogLine[];
}

/** Прогон вида «звук»: своя сессия того же адреса со звуком оригинала, записи по тактам. */
export interface SoundLab {
  session: Session;
  sound: Sound;
  script: SoundScript | null;
  ticks: SoundTick[];
  /** Мастер Soundfx, который получил микшер последним (−1 — ещё нет). */
  master(): number;
  /** Камера звука в последнем кадре. */
  listener(): SoundListener | null;
  /** Догнать сессию лаборатории: команды и такты. */
  sync(s: Session): Promise<void>;
}

/** Длины сэмплов звука из заголовков wav (мкс). */
export async function sampleLengths(files: Session['files']): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const p of files.list()) {
    if (!p.startsWith(SOUNDS_DIR) || !p.endsWith('.wav')) continue;
    try { const w = parseWav(await files.read(p)); out.set(p, Math.round((w.frames / w.fmt.sampleRate) * US_PER_S)); } catch { /* битый — без длины */ }
  }
  return out;
}

/** Сценарий звука состояния каталога (собранные этапом 21 и этапом 40, кусок А). */
export function scriptOf(s: Session): SoundScript | null {
  const id = s.entry.id.replace(/^built\//, '');
  const f = s.entry.origin === 'built' ? SOUND_SCRIPTS[id] ?? SOUND40_SCRIPTS[id] : undefined;
  return f ? f(s.state) : null;
}

/** Модуль звука вида: события такта копятся (play), в кадре — с событиями сценария отдаются звуку, затем звуки интерфейса
 *  сценария; строки журнала такта — в записи. */
function recordingSound(inner: Sound, script: SoundScript | null, onTick: (t: SoundTick) => void, at: { listener: SoundListener | null }): SoundModule {
  let n = 0, pf = 0;
  let got: GameEvent[] = [];
  return {
    impl: 'original',
    play(events) { got = [...got, ...events]; },
    frame(s: Readonly<GameState>, dtUs: number, f: SoundFrame) {
      const scripted = (script?.events ?? []).filter(x => x.tick === n).flatMap(x => x.events);
      const ui = (script?.ui ?? []).filter(x => x.tick === n).flatMap(x => x.ui);
      const all = [...got, ...scripted];
      if (all.length) inner.play(all, s);
      const ff: SoundFrame = { ...f, listener: script?.listener ?? f.listener };
      inner.frame!(s, dtUs, ff);
      for (const u of ui) inner.ui!(u, s);
      const log = inner.log as SoundLogLine[];
      const lines = log.splice(0); // журнал модуля — по тактам вида (модуль только дописывает)
      if (s.screen.kind === 'province') pf = s.screen.frames;
      at.listener = ff.listener ?? listenerOfState(s);
      onTick({ tick: n, pf, screen: s.screen.kind === 'province' ? `провинция ${s.screen.province}` : 'Realm', events: got, scripted, ui, lines });
      got = [];
      n++;
    },
    ui(u, s) { inner.ui!(u, s); },
  };
}

/** Камера из сохранения открытой провинции (как берёт звук, если приложение камеру не дало). */
function listenerOfState(s: Readonly<GameState>): SoundListener | null {
  const p = s.screen.kind === 'province' ? s.save.game.realm.provinces.items[s.screen.province] : undefined;
  return p ? listenerFromSave(p) : null;
}

/** Микшер вида: запоминает мастер; в браузере — ещё и WebAudio страницы. */
function teeMixer(web: WebAudioMixer | null): SoundMixer & { fx: number } {
  const m = {
    fx: -1,
    play(srv: number, ch: number, file: string, L: number, R: number, loop: boolean) { web?.play(srv, ch, file, L, R, loop); },
    volume(srv: number, ch: number, L: number, R: number) { web?.volume(srv, ch, L, R); },
    stop(srv: number, ch: number) { web?.stop(srv, ch); },
    master(fx: number) { m.fx = fx; web?.master(fx); },
  };
  return m;
}

let page: WebAudioMixer | null | undefined;
/** WebAudio страницы лаборатории (браузер; node — null): один на страницу, разблокировка первым жестом. */
export function labAudio(s: Session): WebAudioMixer | null {
  if (page !== undefined) return page;
  const g = globalThis as unknown as { AudioContext?: new (o: { sampleRate: number }) => unknown; addEventListener?: (t: string, f: () => void, o: unknown) => void; location?: { search: string } };
  if (!g.AudioContext || !g.addEventListener) { page = null; return page; }
  const Ctx = g.AudioContext;
  page = webAudioMixer({ context: () => new Ctx({ sampleRate: MIX_RATE }) as AudioCtx, read: p => s.files.read(p), decode: decodeWav });
  if (new URLSearchParams(g.location?.search ?? '').has('mute')) page.setMuted(true);
  const unlock = () => page?.unlock();
  for (const ev of ['mousedown', 'keydown', 'touchstart']) g.addEventListener(ev, unlock, { capture: true });
  return page;
}

/** Открыть прогон вида по сессии лаборатории (с первого такта) и догнать её. */
export async function openSoundLab(s: Session, web: WebAudioMixer | null = null): Promise<SoundLab> {
  const script = scriptOf(s);
  const lengths = await sampleLengths(s.files);
  const mixer = teeMixer(web);
  if (web) for (let srv = 0; srv < SERVERS; srv++) for (let ch = 0; ch < CHANNELS; ch++) web.stop(srv, ch); // прежний прогон смолк
  const sound = originalSound({ mixer, lengthUs: f => lengths.get(f) ?? null, keepLog: Number.MAX_SAFE_INTEGER });
  const ticks: SoundTick[] = [];
  const at = { listener: null as SoundListener | null };
  const rec = recordingSound(sound, script, t => { ticks.push(t); if (ticks.length > KEEP_TICKS) ticks.splice(0, ticks.length - KEEP_TICKS); }, at);
  const registry = { ...REGISTRY, sound: { ...REGISTRY.sound, original: () => rec } };
  const own = [...(script?.cmds ?? [])];
  const session = await openSession([s.entry], s.src, { ...s.address, t: 0, modules: { ...s.address.modules, sound: 'original' }, cmds: [...own, ...s.cmds] }, registry);
  if (script?.listener) session.runner.listener = () => script.listener!;
  let seen = s.cmds.length;
  let chain = Promise.resolve();
  const lab: SoundLab = {
    session, sound, script, ticks,
    master: () => mixer.fx,
    listener: () => at.listener,
    sync(main) { // по очереди: вид перерисовывают после каждого шага, а вход в провинцию грузит карту
      chain = chain.then(async () => {
        for (; seen < main.cmds.length; seen++) {
          const c = main.cmds[seen];
          for (const i of enteredProvinces([c.cmd])) await session.world.prepare(i);
          session.cmds.push(c);
        }
        while (session.ticks < main.ticks) session.step();
      });
      return chain;
    },
  };
  await lab.sync(s);
  return lab;
}

// ---------------------------------------------------------------- показ

const base = (f: string) => f.replace(/^data\/sounds\//, '');
function formatEvent(e: GameEvent): string {
  const { type, ...rest } = e as GameEvent & Record<string, unknown>;
  const f = Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' ');
  return f ? `${type} ${f}` : type;
}
const uiText = (u: UiSound) => ('on' in u ? `${u.kind}:${u.on ? 'on' : 'off'}` : 'act' in u ? `${u.kind}:${u.act}` : u.kind); // sidePanel — ensure/play/stop (этап 24)

/** Каналы: строки — серверы, столбцы — каналы 0…15. */
export function channelsHtml(lab: SoundLab): string {
  const busy = lab.sound.playing();
  const rows = Array.from({ length: SERVERS }, (_, srv) => {
    const cells = Array.from({ length: CHANNELS }, (_, ch) => {
      const a = busy.find(x => x.srv === srv && x.ch === ch);
      return a ? `<td data-ch="${srv}:${ch}" title="${esc(a.file)}">${esc(base(a.file))}${a.loop ? ' ⟲' : ''}<br><small>${a.L}/${a.R} pri ${a.pri}</small></td>` : `<td data-ch="${srv}:${ch}">—</td>`;
    }).join('');
    return `<tr><th>${srv === 0 ? 'интерфейс' : 'игра'}</th>${cells}</tr>`;
  }).join('');
  const used = (srv: number) => busy.filter(x => x.srv === srv).length;
  return `<p id="snd-busy">занято: интерфейс ${used(0)}/${CHANNELS}, игра ${used(1)}/${CHANNELS}</p>` +
    `<table id="snd-channels"><tr><th>сервер</th>${Array.from({ length: CHANNELS }, (_, i) => `<th>${i}</th>`).join('')}</tr>${rows}</table>`;
}

/** Такты с событиями или звуком (последние SHOWN_TICKS, новые сверху). */
export function ticksHtml(lab: SoundLab): string {
  const rows = lab.ticks.filter(t => t.events.length || t.scripted.length || t.ui.length || t.lines.length).slice(-SHOWN_TICKS).reverse().map(t =>
    `<tr data-tick="${t.tick}"><td>${t.tick}</td><td>${t.pf}</td><td>${esc(t.screen)}</td>` +
    `<td>${esc([...t.events.map(formatEvent), ...t.scripted.map(e => `[сценарий] ${formatEvent(e)}`)].join('; '))}</td>` +
    `<td>${esc(t.ui.map(uiText).join(', '))}</td><td><pre>${esc(t.lines.map(formatLine).join('\n'))}</pre></td></tr>`).join('');
  return `<table id="snd-ticks"><tr><th>такт</th><th>pf</th><th>экран</th><th>события такта</th><th>интерфейс</th><th>журнал звуков</th></tr>${rows ||
    '<tr><td colspan="6">тишина — ни событий, ни звука</td></tr>'}</table>`;
}

/** Весь вид (чистая функция — тестируется в node). */
export function soundLabHtml(lab: SoundLab, audio = 'немой (node: записывающий микшер)'): string {
  const st = lab.session.state, l = lab.listener();
  const amb = st.settings?.ambient;
  const cam = l ? `вид ${l.view} (${['ближний', 'дальний', 'карта'][l.view] ?? '?'}), камера (${l.x}, ${l.y}), окно ${l.w}×${l.h}` : 'нет (Realm)';
  const lines = lab.ticks.reduce((a, t) => a + t.lines.length, 0);
  return `<p id="snd-head">такт <b id="snd-tick">${lab.session.ticks}</b>; экран ${st.screen.kind === 'province' ? `провинция ${st.screen.province} (кадр ${st.screen.frames})` : 'Realm'};` +
    ` камера звука: <span id="snd-listener">${esc(cam)}</span></p>
<p id="snd-volume">Soundfx (мастер): <b>${lab.master()}</b>${st.settings ? '' : ' (нет .gamesettings — умолчание 179)'}; Ambient: ${amb ?? '204 (умолчание)'}; звук: <span id="snd-audio">${esc(audio)}</span></p>
<p id="snd-script">${lab.script ? `сценарий состояния: ${esc(lab.script.note)}` : 'сценария нет — только события модулей сессии (заглушки событий не шлют; настоящие — адрес modules=…)'}</p>
<h2>каналы</h2>${channelsHtml(lab)}
<h2>такты</h2><p>строк журнала в памяти вида: ${lines}</p>${ticksHtml(lab)}`;
}

/** Вид лаборатории «звук». */
export function soundView(): LabView {
  const labs = new WeakMap<Session, Promise<SoundLab>>();
  return {
    id: 'sound',
    title: 'звук: события такта и что играет',
    render(el, s) {
      const web = labAudio(s);
      if (!labs.has(s)) labs.set(s, openSoundLab(s, web));
      void labs.get(s)!.then(async lab => {
        await lab.sync(s);
        const audio = web ? (web.unlocked ? 'WebAudio' : 'WebAudio — щёлкните по странице, чтобы включить (autoplay)') : 'немой (node)';
        el.innerHTML = soundLabHtml(lab, audio);
      }).catch(e => { el.innerHTML = `<p class="err" id="snd-error">${esc(String(e instanceof Error ? e.message : e))}</p>`; });
    },
  };
}
