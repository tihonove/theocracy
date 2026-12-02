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
import { chunkMusic, chunkSave, chunkSound, groupOf, hasRec, PLAY30_DIR } from './lib/p2-sound.ts';
import { existsSync } from 'node:fs';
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

const EXPECT: Record<string, Expect> = {
  // c0 (новая партия, лагерь, лесопилка, рабы, казарма): «down» постановки лагеря и лесопилки лёг в записи на кадр позже, чем
  // эталон его разобрал (place и button1 вида — pf+1; граница кадра записи — как С13 этапа 21, assumptions п. 29); громкость фона
  // 167 — следствие (place сдвинул канал на кадр). Этап 40: клавиша L (переключатель sator + кнопка вида) и щелчок по постройке
  // (команда 0xf «трубы») — сошлись
  c0: { oracle: [28, 67], known0: ['− 166 play events/button1.wav 256 256 0 0 - -1', '+ 167 play events/button1.wav 256 256 0 0 - -1', '− 798 play events/button1.wav 256 256 0 0 - -1', '+ 799 play events/button1.wav 256 256 0 0 - -1'],
    known1: ['− 166 play events/place.wav 255 255 0 3 - -1', '− 167 vol ambient/siksag2.wav 47 47 0', '+ 167 play events/place.wav 255 255 0 3 - -1', '− 798 play events/place.wav 255 255 0 3 - -1', '+ 799 play events/place.wav 255 255 0 3 - -1'], cd: 22 },
  // c1 (поход): «You have attacked …» при приходе к 32 — tamadas (этап 40: событие несёт племя отряда — сошлось)
  c1: { oracle: [27, 3], known0: [], known1: [], cd: 17 },
  // c2 (бой, армия 6): строка в строку. Этап 42 (З-6 закрыт): конец боя — тот же кадр 1458 (сдвига не было: номер кадра считался
  // от такта после входа); звуки такта выхода — с pf кадра выхода (leftProvince.frames), в кадре конца боя — громкость фона по
  // окну 800 (окно итогов закрыло боковую панель) до стопа петель
  c2: { oracle: [16, 78], known0: C2_KNOWN0, known1: [], loose: 74, cd: 28 },
  // c3 (два визита в 25, консоль, Sun2 горячей клавишей Delete). Этап 40, кусок Г: su0conc — звук фазы 0 при создании объекта,
  // громкость по месту с первого cSpell::vslot2 (кадр вставки в ufoList; у CastSelf — кадр создания) — сошлось
  // (stages/40-shell-tails-3/out/part-d-magic.md). Этап 40: петля barmuk2 казармы (educateForever = 1), два button1 выбора жреца
  // (команды 0xf и 8 «трубы»), полёт su2fly до выхода (фаза 4 без сэмпла петлю не глушит) и стоп заклинания при выходе раньше фона — сошлись
  c3: { oracle: [14, 35], known0: [], known1: [], loose: 30, cd: 29 },
  // c4 (год Realm): сообщение (code 5) у порта лишний раз — интервал показа сообщений у эталона реального времени (60 с ❓),
  // у порта — по часам звука, которые в Realm прогона идут кадром провинции на такт (replay.ts frameClockUs) → не порт
  c4: { oracle: [35, 3], known0: [], known1: ['+ 0 play events/message1.wav 255 255 0 0 - -1'], cd: 29 },
  // c5 (Load сохранения порта эталоном, 30 суток)
  c5: { oracle: [7, 1], known0: [], known1: [], cd: 10 },
  // c6 (date, «Starving», брифинг миссии 1): у порта нет двух сообщений «Starving» из четырёх (интервал показа — как c4) и OK
  // окна к одному из них (button1; этап 40: кнопки брифинга и кнопка паузы при его открытии — сошлись); журнал CD: в одном опросе
  // потока у эталона флажок CD Tracks 0 (снимок памяти посреди кадра: оба соседних ev=cat главного потока — on=1) — не порт
  c6: { oracle: [35, 5], known0: ['− 0 play events/button1.wav 256 256 0 0 - -1'],
    known1: ['− 0 play events/message1.wav 255 255 0 0 - -1', '− 0 play events/timestop1.wav 255 255 0 0 - -1', '− 0 play events/message1.wav 255 255 0 1 - -1'], cd: 33,
    cdKnown: ['cd subchnl:8 cat=1 on=0 rnd=4 ≠ cd subchnl:8 cat=1 on=1 rnd=4'] },
  // c7 (брифинг миссии 2 без date): этап 40 — кнопка паузы при открытии брифинга (MissionInfo_Show → FUN_081f93f0) и кнопка Ok
  // окна (cVOMissionInfo: SetSoundSrv) — сошлись
  c7: { oracle: [13, 1], known0: [], known1: [], cd: 20 },
  // b32 (бой без подмостков): этап 42 (Б-1 закрыт) — бой кадр в кадр до конца (2358), строка в строку все 430 строк, окно итогов
  // и журнал CD после боя (Realm) — тоже
  b32: { oracle: [12, 430], known0: [], known1: [], loose: 405, cd: 33 },
};

const has = (c: string) => hasRec(c, 'sound') && (chunkSave(c) === null || existsSync(join(PLAY30_DIR(c), 'before.tsg')));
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
