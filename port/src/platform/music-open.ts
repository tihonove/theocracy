// «Дай источник музыки по настройке» (этап 22) — как open.ts для файлов игры, тот же VITE_GAME_FILES:
//   server — музыка с сервера по манифесту (`/music/`); нет — пустой источник «музыки нет»;
//   user   — принесённая пользователем: из хранилища (IndexedDB); пусто — пустой источник + загрузчик (`user`).
// Музыка необязательна: openMusic не бросает из-за отсутствия музыки — только источник без дорожек и причина в origin.

import { MUSIC_MANIFEST_FILE, noMusic, parseMusicManifest, serverMusic, type MusicManifest, type MusicSource } from './music.ts';
import { importMusic, musicReport, storedMusic, withoutGameSounds, type MusicFile, type MusicImportProgress, type MusicImportReport,
  type MusicReport, type MusicStore } from './music-import.ts';
import type { LocalCopy } from './cache.ts';

export type MusicConfig =
  | { mode: 'server'; /** каталог музыки на сервере, `/music/` */ base: string; fetch?: typeof fetch; /** этап 56 */ cache?: LocalCopy }
  | { mode: 'user'; /** адрес манифеста музыки сборки (`<base>music-manifest.json`) */ manifestUrl: string; store: MusicStore; fetch?: typeof fetch };

/** Загрузчик принесённой музыки: отчёт, добавить файлы, текущий источник, забыть. */
export interface UserMusic {
  readonly manifest: MusicManifest;
  readonly store: MusicStore;
  report(): Promise<MusicReport>;
  add(files: readonly MusicFile[], onProgress?: (p: MusicImportProgress) => void): Promise<MusicImportReport>;
  /** Источник из хранилища (пусто — «музыки нет»). Звать заново после add/forget. */
  source(): Promise<MusicSource>;
  forget(): Promise<void>;
}

export function userMusic(manifest: MusicManifest, store: MusicStore): UserMusic {
  return {
    manifest, store,
    report: async () => musicReport(manifest, withoutGameSounds(await store.getMeta())),
    add: (files, onProgress) => importMusic(files, manifest, store, onProgress),
    async source() {
      const meta = withoutGameSounds(await store.getMeta());
      if (!meta || meta.manifestId !== manifest.id || !Object.keys(meta.tracks).length) return noMusic('музыки нет: дорожки не загружены');
      return storedMusic(store, meta);
    },
    forget: () => store.clear(),
  };
}

export interface OpenedMusic {
  source: MusicSource;
  manifest: MusicManifest | null;
  /** Режим user и манифест есть — загрузчик. */
  user?: UserMusic;
}

export async function openMusic(cfg: MusicConfig): Promise<OpenedMusic> {
  if (cfg.mode === 'server') return serverMusic({ base: cfg.base, fetch: cfg.fetch, cache: cfg.cache });
  const f = cfg.fetch ?? fetch;
  let manifest: MusicManifest;
  try {
    const res = await f(cfg.manifestUrl);
    if (!res.ok) return { source: noMusic(`музыки нет: ${cfg.manifestUrl} — HTTP ${res.status}`), manifest: null };
    manifest = await parseMusicManifest(await res.text());
  } catch (e) {
    return { source: noMusic(`музыки нет: ${e instanceof Error ? e.message : String(e)}`), manifest: null };
  }
  const user = userMusic(manifest, cfg.store);
  return { source: await user.source(), manifest, user };
}

export { MUSIC_MANIFEST_FILE };
