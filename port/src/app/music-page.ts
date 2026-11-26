// Музыка страницы игры (этап 22; только браузер — DOM, <audio>, IndexedDB; проходит Playwright tests/e2e/music-game.spec.ts).
// Источник — по настройке сборки VITE_GAME_FILES (как файлы игры): server — `/music/` (дорожки, сжатые сборкой); user — принесённая
// пользователем (IndexedDB) и блок «Музыка» под игрой: выбрать WAV/FLAC/OGG или образ .mdf(+.mds) / .bin+.cue, отчёт, «забыть».
// Музыка необязательна: нет — игра идёт, строка #music-note говорит об этом один раз (MusicNotice).
// Звук только после первого жеста (autoplay): до него логика «играет» дорожку молча, жест запускает её с начала.

import { openMusic, type OpenedMusic } from '../platform/music-open.ts';
import { idbMusicStore } from '../platform/music-idb.ts';
import { memoryMusicStore, filesAsMusic, MUSIC_ACCEPT } from '../platform/music-import.ts';
import { browserMusicPlayer, type MusicCtx, type WebMusicPlayer } from '../platform/webmusic.ts';
import type { GameFilesMode } from '../platform/open.ts';
import { cdPlayerOf, musicReportHtml, MusicNotice } from './music.ts';
import type { MusicPlayer } from '../sound/index.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface PageMusic {
  /** Шов логики (CdMusic). */
  player: MusicPlayer;
  web: WebMusicPlayer;
  opened: OpenedMusic;
  notice: MusicNotice;
}

/** Открыть музыку страницы: источник, проигрыватель, сообщение «нет музыки», блок «Музыка» (режим user). */
export async function bootMusic(o: { mode: GameFilesMode; base: string; block: HTMLElement; note: HTMLElement; mute: boolean }): Promise<PageMusic> {
  const notice = new MusicNotice(text => { o.note.textContent = text; o.note.hidden = false; console.info(text); });
  const opened = o.mode === 'server'
    ? await openMusic({ mode: 'server', base: o.base + 'music/' })
    : await openMusic({ mode: 'user', manifestUrl: o.base + 'music-manifest.json', store: await idbMusicStore().catch(() => memoryMusicStore()) });
  let ctx: MusicCtx | null = null;
  const web = browserMusicPlayer(opened.source, {
    // свой контекст на частоте по умолчанию (микшер эффектов — 22050 Гц, музыка CD через него потеряла бы верх)
    context: () => (ctx ??= new AudioContext() as unknown as MusicCtx),
    onMissing: (_t, why) => { notice.say(why); },
  });
  if (!opened.source.tracks().length) notice.say(o.mode === 'user' ? `${opened.source.origin}; принести — блок «Музыка» под игрой` : opened.source.origin);
  if (!o.mute) for (const ev of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(ev, () => web.unlock(), { capture: true });
  musicBlock(o.block, opened, web);
  return { player: cdPlayerOf(web), web, opened, notice };
}

/** Блок «Музыка»: откуда музыка и какие дорожки; в режиме user — загрузка своих дорожек и «забыть». */
function musicBlock(el: HTMLElement, opened: OpenedMusic, web: WebMusicPlayer): void {
  const user = opened.user;
  const head = () => `<p id="music-origin">музыка: ${esc(web.state().origin)}; дорожки: ${opened.source.tracks().join(', ') || 'нет'}</p>`;
  if (!user) { el.innerHTML = `<details id="music-block"><summary>Музыка</summary>${head()}</details>`; return; }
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
    } catch (e) { $('music-progress').innerHTML = `<span class="err">${esc(e instanceof Error ? e.message : String(e))}</span>`; }
  });
  $('music-forget').addEventListener('click', async () => {
    await user.forget();
    web.setSource(await user.source());
    $('music-report').innerHTML = musicReportHtml(await user.report());
    $('music-progress').textContent = 'музыка забыта';
    await origin();
  });
}
