// Библиотека готовых роликов (этап 61) — шов между платформой (импорт, перекодирование, хранение) и оболочкой
// (проигрыватель). Имя — имя файла ролика без расширения, в нижнем регистре: 'intro', 'josda', 'spain'…
// Ролика нет, он ещё не перекодирован или браузер не умеет кодировать — undefined: ролик пропускается, игра идёт.

export interface VideoLibrary {
  /** Готовый ролик (WebM для `<video>`) или undefined. Не бросает. */
  get(name: string): Promise<Blob | undefined>;
  /** Готов ли ролик — без побочных действий (get у библиотеки платформы ещё и просит неготовый ролик следующим в очередь;
   *  опрос «что готово» при открытии страницы не должен переставлять очередь). Нет метода — страница спрашивает get. */
  ready?(name: string): Promise<boolean>;
}

/** Заглушка шва: роликов нет. */
export const noVideos: VideoLibrary = { get: async () => undefined };

/** Библиотека в памяти — для тестов и лаборатории. */
export function memoryVideoLibrary(clips: Record<string, Blob>): VideoLibrary {
  return { get: async name => clips[name] };
}
