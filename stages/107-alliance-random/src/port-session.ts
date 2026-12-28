// Порт, вся страница без браузера (AppSession, шаг времени страницы, 60 Гц): слот → клавиши скорости → исход. Как port-speed.ts,
// но через настоящий ввод оболочки. node --import ./register.mjs port-session.ts <сохранение> <суток> <союзник> <web|classic> <k0:D:E:k1 | k>…
import { readFileSync } from 'node:fs';
import { AppSession } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { muteMusicPlayer } from '../../../port/src/sound/index.ts';

const [file, nDays, allyS, mode, ...cases] = process.argv.slice(2);
const bytes = new Uint8Array(readFileSync(file)), KEY: Record<number, number> = { 1: 0xd, 50: 0x19, 100: 0x18 }, ally = +allyS;
for (const c of cases) {
  const app: any = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore(), muteMusicPlayer(), { mode: mode as any, paceClock: () => 0 });
  await app.importSave(bytes, 0); await app.loadAtStart(0); await app.settled();
  for (let i = 0; i < 5; i++) app.tick(16667);
  const g = app.game.state.save.game, d0 = g.realm.day, a = c.split(':').map(Number);
  const key = (k: number) => app.input({ kind: 'key', code: k, qualifier: 0 });
  key(KEY[a[0]]);
  let done = a.length === 1, waited = 0, stuck = 0, last = d0, steps: string[] = [], own = g.realm.provinces.items.map((p: any) => p.owner);
  const ann: string[] = [], war: string[] = [];
  for (let f = 0; f < 60 * 300 && g.realm.day - d0 < +nDays; f++) {
    if (!done && g.realm.day - d0 >= a[1]) { waited += 16667; if (waited >= a[2] * 1000) { key(KEY[a[3]]); done = true; } }
    const b = g.realm.day, w = g.tribes[0].relation[ally];
    app.tick(16667); await app.settled();
    if (g.realm.day - b > 1) steps.push(`${b - d0}×${g.realm.day - b}`);
    g.realm.provinces.items.forEach((p: any, i: number) => { if (own[i] === ally && p.owner === 0) ann.push(`${g.realm.day - d0}:${i}`); own[i] = p.owner; });
    if (w !== 1 && g.tribes[0].relation[ally] === 1) war.push(String(g.realm.day - d0));
    if (g.realm.day !== last) { last = g.realm.day; stuck = 0; }
    else if (++stuck > 90) { key(0x48); app.tick(16667); await app.settled(); key(KEY[done ? a[a.length - 1] : a[0]]); stuck = 0; } // письмо — Enter, затем снова скорость
  }
  console.log(`${mode} ${c}: сутки ${g.realm.day - d0}, ГСЧ ${app.game.state.rng.main.count}\n  передачи: ${ann.join(' ')}\n  война: ${war.join(' ') || 'нет'}\n  кадры монитора с >1 суток: ${steps.slice(0, 6).join(' ')}`);
}
