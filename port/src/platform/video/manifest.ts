// Этап 61: манифест роликов Prophecy — какие 10 файлов `movie/*.mpg` с CD2 нужны режиму, в порядке показа (он же порядок
// фоновой очереди перекодирования), их размеры и sha256 (мягкая сверка: совпал / другая версия / нет) и длительность
// видео (для процента хода). Числа сняты скриптом stages/61-video/src/gen-video-manifest.ts с raw/video/ (сами ролики —
// не в git и не в сборке); копия — stages/61-video/out/video-manifest.json, тест сверяет одно с другим.
// Чистый код: имя ролика — имя файла без расширения в нижнем регистре.

export interface VideoClipSpec {
  readonly name: string;
  readonly size: number;
  readonly sha256: string;
  /** Длительность видео, с (research.md §3.1). */
  readonly seconds: number;
}

/** Порядок показа в Prophecy: заставки при старте, вступление, ролики миссий, конец (research.md §2). */
export const VIDEO_CLIPS: readonly VideoClipSpec[] = [
  { name: 'ubi_logo', size: 1824772, sha256: 'b7c7264847253b59e24c71f03271ef2796525d8c2e94cbb10c5269caa18bc96b', seconds: 10.458 },
  { name: 'logo', size: 4155396, sha256: 'd2b6840d1ac0517395d8544931c8abddedf04a76c8e68b7e1c385132a479723a', seconds: 20.083 },
  { name: 'intro', size: 13674500, sha256: 'bd0b8bd3200c0a11a564111834d8d1068a4c73bf15e0b0ebb3765bf1b3417081', seconds: 49.75 },
  { name: 'josda', size: 11212804, sha256: '68958460f3bfc0a7ab7442db71eb0d06fcdf058d567475565d82d60600962df6', seconds: 40.833 },
  { name: 'scroll', size: 8095748, sha256: 'a1bb635f6af1b07358a234c3366f4aaa52c3498c1f8b342138c20f808dcedcb2', seconds: 29.5 },
  { name: 'dragon', size: 12128260, sha256: '72aac1f57cd6b986a38050389b93378d9c62b29a80b8b83009f3ee88d9b1f6ef', seconds: 44.167 },
  { name: 'armory', size: 10719236, sha256: '1cf418bada2ed7c3d02f64ee9ea348b0af002ffe7c03b6fb5ca5daea02307309', seconds: 39.042 },
  { name: 'tworings', size: 8357892, sha256: '0a7c9d8e58a418516746df34090d9b5a996e69c3051530cc0c316be166eb1dc2', seconds: 30.375 },
  { name: 'spain', size: 11143172, sha256: '19f8084255d96e8b1082c75b7a232d28a5adfb4d01ce164f297dd6af7fb913b2', seconds: 40.583 },
  { name: 'end', size: 23105540, sha256: '1ea4029323cdbbb840c0ec4795281cc1763ba717275d4288d34f0457463b663b', seconds: 84 },
];

/** Версия манифеста роликов (id набора в реестре). */
export const VIDEO_MANIFEST_ID = 'prophecy-movies-1';

export const VIDEO_ORDER: readonly string[] = VIDEO_CLIPS.map(c => c.name);

const BY_NAME = new Map(VIDEO_CLIPS.map(c => [c.name, c]));

export function clipSpec(name: string): VideoClipSpec | undefined {
  return BY_NAME.get(name.toLowerCase());
}

/**
 * Имя нужного ролика по пути файла: `…/movie/<имя>.mpg` (без учёта регистра; только прямо в `movie/`, не `movie/tutorial/`),
 * имя — из манифеста. Иначе undefined.
 */
export function videoNameOf(path: string): string | undefined {
  const m = /(?:^|\/)movie\/([^/]+)\.mpg$/i.exec(path.replace(/\\/g, '/'));
  const name = m?.[1].toLowerCase();
  return name && BY_NAME.has(name) ? name : undefined;
}

/** Мягкая сверка: совпал с эталоном или другая версия (файл принимается в любом случае). */
export function videoMatch(name: string, size: number, sha256: string): 'same' | 'other' {
  const s = clipSpec(name);
  return s && s.size === size && s.sha256 === sha256 ? 'same' : 'other';
}

/** Индекс в порядке показа (неизвестные — в конец). */
export function orderOf(name: string): number {
  const i = VIDEO_ORDER.indexOf(name);
  return i < 0 ? VIDEO_ORDER.length : i;
}
