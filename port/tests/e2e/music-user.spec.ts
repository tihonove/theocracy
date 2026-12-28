// Этап 22, критерий 8 — «принеси свою музыку» в сборке «принеси свои» (dist-user/, VITE_GAME_FILES=user; проект build-user):
// на странице игры рядом с экраном загрузки файлов игры — необязательный блок «Музыка»: маленькие синтетические WAV-дорожки
// (номер — из имени: длина не совпадает с манифестом, статус «не совпала (играет)») и .bin+.cue → отчёт; хранятся в настоящей
// IndexedDB — после перезагрузки на месте; «забыть музыку» — пусто. Нет музыки — строка «Музыки нет» один раз.
import { expect, test } from '@playwright/test';

/** WAV 44100 Гц, 16 бит, стерео: n отсчётов тишины. */
function wav(n: number): Buffer {
  const data = n * 4; // число: 2 канала × 2 байта
  const b = Buffer.alloc(44 + data); // число: заголовок WAV — 44 байта
  b.write('RIFF', 0); b.writeUInt32LE(36 + data, 4); b.write('WAVE', 8); b.write('fmt ', 12); // число: поля заголовка RIFF/WAVE
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(44100, 24); // число: PCM, 2 канала, 44100 Гц
  b.writeUInt32LE(44100 * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(data, 40); // число: байт/с, блок, бит
  return b;
}

test('блок «Музыка»: WAV-дорожки и .bin+.cue → отчёт → после перезагрузки на месте; «забыть»', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html');
  await expect(page.locator('#music-block')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#uploader')).toBeVisible(); // файлов игры нет — экран загрузки, блок музыки рядом
  await expect(page.locator('#music-note')).toContainText('No music ('); // ещё ничего не принесено — сказано один раз
  await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 0 of 7');
  await page.locator('#music-pick').setInputFiles([
    { name: 'track02.wav', mimeType: 'audio/wav', buffer: wav(4410) }, // число: 0,1 с
    { name: '03 - Theocracy.wav', mimeType: 'audio/wav', buffer: wav(8820) }, // число: 0,2 с
  ]);
  await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 2 of 7', { timeout: 30_000 });
  await expect(page.locator('#music-last')).toContainText('tracks added: 2');
  await expect(page.locator('#music-tracks tr[data-track="2"]')).toHaveAttribute('data-status', 'bad');
  await expect(page.locator('#music-origin')).toContainText('tracks: 2, 3');
  // образ .bin + .cue: две аудиодорожки (номера 4 и 5 по TOC)
  const cue = 'FILE "disc.bin" BINARY\n  TRACK 01 MODE1/2352\n    INDEX 01 00:00:00\n  TRACK 04 AUDIO\n    INDEX 01 00:00:10\n  TRACK 05 AUDIO\n    INDEX 01 00:00:30\n';
  await page.locator('#music-pick').setInputFiles([
    { name: 'disc.cue', mimeType: 'text/plain', buffer: Buffer.from(cue) },
    { name: 'disc.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(2352 * 60) }, // число: 60 секторов
  ]);
  await expect(page.locator('#music-progress')).toContainText(/done|error/, { timeout: 30_000 });
  // сводка обновляется после записи — ждать её, а не читать сразу (было нестабильно): 2 дорожки + 4 и 5 из образа
  await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 4 of 7', { timeout: 30_000 });
  const afterImage = await page.locator('#music-summary').textContent();
  await page.waitForTimeout(500); // запись в IndexedDB
  await page.reload();
  await expect(page.locator('#music-summary')).toHaveText(afterImage!, { timeout: 30_000 });
  await expect(page.locator('#music-tracks tr[data-track="3"]')).toHaveAttribute('data-status', 'bad');
  await expect(page.locator('#music-note')).toBeHidden(); // музыка есть — не говорит
  await page.locator('#music-forget').click();
  await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 0 of 7');
  expect(errors).toEqual([]);
});
