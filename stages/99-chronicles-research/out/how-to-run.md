# Этап 99 — что посмотреть

Запускать нечего: этап исследовательский, код порта не менялся.

- **Читать:** `stages/99-chronicles-research/out/research.md` — первая страница («Выжимка для человека») читается отдельно.
  Итог: **средне, примерно 8 этапов, 7–10,5 дней работы этапов** (4,5–7 календарных при двух потоках).
- Подробности: `out/parts/1…5-*.md`; неизвестное и несверенное — `out/assumptions.md`; вердикт — `out/validation.md` (5 из 5).
- **Кадры оригинала** (не в git): `~/workspace/theocracy/work/99-chronicles-research/frames/*.png` — экран выбора (`c01`),
  легенда и провинция сценария 1 (`c04`, `c05`), поражение (`c09`), Realm сценария 7 (`c14`). Хеши — `out/frames-manifest.sha256`.
- Переснять кадры (короткий прогон эталона, только под блокировкой):
  `ORACLE_LOCK_TIMEOUT=7200 ~/workspace/theocracy/stages/0-oracle/out/lock sh stages/99-chronicles-research/src/oracle-frames.sh`.
- Расшифровать тексты сценариев к себе (в git не кладутся): `python3 stages/99-chronicles-research/src/decrypt_texts.py`.
