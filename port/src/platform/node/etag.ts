// Только node (этап 56): манифесты /game/ и /music/ с ETag — повторный старт сверяет копию с манифестом запросом
// «If-None-Match» и получает 304 без тела (манифест файлов игры ~750 КБ). Cache-Control: no-cache — браузер всегда спрашивает.
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const etagOf = (text: string): string => `"${createHash('sha256').update(text).digest('hex').slice(0, 32)}"`; // число: знаков хеша в ETag

/** Отдать текст манифеста с ETag; совпал If-None-Match — 304 без тела. */
export function sendManifest(req: IncomingMessage, res: ServerResponse, text: string, type: string, etag: string = etagOf(text)): void {
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'no-cache');
  if (req.headers?.['if-none-match'] === etag) { res.statusCode = 304; res.end(); return; }
  res.setHeader('Content-Type', type);
  res.end(text);
}
