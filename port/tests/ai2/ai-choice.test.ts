// Этап 44, «Входящие» п. 1 (от этапа 43): переключатель ИИ новой партии на /play.html (src/app/ai-choice.ts) — опция «набор
// страницы» ставится через Option (текст не разбирается как HTML), неизвестный `?ai=` — предупреждение в консоль.
import { describe, expect, it } from 'vitest';
import { aiChoice, applyAiChoice } from '../../src/app/ai-choice.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';

const IMPLS = Object.keys(REGISTRY.ai ?? {}), OPTS = ['original', 'own'];

/** Список-заглушка: опции, значение. */
function fakeSelect() {
  const added: { text: string; value: string }[] = [];
  const sel = { value: '', add: (o: { text: string; value: string }) => { added.push(o); } };
  return { sel: sel as unknown as HTMLSelectElement, added };
}
const option = (text: string, value: string) => ({ text, value }) as unknown as HTMLOptionElement;

describe('переключатель ИИ новой партии', () => {
  it('набор страницы с ai=original, без ?ai= — без опции, значение original, выбора нет', () => {
    const c = aiChoice(PLAY_MODULES, null, IMPLS, OPTS);
    expect(c).toEqual({ pageAi: 'original', extra: null, chosen: null, warning: null });
    const { sel, added } = fakeSelect(), warned: string[] = [];
    expect(applyAiChoice(sel, c, m => warned.push(m), option)).toBeNull();
    expect(sel.value).toBe('original');
    expect(added).toEqual([]);
    expect(warned).toEqual([]);
  });
  it('набор страницы с ИИ не из списка (toy, заглушка) — опция «<ИИ> (набор страницы)» через Option, значение — она', () => {
    const c = aiChoice('economy=original,ai=toy', null, IMPLS, OPTS);
    expect(c.extra).toEqual({ value: 'toy', text: 'toy (набор страницы)' });
    const { sel, added } = fakeSelect();
    applyAiChoice(sel, c, () => {}, option);
    expect(added).toEqual([{ text: 'toy (набор страницы)', value: 'toy' }]);
    expect(sel.value).toBe('toy');
    expect(aiChoice('economy=original', null, IMPLS, OPTS).extra).toEqual({ value: 'stub', text: 'stub (набор страницы)' });
  });
  it('?ai=own — выбор для новой партии и значение списка; неизвестный ?ai= — предупреждение со списком, выбора нет', () => {
    const own = aiChoice(PLAY_MODULES, 'own', IMPLS, OPTS);
    expect(own.chosen).toBe('own');
    const { sel } = fakeSelect();
    expect(applyAiChoice(sel, own, () => {}, option)).toBe('own');
    expect(sel.value).toBe('own');
    const bad = aiChoice(PLAY_MODULES, '<b>x</b>', IMPLS, OPTS);
    expect(bad.chosen).toBeNull();
    expect(bad.warning).toBe(`?ai=<b>x</b>: нет такой реализации ИИ (есть: ${IMPLS.join(', ')})`);
    const f = fakeSelect(), warned: string[] = [];
    expect(applyAiChoice(f.sel, bad, m => warned.push(m), option)).toBeNull();
    expect(warned).toEqual([bad.warning]);
    expect(f.sel.value).toBe('original');
  });
});
