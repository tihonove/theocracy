// Этап 97: настоящие ролики уроков туториала в живом браузере (долго — имя *-perf: только playwright.t97p.config.ts, в общий
// e2e не входит). Дев-сервер раздаёт ролики из THEO_VIDEO_DIR (по умолчанию ~/workspace/theocracy/raw/video; уроки —
// tutorial/tutorial1…7.mpg, MPEG-1 352×240, 126 МБ), страница `/play.html?classic&videos` тянет их в библиотеку платформы
// (IndexedDB, постоянный профиль во временном каталоге) и перекодирует фоном: ролики Prophecy, потом уроки.
//   1. Урок 1 вне очереди: Tutorials → Start, пока он не готов, — экран выбора с подписью, урок просится следующим; время до
//      готовности (от Start и само перекодирование).
//   2. Start → <video> играет, currentTime растёт, субтитр на холсте #video-subtitles появляется в свой момент (записи файла
//      урока, 24 ед./с) → Escape → экран выбора.
//   3. Все 17 роликов перекодированы: время (всего и по роликам), пик памяти (куча JS, RSS рендерера и дерева браузера).
//   4. Каждый урок 1–7 от начала до конца (playbackRate = RATE: время ролика — то же, субтитры идут по currentTime): все
//      тексты файла урока по порядку, каждый — в свой момент; конец ролика — экран выбора.
// Итог — stdout и JSON в PERF_OUT (по умолчанию ~/workspace/theocracy/work/97-tutorial/perf-tutorial-video.json).
import { chromium, expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALL_VIDEO_CLIPS, TUTORIAL_CLIPS } from '../../src/platform/video/manifest.ts';
import { subtitleAt, subtitleReader } from '../../src/view/tutorial/subtitles.ts';
import { fmtMB, sampler } from '../lib/browser-mem.ts';

const DIR = process.env.THEO_VIDEO_DIR ?? join(homedir(), 'workspace/theocracy/raw/video');
const OUT = process.env.PERF_OUT ?? join(homedir(), 'workspace/theocracy/work/97-tutorial');
const RATE = Number(process.env.T97_RATE ?? 4); // число: скорость показа уроков в п. 4 (1 — как у игрока, ≈ 18 мин)
const START = { x: 587, y: 564 }; // число: oracle97.py — Start
const lessonAt = (i: number) => ({ x: 169, y: 133 + 47 * i }); // число: oracle97.py — кнопка урока i
const UNITS = 24; // число: ед. субтитров в секунду (cAnimTextReader, research.md)

type Rect = { x: number; y: number; w: number; h: number };
type V = { now: string | null; t: number; known: string[]; phase: string; name: string | null; size: { w: number; h: number } | null;
  outcomes: { name: string; outcome: string; why?: string }[]; subtitle?: string | null } | null;
type Cue = { start: number; end: number; text: string | null };
/** Смена текста: `t` — время ролика в кадре, где её увидели; `prev` — в предыдущем опрошенном кадре (кадр страницы мог
 *  задержаться: при ×RATE время ролика между кадрами — десятые доли секунды). */
type Seen = { name: string; t: number; prev: number; text: string | null; lit: number | null };
type Rec = { name: string; state: string; transcodeMs?: number; durationMs?: number; width?: number; height?: number; sourceBytes: number; webmBytes?: number };

const vinfo = (page: Page): Promise<V> => page.evaluate(() => (window as never as { __theo?: { video(): V } }).__theo?.video() ?? null);
const tut = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { tutorial: { lesson: number; missing: number | null } | null } }).theo.tutorial;
  return t && { lesson: t.lesson, missing: t.missing };
});
const records = (page: Page): Promise<Rec[]> => page.evaluate(async () => {
  const lib = (window as unknown as { __theoVideos?: { store: { list(): Promise<Rec[]> } } | null }).__theoVideos;
  return lib ? lib.store.list() : [];
});
const progress = (page: Page) => page.evaluate(() =>
  (window as unknown as { __theoVideos?: { progress(): { total: number; ready: number; errors: number; pending: number; current?: { name: string } } } | null }).__theoVideos?.progress() ?? null);
/** Записи субтитров урока — как их читает страница (SubtitleStrip из файлов игры). */
const cuesOf = (page: Page, name: string): Promise<Cue[]> => page.evaluate(n => {
  const s = (window as never as { theo: { videoSubtitles(n: string): { r: { items: Cue[] } } | null } }).theo.videoSubtitles(n);
  return s ? s.r.items.map(c => ({ ...c })) : [];
}, name);
/** Записи журнала страницы о ролике `name`, начиная с номера `from` (журнал — с открытия страницы, для всех показов). */
const seen = (page: Page, name: string, from = 0): Promise<Seen[]> => page.evaluate(([n, f]) => (window as never as { __t97: Seen[] }).__t97.slice(f as number).filter(s => s.name === n), [name, from] as const);
const logLength = (page: Page): Promise<number> => page.evaluate(() => (window as never as { __t97: Seen[] }).__t97.length);

async function clickPic(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

/** Ожидаемая смена текстов — тем же чтением записей, что у оригинала (subtitleAt: GetText cAnimTextReader, указатель только
 *  растёт; записи внахлёст — следующая ждёт конца прошлой), по всем моментам 1/24 с: момент появления каждого текста. */
function changes(cues: Cue[]): { text: string; at: number }[] {
  const r = subtitleReader(cues), out: { text: string; at: number }[] = [];
  const last = Math.max(0, ...cues.map(c => c.end)) + 1;
  let shown: string | null = null;
  for (let u = 0; u <= last; u++) {
    const t = subtitleAt(r, u);
    if (t !== shown && t !== null) out.push({ text: t, at: u / UNITS });
    shown = t;
  }
  return out;
}

/** Сверка увиденного с файлом урока: те же тексты по порядку, каждый — не раньше своего начала и не позже tol. */
function compare(name: string, cues: Cue[], log: Seen[], tol: number) {
  const want = changes(cues);
  const got = log.filter(s => s.text !== null); // журнал — только смены текста: подряд одинаковых нет
  expect(got.map(s => s.text), `${name}: тексты субтитров по порядку`).toEqual(want.map(w => w.text));
  // запаздывание — по предыдущему опрошенному кадру: текст должен быть уже в первом кадре после своего момента (плюс кадр
  // отрисовки: опрос мог идти до кадра проигрывателя)
  const lag = got.map((s, i) => +(s.prev - want[i]!.at).toFixed(3));
  const late = got.map((s, i) => +(s.t - want[i]!.at).toFixed(3));
  for (let i = 0; i < lag.length; i++) {
    expect(late[i]!, `${name}: «${want[i]!.text.slice(0, 30)}» — момент ${want[i]!.at.toFixed(2)} с, показан на ${got[i]!.t.toFixed(2)} с`).toBeGreaterThanOrEqual(-1 / UNITS - 0.02);
    expect(lag[i]!, `${name}: «${want[i]!.text.slice(0, 30)}» — момент ${want[i]!.at.toFixed(2)} с, кадры ${got[i]!.prev.toFixed(2)} → ${got[i]!.t.toFixed(2)} с`).toBeLessThanOrEqual(tol);
    expect(got[i]!.lit ?? 0, `${name}: «${want[i]!.text.slice(0, 30)}» — на холсте субтитров есть текст`).toBeGreaterThan(0);
  }
  return { texts: want.length, maxLag: lag.length ? Math.max(...lag) : 0, maxSeenLate: late.length ? Math.max(...late) : 0 };
}

test.skip(!TUTORIAL_CLIPS.every(c => existsSync(join(DIR, 'tutorial', `${c.name}.mpg`))), `нет роликов уроков в ${join(DIR, 'tutorial')}`);

test('настоящие ролики уроков: урок 1 вне очереди → Start → <video> с субтитрами → Escape; все 17 перекодированы; уроки 1–7 до конца', async ({ baseURL }) => {
  test.setTimeout(2_400_000);
  const profile = mkdtempSync(join(tmpdir(), 'theo97-profile-'));
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1000, height: 800 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = ctx.pages()[0] ?? await ctx.newPage();
    const errors: string[] = [];
    let crashed = false;
    page.on('crash', () => { crashed = true; });
    page.on('pageerror', e => errors.push(String(e)));
    // запись того, что видно: каждый кадр (rAF) — смена ролика или текста субтитров, с временем ролика и числом светлых точек
    // холста субтитров (текст нарисован)
    await page.addInitScript(() => {
      const log: { name: string; t: number; prev: number; text: string | null; lit: number | null }[] = [];
      (window as never as { __t97: typeof log }).__t97 = log;
      let last = '', prev = 0;
      const tick = () => {
        const v = (window as never as { __theo?: { video(): { name: string | null; t: number; subtitle?: string | null } | null } }).__theo?.video();
        if (v?.name) {
          const key = `${v.name}|${v.subtitle ?? ''}`;
          if (key !== last) { last = key; log.push({ name: v.name, t: v.t, prev, text: v.subtitle ?? null, lit: null }); }
          prev = v.t;
          const e = log[log.length - 1];
          const c = document.getElementById('video-subtitles') as HTMLCanvasElement | null;
          if (e && e.text && e.lit === null && c) {
            const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
            let n = 0;
            for (let i = 0; i < px.length; i += 4) if (px[i]! + px[i + 1]! + px[i + 2]! > 96) n++; // число: порог «светлая точка»
            if (n) e.lit = n;
          }
        } else { last = ''; prev = 0; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const t0 = Date.now();
    await page.goto(new URL('play.html?classic&videos', baseURL).href);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 120_000 });
    const mem = sampler(ctx, page, profile);
    const at = (t = Date.now()) => +((t - t0) / 1000).toFixed(1);
    // исходник урока 1 в хранилище (страница тянет все 17 с дев-сервера по порядку)
    await expect.poll(async () => (await records(page)).some(r => r.name === 'tutorial1'), { timeout: 300_000, intervals: [500] }).toBe(true);
    const pulled = at();

    // 1. Tutorials → Start, урок не готов — подпись, просится следующим
    const m = await page.evaluate(() => {
      const r = (window as never as { theo: { lay: { menu: { buttons: { id: string; rect: Rect }[] } } } }).theo.lay.menu.buttons.find(b => b.id === 'tutorial')!.rect;
      return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
    });
    await clickPic(page, m.x, m.y);
    await expect.poll(() => tut(page)).toEqual({ lesson: 0, missing: null });
    const asked = Date.now();
    await clickPic(page, START.x, START.y);
    const missing = await tut(page);
    let begun = 0;
    await expect.poll(async () => {
      const p = await progress(page);
      if (!begun && p?.current?.name === 'tutorial1') begun = Date.now();
      return (await records(page)).find(r => r.name === 'tutorial1')?.state;
    }, { timeout: 600_000, intervals: [250] }).toBe('ready');
    const ready1 = Date.now();
    const rec1 = (await records(page)).find(r => r.name === 'tutorial1')!;
    const lesson1 = { missing, askedAt: at(asked), begunAt: begun ? at(begun) : null, readyAt: at(ready1), fromStartMs: ready1 - asked, transcodeMs: rec1.transcodeMs,
      before: (await records(page)).filter(r => r.state === 'ready' && r.name !== 'tutorial1').map(r => r.name) };
    console.log(`[t97] урок 1: исходник в хранилище на ${pulled} с; Start на ${lesson1.askedAt} с (подпись: ${JSON.stringify(missing)}); ` +
      `перекодирование началось на ${lesson1.begunAt} с, готов на ${lesson1.readyAt} с (от Start ${(lesson1.fromStartMs / 1000).toFixed(1)} с, ` +
      `само ${((rec1.transcodeMs ?? 0) / 1000).toFixed(1)} с); готовы до него: ${lesson1.before.join(', ') || '—'}`);
    expect(missing).toEqual({ lesson: 0, missing: 0 });

    // 2. Start → ролик с субтитрами → Escape → экран выбора
    await expect.poll(async () => (await vinfo(page))?.known.includes('tutorial1'), { timeout: 30_000 }).toBe(true);
    await clickPic(page, START.x, START.y);
    await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === 'tutorial1' && v.t > 0.2 ? v.size : null; }, { timeout: 60_000 }).toEqual({ w: 352, h: 240 });
    const cues1 = await cuesOf(page, 'tutorial1');
    expect(cues1.length).toBeGreaterThan(0);
    const first = changes(cues1)[0]!;
    const ta = (await vinfo(page))!.t;
    await page.waitForTimeout(1000); // число: мс
    const tb = (await vinfo(page))!.t;
    expect(tb - ta, 'currentTime растёт').toBeGreaterThan(0.6);
    await expect.poll(async () => (await seen(page, 'tutorial1')).some(s => s.text !== null && s.lit), { timeout: (first.at + 10) * 1000 }).toBe(true);
    const shown = (await seen(page, 'tutorial1')).find(s => s.text !== null)!;
    console.log(`[t97] урок 1: первый субтитр «${first.text.replace(/\n/g, ' / ')}» — по файлу ${first.at.toFixed(2)} с, на экране с ${shown.t.toFixed(2)} с (${shown.lit} светлых точек)`);
    expect(shown.text).toBe(first.text);
    expect(shown.t).toBeGreaterThanOrEqual(first.at - 1 / UNITS - 0.02);
    expect(shown.t).toBeLessThanOrEqual(first.at + 0.25); // число: с — кадр rAF и опрос
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))?.now ?? null).toBeNull();
    await expect.poll(() => tut(page)).toEqual({ lesson: 0, missing: null });
    expect((await vinfo(page))!.outcomes.at(-1)).toMatchObject({ name: 'tutorial1', outcome: 'skipped' });

    // 3. все ролики дев-сервера (17: 10 Prophecy + 7 уроков; THEO_VIDEO_DIR с частью роликов — сколько есть) перекодированы
    const served = (await (await page.request.get(new URL('video/manifest.json', baseURL).href)).json() as { clips: unknown[] }).clips.length;
    if (!process.env.THEO_VIDEO_DIR) expect(served).toBe(ALL_VIDEO_CLIPS.length);
    await expect.poll(async () => { const p = await progress(page); return p && `${p.ready}/${p.total}/${p.errors}/${p.pending}`; }, { timeout: 1_200_000, intervals: [1000] })
      .toBe(`${served}/${served}/0/0`);
    const allMs = Date.now() - t0;
    const recs = await records(page);
    const peakTranscode = mem.now();
    const clips = recs.map(r => ({ name: r.name, transcodeMs: r.transcodeMs, durationMs: r.durationMs, size: r.width ? `${r.width}×${r.height}` : undefined, sourceMB: +(r.sourceBytes / 2 ** 20).toFixed(1), webmMB: r.webmBytes ? +(r.webmBytes / 2 ** 20).toFixed(1) : undefined }));
    const sum = (f: (n: string) => boolean) => recs.filter(r => f(r.name)).reduce((a, r) => a + (r.transcodeMs ?? 0), 0);
    const isLesson = (n: string) => TUTORIAL_CLIPS.some(c => c.name === n);
    console.log(`[t97] все ${recs.length} готовы на ${(allMs / 1000).toFixed(1)} с от открытия; перекодирование: Prophecy ${(sum(n => !isLesson(n)) / 1000).toFixed(1)} с, ` +
      `уроки ${(sum(isLesson) / 1000).toFixed(1)} с; пик: куча ${fmtMB(peakTranscode.heapUsed)}, рендерер ${fmtMB(peakTranscode.renderer)}, браузер ${fmtMB(peakTranscode.tree)}`);
    for (const c of clips) console.log(`[t97]   ${c.name}: ${((c.transcodeMs ?? 0) / 1000).toFixed(1)} с, ролик ${((c.durationMs ?? 0) / 1000).toFixed(1)} с ${c.size}, ${c.sourceMB} → ${c.webmMB} МБ`);
    for (const c of TUTORIAL_CLIPS) {
      const r = recs.find(x => x.name === c.name)!;
      expect([r.state, r.width, r.height], c.name).toEqual(['ready', 352, 240]);
      expect(Math.abs((r.durationMs ?? 0) / 1000 - c.seconds), `${c.name}: длительность`).toBeLessThan(0.5); // число: с
    }

    // 4. уроки 1–7 до конца: тексты и моменты субтитров, конец — экран выбора
    const lessons: unknown[] = [];
    for (let i = 0; i < TUTORIAL_CLIPS.length; i++) {
      const c = TUTORIAL_CLIPS[i]!, ended = (await vinfo(page))!.outcomes.length;
      if (i) { await clickPic(page, lessonAt(i).x, lessonAt(i).y); await expect.poll(async () => (await tut(page))?.lesson).toBe(i); }
      const from = await logLength(page);
      await clickPic(page, START.x, START.y);
      await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === c.name; }, { timeout: 60_000 }).toBe(true);
      await page.evaluate(r => { for (const v of document.querySelectorAll('video')) v.playbackRate = r; }, RATE);
      const t1 = Date.now();
      await expect.poll(async () => (await vinfo(page))!.outcomes.length, { timeout: (c.seconds / RATE + 120) * 1000, intervals: [500] }).toBe(ended + 1);
      const wall = Date.now() - t1;
      const out = (await vinfo(page))!.outcomes.at(-1)!;
      expect(out, c.name).toMatchObject({ name: c.name, outcome: 'ended' });
      await expect.poll(() => tut(page)).toEqual({ lesson: 0, missing: null }); // конец ролика — экран выбора (урок 1, как у оригинала)
      const cmp = compare(c.name, await cuesOf(page, c.name), await seen(page, c.name, from), 0.15 + RATE * 0.05); // число: с — кадр rAF при RATE
      lessons.push({ name: c.name, seconds: c.seconds, wallMs: wall, ...cmp });
      console.log(`[t97] ${c.name}: до конца за ${(wall / 1000).toFixed(1)} с (×${RATE}), текстов ${cmp.texts}, запаздывание: по кадру ролика до ${cmp.maxLag.toFixed(3)} с, по опросу до ${cmp.maxSeenLate.toFixed(3)} с`);
    }
    const peak = await mem.done();
    expect(crashed).toBe(false);
    expect(errors).toEqual([]);
    const res = { rate: RATE, pulledAt: pulled, lesson1, allReadyMs: allMs, transcodeProphecyMs: sum(n => !isLesson(n)), transcodeLessonsMs: sum(isLesson),
      peakTranscode, peak, clips, lessons, date: new Date().toISOString() };
    console.log(`[t97] пик за весь прогон: куча ${fmtMB(peak.heapUsed)}, рендерер ${fmtMB(peak.renderer)}, браузер ${fmtMB(peak.tree)} (${peak.samples} замеров)`);
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, 'perf-tutorial-video.json'), JSON.stringify(res, null, 2) + '\n');
  } finally {
    await ctx.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
