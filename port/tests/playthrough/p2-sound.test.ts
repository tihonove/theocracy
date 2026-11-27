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

/** c2: сервер интерфейса после сдвига конца боя — только два нажатия кнопки вида при входе в чужую провинцию. */
const ENTRY0 = ['− 0 play events/button1.wav 256 256 0 0 - 1', '− 1 play events/button1.wav 256 256 0 0 - -1']; // число: строки журнала (кадры 0 и 1 входа)
const C2_KNOWN0: string[] = ENTRY0;
/** c2: громкость фона по окну 800 в кадре конца боя (у порта — сразу стоп петель). */
const C2_KNOWN1: string[] = ['− 1458 vol ambient/siksag2.wav 25 32 0', '− 1458 vol ambient/erdo.wav 20 52 1', '− 1458 vol ambient/wind1.wav 13 5 2'];
/** b32: два нажатия кнопки вида при входе (как c2) и кнопки окна итогов (у порта окна нет — бой длиннее записи). */
const B32_KNOWN0: string[] = [...ENTRY0, ...Array<string>(5).fill('− 2358 play events/button1.wav 256 256 0 0 - -1')]; // число: 5 кнопок окна итогов у эталона

const EXPECT: Record<string, Expect> = {
  // c0 (новая партия, лагерь, лесопилка, рабы, казарма): (а) клавиша L — у эталона два нажатия кнопок (button1, ch 0 и 1:
  // кнопка лагеря и кнопка вида «в руке»), у порта горячая клавиша немая (❓ app/sound.ts) → Входящие этапа 24; (б) щелчок по
  // постройке (выбор лесопилки, казармы) — у эталона button1 сервера игры, у порта выбора построек со звуком нет → там же;
  // (в) «down» постановки лагеря и лесопилки лёг в записи на кадр позже, чем эталон его разобрал (place и button1 вида — pf+1;
  // граница кадра записи — как С13 этапа 21, assumptions п. 29); громкость фона 167 — следствие (place сдвинул канал на кадр)
  c0: { oracle: [28, 67], known0: ['− 108 play events/button1.wav 256 256 0 0 - -1', '− 108 play events/button1.wav 256 256 0 1 - -1', '− 166 play events/button1.wav 256 256 0 0 - -1', '+ 167 play events/button1.wav 256 256 0 0 - -1', '− 798 play events/button1.wav 256 256 0 0 - -1', '+ 799 play events/button1.wav 256 256 0 0 - -1'],
    known1: ['− 166 play events/place.wav 255 255 0 3 - -1', '− 167 vol ambient/siksag2.wav 47 47 0', '+ 167 play events/place.wav 255 255 0 3 - -1', '− 798 play events/place.wav 255 255 0 3 - -1', '− 849 play events/button1.wav 255 255 0 3 - -1', '− 1043 play events/button1.wav 255 255 0 3 - -1', '+ 799 play events/place.wav 255 255 0 3 - -1'], cd: 22 },
  // c1 (поход): «You have attacked …» при приходе к 32 — у эталона tamadas (сообщение Realm), у порта события сообщения нет
  // (economyMessage/realmMessage) → Входящие этапа 21 (и 10: событие прихода)
  c1: { oracle: [27, 3], known0: [], known1: ['− 0 play events/tamadas.wav 255 255 0 0 - -1'], cd: 17 },
  // c2 (бой, армия 6): бой строка в строку (71 строка: кадр, сэмпл, громкость, канал); конец боя у порта на кадр раньше
  // (battleEnd в кадре отсчёта 0 — p2-b32 «мерка c2») — сдвиг pf ≥ 1457 на +1; у эталона вход в чужую провинцию — ещё два
  // нажатия кнопки вида (pf 0 и 1: entryCamera?) ❓ → Входящие этапа 21; в кадре конца боя у эталона громкость фона по окну
  // 800 (боковая панель закрылась) до стопа петель — у порта стоп без громкости → там же
  c2: { oracle: [16, 78], shift: pf => (pf >= 1457 ? pf + 1 : pf), known0: C2_KNOWN0, known1: C2_KNOWN1, loose: 74, cd: 28 },
  // c3 (два визита в 25, консоль, Sun2 горячей клавишей Delete): (а) казарма учит — у эталона петля barmuk2, у порта нет (звук
  // школы при учениках внутри) → Входящие этапа 21; каналы фона/строек сдвинуты этим же; (б) выбор жреца — у эталона два
  // button1 (второй щелчок скрипта — тот же AO, was=3), у порта один (второй щелчок попал мимо: клетка жреца — из .tsg ❓);
  // (в) su0conc: громкость по месту на кадр позже (как С9/С10 этапа 21); полёт su2fly у порта кончился раньше (497 против выхода
  // 515 — заклинание дольше у эталона ❓, этап 27)
  c3: { oracle: [14, 35], known0: [], known1: ['− 1 loop builds/barmuk2.wav 8 7 0 3 - -1', '− 1 loop builds/epites2.wav 4 0 0 4 - -1', '+ 1 loop builds/epites2.wav 4 0 0 3 - -1', '− 80 loop ambient/wind2.wav 8 0 0 5 - -1', '− 80 vol builds/barmuk2.wav 0 0 3', '− 80 vol builds/epites2.wav 0 0 4', '− 471 stop builds/barmuk2.wav 3', '− 471 stop builds/epites2.wav 4', '+ 80 loop ambient/wind2.wav 8 0 0 4 - -1', '+ 80 vol builds/epites2.wav 0 0 3', '+ 471 stop builds/epites2.wav 3', '− 471 stop ambient/wind2.wav 5', '+ 471 stop ambient/wind2.wav 4', '− 99 play events/button1.wav 255 255 0 4 - 3', '− 117 vol spells/su0conc.wav 65 51 3', '+ 118 vol spells/su0conc.wav 65 51 3', '− 515 stop spells/su2/su2fly.wav 3', '+ 497 stop spells/su2/su2fly.wav 3'], loose: 30, cd: 29 },
  // c4 (год Realm): сообщение (code 5) у порта лишний раз — интервал показа сообщений у эталона реального времени (60 с ❓),
  // у порта — по часам звука, которые в Realm прогона идут кадром провинции на такт (replay.ts frameClockUs) → не порт
  c4: { oracle: [35, 3], known0: [], known1: ['+ 0 play events/message1.wav 255 255 0 0 - -1'], cd: 29 },
  // c5 (Load сохранения порта эталоном, 30 суток)
  c5: { oracle: [7, 1], known0: [], known1: [], cd: 10 },
  // c6 (date, «Starving», брифинг миссии 1): у порта нет двух сообщений «Starving» из четырёх (интервал показа — как c4) и OK
  // окон к ним (3 button1); журнал CD: в одном опросе потока у эталона флажок CD Tracks 0 (снимок памяти посреди кадра: оба
  // соседних ev=cat главного потока — on=1) — не порт
  c6: { oracle: [35, 5], known0: ['− 0 play events/button1.wav 256 256 0 0 - -1', '− 0 play events/button1.wav 256 256 0 0 - -1', '− 0 play events/button1.wav 256 256 0 0 - -1'],
    known1: ['− 0 play events/message1.wav 255 255 0 0 - -1', '− 0 play events/timestop1.wav 255 255 0 0 - -1', '− 0 play events/message1.wav 255 255 0 1 - -1'], cd: 33,
    cdKnown: ['cd subchnl:8 cat=1 on=0 rnd=4 ≠ cd subchnl:8 cat=1 on=1 rnd=4'] },
  // c7 (брифинг миссии 2 без date): 2 нажатия (button1) окна брифинга у эталона — у порта окна брифинга два щелчка не звучат ❓
  c7: { oracle: [13, 1], known0: ['− 0 play events/button1.wav 256 256 0 0 - -1', '− 0 play events/button1.wav 256 256 0 0 - -1'], known1: [], cd: 20 },
  // b32 (бой без подмостков): строка в строку до pf 1987 (бой порта за эталоном до ~2000 кадров — p2-b32), дальше — нестрого;
  // конец боя порта позже на 11 кадров (окно итогов — после конца записи), поэтому журнал CD после боя (Realm, 8) не сверяется
  b32: { oracle: [12, 430], strictBefore: 1987, known0: B32_KNOWN0, known1: [], loose: 405, cd: 29, cdTail: true },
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
