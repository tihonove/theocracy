# Этап 67 — что запустить и посмотреть

> С 2026-12-27 основной адрес сайта — https://theocracy.tihonove.dev/ (`stages/106-release-prep/out/cloudflare.md`); ниже — прежний, на GitHub Pages.

Устройство и правила — [`research.md`](research.md); отличия — [`differences.md`](differences.md); допущения —
[`assumptions.md`](assumptions.md). Команды — из корня репозитория, если не сказано иначе. Нужен Node ≥ 26 (сервер облака).

## 1. Без входа (как раньше)
`http://localhost:5180/play.html` (окно `play`) или сайт: под кадром блок «Облачные сохранения» с кнопкой
«Войти через Google». Пока её не нажать, страница не обращается ни к облаку, ни к Google.

## 2. Локально, без настоящего Google (отладочный вход дев-сервера)
Три процесса — подставной Google и сервер облака этапа 65 (база в памяти), дев-сервер порта с адресом облака и отладочным входом:
```sh
(cd server && DEV_IDP_PORT=5193 DEV_IDP_HOST=127.0.0.1 node scripts/dev-idp.ts) &
(cd server && PORT=5192 HOST=127.0.0.1 DB_PATH=:memory: GOOGLE_JWKS_URL=http://127.0.0.1:5193/certs node src/main.ts) &
(cd port && VITE_CLOUD_API=http://localhost:5192 VITE_CLOUD_DEV_IDP=http://127.0.0.1:5193 npx vite --port 5230 --strictPort)
```
Открыть `http://localhost:5230/play.html` (или `?classic`) → «Войти через Google» → браузер спросит `sub` (имя
тестового аккаунта, например `dev-user-1`) → «вход выполнен · синхронизировано: …». Второе «устройство» — другой профиль
браузера или окно инкогнито с тем же `sub`: сохранить в игре в слот на первом → на втором открыть Load (или «Синхронизировать»).
Другой `sub` — другой аккаунт. Отладочный вход есть только на дев-сервере (`import.meta.env.DEV`) и только с `VITE_CLOUD_DEV_IDP`;
в сборки сайта не попадает (проверяют `tests/build.test.ts`, `tests/pages-build.test.ts`). Без `VITE_CLOUD_DEV_IDP` кнопка
грузит настоящий скрипт Google (локально — к боевому Client ID; работает только с origin из списка Google Console, §4).
Остановить — свои процессы по PID (`kill %1 %2` в той же оболочке).

## 3. Тесты
Из `port/`:
```sh
npx vitest run tests/platform/cloud-sync.test.ts tests/platform/cloud-privacy.test.ts tests/cloud-saves.test.ts   # против настоящего сервера этапа 65 (поднимают сами)
npx vitest run tests/build.test.ts tests/pages-build.test.ts tests/privacy-page.test.ts tests/boundaries.test.ts
npx playwright test -c playwright.cloud67.config.ts     # e2e облака: дев-сервер 5230 + сервер 5192 + подставной Google 5193 (поднимает сам); заглушка GIS
npx playwright test -c playwright.pages58.config.ts     # сайт под /theocracy/ (тяжёлый; блок облака — в полном пути Chromium)
npm run check -- --maxWorkers=2                         # полный набор; покрытие облака ≥ 90 % строк — порог в vitest.config.ts
```
Тесты облака на боевой сервер не ходят. Тесты на настоящих сохранениях человека (`~/workspace/theocracy/work/human-saves/`, не в
git) — vitest «настоящие сохранения человека» и e2e «настоящее сохранение 2,66 МБ»; без каталога (CI) пропускаются.

## 4. Шаги для человека (настоящий Google)
**Google Console** (проект с Client ID `936100227183-…`, «APIs & Services → Credentials → OAuth 2.0 Client ID»), раздел
**Authorized JavaScript origins** должен содержать:
- `https://tihonove.github.io` (сайт; путь `/theocracy/` в origin не пишется);
- `http://localhost:5180` (окно `play`);
- `http://localhost` (Google требует для localhost и этот вариант без порта).
Redirect URI не нужны (кнопка GIS отдаёт ID-токен в странице). Изменения в Console вступают в силу через несколько минут.

**Проверка входа** — на `https://tihonove.github.io/theocracy/play.html`, затем на `http://localhost:5180/play.html`:
1. «Войти через Google» → появляется кнопка Google → нажать, выбрать аккаунт → в блоке «вход выполнен · синхронизировано: <время>».
2. Перезагрузить страницу, закрыть и открыть браузер — вход на месте, кнопку Google нажимать не нужно.
3. **Два устройства:** на первом начать Prophecy и сохранить в слот (Save) → на втором (другой браузер или телефон, тот же
   аккаунт Google) войти → открыть Load: сохранение там, загружается. Сайт и `localhost:5180` — разные хранилища браузера, их
   тоже можно считать двумя устройствами.
4. **Конфликт** (по желанию): сохранить в один слот на обоих устройствах, не синхронизируя между ними (второе — без сети),
   затем «Синхронизировать» → в блоке «Слот N: конфликт», кнопки «Оставить мою» / «Взять из облака».
5. **Выход:** «Выйти» → снова кнопка «Войти через Google»; сохранения в браузере на месте.
6. **Удаление аккаунта:** «Удалить аккаунт и сохранения на сервере» → подтверждение → кнопка входа; на другом устройстве при
   следующей сверке — «вход истёк — войдите снова»; локальные сохранения везде на месте.

**Кнопка Google пишет `origin_mismatch`** (или «доступ заблокирован», «400: origin_mismatch» во всплывающем окне): адрес страницы
не в списке Authorized JavaScript origins. Добавить точный origin (схема + хост + порт, без пути и без «/» в конце), подождать
несколько минут, обновить страницу. Если ошибка не от Google, а в блоке «сервер облака не принимает запросы с этого адреса
страницы» — это `403` сервера (CORS этапа 65 пускает только `https://tihonove.github.io`, `http://localhost:*`, `http://127.0.0.1:*`).

## 5. Строка для «Вопросов человеку» (sprint-7)
> Этап 67 (облачные сохранения): настоящий вход Google без вас не проверить. Проверьте, что в Google Console у Client ID
> `936100227183-…` в «Authorized JavaScript origins» есть `https://tihonove.github.io`, `http://localhost:5180` и `http://localhost`,
> и попробуйте вход и два устройства по шагам `stages/67-cloud-client/out/how-to-run.md` §4. По умолчанию считаем, что origins
> заданы как в этом списке; если кнопка пишет `origin_mismatch` — добавьте origin, код менять не нужно.
