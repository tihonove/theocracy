#!/usr/bin/env bash
# Проверка манифестов deploy/ по правилам платформы tihonove.dev (GUIDE.md, раздел 3). Этап 65; вызывается и в CI (workflow server).
#   stages/65-cloud-server/src/check-deploy.sh [папка]       — по умолчанию deploy/ в корне репозитория
#   REQUIRE_TAG=1 ...                                         — тег-заглушка PENDING считается ошибкой (перед регистрацией)
# Чем собирать: kubectl kustomize → kustomize build → бинарник из ~/workspace/theocracy/work/65-cloud-server/bin/.
# Вывод kustomize нормализован (2 пробела, ключи по алфавиту), поэтому проверки — построчные по документам.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
DIR="${1:-$ROOT/deploy}"
IMAGE_REPO="ghcr.io/tihonove/theocracy"
HOST="theocracy.tihonove.dev"
ALLOWED_KINDS="Deployment StatefulSet Service Ingress ConfigMap Secret PersistentVolumeClaim CronJob Job Role RoleBinding"

fail=0
err()  { echo "ОШИБКА: $*"; fail=1; }
ok()   { echo "ok: $*"; }
warn() { echo "ВНИМАНИЕ: $*"; }

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
OUT="$TMP/all.yaml"

LOCAL_KUSTOMIZE="$HOME/workspace/theocracy/work/65-cloud-server/bin/kustomize"
if command -v kubectl >/dev/null 2>&1 && kubectl kustomize "$DIR" >"$OUT" 2>"$TMP/err"; then
  ok "собрано: kubectl kustomize"
elif command -v kustomize >/dev/null 2>&1 && kustomize build "$DIR" >"$OUT" 2>"$TMP/err"; then
  ok "собрано: kustomize build"
elif [ -x "$LOCAL_KUSTOMIZE" ] && "$LOCAL_KUSTOMIZE" build "$DIR" >"$OUT" 2>"$TMP/err"; then
  ok "собрано: $LOCAL_KUSTOMIZE build"
else
  [ -s "$TMP/err" ] && cat "$TMP/err"
  echo "ОШИБКА: kustomize не собрал $DIR (или нет ни kubectl, ни kustomize)"; exit 1
fi

# Разрезать на документы: doc-N.yaml.
awk -v d="$TMP" 'BEGIN{n=0; f=d"/doc-0.yaml"} /^---$/{n++; f=d"/doc-" n ".yaml"; next} {print > f}' "$OUT"
DOCS=("$TMP"/doc-*.yaml)

kind_of() { sed -n 's/^kind: //p' "$1"; }
name_of() { awk '/^metadata:/{m=1;next} m&&/^  name: /{print $2; exit} /^[^ ]/{m=0}' "$1"; }

# 1. namespace нигде не указан (Flux проставляет сам).
if grep -nE '^[[:space:]]*namespace:' "$OUT"; then err "в манифестах есть namespace:"; else ok "namespace: нет"; fi

# 2. Только разрешённые виды объектов (без кластерных).
deploys=0; pvcs=0; ingresses=0
for f in "${DOCS[@]}"; do
  k="$(kind_of "$f")"; n="$(name_of "$f")"
  case " $ALLOWED_KINDS " in *" $k "*) ok "объект $k/$n";; *) err "запрещённый вид объекта: $k/$n";; esac
  case "$k" in
    Deployment|StatefulSet)
      deploys=$((deploys+1))
      r="$(sed -n 's/^  replicas: //p' "$f")"
      [ "$r" = "1" ] && ok "$k/$n: 1 реплика" || err "$k/$n: replicas='$r', нужно ровно 1 (SQLite)"
      grep -q '^        readinessProbe:' "$f" && ok "$k/$n: readinessProbe есть" || err "$k/$n: нет readinessProbe"
      # resources у каждого контейнера: число контейнеров = число блоков resources с requests и limits.
      c="$(grep -cE '^      - (.*: .*|[a-zA-Z]+:)$' <(awk '/^    spec:/{s=1} s&&/^      containers:/{c=1;next} c&&/^      [a-zA-Z]/{c=0} c' "$f") || true)"
      rq="$(grep -c '^          requests:' "$f" || true)"; lm="$(grep -c '^          limits:' "$f" || true)"
      if [ "$c" -ge 1 ] && [ "$rq" -ge "$c" ] && [ "$lm" -ge "$c" ]; then ok "$k/$n: resources (requests и limits) у всех $c контейнеров"
      else err "$k/$n: resources не у всех контейнеров (контейнеров $c, requests $rq, limits $lm)"; fi
      ;;
    PersistentVolumeClaim)
      pvcs=$((pvcs+1))
      grep -q '^  storageClassName: local-path$' "$f" && ok "PVC/$n: local-path" || err "PVC/$n: storageClassName не local-path"
      ;;
    Ingress)
      ingresses=$((ingresses+1))
      grep -q "^  - host: $HOST\$" "$f" && ok "Ingress/$n: host $HOST" || err "Ingress/$n: нет правила для $HOST"
      grep -qE "^    - $HOST\$" "$f" && ok "Ingress/$n: $HOST в tls.hosts" || err "Ingress/$n: $HOST нет в tls.hosts"
      grep -q 'secretName:' "$f" && err "Ingress/$n: secretName в tls не нужен (сертификат платформы)" || ok "Ingress/$n: без secretName"
      ;;
    Secret)
      grep -q 'ENC\[AES256_GCM' "$f" || err "Secret/$n не зашифрован sops"
      ;;
  esac
done
[ "$deploys" -eq 1 ] && ok "ровно одна рабочая нагрузка" || err "рабочих нагрузок $deploys, нужна одна"
[ "$pvcs" -ge 1 ] && ok "PVC под базу есть" || err "нет PVC под базу"
[ "$ingresses" -ge 1 ] || err "нет Ingress"

# 3. Образ: ghcr.io/tihonove/theocracy:<неизменяемый тег>, не latest.
mapfile -t images < <(sed -n 's/^ *image: //p' "$OUT")
[ "${#images[@]}" -ge 1 ] || err "нет ни одного image:"
for im in "${images[@]}"; do
  tag="${im##*:}"; repo="${im%:*}"
  if [ "$repo" != "$IMAGE_REPO" ] || [ "$tag" = "$im" ]; then err "образ '$im' — ожидался $IMAGE_REPO:<тег>"; continue; fi
  if [ "$tag" = "latest" ]; then err "тег latest запрещён"
  elif [ "$tag" = "PENDING" ]; then
    if [ "${REQUIRE_TAG:-0}" = "1" ]; then err "тег — заглушка PENDING (нужен настоящий: kustomize edit set image app=$IMAGE_REPO:<sha8>)"
    else warn "тег — заглушка PENDING: до регистрации проекта проставить настоящий (см. out/ops.md)"; fi
  elif [[ "$tag" =~ ^[0-9a-f]{8}$ ]]; then ok "образ $im"
  else err "тег '$tag' — ожидались 8 знаков SHA"; fi
done

if [ "$fail" -ne 0 ]; then echo "ИТОГ: манифесты НЕ прошли проверку"; exit 1; fi
echo "ИТОГ: манифесты в порядке"
