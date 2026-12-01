# Этап 39 — что запустить и посмотреть

`cd port && npm ci && PORT=5188 npm run dev` → игра **http://localhost:5188/play.html**, лаборатория **http://localhost:5188/**.

Шаги мышью и клавишами — по частям:
- [`how-to-run-a.md`](how-to-run-a.md) — вход в провинцию: работники в своих постройках, строители у школы, копейщики на месте;
- [`how-to-run-b.md`](how-to-run-b.md) — палатка при смене владельца, снятие с работы, кнопка выхода всех, «+» касты;
- [`how-to-run-c.md`](how-to-run-c.md) — выход: подбор предмета, вместимость хижины, рабы, приказ в кадре Escape.

Состояния в лаборатории (12): `fb39-hut-carriers`, `fb39-worker-away`, `fb39-edge-stack`, `fb39-inferiors`, `fb39-school-site`,
`fb39b-owner-tent`, `fb39b-owner-road`, `fb39b-site-8`, `fb39b-farm-inside`, `fb39c-mitem`, `fb39c-hut`, `fb39c-esc-site`.

Браузерные тесты: `cd port && npx playwright test feedback-39 feedback-37-game` (сам поднимает серверы; порт — `E2E_PORT`).
