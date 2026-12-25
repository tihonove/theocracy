// Вид лаборатории `tutorial` (этап 97): экран выбора урока (FUN_08067640) и полоса субтитров урока тем же кодом, что страница игры
// (app/tutorial.ts, view/tutorial). Состояние партии не нужно: подходит любое. Тексты и картинки — из файлов игры, расшифровка —
// здесь же. Само видео в лаборатории не играет (кадр считается и в Node): на экране ролика — чёрное и субтитры.
//   lesson=N — выбранный урок 0…6; t=S — секунд с выбора урока (свиток описания); down=exit|start — нажатая кнопка;
//   missing=N — подпись «ролика урока N нет»; movie=N&t=S — экран ролика урока N на S-й секунде (субтитры);
//   fw=W — широкий кадр веб-режима (экран по центру, бока чёрные)
//   view=tutorial&state=init                    — экран выбора, урок 1 (✅ A01 эталона при t=2.51)
//   view=tutorial&state=init&lesson=2&t=2.08    — урок 3 (✅ A10)
//   view=tutorial&state=init&movie=0&t=8        — урок 1, 8-я секунда: две строки субтитров (✅ B1-080, полоса)
import { createFrame, LOCALE_SDB, paintRealmPointer, Resources, type FileSource, type Frame } from '../view/index.ts';
import { paintTutorialSelect, tutorialFiles, tutorialLayout, TUTORIAL_LESSONS, lessonId } from '../view/tutorial/select.ts';
import { MOVIE_H, MOVIE_W, parseSubtitles, SUBTITLE_FONT, subtitleFile, SubtitleStrip, SUBTITLE_RECT } from '../view/tutorial/subtitles.ts';
import { composeCenter } from '../view/realm/wide.ts';
import { SCREEN_H, SCREEN_W } from '../view/frame.ts';
import type { LabView } from '../lab/views.ts';
import { pointerFiles } from './panels/cursors.ts';
import { tutorialFrame, tutorialSelect, tutorialStart, tutorialView, type Tutorial } from './tutorial.ts';

export interface TutorialLabOpts { lesson?: number; t?: number; down?: 'exit' | 'start'; missing?: number; movie?: number; fw?: number }
export const TUTORIAL_PARK = { x: 790, y: 590 }; // число: курсор в углу, как на кадрах эталона (oracle97.py PARK)

export function tutorialLabOpts(q: URLSearchParams): TutorialLabOpts {
  const int = (k: string) => { const v = q.get(k); return v !== null && /^\d+$/.test(v) ? Number(v) : undefined; };
  const lessonOf = (k: string) => { const v = int(k); return v !== undefined && v < TUTORIAL_LESSONS ? v : undefined; };
  const t = Number(q.get('t')), d = q.get('down'), fw = int('fw');
  return { lesson: lessonOf('lesson'), ...(q.get('t') !== null && Number.isFinite(t) && t >= 0 ? { t } : {}), ...(d === 'exit' || d === 'start' ? { down: d } : {}),
    missing: lessonOf('missing'), movie: lessonOf('movie'), ...(fw !== undefined && fw >= SCREEN_W ? { fw } : {}) };
}

const cache = new WeakMap<FileSource, Resources>();
export async function tutorialLabFrame(files: FileSource, o: TutorialLabOpts = {}): Promise<{ f: Frame; status: string }> {
  let res = cache.get(files);
  if (!res) cache.set(files, res = new Resources(files));
  await res.load([LOCALE_SDB, ...pointerFiles()]);
  const missing: string[] = [];
  const need = async (fs: string[]) => { await Promise.all(fs.map(f => res!.load([f]).catch(() => { missing.push(f); }))); };
  let f = createFrame(), status: string;
  if (o.movie !== undefined) { // экран ролика 640×480 по центру кадра 800×600 (classicVideoRect), полоса субтитров — на нём
    const path = subtitleFile(k => res!.str(k), o.movie);
    await need([SUBTITLE_FONT, path]);
    const strip = new SubtitleStrip(res.font(SUBTITLE_FONT), res.has(path) ? parseSubtitles(res.text(path)) : [], createFrame);
    strip.at(o.t ?? 0);
    const dx = (SCREEN_W - MOVIE_W) / 2, dy = (SCREEN_H - MOVIE_H) / 2; // число: половина — по центру
    for (let y = 0; y < SUBTITLE_RECT.h; y++) f.px.set(strip.frame.px.subarray(y * SUBTITLE_RECT.w, (y + 1) * SUBTITLE_RECT.w), (dy + SUBTITLE_RECT.y + y) * SCREEN_W + dx + SUBTITLE_RECT.x);
    status = `экран: ролик урока ${o.movie + 1}; t ${o.t ?? 0} с; субтитры: ${strip.text === null ? 'нет' : `${strip.text.split('\n').length} стр.`}`;
  } else {
    await need(tutorialFiles(res));
    const lay = tutorialLayout(res), lesson = o.lesson ?? 0;
    let t: Tutorial = { ...tutorialSelect(tutorialStart(res), lesson, res), missing: o.missing ?? null };
    t = tutorialFrame(t, Math.round((o.t ?? 0) * 1e6), TUTORIAL_PARK.x, TUTORIAL_PARK.y, lay, res); // число: мкс в секунде
    const v = tutorialView(t);
    paintTutorialSelect(f, res, lay, { ...v, pressed: o.down ?? null });
    paintRealmPointer(f, res, TUTORIAL_PARK.x, TUTORIAL_PARK.y, 0);
    status = `экран: tutorial; урок ${lesson + 1} (${lessonId(lesson)}); свиток ${v.scroll.scroll}/${t.desc.scrollEnd}`;
  }
  if (missing.length) status += `; нет файлов: ${missing.join(', ')}`;
  if (!o.fw || o.fw === f.width) return { f, status };
  const w = createFrame(o.fw, f.height);
  composeCenter(w, f, null);
  f = w;
  return { f, status };
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
export function tutorialLabView(frameInto: FrameInto): LabView {
  return {
    id: 'tutorial',
    title: 'туториал: экран выбора урока и субтитры (lesson, t, down, missing, movie, fw) — этап 97',
    render(el, s) {
      const o = tutorialLabOpts(new URLSearchParams(globalThis.location?.search ?? ''));
      void frameInto(el, async () => ({ ...await tutorialLabFrame(s.files, o), screen: 'tutorial' }));
    },
  };
}
