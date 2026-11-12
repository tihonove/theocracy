// Бит выделения человека cMan +0xf8 (бит 7, FUN_081c04xx / FUN_081c0570) пишется в .tsg как есть (поле unkF8, u16
// +0xf8 — cMan save 📖). Запись эталона (stages/6-shell/src/port_saves.py selbit): oracle/s0-start@X → своя провинция →
// рамка по окну карты (люди выделены — кадр selected.png) → Escape → Realm → Save. Вопрос: остаётся ли бит в файле?
// Порт держит выделение в оболочке (ShellState.prov) и в GameState его не пишет — сверка показывает, совпадает ли это.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSave, type Man } from '../src/core/index.ts';
import { workDir, workFile } from './lib/data.ts';

const all = (s: ReturnType<typeof readSave>): Man[] => s.game.realm.provinces.items.flatMap(p => p.men.flatMap(l => [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]));

describe('бит выделения cMan +0xf8 в .tsg эталона', () => {
  it('выделили людей в провинции, вышли в Realm, сохранили: бит 7 снят у всех (выход из провинции снимает выделение)', () => {
    const q = join(workDir(), '6-shell/selbit/Q.tsg');
    if (!existsSync(q)) throw new Error(`нет ${q} — пересоздать: python3 -I stages/6-shell/src/port_saves.py selbit`);
    const Q = readSave(new Uint8Array(readFileSync(q)));
    const X = readSave(workFile('5-core/saves/s0-start/X.tsg'));
    expect(all(Q).filter(m => m.unkF8 & 0x80).length).toBe(0);
    expect(all(X).filter(m => m.unkF8 & 0x80).length).toBe(0);
  });
});
