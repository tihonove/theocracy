# Этап 102 — как посмотреть лаунчер (черновик захода 1)

## Запустить
- Файлы с сервера (состояние «готово»): `cd port && npx vite --port 5550` → <http://localhost:5550/> (лаборатория — `/?lab`).
- Принеси свои (нет файлов, импорт, ошибки): `cd port && VITE_GAME_FILES=user npx vite --port 5551` → <http://localhost:5551/>;
  показ состояний без настоящего импорта — `?demo=checking|need-files|importing|importing-expand|error-not-game|error-incomplete|error-quota|error-storage`;
  язык — `?lang=en` или переключатель.
- Сайт как на Pages: `cd port && npm run build:pages && npm run preview:pages` → <http://localhost:5188/theocracy/>.

## Снимки — `~/workspace/theocracy/work/102-launcher/` (не в git)
Пересоздать: `node stages/102-launcher/src/shots.ts` (поднимает дев-серверы 5550/5551 сам; `--reuse` — уже подняты).
Имена `<состояние>-<wide|phone>-<ru|en>.png` (широкий 1440×900, телефон 390×844):
checking, need-files, importing, importing-expand, error-not-game, error-incomplete, error-quota, error-storage, ready,
ready-continue (свой .tsg в слот 1), sections-open (все разделы раскрыты, страница целиком), need-files-sections (то же, режим user);
по-английски — need-files, ready-continue.

## Проверки
- Юнит: `cd port && npx vitest run tests/launcher-state.test.ts` (автомат, адреса, словарь ru/en).
- e2e: `cd port && E2E_PORT=5552 npx playwright test -c playwright.launcher102.config.ts` (проекты server и user).
- Pages: `cd port && E2E_PORT=5556 npx playwright test -c playwright.pages58.config.ts`.

## Если пропали сохранения (замечание 64)
Сохранения живут в браузере, в IndexedDB `theocracy-saves` своего сайта (адрес сайта, не вкладки): выкладка новой сборки их не трогает
(проверено e2e `deploy64-saves.spec.ts`: старая сборка → сохранения → три выкладки → всё на месте).
- **Не очищайте данные сайта** («Очистить историю / cookies и данные сайтов» для tihonove.github.io) — это и есть ваши сохранения.
- **Скачать все сохранения:** лаунчер → «Сохранения» → «Скачать все сохранения (.zip)»; или на странице игры (`play.html`) под кадром —
  «скачать все сохранения (.zip)». Работает без файлов игры и при ошибке загрузки игры. В архиве — `saveNN.tsg` (слоты 1–10) и
  `cloud-backup/saveNN.tsg` (копии, заменённые версией из облака). Вернуть слот — «Положить свой .tsg» на лаунчере.
- **Если игра пишет «Сохранение … НЕ записано»** (красная полоса поверх кадра): нажмите «Скачать текущую партию (.tsg)» — партия
  берётся из памяти вкладки, мимо хранилища; при нехватке места — удалите ролики/музыку и сохраните ещё раз. Вкладку с партией не закрывайте,
  пока не скачали.
- **Запасной путь — DevTools:** F12 → Application (Приложение) → Storage → IndexedDB → `theocracy-saves` → `files`: ключи `save/save00.tsg`
  … `save/save09.tsg` (слоты 1–10). Скачать значение из DevTools нельзя, но можно в консоли:
  ```js
  const db = await new Promise(r => { const q = indexedDB.open('theocracy-saves'); q.onsuccess = () => r(q.result); });
  const s = db.transaction('files').objectStore('files');
  for (const k of await new Promise(r => { const q = s.getAllKeys(); q.onsuccess = () => r(q.result); })) {
    const v = await new Promise(r => { const q = db.transaction('files').objectStore('files').get(k); q.onsuccess = () => r(q.result); });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([v])); a.download = k.replace(/\//g, '_'); a.click();
  }
  ```
- Сохранения, «сделанные» в старой сборке после первого отказа записи (до починки ошибка не показывалась, и все следующие сохранения
  вкладки молча не выполнялись), не записаны нигде — их не вернуть; записанные до отказа — на месте.
