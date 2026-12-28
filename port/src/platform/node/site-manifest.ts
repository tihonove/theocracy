// Только node (плагины Vite): манифест (файлов игры, музыки) в том виде, в каком он уходит на сайт (этап 106, сайт только на
// английском): без `source` — это пометка для разработчика по-русски, зато с `id` — sha256 исходного текста. id — версия хранилища
// игрока: считай его клиент по изменившемуся тексту, всё принесённое раньше перестало бы подходить и пропало бы.
import { createHash } from 'node:crypto';

export function siteManifest(text: string): string {
  const { source: _source, ...rest } = JSON.parse(text) as { source?: string };
  return JSON.stringify({ id: createHash('sha256').update(text).digest('hex'), ...rest });
}
