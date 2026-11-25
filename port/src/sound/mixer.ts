// Выход модуля звука — команды абстрактному микшеру по каналам серверов (cSoundServerChannel → cSoundChannel_SoftwareMix).
// Реализации: немой (Node, по умолчанию), записывающий (тесты), WebAudio (platform/webaudio.ts — та же форма, слой платформы
// игры не знает и типы ядра не импортирует).

/** Микшер: канал = (сервер, номер). Громкости L, R — 0…256 (cVolume; канал обрезает до 256), мастер — Soundfx 0…255. */
export interface SoundMixer {
  /** Запустить сэмпл на канале с начала (Play/PlayLoop): прежний звук канала снимается. */
  play(srv: number, ch: number, file: string, L: number, R: number, loop: boolean): void;
  /** Новая громкость звучащего канала (cAO::SetVolume → cSoundChannel_SoftwareMix::SetVolume, сползание — у микшера). */
  volume(srv: number, ch: number, L: number, R: number): void;
  /** Остановить канал (cAO::Stop). */
  stop(srv: number, ch: number): void;
  /** Мастер-громкость Soundfx (cSoundCard::SetMasterVolume). */
  master(fx: number): void;
}

/** Немой микшер: ничего не делает (кадр в Node без звука). */
export const muteMixer = (): SoundMixer => ({ play() {}, volume() {}, stop() {}, master() {} });

export type MixerCall =
  | { op: 'play'; srv: number; ch: number; file: string; L: number; R: number; loop: boolean }
  | { op: 'volume'; srv: number; ch: number; L: number; R: number }
  | { op: 'stop'; srv: number; ch: number }
  | { op: 'master'; fx: number };

/** Записывающий микшер (тесты, лаборатория): все вызовы по порядку. */
export function recordingMixer(): SoundMixer & { calls: MixerCall[] } {
  const calls: MixerCall[] = [];
  return {
    calls,
    play(srv, ch, file, L, R, loop) { calls.push({ op: 'play', srv, ch, file, L, R, loop }); },
    volume(srv, ch, L, R) { calls.push({ op: 'volume', srv, ch, L, R }); },
    stop(srv, ch) { calls.push({ op: 'stop', srv, ch }); },
    master(fx) { calls.push({ op: 'master', fx }); },
  };
}
