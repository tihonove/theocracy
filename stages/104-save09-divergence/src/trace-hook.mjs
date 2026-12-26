// Хук Node для журнала ГСЧ порта: алиас @loaders + вставка в core/random.ts вызова globalThis.__rng(r) после каждого шага.
import { resolve as aliasResolve } from './alias-hook.mjs';
export const resolve = aliasResolve;
export async function load(url, ctx, next) {
  const m = await next(url, ctx);
  if (url.endsWith('/port/src/economy/men.ts')) { // каста и племя создаваемого — в метку вызова
    const s = String(m.source), a = '  const { dir, food } = dirAndFood(ctx);';
    if (!s.includes(a)) throw new Error('men.ts: createMan изменился');
    return { ...m, source: s.replace(a, '  globalThis.__man = `каста ${caste} племя ${tribe} пров ${st.save.game.realm.provinces.items.indexOf(p)}`;\n' + a + ' globalThis.__man = null;') };
  }
  if (!url.endsWith('/port/src/core/random.ts')) return m;
  const src = String(m.source), at = '  return r.x;\n';
  if (!src.includes(at)) throw new Error('random.ts: rngNext изменился');
  return { ...m, source: src.replace(at, '  globalThis.__rng?.(r);\n' + at) };
}
