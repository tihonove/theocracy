// Ресурсы игры для вида: картинки, спрайты, шрифты, строки .sdb, тексты — через шов файлов игры и загрузчики этапа 2.
// Вид не знает, откуда файлы: только `read(path)` (структурно совпадает с GameFiles платформы).
// Загрузка асинхронная (`load(paths)`), отрисовка — синхронная из кэша (`image/sprite/font/...` бросают, если не загружено).

import { parseMhwanh, type Mhwanh } from '@loaders/formats/mhwanh.ts';
import { parseMft } from '@loaders/formats/mft.ts';
import { parseSdb, type Sdb } from '@loaders/formats/sdb.ts';
import { parseSprite, type Sprite } from '@loaders/formats/sprite.ts';
import { gameLines, parseTextFile } from '@loaders/formats/rsa4096.ts';
import { parseMap, type GameMap } from '@loaders/formats/map.ts';
import { parseIdx, type Idx } from '@loaders/formats/idx.ts';
import { parseMapAnim, type MapAnim } from '@loaders/formats/mapanim.ts';
import { palette565 } from './frame.ts';
import type { Font } from './text.ts';

export interface FileSource { read(path: string): Promise<Uint8Array> }

export interface Image { img: Mhwanh; width: number; height: number; pixels: Uint8Array; pal: Uint16Array }
export interface SpriteRes { sprite: Sprite; pal: Uint16Array[] }

/** Язык строк: data/locale/<язык>.sdb (theocracy.real, FUN_08144be0: «english» по умолчанию 📖). */
export const LOCALE_SDB = 'data/locale/english.sdb';

type Kind = 'image' | 'sprite' | 'font' | 'sdb' | 'text' | 'map' | 'idx' | 'mapanim';
const kindOf = (p: string): Kind => {
  if (p.endsWith('.sdb')) return 'sdb';
  if (p.endsWith('.mft')) return 'font';
  if (p.endsWith('.map')) return 'map';
  if (p.endsWith('.idx')) return 'idx';
  if (p.endsWith('.anim')) return 'mapanim';
  if (p.endsWith('.raw') || p.endsWith('.pic') || p.endsWith('.pal')) return 'image';
  if (/\.(spn|sp0|sp1)$/.test(p)) return 'sprite';
  return 'text';
};

export class Resources {
  private readonly cache = new Map<string, unknown>();
  readonly files: FileSource;
  constructor(files: FileSource) { this.files = files; }

  has(path: string): boolean { return this.cache.has(path); }

  /** Загрузить (один раз) все пути; разбор — по расширению. Файл .anim необязателен (у большинства карт его нет —
   *  оригинал пишет «Couldn't open map-anim file», 0x814e3d0): нет файла — запоминается null. */
  async load(paths: readonly string[]): Promise<void> {
    await Promise.all(paths.filter(p => !this.cache.has(p)).map(p => {
      // этап 54 (кр. 7): загрузка в полёте одна на путь — повторный load ждёт её, а не идёт в источник заново (иначе
      // каждый кадр вида запрашивает недогруженное снова: шторм запросов). После конца (и после ошибки) запись снимается:
      // неудача не залипает, следующий load пробует снова.
      let run = this.inflight.get(p);
      if (!run) {
        run = this.fetch(p).finally(() => this.inflight.delete(p));
        this.inflight.set(p, run);
      }
      return run;
    }));
  }

  private readonly inflight = new Map<string, Promise<void>>();

  private async fetch(p: string): Promise<void> {
    const kind = kindOf(p);
    let b: Uint8Array;
    try { b = await this.files.read(p); } catch (e) { if (kind === 'mapanim') { this.cache.set(p, null); return; } throw e; }
    this.cache.set(p, decode(kind, b));
  }

  private get<T>(path: string, kind: Kind): T {
    if (!this.cache.has(path)) throw new Error(`resource not loaded: ${path}`);
    if (kindOf(path) !== kind) throw new Error(`${path}: not a ${kind}`);
    return this.cache.get(path) as T;
  }

  image(path: string): Image { return this.get(path, 'image'); }
  sprite(path: string): SpriteRes { return this.get(path, 'sprite'); }
  font(path: string): Font { return this.get(path, 'font'); }
  sdb(path = LOCALE_SDB): Sdb { return this.get(path, 'sdb'); }
  /** Карта провинции .map (MP4). */
  map(path: string): GameMap { return this.get(path, 'map'); }
  /** Анимации карты провинции .anim (cMapAnim, загрузчик 0x814e3d0). */
  mapAnim(path: string): MapAnim | null { return this.get(path, 'mapanim'); }
  /** Кадры анимации человечка .idx. */
  idx(path: string): Idx { return this.get(path, 'idx'); }
  /** Открытое содержимое текстового файла (RSA4096 расшифрован). */
  text(path: string): Uint8Array { return this.get(path, 'text'); }

  /** Строка .sdb, как cLocaleEntry::GetText (хвостовые пробелы/табы срезаны, этап 2); нет — ошибка. */
  str(key: string): string {
    const e = this.sdb().entries.find(x => x.key === key);
    if (!e) throw new Error(`no string “${key}” in ${LOCALE_SDB}`);
    return e.text.replace(/[ \t]+$/, '');
  }
  /** Строки текстового файла, как их читает игра «CountLines + ReadLine» (этап 2, gameLines). */
  lines(path: string): string[] { return gameLines(this.text(path)); }
}

function decode(kind: Kind, b: Uint8Array): unknown {
  switch (kind) {
    case 'image': {
      const img = parseMhwanh(b);
      return { img, width: img.width, height: img.height, pixels: img.pixels, pal: palette565(img.palette) } satisfies Image;
    }
    case 'sprite': {
      const sprite = parseSprite(b);
      return { sprite, pal: sprite.palettes.map(palette565) } satisfies SpriteRes;
    }
    case 'font': {
      const mft = parseMft(b);
      return { mft, pal: mft.palettes.map(palette565) } satisfies Font;
    }
    case 'sdb': return parseSdb(b);
    case 'text': return parseTextFile(b).data;
    case 'map': return parseMap(b);
    case 'idx': return parseIdx(b);
    case 'mapanim': return parseMapAnim(b);
  }
}
