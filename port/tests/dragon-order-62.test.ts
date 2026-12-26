// Этап 103, замечание человека 62: «ролик с драконом должен появиться до того, как я потеряю контроль над провинцией».
// У оригинала порядок обратный (stages/103-dragon/out/research-62.md): таймер Dragon1 (0x82134e0) разрушает провинцию 43 и отдаёт
// её нейтралам — с сообщением «You have lost the Forbidden Valley»; ролик dragon.mpg и окно «Rise of the Beast» — через
// 1 месяц 10 суток (30 суток: DailyTick 0x8216dc6, cTomyTime(MISSION_006_YEARLEFT, 1, 10)). Здесь — порядок и даты против записи
// эталона, который ведёт партию человека (save09) и то же на странице игры: классика и веб-режим.
// Запись — stages/103-dragon/src/oracle62.py (work/103-dragon/scenes/human, срез out/records/human.json); нет work/ — сверка пропускается.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { loadGame, saveGame, type GameState } from '../src/core/index.ts';
import { M, NEUTRAL, T, mission, timer } from '../src/missions/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { replayScene, type SceneRecord } from './lib/late.ts';

const PROV = 43; // число: Forbidden Valley (провинция М6)
const RETURN = 0x48; // число: eKeyCode Return
const GAP = 30; // число: 1 месяц (20 суток) + 10 суток
const DIR = join(workDir(), '103-dragon/scenes/human'), REC = join(repoRoot, 'stages/103-dragon/out/records/human.json');
const before = (): GameState => loadGame(new Uint8Array(readFileSync(join(DIR, 'before.tsg'))));
const has = existsSync(join(DIR, 'before.tsg'));
const rec = JSON.parse(readFileSync(REC, 'utf8')) as SceneRecord;
const dragon1 = rec.loaded.mh.timers[1][0]!, brief = rec.loaded.mh.missions[M.dragon - 1][0]; // число: таймер 1 — Dragon1

describe('запись эталона: партия человека, сутки подряд', () => {
  it('сначала Dragon1 — 43 потеряна, с сообщением; ролик и окно М6 — через 30 суток', () => {
    expect(rec.err).toBeNull();
    expect(rec.missed).toEqual([]); // сутки без пропусков и прыжков даты
    expect(brief - dragon1).toBe(GAP);
    // строка суток D — после шага суток D − 1 (обработчик cur = D − 1)
    const owner = (cur: number) => rec.daily.find(d => d.mh.cur === cur)!.owners[PROV];
    expect([owner(dragon1 - 1), owner(dragon1), owner(brief)]).toEqual([0, NEUTRAL, NEUTRAL]);
    const logs = rec.events.flatMap(e => (e.log ?? []).map(l => ({ kind: e.kind, day: e.day, l })));
    const movie = logs.find(x => x.l.includes('TheocracyMovie[dragon.mpg]'))!;
    expect(movie.kind).toBe('briefing'); // ролик — перед окном брифинга, в тот же суточный шаг
    expect(movie.day).toBe(brief);
    // журнал игры: сообщение о потере — внутри Fire (до «Province Destructed.»), ролик — после, перед окном
    expect((rec as SceneRecord & { journal: string[] }).journal).toEqual(['Mission (Rise of the Beast) timer activated.',
      'provMESSAGE:::[You have lost the Forbidden Valley]', 'Province Destructed.', 'Initializing [Rise of the Beast]',
      'TheocracyMovie[dragon.mpg]:[(null)] -> [0,0] [0,0]', 'LINES = 48']);
  });
});

describe('порт = эталон', () => {
  it.skipIf(!has)('симуляция: обработчик миссий (все сроки, таймеры, флаги) и владелец 43 — каждые сутки от Dragon1 − 2 до брифинга + 2', { timeout: 900_000 }, async () => {
    const run = await replayScene('human', { dir: DIR, rec });
    expect(run.lines).toBeGreaterThan(GAP);
    // Вся партия побитово НЕ сходится: ГСЧ расходится в первые же сутки (535549: 222 ≠ 350), до Dragon1, — суточный ход большой
    // поздней партии, не миссии (research-62.md, «Расхождение вне темы»). Здесь — только то, что решает порядок.
    const ours = run.daily.flatMap(d => d.diff.filter(x => /^(mh\.|owners\.43:)/.test(x)).map(x => `${d.day} ${x}`));
    expect(ours).toEqual([]);
    expect(run.windows).toContainEqual([brief, 'mission06_text_s0']);
  });

  for (const mode of ['classic', 'web'] as const) {
    it.skipIf(!has)(`страница игры, ${mode}: сообщение и потеря 43 → 30 суток → ролик → окно`, { timeout: 900_000 }, async () => {
      const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
      app.enableVideos();
      app.startGame(saveGame(before()));
      await app.settled();
      app.shell = { ...app.shell, screen: 'realm' };
      app.game!.runner.send({ type: 'resume' });
      const s = () => app.game!.state, today = () => s().save.game.missions.day;
      expect([timer(s(), T.dragon1).day, mission(s(), M.dragon).day]).toEqual([dragon1, brief]);
      const seen: [string, number][] = [];
      const note = (what: string) => { if (!seen.some(x => x[0] === what)) seen.push([what, today()]); };
      for (let i = 0; i < 4000 && !seen.some(x => x[0].startsWith('окно')); i++) { // число: предел шагов
        const v = app.videoNow(), w = app.missionWins.info;
        if (v !== null) { note(`ролик ${v}`); app.videoDone(); continue; }
        if (w) { note(`окно ${w.text}`); continue; }
        if (s().dayRest?.letter) { app.input({ kind: 'key', code: RETURN, qualifier: 0 }); await app.settled(); } // письмо державы (окно) — OK
        app.tick(s().save.game.realm.msPerDay * 1000); // число: мс → мкс, сутки на такт
        await app.settled();
        const g = s().save.game;
        const lost = g.realm.msgBar.lists[0].find(m => m.text === 'You have lost the Forbidden Valley'); // полоса — тактом позже потери
        if (lost) note('сообщение');
        if (g.realm.provinces.items[PROV].owner === NEUTRAL) note('43 потеряна');
        if (s().timer.locks) app.game!.runner.send({ type: 'resume' });
      }
      expect(seen).toEqual([['43 потеряна', dragon1], ['сообщение', dragon1 + 1], ['ролик dragon', brief], ['окно mission06_text_s0', brief]]);
    });
  }
});
