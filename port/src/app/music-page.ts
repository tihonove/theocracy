// Музыка страницы игры (этап 22; только браузер — DOM, <audio>, IndexedDB; проходит Playwright tests/e2e/music-game.spec.ts).
// Источник — по настройке сборки VITE_GAME_FILES (как файлы игры): server — `/music/` (дорожки, сжатые сборкой); user — принесённая
// пользователем (IndexedDB) и блок «Музыка» под игрой: выбрать WAV/FLAC/OGG или образ .mdf(+.mds) / .bin+.cue, отчёт, «забыть».
// Музыка необязательна: нет — игра идёт, строка #music-note говорит об этом один раз (MusicNotice).
// Звук только после первого жеста (autoplay): до него логика «играет» дорожку молча, жест запускает её с начала.

import { openMusic, type OpenedMusic, type UserMusic } from '../platform/music-open.ts';
import { pageSets } from '../platform/sets-idb.ts';
import { musicSetRecord, MUSIC_SET_ID } from '../platform/sets.ts';
import { idbMusicStore } from '../platform/music-idb.ts';
import { pageLocalCopy } from '../platform/cache-idb.ts';
import { memoryMusicStore, filesAsMusic, MUSIC_ACCEPT } from '../platform/music-import.ts';
import { browserMusicPlayer, type MusicCtx, type WebMusicPlayer } from '../platform/webmusic.ts';
import type { GameFilesMode } from '../platform/open.ts';
import { cdPlayerOf, musicReportHtml, MusicNotice } from './music.ts';
import type { MusicPlayer } from '../sound/index.ts';
import type { LabMusicOut } from './music-lab.ts';

const US_PER_S = 1e6; // число: мкс в секунде

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface PageMusic {
  /** Шов логики (CdMusic). */
  player: MusicPlayer;
  web: WebMusicPlayer;
  opened: OpenedMusic;
  notice: MusicNotice;
  /** Этап 59: музыку принесли в обход блока (образ на экране загрузки) — источник проигрывателя и блок заново. */
  reload(): Promise<void>;
}

/** Открыть музыку страницы: источник, проигрыватель, сообщение «нет музыки», блок «Музыка» (режим user). */
export async function bootMusic(o: { mode: GameFilesMode; base: string; block: HTMLElement; note: HTMLElement; mute: boolean }): Promise<PageMusic> {
  const notice = new MusicNotice(text => { o.note.textContent = text; o.note.hidden = false; console.info(text); });
  const opened = o.mode === 'server'
    ? await openMusic({ mode: 'server', base: o.base + 'music/', cache: (await pageLocalCopy()) ?? undefined })
    : await openMusic({ mode: 'user', manifestUrl: o.base + 'music-manifest.json', store: await idbMusicStore().catch(() => memoryMusicStore()) });
  let ctx: MusicCtx | null = null;
  const web = browserMusicPlayer(opened.source, {
    // свой контекст на частоте по умолчанию (микшер эффектов — 22050 Гц, музыка CD через него потеряла бы верх)
    context: () => (ctx ??= new AudioContext() as unknown as MusicCtx),
    onMissing: (_t, why) => { notice.say(why); },
  });
  if (!opened.source.tracks().length) notice.say(o.mode === 'user' ? `${opened.source.origin}; принести — блок «Музыка» под игрой` : opened.source.origin);
  if (!o.mute) for (const ev of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(ev, () => web.unlock(), { capture: true });
  const refresh = musicBlock(o.block, opened, web);
  const reload = async () => {
    await refresh();
    if (opened.user) opened.source = await opened.user.source();
    if (opened.source.tracks().length) o.note.hidden = true; // «Музыки нет» сказано до импорта — музыка появилась
  };
  return { player: cdPlayerOf(web), web, opened, notice, reload };
}

/** Блок «Музыка»: откуда музыка и какие дорожки; в режиме user — загрузка своих дорожек и «забыть» (этап 59 — через реестр
 *  наборов). Возвращает «обновить» (музыку принесли с экрана загрузки файлов игры). */
function musicBlock(el: HTMLElement, opened: OpenedMusic, web: WebMusicPlayer): () => Promise<void> {
  const user = opened.user;
  const head = () => `<p id="music-origin">музыка: ${esc(web.state().origin)}; дорожки: ${opened.source.tracks().join(', ') || 'нет'}</p>`;
  if (!user) { el.innerHTML = `<details id="music-block"><summary>Музыка</summary>${head()}</details>`; return async () => {}; }
  el.innerHTML = `<details id="music-block" open><summary>Музыка (необязательно)</summary>
<p id="music-origin"></p>
<p>Дорожки CD 2–8 Theocracy: файлы WAV / FLAC / OGG или образ диска <code>.mdf</code> (+ <code>.mds</code>), <code>.bin</code> + <code>.cue</code>.
Сверяются с манифестом и хранятся только в этом браузере (IndexedDB).</p>
<p><label>файлы: <input type="file" id="music-pick" multiple accept="${MUSIC_ACCEPT}"></label> <button id="music-forget">забыть музыку</button></p>
<p id="music-progress"></p><div id="music-report"></div></details>`;
  const $ = <T extends HTMLElement>(id: string) => el.querySelector<T>('#' + id)!;
  const origin = async () => { $('music-origin').textContent = `музыка: ${web.state().origin}; дорожки: ${(await user.source()).tracks().join(', ') || 'нет'}`; };
  void user.report().then(r => { $('music-report').innerHTML = musicReportHtml(r); });
  void origin();
  $<HTMLInputElement>('music-pick').addEventListener('change', async ev => {
    const files = Array.from((ev.target as HTMLInputElement).files ?? []);
    try {
      const r = await user.add(filesAsMusic(files), p => { $('music-progress').textContent = `читаю ${p.done}/${p.total}: ${p.name}`; });
      $('music-progress').textContent = 'готово';
      $('music-report').innerHTML = musicReportHtml(r);
      web.setSource(await user.source()); // играющее остановится — логика (опрос раз в 5 с) выберет дорожку заново
      await origin();
      await recordMusic(user, 'файлы', files.map(f => f.name).slice(0, 3).join(', ')); // число: имён в записи
    } catch (e) { $('music-progress').innerHTML = `<span class="err">${esc(e instanceof Error ? e.message : String(e))}</span>`; }
  });
  $('music-forget').addEventListener('click', async () => {
    const sets = await pageSets();
    if (sets) await sets.remove(MUSIC_SET_ID); else await user.forget();
    web.setSource(await user.source());
    $('music-report').innerHTML = musicReportHtml(await user.report());
    $('music-progress').textContent = 'музыка забыта';
    await origin();
  });
  return async () => {
    web.setSource(await user.source());
    $('music-report').innerHTML = musicReportHtml(await user.report());
    await origin();
  };
}

/** Запись реестра наборов о музыке (этап 59). */
async function recordMusic(user: UserMusic, kind: string, name: string): Promise<void> {
  const sets = await pageSets();
  const r = sets && await musicSetRecord(user.manifest, user.store, { kind, name });
  if (sets && r && r.files) await sets.record(r);
}

// ---------------------------------------------------------------- лаборатория: вид «музыка» звучит (music-lab.ts)

let labOut: Promise<LabMusicOut | null> | undefined;
/** Звучащая часть вида «музыка»: источник сборки, проигрыватель страницы (один на страницу), разблокировка первым жестом;
 *  адрес `mute` — без звука. Не браузер (node) — null. */
export function labMusicOut(mode: GameFilesMode, base: string): Promise<LabMusicOut | null> {
  if (labOut) return labOut;
  const g = globalThis as unknown as { Audio?: unknown; location?: { search: string } };
  if (!g.Audio) return (labOut = Promise.resolve(null));
  labOut = (async () => {
    const opened = mode === 'server'
      ? await openMusic({ mode: 'server', base: base + 'music/', cache: (await pageLocalCopy()) ?? undefined })
      : await openMusic({ mode: 'user', manifestUrl: base + 'music-manifest.json', store: await idbMusicStore().catch(() => memoryMusicStore()) });
    let ctx: MusicCtx | null = null;
    const web = browserMusicPlayer(opened.source, { context: () => (ctx ??= new AudioContext() as unknown as MusicCtx) });
    const mute = new URLSearchParams(g.location?.search ?? '').has('mute');
    if (!mute) for (const ev of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(ev, () => web.unlock(), { capture: true });
    const rate = opened.manifest?.json.pcm.rate;
    return {
      player: cdPlayerOf(web), origin: () => opened.source.origin, tracks: () => opened.source.tracks(),
      lengthUs: t => { const m = opened.manifest?.byTrack.get(t); return m && rate && opened.source.has(t) ? Math.round((m.samples / rate) * US_PER_S) : null; },
      status: () => mute ? 'выкл. (адрес mute)' : web.unlocked ? `играет (${web.state().status})` : 'щёлкните по странице, чтобы включить (autoplay)',
    } satisfies LabMusicOut;
  })();
  return labOut;
}
