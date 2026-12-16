# Сервер облачных сохранений Theocracy (этап 65). Контекст сборки — server/.
# Рантайм без зависимостей: node:http, node:sqlite, node:crypto; Node сам снимает типы — сборки нет, npm ci не нужен.
# В образ попадают только package.json и src/ (см. .dockerignore). Многоплатформенная сборка — workflow server.
# Базовый образ — официальный node из публичного зеркала ECR: Docker Hub анонимным запросам с раннеров отвечает 429.
FROM public.ecr.aws/docker/library/node:26-alpine

# Непривилегированный пользователь: в образе node он уже есть с UID/GID 1000 (тот же UID — в deploy/deployment.yaml).
WORKDIR /app
COPY --chown=1000:1000 package.json ./
COPY --chown=1000:1000 src/ ./src/

# База SQLite (+ WAL) — в /data, в кластере это PVC.
RUN mkdir -p /data && chown 1000:1000 /data
VOLUME ["/data"]

ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    DB_PATH=/data/theocracy.db

USER 1000:1000
EXPOSE 8080

# exec-форма: node — PID 1 и сам получает SIGTERM (корректное закрытие базы).
CMD ["node", "src/main.ts"]
