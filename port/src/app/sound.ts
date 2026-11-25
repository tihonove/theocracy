// Связка звука с оболочкой (этап 21): камера вида провинции → слушатель звука (Runner.listener), переходы состояния
// оболочки → звуки интерфейса (SoundModule.ui). Точки оригинала — stages/21-sound/out/events-gap.md §3.
import type { SoundListener, UiSound } from '../core/index.ts';
import { pressedOf } from '../input/index.ts';
import { mapWindow } from '../view/province/index.ts';
import type { ShellState } from './shell.ts';
import { parseWav, wavChannel } from '@loaders/formats/wav.ts';
import { webAudioMixer, type AudioCtx, type DecodedSample, type WebAudioMixer } from '../platform/webaudio.ts';
import { originalSound, type Sound } from '../sound/index.ts';
import type { ModuleRegistry } from '../core/index.ts';

/** wav → отсчёты каналов (загрузчик этапа 2). */
export function decodeWav(bytes: Uint8Array): DecodedSample {
  const w = parseWav(bytes);
  return { rate: w.fmt.sampleRate, channels: Array.from({ length: w.fmt.channels }, (_, i) => wavChannel(w, i)) };
}

/** Звук страницы: микшер WebAudio над файлами игры и реестр с ним (`sound=original` набора модулей). */
export function pageSound(read: (path: string) => Promise<Uint8Array>, context: () => AudioCtx, registry: ModuleRegistry):
  { mixer: WebAudioMixer; registry: ModuleRegistry } {
  const mixer = webAudioMixer({ context, read, decode: decodeWav });
  const make = (): Sound => originalSound({ mixer, lengthUs: f => mixer.lengthUs(f) });
  return { mixer, registry: { ...registry, sound: { ...registry.sound, original: make } } };
}

/** Камера экрана провинции (ProvCam: положение, вид 0/1/2, окно карты с панелью или без); не провинция — null. */
export function soundListenerOf(s: ShellState): SoundListener | null {
  const c = s.prov;
  if (s.screen !== 'game' || !c) return null;
  const w = mapWindow(c.panel);
  return { view: c.viewId, x: c.view.x, y: c.view.y, w: w.w, h: w.h };
}

/** Тянут ли ползунок: окно Settings Realm и провинции (cVOSlider), шкала времени Realm (cVOTime). */
const sliding = (s: ShellState): boolean =>
  !!(s.realmPanels?.settings?.drag || s.windows?.settings?.drag || (s.sliderDrag !== undefined && s.sliderDrag !== null));

/** Звуки интерфейса по переходу оболочки `a` → `b` 📖: кнопка нажата (взведена в фокусе — cVOAButton::Press, libmvos+0x46570;
 *  горячая клавиша не звучит ❓), ползунок начали / перестали тянуть (cVOSlider::vslot2 0x82ceee0), в провинции сменилось
 *  выделение людей на непустое (FUN_081de5d0 команды выбора 0xa…0x10 → button1 таблицы). */
export function soundInput(a: ShellState, b: ShellState): UiSound[] {
  const out: UiSound[] = [];
  if (pressedOf(a.buttons) === null && pressedOf(b.buttons) !== null) out.push({ kind: 'button' });
  const sa = sliding(a), sb = sliding(b);
  if (sa !== sb) out.push({ kind: 'slider', on: sb });
  const ma = a.prov?.selectedMen ?? [], mb = b.prov?.selectedMen ?? [];
  if (b.screen === 'game' && mb.length && (ma.length !== mb.length || mb.some((x, i) => ma[i] !== x))) out.push({ kind: 'select' });
  return out;
}
