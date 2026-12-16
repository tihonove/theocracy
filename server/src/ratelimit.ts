// Ограничение частоты: «ведро с жетонами» на ключ (IP или аккаунт). Память ограничена.
import type { RateRule } from './config.ts';

interface Bucket {
  tokens: number;
  at: number;
}

export type RateDecision = { ok: true } | { ok: false; retryAfterSec: number };

export class RateLimiter {
  readonly rule: RateRule;
  readonly maxEntries: number;
  #now: () => number;
  #buckets = new Map<string, Bucket>();
  #perMs: number;

  constructor(rule: RateRule, maxEntries: number, now: () => number) {
    this.rule = rule;
    this.maxEntries = maxEntries;
    this.#now = now;
    this.#perMs = rule.perMinute / 60_000;
  }

  get size(): number {
    return this.#buckets.size;
  }

  #level(b: Bucket, now: number): number {
    return Math.min(this.rule.burst, b.tokens + Math.max(0, now - b.at) * this.#perMs);
  }

  /** Списывает один жетон; нет жетона — отказ и через сколько секунд повторить. */
  take(key: string): RateDecision {
    const now = this.#now();
    const old = this.#buckets.get(key);
    const tokens = old ? this.#level(old, now) : this.rule.burst;
    if (old) this.#buckets.delete(key); // переставить в конец: порядок Map = давность обращения
    if (tokens < 1) {
      this.#buckets.set(key, { tokens, at: now });
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((1 - tokens) / this.#perMs / 1000)) };
    }
    this.#buckets.set(key, { tokens: tokens - 1, at: now });
    if (this.#buckets.size > this.maxEntries) this.#evict();
    return { ok: true };
  }

  /** Удаляет полные (давно простаивающие) вёдра. */
  sweep(): void {
    const now = this.#now();
    for (const [k, b] of this.#buckets) {
      if (this.#level(b, now) >= this.rule.burst) this.#buckets.delete(k);
    }
  }

  /** Переполнение: выбрасываем самые давние вёдра (они в начале Map). */
  #evict(): void {
    for (const k of this.#buckets.keys()) {
      if (this.#buckets.size <= this.maxEntries) break;
      this.#buckets.delete(k);
    }
  }
}
