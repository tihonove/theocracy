// Этап 106: Worker сайта https://theocracy.tihonove.dev. Файлы сайта Cloudflare отдаёт сам, не запуская этот код. Сюда доходит только
// то, чего среди файлов нет, — пути сервера облачных сохранений (/v1/*, /healthz): отдаём прежнему серверу, как пришло. Этот fetch
// не зацикливается: Worker стоит на маршруте (routes в wrangler.jsonc), и запрос к своему же адресу уходит на сервер из записи DNS.
export default { fetch: (request: Request): Promise<Response> => fetch(request) };
