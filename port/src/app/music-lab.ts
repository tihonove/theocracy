// Вид лаборатории этапа 22 (критерий 4): «музыка» — для любого состояния каталога что играет и журнал CD порта по тактам.
//   Вид ведёт свой прогон того же адреса (то же состояние, модули, команды, такты) с первого такта и после каждого такта
//   сессии отдаёт логике cCDPlayer (sound/music.ts) экран: по состоянию (Realm; провинция — мир или бой: hostilesPresent ∨
//   battleSituation) или по сценарию музыки состояния (states/built/music.ts: меню, заставка, окна миссий, флажок CD Tracks,
//   громкость, длины дорожек). Часы опроса — такты лаборатории (dt), не настенные: адрес воспроизводим.
//   Показ (HTML): режим cCDPlayer и его список дорожек, текущая дорожка (CDROMSUBCHNL), CD Tracks, громкость порта, счётчик ГСЧ
//   cCDPlayer, до опроса; источник музыки (откуда, какие дорожки); по тактам — строки журнала CD (вид журнала эталона).
//   В браузере вид ещё и звучит: проигрыватель страницы по источнику сборки после первого щелчка; `mute` — без звука.
//   Без файлов музыки — открывается так же (немой: дорожки «бесконечны»). В node — без звука (tests/sound/music-lab.test.ts).
// Слой app: модули не правятся, читаются их типы и функции.

import type { GameState } from '../core/index.ts';
import { CdMusic, formatCdLine, musicScreenOf, POLL_US, recordingMusicPlayer, TRACK_LISTS, type CdLogLine, type MusicPlayer, type MusicScreen } from '../sound/index.ts';
import { openSession, type Session } from '../lab/session.ts';
import { enteredProvinces } from '../lab/world.ts';
import type { LabView } from '../lab/views.ts';
import { REGISTRY } from '../registry.ts';
import { MUSIC_SCRIPTS, type MusicScript } from '../../states/built/music.ts';
import { hostilesPresent } from './panels/windows.ts';
import { playerTribeOf } from '../view/index.ts';
import { cdTracksOf, musicGain, MUSIC_VOLUME_DEFAULT } from './music.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const US_PER_S = 1e6; // число: мкс в секунде
const KEEP_TICKS = 2000; // число: тактов журнала вида в памяти (своё)
const SHOWN_TICKS = 80; // число: строк таблицы (своё)

/** Звучащая часть вида (браузер): проигрыватель страницы и что о нём сказать. */
export interface LabMusicOut {
  player: MusicPlayer;
  /** Откуда музыка и какие дорожки есть. */
  origin(): string;
  tracks(): readonly number[];
  /** Длина дорожки, мкс (манифест музыки), нет — null. */
  lengthUs(track: number): number | null;
  /** Строка «звук: …» (разблокирован ли). */
  status(): string;
}

export interface MusicTick { tick: number; screen: string; lines: CdLogLine[] }

export interface MusicLab {
  session: Session;
  music: CdMusic;
  script: MusicScript | null;
  ticks: MusicTick[];
  volume: number;
  /** Экран музыки последнего такта. */
  screen: MusicScreen | null;
  out: LabMusicOut | null;
  sync(s: Session): Promise<void>;
}

/** Сценарий музыки состояния каталога (только собранные этапом 22). */
export function musicScriptOf(s: Session): MusicScript | null {
  const id = s.entry.id.replace(/^built\//, '');
  const f = s.entry.origin === 'built' ? MUSIC_SCRIPTS[id] : undefined;
  return f ? f() : null;
}

/** Экран для музыки по состоянию: Realm или провинция (мир / бой — FUN_080bb590 0x80bbe54 📖). */
export function stateMusicScreen(s: Readonly<GameState>): MusicScreen | null {
  if (s.screen.kind !== 'province') return musicScreenOf('realm');
  const p = s.save.game.realm.provinces.items[s.screen.province];
  return musicScreenOf('game', { hostiles: !!p && hostilesPresent(p, playerTribeOf(s as GameState)), battle: !!p?.combat?.battle?.situation });
}

/** Экран такта n по сценарию (последняя запись с tick ≤ n; нет — по состоянию). */
export function scriptScreen(script: MusicScript | null, n: number, s: Readonly<GameState>): MusicScreen | null {
  const at = (script?.screens ?? []).filter(x => x.tick <= n).at(-1);
  if (!at || at.screen === 'state') return stateMusicScreen(s);
  if (at.window !== undefined) return musicScreenOf('', { window: at.window });
  return at.screen;
}

/** Проигрыватель вида: часы — такты лаборатории (записывающий: конец дорожки по длине), команды — ещё и странице. */
function labPlayer(lengthUs: (t: number) => number | null, out: MusicPlayer | null): MusicPlayer {
  const rec = recordingMusicPlayer(lengthUs);
  return {
    play: (t, l) => { rec.play(t, l); out?.play(t, l); },
    stop: () => { rec.stop(); out?.stop(); },
    pause: () => { rec.pause(); out?.pause(); },
    resume: () => { rec.resume(); out?.resume(); },
    volume: v => { rec.volume(v); out?.volume(v); },
    actualTrack: () => rec.actualTrack(),
    advance: dt => rec.advance!(dt),
  };
}

/** Открыть прогон вида по сессии лаборатории (с первого такта) и догнать её. */
export async function openMusicLab(s: Session, out: LabMusicOut | null = null): Promise<MusicLab> {
  const script = musicScriptOf(s);
  const lengthUs = (t: number): number | null => {
    const sec = script?.lengthsS?.[t];
    return sec !== undefined ? sec * US_PER_S : out?.lengthUs(t) ?? null;
  };
  const music = new CdMusic(labPlayer(lengthUs, out?.player ?? null));
  let pending: CdLogLine[] = [];
  const lab: MusicLab = {
    session: null as unknown as Session, music, script, ticks: [], volume: MUSIC_VOLUME_DEFAULT, screen: null, out,
    sync: async () => {},
  };
  const take = () => { const l = music.log.splice(0); pending.push(...l); }; // журнал логики — по тактам вида
  const observe = (x: Session) => {
    const n = x.ticks - 1;
    for (const e of script?.enable ?? []) if (e.tick === n) music.enable(e.on);
    for (const v of script?.volume ?? []) if (v.tick === n) { lab.volume = v.v; music.volume(musicGain(v.v)); }
    lab.screen = scriptScreen(script, n, x.state);
    music.frame(lab.screen);
    music.tick(x.address.dt);
    take();
    lab.ticks.push({ tick: n, screen: lab.screen ?? '— (не трогает)', lines: pending });
    pending = [];
    if (lab.ticks.length > KEEP_TICKS) lab.ticks.splice(0, lab.ticks.length - KEEP_TICKS);
  };
  const session = await openSession([s.entry], s.src, { ...s.address, t: 0, cmds: [...script?.cmds ?? [], ...s.cmds] }, REGISTRY, x => {
    music.volume(musicGain(lab.volume));
    music.enable(cdTracksOf(x.state.settings)); // .gamesettings при загрузке (FUN_0817b410) 📖 §4
    take();
    x.observers.push(observe);
  });
  lab.session = session;
  let seen = s.cmds.length;
  let chain = Promise.resolve();
  lab.sync = main => {
    chain = chain.then(async () => {
      for (; seen < main.cmds.length; seen++) {
        const c = main.cmds[seen];
        for (const i of enteredProvinces([c.cmd])) await session.world.prepare(i);
        session.cmds.push(c);
      }
      while (session.ticks < main.ticks) session.step();
    });
    return chain;
  };
  await lab.sync(s);
  return lab;
}

// ---------------------------------------------------------------- показ

/** Весь вид (чистая функция — тестируется в node). */
export function musicLabHtml(lab: MusicLab): string {
  const m = lab.music.state, st = lab.session.state;
  const list = TRACK_LISTS[m.mode];
  const act = lab.music.player.actualTrack();
  const screen = st.screen.kind === 'province' ? `провинция ${st.screen.province}` : 'Realm';
  const out = lab.out;
  const head = `<p id="mus-head">такт <b id="mus-tick">${lab.session.ticks}</b> (${esc(screen)}); экран музыки: <b id="mus-screen">${esc(lab.screen ?? '— (не трогает)')}</b>;` +
    ` режим cCDPlayer <b id="mus-mode">${m.mode}</b> ${list ? `(дорожки ${list.join(', ')})` : '(стоп)'}; играет дорожка <b id="mus-track">${act || '—'}</b>;` +
    ` CD Tracks: <b id="mus-on">${m.on ? 'вкл.' : 'выкл.'}</b>; громкость: <b id="mus-volume">${lab.volume}</b>/255;` +
    ` ГСЧ cCDPlayer: счётчик <b id="mus-rnd">${m.rng.count}</b>; до опроса ${((POLL_US - m.pollUs) / US_PER_S).toFixed(3)} с</p>`; // число: 3 знака (мс)
  const src = out ? `<p id="mus-source">источник музыки: ${esc(out.origin())}; дорожки: ${out.tracks().join(', ') || 'нет — вид идёт без звука'}; звук: ${esc(out.status())}</p>`
    : '<p id="mus-source">источник музыки: нет (node) — вид считается без звука; дорожки «бесконечны», если сценарий не задал длины</p>';
  const note = `<p id="mus-script">${lab.script ? `сценарий музыки: ${esc(lab.script.note)}` : 'сценария нет — экран по состоянию (Realm / провинция: мир или бой)'}</p>`;
  const rows = lab.ticks.filter(t => t.lines.length).slice(-SHOWN_TICKS).reverse().map(t =>
    `<tr data-tick="${t.tick}"><td>${t.tick}</td><td>${esc(t.screen)}</td><td><pre>${esc(t.lines.map(formatCdLine).join('\n'))}</pre></td></tr>`).join('');
  return `${head}\n${src}\n${note}\n<h2>журнал CD по тактам</h2><table id="mus-ticks"><tr><th>такт</th><th>экран</th><th>журнал CD (вид журнала эталона)</th></tr>${rows ||
    '<tr><td colspan="3">журнал пуст</td></tr>'}</table>`;
}

/** Вид лаборатории «музыка». `page` — звучащая часть (браузер; node — null). */
export function musicView(page: (s: Session) => Promise<LabMusicOut | null> = async () => null): LabView {
  const labs = new WeakMap<Session, Promise<MusicLab>>();
  return {
    id: 'music',
    title: 'музыка: режим cCDPlayer, дорожка, журнал CD',
    render(el, s) {
      if (!labs.has(s)) labs.set(s, page(s).then(out => openMusicLab(s, out)));
      void labs.get(s)!.then(async lab => {
        await lab.sync(s);
        el.innerHTML = musicLabHtml(lab);
      }).catch(e => { el.innerHTML = `<p class="err" id="mus-error">${esc(String(e instanceof Error ? e.message : e))}</p>`; });
    },
  };
}
