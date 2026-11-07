#!/bin/sh
set -eu
if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "Docker is unavailable or its daemon is not running." >&2
  exit 1
fi
# The container is disposable and bound only to localhost on an assigned port.
password=$(openssl rand -hex 16)
container=$(docker run -d --rm -e POSTGRES_PASSWORD="$password" -e POSTGRES_DB=asw_test -p 127.0.0.1::5432 postgres:16)
port=$(docker port "$container" 5432/tcp | sed 's/.*://')
echo "Container: $container"
echo "Wait until PostgreSQL is ready, then run:"
echo "TEST_DATABASE_URL='postgresql://postgres:$password@127.0.0.1:$port/asw_test' pnpm test:pg"
echo "Remove it afterwards with: docker stop $container"
