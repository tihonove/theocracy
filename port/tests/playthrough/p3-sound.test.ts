// Этап 49, критерий 3: звук и музыка новой съёмки партии (play3_oracle.py; срезы stages/49-playthrough-3/out/records/) против
// порта; известные расхождения — stages/49-playthrough-3/out/scenarios.md, «Отклонения» (было у этапа 30 → стало). Дальше — текст этапа 30.
// Этап 30, критерий 3: журнал звуков и журнал CD сквозной партии — эталон (play2_oracle.py: каждый кусок — сеанс со звуком,
// --soundlog --cdlog) против порта (тот же ввод сеанса по кадрам в AppSession — tests/sound/replay.ts этапа 21; часы Realm — по
// дате ввода эталона, o.days). Звук: сервер интерфейса (0) и игры (1) — строка в строку (verdict: кадр, событие, сэмпл, L, R,
// приоритет, канал, вытесненный, прежний канал), зонды построек — числом по файлу; бой и магия — ещё и нестрого (looseVerdict:
// событие, группа сэмпла, L/R), как у этапа 21. Музыка: экраны оболочки порта этого же прогона → шаги сверки журнала CD
// (tests/sound/music-replay.ts этапа 22) — строка в строку по ioctl. Что не сошлось — узкий список KNOWN с причиной
// (stages/30-playthrough-2/out/scenarios.md, «Звук»); новое расхождение роняет тест. Срезы — в git; «до» кусков — из work/
// (без него куски пропускаются; c0 — новая партия, идёт всегда).
import { describe, expect, it } from 'vitest';
import { looseVerdict, verdict } from '../sound/replay.ts';
import { chunkMusic, chunkSave, chunkSound, groupOf, hasRec, playDirOf } from './lib/p2-sound.ts';
import { setSoundSource, SOUND49 } from './lib/p2-sound.ts';
import { existsSync } from 'node:fs';

setSoundSource(SOUND49);
import { join } from 'node:path';

interface Expect {
  /** Строк эталона: сервер 0, сервер 1. */
  oracle: [number, number];
  /** Расхождения строгой сверки (− эталон / + порт), по серверам. */
  known0: string[]; known1: string[];
  /** Нестрого (бой, магия): сошлось не меньше. */
  loose?: number;
  /** Журнал CD: ioctl сверено (без хвоста, если cdTail), расхождения. */
  cd: number; cdKnown?: string[];
  /** Сдвиг кадра строк порта (известный сдвиг события). */
  shift?: (pf: number) => number;
  /** Строго — только строки до этого кадра провинции (дальше — нестрого). */
  strictBefore?: number;
  /** Хвост записи CD после конца прогона порта не сверяется (строки «—»). */
  cdTail?: boolean;
}

/** c2: сервер интерфейса — строка в строку (этап 40: третье нажатие кнопки вида при входе со сменой вида и нажатие при начале боя
 *  в первом кадре — сошлись). */
const C2_KNOWN0: string[] = [];
/** c2: громкость фона по окну 800 в кадре конца боя (у порта — сразу стоп петель) — З-6, владелец — этап 42 (не начат). */
const C2_KNOWN1: string[] = ['− 1458 vol ambient/siksag2.wav 25 32 0', '− 1458 vol ambient/erdo.wav 20 52 1', '− 1458 vol ambient/wind1.wav 13 5 2'];
/** b32: сервер интерфейса — строка в строку (этап 77, звено 1: было — 5 кнопок окна итогов эталона «− 2358» без пары, у порта бой
 *  длиннее записи; стало — порт кончает бой кадр в кадр с эталоном, кнопки окна итогов сошлись со сдвигом мерки c2). */
const B32_KNOWN0: string[] = [];
/** b32: громкость фона по окну 800 в кадре конца боя — тот же класс, что C2_KNOWN1 (этап 77, звено 1: было — не сверялось, хвост нестрого). */
const B32_KNOWN1: string[] = ['− 2358 vol ambient/siksag2.wav 25 32 0', '− 2358 vol ambient/erdo.wav 20 52 1', '− 2358 vol ambient/wind1.wav 13 5 2'];

const EXPECT: Record<string, Expect> = {
  // c0 (новая партия, лагерь, лесопилка, рабы, казарма) — З-3: «down» в записи ввода лёг на кадр позже (лагерь 168, лесопилка 797:
  // place и button1 вида — pf+1; громкость фона 169 — следствие) или раньше (кнопка вида 371,13 в кадре 696: у эталона button1 в
  // 697) — граница кадра записи (время events.log → кадр, как С13 этапа 21), не порт. Новая съёмка: c0 идёт по реальному времени,
  // кадры другие (у этапа 30 — 166/798, без 696), класс тот же. Этап 40: клавиша L и щелчок по постройке — сошлись (З-1, З-2 сняты)
  c0: { oracle: [28, 67], known0: ['− 168 play events/button1.wav 256 256 0 0 - -1', '+ 169 play events/button1.wav 256 256 0 0 - -1', '− 697 play events/button1.wav 256 256 0 0 - -1', '+ 696 play events/button1.wav 256 256 0 0 - -1', '− 797 play events/button1.wav 256 256 0 0 - -1', '+ 798 play events/button1.wav 256 256 0 0 - -1'],
    known1: ['− 168 play events/place.wav 255 255 0 3 - -1', '− 169 vol ambient/siksag2.wav 47 47 0', '+ 169 play events/place.wav 255 255 0 3 - -1', '− 797 play events/place.wav 255 255 0 3 - -1', '+ 798 play events/place.wav 255 255 0 3 - -1'], cd: 22 },
  // c1 (поход): «You have attacked …» при приходе к 32 — tamadas (этап 40: событие несёт племя отряда — сошлось; З-4 снято)
  c1: { oracle: [27, 3], known0: [], known1: [], cd: 17 },
  // c2 (бой, армия 6): бой строка в строку (71 строка: кадр, сэмпл, громкость, канал); конец боя у порта на кадр раньше
  // (battleEnd в кадре отсчёта 0 — p2-b32 «мерка c2») — сдвиг pf ≥ 1457 на +1; в кадре конца боя у эталона громкость фона по окну
  // 800 (боковая панель закрылась) до стопа петель — у порта стоп без громкости → там же
  // М-1 (новая съёмка — в c2, у этапа 30 был в c6): в одном опросе потока CD (поток cd, pf 1338) у эталона флажок CD Tracks 0, оба
  // соседних опроса и все события cat главного потока — on=1: снимок памяти посреди кадра, не порт
  c2: { oracle: [16, 78], shift: pf => (pf >= 1457 ? pf + 1 : pf), known0: C2_KNOWN0, known1: C2_KNOWN1, loose: 74, cd: 28,
    cdKnown: ['cd subchnl:7 cat=2 on=0 rnd=3 ≠ cd subchnl:7 cat=2 on=1 rnd=3'] },
  // c3 (два визита в 25, консоль, Sun2 горячей клавишей Delete). Этап 40, кусок Г: su0conc — звук фазы 0 при создании объекта,
  // громкость по месту с первого cSpell::vslot2 (кадр вставки в ufoList; у CastSelf — кадр создания) — сошлось
  // (stages/40-shell-tails-3/out/part-d-magic.md). Этап 40: петля barmuk2 казармы (educateForever = 1), два button1 выбора жреца
  // (команды 0xf и 8 «трубы»), полёт su2fly до выхода (фаза 4 без сэмпла петлю не глушит) и стоп заклинания при выходе раньше фона — сошлись
  c3: { oracle: [14, 35], known0: [], known1: [], loose: 30, cd: 29 },
  // c4 (год Realm): сообщение (code 5) у порта лишний раз — интервал показа сообщений у эталона реального времени (60 с ❓),
  // у порта — по часам звука, которые в Realm прогона идут кадром провинции на такт (replay.ts frameClockUs) → не порт (З-10)
  c4: { oracle: [35, 3], known0: [], known1: ['+ 0 play events/message1.wav 255 255 0 0 - -1'], cd: 29 },
  // c5 (Load сохранения порта эталоном, 30 суток)
  c5: { oracle: [7, 1], known0: [], known1: [], cd: 10 },
  // c6 (date, «Starving», брифинг миссии 1): у порта нет двух сообщений «Starving» из четырёх (интервал показа — как c4) и OK
  // окна к одному из них (button1; этап 40: кнопки брифинга и кнопка паузы при его открытии — сошлись) — З-10; журнал CD — строка в
  // строку (М-1 этой съёмки — в c2)
  c6: { oracle: [35, 5], known0: ['− 0 play events/button1.wav 256 256 0 0 - -1'],
    known1: ['− 0 play events/message1.wav 255 255 0 0 - -1', '− 0 play events/timestop1.wav 255 255 0 0 - -1', '− 0 play events/message1.wav 255 255 0 1 - -1'], cd: 33 },
  // c7 (брифинг миссии 2 без date): этап 40 — кнопка паузы при открытии брифинга (MissionInfo_Show → FUN_081f93f0) и кнопка Ok
  // окна (cVOMissionInfo: SetSoundSrv) — сошлись
  c7: { oracle: [13, 1], known0: [], known1: [], cd: 20 },
  // e1…e3 (этап 49: вход в 25/32 и выход — кнопки вида, фон, стройка) — строка в строку
  e1: { oracle: [8, 11], known0: [], known1: [], cd: 17 },
  e2: { oracle: [8, 7], known0: [], known1: [], cd: 17 },
  e3: { oracle: [8, 7], known0: [], known1: [], cd: 17 },
  // b32 (бой без подмостков). Этап 77, звено 1 (combat/move.ts requestRoute: путь строевого командира с отрядом без проверки
  // «зажат», FUN_08153360 📖) — бой порта идёт за эталоном до конца (ГСЧ — p2-b32/p3-b32): было — строка в строку до pf 1987,
  // дальше нестрого (loose 405), конец боя порта на 11 кадров позже, CD после боя не сверялся (cd 29, cdTail); стало — как c2:
  // конец боя на кадр раньше эталона (мерка c2: battleEnd в кадре отсчёта 0) → сдвиг pf ≥ 2357 на +1, строго весь кусок, кроме
  // громкости фона в кадре конца боя (класс C2_KNOWN1); нестрого 426 из 430 (как c2: 74 из 78), CD сверяется целиком (33)
  b32: { oracle: [12, 430], shift: pf => (pf >= 2357 ? pf + 1 : pf), known0: B32_KNOWN0, known1: B32_KNOWN1, loose: 426, cd: 33 },
};

const has = (c: string) => hasRec(c, 'sound') && (chunkSave(c) === null || existsSync(join(playDirOf(c), 'before.tsg')));
const chunks = Object.keys(EXPECT).filter(has);

describe.skipIf(!chunks.length)('звук и музыка сквозной партии: эталон против порта по кускам', () => {
  it.each(chunks)('%s', async c => {
    const e = EXPECT[c];
    const x = await chunkSound(c);
    const v = verdict(x.rec, x.r.log, { shift: e.shift });
    console.log(`${c}: сервер 0 ${v.srv[0].same}/${v.srv[0].oracle}, сервер 1 ${v.srv[1].same}/${v.srv[1].oracle}; зонды ${JSON.stringify(v.probes)}`);
    expect([v.srv[0].oracle, v.srv[1].oracle]).toEqual(e.oracle);
    if (process.env.P2_DUMP) console.log(JSON.stringify({ c, d0: v.srv[0].diff, d1: v.srv[1].diff }));
    expect(v.srv[0].diff).toEqual(e.known0);
    const pfOf = (d: string) => Number(d.split(' ')[1]);
    expect(e.strictBefore ? v.srv[1].diff.filter(d => pfOf(d) < e.strictBefore!) : v.srv[1].diff).toEqual(e.known1);
    expect(v.probes.port).toEqual(v.probes.oracle);
    if (e.loose !== undefined) expect(looseVerdict(x.rec, x.r.log, groupOf).same).toBeGreaterThanOrEqual(e.loose);
    const m = chunkMusic(c, x.steps);
    const mm = m.mismatches.filter(k => !(e.cdTail && k.port === '—'));
    expect(m.compared - (m.mismatches.length - mm.length)).toBe(e.cd);
    expect(mm.map(k => `${k.oracle} ≠ ${k.port}`)).toEqual(e.cdKnown ?? []);
    expect(m.extra).toEqual([]);
    expect(m.stepsLeft).toEqual([]);
  }, 300_000);
});
