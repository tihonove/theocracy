// Автоповтор зажатой кнопки мыши (этап 38, строка 20; разбор — stages/38-feedback-8/out/research-20.md). Чистые функции без
// часов: шаг — один кадр экрана (событие 0x40), его частоту задаёт вызывающий (кадр провинции, кадр оболочки).
//
// М1 — встроенный повтор cVOAButton (libmvos): cVOAButton::Process 0x472f0, ветка 0x40; SetRepeatMode 0x47790 (+0xd4),
//   SetRepeatValues(a, b, c, d) 0x477b0 (+0xd5 a, +0xd9 b, +0xdd c, +0xe1 d), счётчик удержания k (+0xe5), накопитель
//   acc (+0xe9, сотые «сообщения за кадр»). Работает у кнопок «сообщение при нажатии» (+0xb3 = 1): первое сообщение — сразу
//   при нажатии (input/buttons.ts), далее — по кадрам:
//     если !(в фокусе && взведена): k = 0;
//     иначе: если k >= a: kk = min(k, c); если k > c: k = c; acc += b + (kk − a)·(d − b)/(c − a); если acc > 99: сообщение
//            (acc/100 раз — второе слово получатели в Prophecy не читают 📖), acc %= 100;  k += 1.
//   (5, 750, 40, 3000) ✅ эталон 29 из 30 замеров: сообщений = 1 + max(0, F − 5) (F — кадров с взведённой кнопкой).
// М2 — ящик значения cVOValueBox ▲/▼ с разгоном: cVOValueBox::vslot2 0x8080740 на 0x40 (по нажатости кнопок-детей):
//     ни одна не нажата: d = 40, w = 4;
//     нажата: old = w; w −= 1; если old == 0: d = max(1, 9·d/10); w = d/10; шаг = 20/(d + 1) + 1.
//   Кадр нажатия уже уменьшает w — первый шаг на 5-м кадре ✅ эталон (d = 36, 32, 28, … 1; с 40-го кадра +11).
//   Отпускание над кнопкой — ещё ±1 (Notify 0x80806a0) — это обычный щелчок кнопки (b3 = 0), не здесь.

/** Параметры SetRepeatValues(a, b, c, d) cVOAButton. */
export interface AButtonSpec { a: number; b: number; c: number; d: number }
/** Какие кнопки повторяют (метка элемента панели → параметры): bld — cVOBldMIB / cVOBldMen, icon — cVOManIcon (умолчание). */
export type RepeatKind = 'bld' | 'icon';
/** Значения конструктора cVOAButton (libmvos 0x44fb0) — у cVOManIcon (ctor 0x80d5ea0: SetRepeatMode без SetRepeatValues) 📖. */
export const ABUTTON_DEFAULT: AButtonSpec = { a: 4, b: 50, c: 20, d: 10000 }; // число: cVOAButton ctor libmvos 0x44fb0 (+0xd5…+0xe1)
/** cVOBldMIB ctor 0x80e0b00 и cVOBldMen FUN_080f5020: SetRepeatValues(5, 750, 40, 3000) ✅ память эталона (rv у «+»/«−» раба). */
export const ABUTTON_BLD: AButtonSpec = { a: 5, b: 750, c: 40, d: 3000 }; // число: SetRepeatValues 0x80e0b00 / FUN_080f5020
export const REPEAT_SPECS: Readonly<Record<RepeatKind, AButtonSpec>> = { bld: ABUTTON_BLD, icon: ABUTTON_DEFAULT };

export interface AButtonRepeat { k: number; acc: number }
export const abuttonIdle = (): AButtonRepeat => ({ k: 0, acc: 0 });

const CENT = 100; // число: cVOAButton::Process — acc > 99 → сообщение acc/100, acc %= 100

/** Один кадр (0x40) кнопки с повтором: held — в фокусе и взведена. fire — сколько сообщений (0 или 1+; получатели берут «было»). */
export function abuttonFrame(st: AButtonRepeat, held: boolean, spec: AButtonSpec): { st: AButtonRepeat; fire: number } {
  if (!held) return { st: st.k === 0 ? st : { ...st, k: 0 }, fire: 0 };
  let { k, acc } = st, fire = 0;
  if (k >= spec.a) {
    const kk = Math.min(k, spec.c);
    if (k > spec.c) k = spec.c;
    acc += spec.b + Math.trunc(((kk - spec.a) * (spec.d - spec.b)) / (spec.c - spec.a));
    if (acc > CENT - 1) { fire = Math.trunc(acc / CENT); acc %= CENT; }
  }
  return { st: { k: k + 1, acc }, fire };
}

/** Этап 83 (замечание 53): часы кадров 0x40 окна без ограничителя кадра — сколько кадров периода periodUs уложилось в такт dt
 *  (остаток копится: кадры идут по настенному времени, не по вызовам такта). Такт дольше нескольких периодов — столько же
 *  кадров (догон); dt = 0 — ни одного. */
export function clockFrames(accUs: number, dtUs: number, periodUs: number): { frames: number; accUs: number } {
  const acc = accUs + Math.max(0, Math.trunc(dtUs)), frames = Math.floor(acc / periodUs);
  return { frames, accUs: acc - frames * periodUs };
}

export interface ValueBoxHold { d: number; w: number }
/** Ни одна стрелка не нажата: d = 0x28 (+0x2d0), w = 4 (+0x2d4). */
export const valueBoxIdle = (): ValueBoxHold => ({ d: 0x28, w: 4 }); // число: cVOValueBox::vslot2 0x8080740

/** Один кадр (0x40) ящика: pressed — нажата ли его стрелка (▲ или ▼). step — на сколько сдвинуть значение (0 — не на этом кадре);
 *  направление и пределы — у ящика. */
export function valueBoxFrame(st: ValueBoxHold, pressed: boolean): { st: ValueBoxHold; step: number } {
  if (!pressed) { const i = valueBoxIdle(); return { st: st.d === i.d && st.w === i.w ? st : i, step: 0 }; }
  if (st.w !== 0) return { st: { d: st.d, w: st.w - 1 }, step: 0 };
  const d = Math.max(1, Math.trunc((st.d * 9) / 10)); // число: vslot2 0x8080740 (·9/10)
  return { st: { d, w: Math.trunc(d / 10) }, step: Math.trunc(20 / (d + 1)) + 1 }; // число: то же (d/10; 20/(d+1) + 1)
}
