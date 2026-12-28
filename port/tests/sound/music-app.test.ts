// Этап 22: музыка в приложении (тот же код, что play.html): экраны оболочки → режим cCDPlayer (music-code.md §8), CD Tracks
// (Settings, .gamesettings при новой партии и загрузке — §4), громкость музыки порта (ползунок Settings, свой файл — §6,
// критерий 9), «музыки нет» один раз, адаптер проигрывателя страницы (громкость 0…1 → 0…255, CDROMSUBCHNL по состоянию).
import { describe, expect, it } from 'vitest';
import { AppSession, GAMESETTINGS_PATH } from '../../src/app/session.ts';
import { memoryStore, type FileStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { readGameSettings } from '../../src/core/index.ts';
import { formatCdLine, recordingMusicPlayer, TRACK_LISTS, POLL_US } from '../../src/sound/index.ts';
import { MUSIC_SLIDER, SETTINGS_AT, SLIDERS, settingsPanel, settingsKnobAt, settingsSlide, settingsUiOf } from '../../src/view/panels/index.ts';
import { sliderKnobDx } from '../../src/view/panels/realm/common.ts';
import {
  cdPlayerOf, cdTracksOf, musicGain, musicReportHtml, MusicNotice, MUSIC_VOLUME_DEFAULT, MUSIC_VOLUME_PATH, readMusicVolume, writeMusicVolume, type PagePlayer,
} from '../../src/app/music.ts';
import { click, key, newGame, OWN_PROVINCE_AT, toRealm } from '../lib/port-saves.ts';
import { webMusicPlayer, type MediaLike } from '../../src/platform/webmusic.ts';
import { noMusic } from '../../src/platform/music.ts';

const KEY_O = 0x1a, KEY_RETURN = 0x48, RIGHT = 2; // число: eKeyCode o, Return; правая кнопка мыши
const SEC = 1e6; // число: мкс в секунде

async function openApp(saves: FileStore = memoryStore(), lengthUs?: (t: number) => number | null) {
  const rec = recordingMusicPlayer(lengthUs);
  return { app: await AppSession.open(diskFiles(), {}, {}, saves, rec), rec };
}
const plays = (app: AppSession) => app.music.log.filter(l => l.ev === 'play').map(l => l.track!);
const vols = (rec: ReturnType<typeof recordingMusicPlayer>) => rec.calls.flatMap(c => (c.op === 'volume' ? [c.v] : []));

/** Протащить бегунок музыки открытого окна Settings на dx пикселей. */
function dragMusic(app: AppSession, dx: number): void {
  const u = app.shell.windows?.settings ?? app.shell.realmPanels?.settings;
  if (!u || u.music === undefined) throw new Error('окно Settings без ползунка музыки');
  const t = app.res.image(MUSIC_SLIDER.track), k = app.res.image(MUSIC_SLIDER.knob);
  const x = SETTINGS_AT.x + MUSIC_SLIDER.x + sliderKnobDx(MUSIC_SLIDER, u.music, t.width, k.width) + 1, y = SETTINGS_AT.y + MUSIC_SLIDER.y + 1;
  app.input({ kind: 'move', x, y }); app.tick(0);
  app.input({ kind: 'down', x, y, button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'move', x: x + dx, y }); app.tick(0);
  app.input({ kind: 'up', x: x + dx, y, button: 0, qualifier: 0 }); app.tick(0);
}

describe('экраны → режим cCDPlayer (music-code.md §2, §8)', () => {
  it('старт: STOP; меню — 3; Prophecy (заставка) — 6/7; Ok — провинция 2/5; Escape — Realm 8; вход — 2/5; Quit — меню 3', async () => {
    const { app } = await openApp();
    expect(app.music.log.map(formatCdLine)[0]).toBe('ms=0 th=main cat=4 on=1 rnd=0 ev=stop'); // конструктор ✅ первая строка эталона
    app.tick(0);
    expect(app.musicScreen()).toBe('menu');
    expect(plays(app)).toEqual([3]);
    await newGame(app);
    expect(app.shell.screen).toBe('game');
    const p = plays(app);
    expect(TRACK_LISTS[2]).toContain(p[1]); // заставка — брифинг (режим 2)
    expect(TRACK_LISTS[3]).toContain(p[2]); // Ok → провинция 25 (мир)
    expect(app.musicScreen()).toBe('province');
    // те же дорожки, что у эталона (records/prophecy: меню 3, заставка 7, провинция 5)
    expect(p.slice(0, 3)).toEqual([3, 7, 5]);
    await toRealm(app);
    expect(app.musicScreen()).toBe('realm');
    expect(plays(app).at(-1)).toBe(8);
    click(app, OWN_PROVINCE_AT, RIGHT); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    expect(TRACK_LISTS[3]).toContain(plays(app).at(-1));
  }, 120000);

  it('конец дорожки — опрос раз в 5 с выбирает заново (§5)', async () => {
    const { app } = await openApp(memoryStore(), () => 2 * SEC); // число: дорожки по 2 с
    app.tick(0);
    expect(plays(app)).toEqual([3]);
    for (let i = 0; i < 5; i++) app.tick(SEC);
    expect(app.music.state.pollUs).toBe(0);
    expect(plays(app)).toEqual([3, 3]); // в меню — снова 3
    expect(POLL_US).toBe(5 * SEC); // число: 50 × 100 мс
  }, 60000);

  it('провинция с чужими — бой (2), окно итогов, Load/Save — не трогают; окно миссии FUN_0820f500 — тоже', async () => {
    const { app } = await openApp();
    await newGame(app);
    const p = app.game!.state.save.game.realm.provinces.items[25]; // число: провинция 25
    const foe = p.men[0].singles[0] ?? p.men[0].groups[0]?.members?.[0];
    expect(foe).toBeDefined();
    p.men[1].singles.push(foe!); // число: чужое племя 1 — hostilesPresent
    expect(app.musicScreen()).toBe('battle');
    p.men[1].singles.pop();
    app.shell = { ...app.shell, windows: { ...app.shell.windows, battleStat: {} as never } };
    expect(app.musicScreen()).toBeNull();
    app.shell = { ...app.shell, windows: { ...app.shell.windows, battleStat: undefined } };
    app.shell = { ...app.shell, screen: 'save' };
    expect(app.musicScreen()).toBeNull();
    app.shell = { ...app.shell, screen: 'game' };
    app.missionWins.info = { text: 'mission03_info', layout: {} as never, scroll: {} as never, pressed: null, mission: 3, images: ['', ''] } as never;
    expect(app.musicScreen()).toBeNull();
    app.missionWins.info = { text: 'mission05_brief', layout: {} as never, scroll: {} as never, pressed: null, mission: 5, images: ['', ''] } as never;
    expect(app.musicScreen()).toBe('briefing');
    app.missionWins.info = null;
    app.gameOver = {} as never;
    expect(app.musicScreen()).toBeNull();
  }, 120000);
});

describe('CD Tracks (§4): флажок Settings — сразу; .gamesettings — при новой партии и загрузке', () => {
  it('выкл → STOP и режим 4; вкл → выбор; OK пишет флажок; новая партия на файле с 0 — без музыки', async () => {
    const saves = memoryStore();
    const { app, rec } = await openApp(saves);
    await newGame(app); await toRealm(app);
    key(app, KEY_O); await app.settled(); app.tick(0);
    const u = app.shell.realmPanels!.settings!;
    expect(u.settings.unkLast).toBe(1);
    const cd = settingsPanel(u).elements({} as never).find(e => e.kind === 'button' && e.id === 'set-cd') as { x: number; y: number };
    click(app, { x: SETTINGS_AT.x + cd.x + 3, y: SETTINGS_AT.y + cd.y + 3 }); // число: внутрь флажка
    expect(app.music.state.on).toBe(false);
    expect(rec.calls.at(-1)).toEqual({ op: 'stop' });
    expect(app.music.player.actualTrack()).toBe(0);
    app.tick(10 * SEC); // число: опрос при выкл. не выбирает
    expect(app.music.player.actualTrack()).toBe(0);
    click(app, { x: SETTINGS_AT.x + cd.x + 3, y: SETTINGS_AT.y + cd.y + 3 });
    expect(app.music.state.on).toBe(true);
    expect(app.music.player.actualTrack()).toBe(8); // Realm
    click(app, { x: SETTINGS_AT.x + cd.x + 3, y: SETTINGS_AT.y + cd.y + 3 });
    key(app, KEY_RETURN); await app.settled(); app.tick(0);
    expect(readGameSettings((await saves.get(GAMESETTINGS_PATH))!).unkLast).toBe(0);
    const again = await openApp(saves);
    again.app.tick(0);
    expect(again.app.music.player.actualTrack()).toBe(3); // меню: флажок файла читается только при партии (FUN_0817b410)
    await newGame(again.app);
    expect(again.app.music.state.on).toBe(false);
    expect(again.app.music.player.actualTrack()).toBe(0);
    expect(cdTracksOf(null)).toBe(true);
  }, 180000);
});

describe('критерий 9: громкость музыки в Settings — работает и сохраняется', () => {
  it('ползунок есть только с громкостью порта (кадры эталона — без него); тянут — сразу; OK — в файл; новая сессия — из файла', async () => {
    const saves = memoryStore();
    const { app, rec } = await openApp(saves);
    expect(app.musicVolume).toBe(MUSIC_VOLUME_DEFAULT);
    expect(vols(rec)).toEqual([1]);
    await newGame(app); await toRealm(app);
    expect(settingsUiOf(app.game!.state).music).toBeUndefined(); // окно оригинала — без ползунка
    key(app, KEY_O); await app.settled(); app.tick(0);
    expect(app.shell.realmPanels!.settings!.music).toBe(MUSIC_VOLUME_DEFAULT);
    dragMusic(app, -60); // число: на 60 пикселей влево
    const v = app.musicVolume;
    expect(v).toBeLessThan(MUSIC_VOLUME_DEFAULT);
    expect(vols(rec).at(-1)).toBeCloseTo(v / 255, 6);
    expect(await saves.get(MUSIC_VOLUME_PATH)).toBeUndefined(); // до OK — не пишется
    key(app, KEY_RETURN); await app.settled(); app.tick(0);
    expect(readMusicVolume(await saves.get(MUSIC_VOLUME_PATH))).toBe(v);
    expect((await saves.get(GAMESETTINGS_PATH))!.length).toBe(78); // родной файл — родного размера
    const again = await openApp(saves);
    await again.app.settled(); // громкость читается в очереди открытия
    expect(again.app.musicVolume).toBe(v);
    expect(vols(again.rec)).toEqual([1, musicGain(v)]);
    await newGame(again.app);
    key(again.app, KEY_O); await again.app.settled(); again.app.tick(0);
    expect(again.app.shell.windows!.settings!.music).toBe(v); // провинция: то же окно, та же громкость
    dragMusic(again.app, -400); // число: до упора — 0
    expect(again.app.musicVolume).toBe(0);
  }, 180000);

  it('ползунок: попадание, перетаскивание, файл громкости', () => {
    const u = { ...settingsUiOf({ settings: null, save: { game: { settings51: 80 } } } as never), music: 100 }; // число: значения для проверки
    expect(settingsSlide(u, 'music', 7).music).toBe(7); // число: значение
    const res = { image: () => ({ width: 100, height: 10 }) } as never; // число: размеры картинок
    const kx = SETTINGS_AT.x + MUSIC_SLIDER.x + sliderKnobDx(MUSIC_SLIDER, 100, 100, 100) + 1;
    expect(settingsKnobAt({ res } as never, u, kx, SETTINGS_AT.y + MUSIC_SLIDER.y + 1)?.slider).toBe('music');
    expect(settingsKnobAt({ res } as never, { ...u, music: undefined }, kx, SETTINGS_AT.y + MUSIC_SLIDER.y + 1)).toBeNull();
    expect(MUSIC_SLIDER.x).toBe(SLIDERS.sfx.x);
    expect(readMusicVolume(undefined)).toBe(255);
    expect(readMusicVolume(Uint8Array.of(1, 2))).toBe(255);
    expect([...writeMusicVolume(300)]).toEqual([255]);
    expect([...writeMusicVolume(-3)]).toEqual([0]);
  });
});

describe('проигрыватель страницы → шов логики; «музыки нет» один раз', () => {
  it('громкость 0…1 → 0…255; actualTrack по состоянию (играет/пауза/нет дорожки — дорожка; доиграла/стоп — 0)', () => {
    const calls: unknown[] = [];
    let st: ReturnType<PagePlayer['state']> = { status: 'none', track: null };
    const p = cdPlayerOf({
      play: (t, l) => calls.push(['play', t, l]), stop: () => calls.push(['stop']), pause: () => calls.push(['pause']), resume: () => calls.push(['resume']),
      volume: v => calls.push(['vol', v]), state: () => st,
    });
    p.play(3, false); p.pause(); p.resume(); p.stop(); p.volume(0.5);
    expect(calls).toEqual([['play', 3, false], ['pause'], ['resume'], ['stop'], ['vol', 128]]);
    for (const [status, want] of [['playing', 5], ['paused', 5], ['error', 5], ['completed', 0], ['stopped', 0], ['none', 0]] as const) {
      st = { status, track: 5 }; // число: дорожка
      expect(p.actualTrack(), status).toBe(want);
    }
  });

  it('без музыки: логика как у немого (дорожка «бесконечна»), сообщение — один раз', async () => {
    const out: string[] = [];
    const notice = new MusicNotice(t => out.push(t));
    const media = (): MediaLike => ({ src: '', loop: false, volume: 1, currentTime: 0, duration: NaN, play: async () => {}, pause() {}, load() {}, removeAttribute() {}, onended: null, onerror: null });
    const web = webMusicPlayer({ source: noMusic('музыки нет: проверка'), media, onMissing: (_t, why) => { notice.say(why); } });
    const { app } = await (async () => ({ app: await AppSession.open(diskFiles(), {}, {}, memoryStore(), cdPlayerOf(web)) }))();
    app.tick(0);
    expect(app.music.player.actualTrack()).toBe(3);
    for (let i = 0; i < 4; i++) app.tick(5 * SEC); // число: 4 опроса
    expect(app.music.log.filter(l => l.ev === 'play').length).toBe(1); // перевыбора нет
    expect(out).toEqual(['No music (музыки нет: проверка). The game runs without it.']);
    expect(notice.say('ещё раз')).toBe(false);
    expect(out.length).toBe(1);
  }, 60000);

  it('отчёт о принесённой музыке', () => {
    const html = musicReportHtml({
      tracks: [{ track: 2, status: 'ok', from: 'a.wav' }, { track: 3, status: 'missing' }], ok: [2], approx: [], mismatched: [], missing: [3], complete: false,
      accepted: [{ track: 2, status: 'ok', method: 'sha256', from: 'a.wav' }], rejected: [{ name: 'x.ogg', why: 'unrecognised' }], errors: ['e<'],
    });
    expect(html).toContain('tracks added: 1');
    expect(html).toContain('x.ogg: unrecognised');
    expect(html).toContain('e&lt;');
    expect(html).toContain('tracks 2–8: 1 of 2');
    expect(html).toContain('data-track="3" data-status="missing"');
  });
});
