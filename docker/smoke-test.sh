#!/usr/bin/env bash
# Starts the whole stack from images named turnone-check-api and turnone-check-client, signs in, and removes it again.
# It has its own name, image tag and ports, so a stack you run yourself is left alone.
set -euo pipefail
cd "$(dirname "$0")/.."

export API_PORT=5971 CLIENT_PORT=3971 IMAGE_TAG=smoke-test
compose() { docker compose -p turnone-check --env-file docker/local.env -f docker-compose.yml -f docker-compose.local.yml "$@"; }
finish() {
  code=$?
  if [ $code -ne 0 ]; then compose logs --tail 80 api client; fi
  compose down -v >/dev/null 2>&1
  docker image rm "ghcr.io/mihaim21/turn-one-api:$IMAGE_TAG" "ghcr.io/mihaim21/turn-one-client:$IMAGE_TAG" >/dev/null 2>&1
  exit $code
}
trap finish EXIT

if docker compose --env-file docker/local.env -f docker-compose.yml config | grep -q '^    build:'; then
  echo "docker-compose.yml builds an image. A server only downloads them." && exit 1
fi

for image in turnone-check-api turnone-check-client; do
  found=$(docker run --rm --entrypoint sh "$image" -c \
    'find . -path ./node_modules -prune -o \( -name ".env*" -o -name "appsettings*.json" \) -print')
  if [ -n "$found" ]; then echo "$image holds settings: $found" && exit 1; fi
done

# The names the server's file asks for
docker tag turnone-check-api "ghcr.io/mihaim21/turn-one-api:$IMAGE_TAG"
docker tag turnone-check-client "ghcr.io/mihaim21/turn-one-client:$IMAGE_TAG"
compose up -d --no-build --wait --wait-timeout 180

value() { grep "^$1=" docker/local.env | cut -d= -f2-; }
curl -fsS "http://127.0.0.1:$CLIENT_PORT/" -o /dev/null
answer=$(curl -fsS "http://127.0.0.1:$API_PORT/api/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$(value ADMIN_BOOTSTRAP_EMAIL)\",\"password\":\"$(value ADMIN_BOOTSTRAP_PASSWORD)\"}")
if [[ $answer != *'"token":"ey'* ]]; then echo "The first account can't sign in." && exit 1; fi
echo "The stack starts, the site answers and the first account can sign in."
