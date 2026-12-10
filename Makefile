.PHONY: dev build lint typecheck test test-e2e \
	frontend-dev backend-dev backend-test \
	database-revision database-check database-current database-upgrade \
	docker-dev

dev:
	corepack pnpm dev

build:
	corepack pnpm build

lint:
	corepack pnpm lint

typecheck:
	corepack pnpm typecheck

test:
	corepack pnpm test

test-e2e:
	corepack pnpm test:e2e

frontend-dev:
	cd apps/web && corepack pnpm dev

backend-dev:
	cd backend && uv run uvicorn knowledge_capture.main:app --reload

database-revision:
	@if [ -z "$(MESSAGE)" ]; then \
		echo 'Usage: make database-revision MESSAGE="describe the schema change"' >&2; \
		exit 2; \
	fi
	cd backend && uv run alembic revision --autogenerate -m "$(MESSAGE)"

database-check:
	cd backend && uv run alembic check

database-current:
	cd backend && uv run alembic current

database-head:
	cd backend && uv run alembic heads

database-show:
	cd backend && uv run alembic show

database-upgrade:
	cd backend && uv run alembic upgrade head

backend-test:
	cd backend && uv run pytest

docker-dev:
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
