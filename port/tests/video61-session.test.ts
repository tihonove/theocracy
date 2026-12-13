// Этап 61: ролики в AppSession (страница /play.html без браузера): очередь роликов оболочки и окон миссий, партия стоит,
// ввод теряется, музыка CD — стоп при найденном ролике и следующий экран берёт свою дорожку; выключено — всё как до этапа;
// тот же ввод команд — то же состояние с роликами и без (симуляция роликов не знает). Источник — stages/61-video/out/research.md.
// Проигрыватель здесь — «тест»: ролик сразу кончился (videoDone), без DOM.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { START_VIDEOS } from '../src/app/video-cues.ts';
import { loadGame, saveGame, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { MISSION_STATES } from '../states/built/missions.ts';
import { gameFile } from './lib/data.ts';
import { click, newGame } from './lib/port-saves.ts';

const files = diskFiles();
const FRAME_US = 83333; // число: кадр провинции, мкс
const RETURN = 0x48; // число: eKeyCode Return
const STOP = 4, MENU = 0, BRIEFING = 2; // число: режимы cCDPlayer (sound/music.ts)
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const built = (id: string): GameState => MISSION_STATES.find(x => x.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')));

async function realmOf(id: string, videos: boolean): Promise<AppSession> {
  const app = await AppSession.open(files, 'missions=original', REGISTRY);
  if (videos) app.enableVideos();
  app.startGame(saveGame(built(id)));
  await app.settled();
  app.shell = { ...app.shell, screen: 'realm' };
  app.game!.runner.send({ type: 'resume' });
  return app;
}

/** Ход партии с «проигрывателем, который сразу доигрывает»: ролики и окна по порядку (окно — Return); до `until` или n шагов. */
async function drive(app: AppSession, until: (seen: string[]) => boolean, n = 400, maxTicks = Infinity): Promise<{ seen: string[]; ticks: number }> { // число: предел шагов
  const seen: string[] = [];
  let ticks = 0;
  for (let i = 0; i < n && ticks < maxTicks && !until(seen); i++) {
    const v = app.videoNow();
    if (v !== null) { seen.push(`video:${v}`); app.videoDone(); continue; }
    const w = app.missionWins.info;
    if (w) { seen.push(`window:${w.text}`); app.input({ kind: 'key', code: RETURN, qualifier: 0 }); await app.settled(); continue; }
    if (app.gameOver) { seen.push('gameover'); break; }
    app.tick(FRAME_US); ticks++;
    await app.settled();
  }
  return { seen, ticks };
}

describe('выключено (страница без роликов, тесты, лаборатория) — как до этапа', () => {
  it('новая партия: роликов нет, очередь пуста, заставка сразу', { timeout: 60_000 }, async () => {
    const app = await AppSession.open(files);
    app.videos.cue(...START_VIDEOS);
    expect(app.videoNow()).toBeNull();
    await newGame(app);
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
    expect(app.videoNow()).toBeNull();
  });
});

describe('ролики оболочки: старт, josda', () => {
  it('стартовые ролики по очереди до меню: экран стоит, ввод теряется, музыка — стоп, после — дорожка меню', { timeout: 60_000 }, async () => {
    const app = await AppSession.open(files);
    app.enableVideos();
    app.videos.cue(...START_VIDEOS);
    expect(app.videoNow()).toBe('ubi_logo');
    const single = center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect);
    click(app, single); // щелчок по Prophecy во время ролика — теряется
    expect(app.shell.screen).toBe('menu');
    const before = JSON.stringify(app.shell);
    app.tick(FRAME_US); app.tick(FRAME_US);
    expect(JSON.stringify(app.shell)).toBe(before); // экран стоит
    expect(app.music.state.mode).toBe(STOP); // конструктор cCDPlayer — стоп; FUN_081a3a70 во время ролика не зовётся
    const order: string[] = [];
    for (let v = app.videoNow(); v !== null; v = app.videoNow()) { order.push(v); app.videoStarted(); app.videoDone(); }
    expect(order).toEqual(['ubi_logo', 'logo', 'intro']);
    app.tick(0);
    expect(app.music.state.mode).toBe(MENU); // меню берёт свою дорожку ✅ CD play 3 после меню
  });

  it('Prophecy: josda между щелчком и заставкой; ролик найден — CD стоп; после — заставка и режим брифинга ✅', { timeout: 60_000 }, async () => {
    const app = await AppSession.open(files);
    app.enableVideos();
    app.tick(0);
    expect(app.music.state.mode).toBe(MENU);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    expect(app.shell.screen).toBe('intro');
    expect(app.videoNow()).toBe('josda');
    await app.settled();
    const scroll = JSON.stringify(app.shell.scroll);
    app.tick(FRAME_US); app.tick(FRAME_US);
    expect(JSON.stringify(app.shell.scroll)).toBe(scroll); // заставка стоит под роликом
    expect(app.music.state.mode).toBe(MENU); // ролик ещё ищется — музыку не трогают (файла нет — не трогают вовсе 📖)
    app.videoStarted();
    expect(app.music.state.mode).toBe(STOP);
    app.videoDone();
    app.tick(FRAME_US);
    expect(app.music.state.mode).toBe(BRIEFING); // ✅ CD play 7 — окно MissionInfo_Show
    app.input({ kind: 'key', code: RETURN, qualifier: 0 }); app.tick(0);
    await app.settled();
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
  });

  it('josda «не найден» (videoDone без videoStarted) — музыка меню не тронута', { timeout: 60_000 }, async () => {
    const app = await AppSession.open(files);
    app.enableVideos();
    app.tick(0);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    const log = app.music.log.length;
    app.videoDone();
    expect(app.music.log.slice(log).some(l => l.ev === 'stop')).toBe(false);
  });
});

describe('ролики миссий — порядок с окнами как у оригинала (research.md §1.2)', () => {
  it('М3 по сроку: scroll ДО окна брифинга; партия во время ролика стоит ✅ s12-m3', { timeout: 120_000 }, async () => {
    const app = await realmOf('m3-eve', true);
    for (let i = 0; i < 40 && app.videoNow() === null && !app.missionWins.info; i++) { app.tick(FRAME_US); await app.settled(); } // число: предел тактов
    expect(app.videoNow()).toBe('scroll');
    expect(app.missionWins.info).toBeNull();
    const tick = app.game!.state.tick;
    for (let i = 0; i < 20; i++) app.tick(FRAME_US); // число: 20 кадров
    await app.settled();
    expect(app.game!.state.tick).toBe(tick);
    expect(app.missionWins.info).toBeNull(); // окно ждёт ролика
    const { seen } = await drive(app, s => s.some(x => x.startsWith('window:')));
    expect(seen).toEqual(['video:scroll', 'window:mission03_text_s0']);
  });

  it('первая высадка испанцев: окно, затем spain ✅ a3-a1-spain', { timeout: 120_000 }, async () => {
    const app = await realmOf('spain-first-eve', true);
    const { seen } = await drive(app, s => s.includes('video:spain'));
    expect(seen.slice(-2)).toEqual([expect.stringMatching(/^window:missionSpain_info_/), 'video:spain']);
  });

  it('М8 успех: tworings ДО окна успеха (в журнале порта окно раньше missionResult) ✅ s41b-b-m8', { timeout: 120_000 }, async () => {
    // события развязки М8 — как их даёт machine.finish (окно успеха, затем missionResult; сам успех в оболочке — сохранение
    // .tsg не несёт Man.building подмостков m8-rings, симуляцию развязки проверяет tests/missions-province.test.ts)
    const app = await realmOf('missions-day1', true);
    app.log.push({ type: 'missionInfo', mission: 8, text: 'mission08_text_e0', bg: 't1', overlay: 'sl2b' }, { type: 'missionResult', mission: 8, result: 1, silent: false }); // число: М8, успех
    const { seen } = await drive(app, s => s.some(x => x.startsWith('window:')));
    expect(seen).toEqual(['video:tworings', 'window:mission08_text_e0']);
  });

  it('победа: Ok окна YOU WIN → end → титры; ролик — до титров ✅ s12-afterwin', { timeout: 180_000 }, async () => {
    const app = await realmOf('spain-6th-eve', true);
    await drive(app, () => !!app.gameOver);
    expect(app.gameOver?.code).toBe(2); // число: GAME_END.win
    for (let i = 0; i < 5 && !app.gameOver!.layout; i++) await app.settled(); // число: окно грузит файлы
    app.input({ kind: 'key', code: RETURN, qualifier: 0 });
    expect(app.videoNow()).toBe('end');
    expect(app.credits).not.toBeNull();
    const credits = JSON.stringify(app.credits);
    app.input({ kind: 'key', code: 0x51, qualifier: 0 }); // число: Space — листает титры, но не во время ролика
    expect(JSON.stringify(app.credits)).toBe(credits);
    app.videoDone();
    expect(app.videoNow()).toBeNull();
    app.input({ kind: 'key', code: 0x51, qualifier: 0 }); // число: Space
    expect(app.credits).toEqual({ index: 1 });
  });
});

describe('симуляция роликов не знает: тот же ввод — то же состояние', () => {
  it('М3 и первая высадка: с роликами и без — одинаковые байты партии после тех же тактов и тех же Ok', { timeout: 300_000 }, async () => {
    for (const id of ['m3-eve', 'spain-first-eve']) {
      const runs: Uint8Array[] = [], seen: string[][] = [];
      for (const videos of [false, true]) {
        const app = await realmOf(id, videos);
        const r = await drive(app, () => false, 400, 40); // число: шагов, тактов — сутки с запасом (сутки — 12 кадров)
        expect(r.ticks, id).toBe(40); // число: тактов
        runs.push(saveGame(app.game!.state));
        seen.push(r.seen);
      }
      expect(seen[0].some(x => x.startsWith('video:')), id).toBe(false);
      expect(seen[1].some(x => x.startsWith('video:')), id).toBe(true);
      expect(seen[1].filter(x => !x.startsWith('video:')), id).toEqual(seen[0]);
      expect(Buffer.from(runs[1]).equals(Buffer.from(runs[0])), id).toBe(true);
    }
  });
});
