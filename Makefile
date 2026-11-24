.PHONY: dev build lint typecheck test test-e2e backend-dev backend-test docker-dev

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

backend-dev:
	cd backend && uv run uvicorn knowledge_capture.main:app --reload

backend-test:
	cd backend && uv run pytest

docker-dev:
	docker compose -f infra/docker-compose.yml up --build backend
