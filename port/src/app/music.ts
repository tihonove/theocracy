// Связка музыки с приложением (этап 22): логика cCDPlayer (sound/music.ts) ↔ проигрыватель страницы (platform/webmusic.ts),
// громкость музыки порта (ползунок Settings — своя настройка, не .gamesettings), сообщение «музыки нет» один раз.
// Чистый код (node и браузер): DOM — в music-page.ts. Разбор оригинала — stages/22-music/out/music-code.md.
import type { MusicPlayer } from '../sound/index.ts';
import { MUSIC_VOL_MAX, type MusicState as WebMusicState } from '../platform/webmusic.ts';
import type { MusicImportReport, MusicReport } from '../platform/music-import.ts';
import { count } from '../platform/count.ts';
import { CD_TRACKS_DEFAULT } from '../sound/index.ts';
import type { GameSettings } from '../core/index.ts';
import { MUSIC_SLIDER } from '../view/panels/index.ts';

/** Громкость музыки порта в хранилище сохранений (рядом с .gamesettings; родной файл не трогаем — в нём громкости CD нет,
 *  music-code.md §6). Один байт 0…255. */
export const MUSIC_VOLUME_PATH = '.musicvolume';
/** Умолчание: полная громкость — привод играет CD на своей громкости (CDROMVOLCTRL игра не шлёт ✅) ❓. */
export const MUSIC_VOLUME_DEFAULT = MUSIC_SLIDER.max;

/** Громкость из файла порта (нет, битый — умолчание). */
export function readMusicVolume(b: Uint8Array | null | undefined): number {
  return b && b.length === 1 ? b[0] : MUSIC_VOLUME_DEFAULT;
}
export const writeMusicVolume = (v: number): Uint8Array => Uint8Array.of(Math.max(MUSIC_SLIDER.min, Math.min(MUSIC_SLIDER.max, Math.round(v))));
/** Ползунок 0…255 → громкость логики 0…1 (CdMusic.volume). */
export const musicGain = (v: number): number => v / MUSIC_SLIDER.max;

/** CD Tracks из .gamesettings (последний байт — +0x90 cCDPlayer, FUN_0817b230); файла нет — 1 (0x817b437) 📖 §4. */
export const cdTracksOf = (s: GameSettings | null | undefined): boolean => (s ? s.unkLast !== 0 : CD_TRACKS_DEFAULT);

/** Часть проигрывателя страницы, нужная логике (WebMusicPlayer). */
export interface PagePlayer {
  play(track: number, loop: boolean): void;
  stop(): void;
  pause(): void;
  resume(): void;
  /** 0…MUSIC_VOL_MAX. */
  volume(v: number): void;
  state(): Pick<WebMusicState, 'status' | 'track'>;
}

/**
 * Проигрыватель страницы → шов MusicPlayer логики: громкость 0…1 → 0…255; actualTrack (CDROMSUBCHNL) — дорожка, пока играет
 * или на паузе, иначе 0. До первого жеста проигрыватель «играет» запомненную (status playing) — для логики дорожка идёт.
 * Дорожки нет / не играется (status error) — как немой проигрыватель: дорожка «бесконечна», перевыбора раз в 5 с нет (иначе
 * без музыки опрос тратил бы ГСЧ cCDPlayer иначе, чем немой; assumptions.md п. 2).
 */
export function cdPlayerOf(p: PagePlayer): MusicPlayer {
  return {
    play: (t, loop) => p.play(t, loop),
    stop: () => p.stop(),
    pause: () => p.pause(),
    resume: () => p.resume(),
    volume: v => p.volume(Math.round(v * MUSIC_VOL_MAX)),
    actualTrack: () => {
      const s = p.state();
      return s.track !== null && (s.status === 'playing' || s.status === 'paused' || s.status === 'error') ? s.track : 0;
    },
  };
}

/** «Музыки нет» — сказать один раз за запуск страницы (источник пуст или дорожка не играется). */
export class MusicNotice {
  said: string | null = null;
  private readonly out: (text: string) => void;
  constructor(out: (text: string) => void) { this.out = out; }
  /** true — сказано сейчас; false — уже говорили. */
  say(why: string): boolean {
    if (this.said !== null) return false;
    this.said = `No music (${why}). The game runs without it.`;
    this.out(this.said);
    return true;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const STATUS: Record<string, string> = { ok: 'bit-exact match', approx: 'recognised by length (not compared bit by bit)', bad: 'does not match (still plays)', missing: 'missing' };

/** Отчёт о принесённой музыке (блок «Музыка» страницы): дорожки 2–8 — статус, откуда; последняя загрузка — принято/отвергнуто. */
export function musicReportHtml(r: MusicReport & Partial<Pick<MusicImportReport, 'accepted' | 'rejected' | 'errors'>>): string {
  const rows = r.tracks.map(t => `<tr data-track="${t.track}" data-status="${t.status}"><td>${t.track}</td><td>${esc(STATUS[t.status] ?? t.status)}</td><td>${esc(t.from ?? '')}</td></tr>`).join('');
  const last = r.accepted ? `<p id="music-last">last import: ${count(r.accepted.length, 'track')} added` +
    `${r.rejected?.length ? `, files rejected: ${r.rejected.length} (${esc(r.rejected.map(x => `${x.name}: ${x.why}`).join('; '))})` : ''}` +
    `${r.errors?.length ? `, errors: ${esc(r.errors.join('; '))}` : ''}</p>` : '';
  return `${last}<p id="music-summary" class="${r.complete ? 'ok' : ''}">tracks 2–8: ${r.ok.length + r.approx.length + r.mismatched.length} of ${r.tracks.length}` +
    ` (exact: ${r.ok.length}, by length: ${r.approx.length}, different: ${r.mismatched.length}), missing: ${r.missing.length}</p>` +
    `<table id="music-tracks"><tr><th>track</th><th>status</th><th>file</th></tr>${rows}</table>`;
}
