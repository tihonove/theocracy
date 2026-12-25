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

/** Этап 97: ролики уроков туториала — movie/tutorial/tutorialN.mpg с CD2 (тот же необязательный набор «ролики»; в очереди
 *  перекодирования — после роликов Prophecy, урок, на который нажали Start, — следующим). Размеры и sha256 — sha256sum по
 *  raw/video/tutorial/, длительность — (кадров ffprobe + 2) / 24, как у роликов Prophecy (копия —
 *  stages/97-tutorial/out/video-tutorial-manifest.json, тест сверяет). */
export const TUTORIAL_CLIPS: readonly VideoClipSpec[] = [
  { name: 'tutorial1', size: 2676740, sha256: '1df920d10d4950d4687c1ecd2ad11958a43fecf9b215b914319734495150ed1e', seconds: 55.625 },
  { name: 'tutorial2', size: 17049604, sha256: '63820522b306110637e6826ac6c8f9618fc231b5e553b2e3fdaf47910fb9c8b3', seconds: 111.875 },
  { name: 'tutorial3', size: 14469124, sha256: '717d478c00b5eea57a1f5f451719840fc6de41c193d09cc17d2720b27aa18ef0', seconds: 301.292 },
  { name: 'tutorial4', size: 24483844, sha256: '0c5af30af52d6e7f260455b20e790fed1ecf44b59729b1c56077bac9613a8c5e', seconds: 160.542 },
  { name: 'tutorial5', size: 33298436, sha256: 'c8f0ea81ab8a798b46a724624f064951fe57b7ed6af9a1f632eb40b24312615e', seconds: 218.458 },
  { name: 'tutorial6', size: 8310788, sha256: 'f41a909e26f41184bd55412a2b1d188a4cebb861691ff7cc4cb5850d2b9bb9e6', seconds: 54.542 },
  { name: 'tutorial7', size: 29292548, sha256: 'd83bb1bcb077e52468a77834b4b0450fd660a5233c26164727371db5aef36cd4', seconds: 192 },
];

/** Все ролики набора: Prophecy, затем уроки. */
export const ALL_VIDEO_CLIPS: readonly VideoClipSpec[] = [...VIDEO_CLIPS, ...TUTORIAL_CLIPS];

/** Версия манифеста роликов (id набора в реестре). */
export const VIDEO_MANIFEST_ID = 'prophecy-movies-1';

export const VIDEO_ORDER: readonly string[] = ALL_VIDEO_CLIPS.map(c => c.name);

const BY_NAME = new Map(ALL_VIDEO_CLIPS.map(c => [c.name, c]));
const TUTORIAL = new Set(TUTORIAL_CLIPS.map(c => c.name));

/** Путь ролика на диске игры: `movie/<имя>.mpg`, уроки — `movie/tutorial/<имя>.mpg`. */
export const videoPathOf = (name: string): string => (TUTORIAL.has(name) ? `movie/tutorial/${name}.mpg` : `movie/${name}.mpg`);

export function clipSpec(name: string): VideoClipSpec | undefined {
  return BY_NAME.get(name.toLowerCase());
}

/**
 * Имя нужного ролика по пути файла: `…/movie/<имя>.mpg` (без учёта регистра; ролики Prophecy — только прямо в `movie/`, уроки
 * туториала — только в `movie/tutorial/`, этап 97), имя — из манифеста. Иначе undefined.
 */
export function videoNameOf(path: string): string | undefined {
  const m = /(?:^|\/)movie\/(tutorial\/)?([^/]+)\.mpg$/i.exec(path.replace(/\\/g, '/'));
  const name = m?.[2].toLowerCase();
  return name && BY_NAME.has(name) && TUTORIAL.has(name) === !!m?.[1] ? name : undefined;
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
