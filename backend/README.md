# Knowledge Capture Platform - Backend

FastAPI-based backend for the Knowledge Capture Platform.

## Development Setup

### Prerequisites

- Python 3.12+
- uv (Python package manager)

### Installation

```bash
cd backend
uv sync
```

### Running the Development Server

```bash
uv run uvicorn knowledge_capture.main:app --reload
```

The API will be available at:
- http://localhost:8000/api/v1/docs (Swagger UI)
- http://localhost:8000/api/v1/redoc (ReDoc)
- http://localhost:8000/health (Health check)

### Environment Variables

Create a `.env` file in the `backend` directory:

```env
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/knowledge_capture
SUPABASE_URL=your-supabase-url
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SECRET_KEY=your-secret-key
EXTENSION_CLIENTS={}
ALLOWED_HOSTS=["http://localhost:3000"]
```

The backend uses the publishable key to initialize its Supabase client.
Supabase Auth validates user access tokens; the service-role key is not used
for ordinary user-token verification and must remain server-only.
If an API request returns `503` with `Supabase Auth is unavailable`, the API
logs a safe failure category (upstream status or transport exception type),
never the access token, key, URL, or upstream error body. Check those API logs,
confirm `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are set for the same
Supabase project, and restart/recreate the API process after changing them.
`SECRET_KEY` signs short-lived extension access JWTs. Set `EXTENSION_CLIENTS`
to a JSON object mapping each Chrome extension ID to its exact
`chrome.identity.getRedirectURL()` callback before allowing extension
authorization. For local development, load the unpacked extension and use its
generated ID in both values.

### Database Migrations

Alembic uses the `alembic/` directory (including `alembic/versions/`) configured
by `alembic.ini`. The separate `migrations/` directory is not referenced by this
configuration. The application manages its own tables in the default schema;
Supabase manages `auth.users`, which must
already exist with a UUID `id` before the application migration is applied.
Alembic preserves the foreign key to `auth.users.id` but excludes the `auth`
schema from migration ownership.

The models use PostgreSQL UUID generation (`gen_random_uuid()`), generated
`tsvector` search data, and GIN indexes. PostgreSQL 13 or later provides
`gen_random_uuid()` without an extension; the other features are built in, so
these models do not require a `CREATE EXTENSION` migration.

```bash
# Create a new migration
uv run alembic revision --autogenerate -m "description"

# Apply migrations
uv run alembic upgrade head
```

### Testing

```bash
# Run all tests
uv run pytest

# Run with coverage
uv run pytest --cov=src/knowledge_capture

# Run specific test file
uv run pytest tests/api/test_health.py
```

### Code Quality

```bash
# Lint
uv run ruff check .

# Format
uv run ruff format .

# Type check
uv run mypy src
```

## Project Structure

```
backend/
├── src/
│   └── knowledge_capture/
│       ├── __init__.py
│       ├── main.py              # FastAPI app entry point
│       ├── api/
│       │   └── v1/
│       │       ├── router.py    # API router
│       │       └── endpoints/   # API endpoints
│       ├── core/
│       │   └── config.py        # Configuration settings
│       ├── db/
│       │   └── session.py       # Database session management
│       ├── models/              # SQLAlchemy models
│       ├── schemas/             # Pydantic schemas
│       ├── repositories/        # Data access layer
│       └── services/            # Business logic
├── alembic/
│   ├── versions/                # Migration files
│   ├── env.py                   # Alembic environment
│   └── script.py.mako           # Migration template
├── alembic.ini                  # Alembic configuration
├── tests/
│   ├── unit/                    # Unit tests
│   ├── integration/             # Integration tests
│   ├── api/                     # API tests
│   └── security/                # Security tests
├── Dockerfile
├── .dockerignore
├── pyproject.toml
├── uv.lock
├── .python-version
└── README.md
```

## Dependencies

### Production
- **FastAPI** - Modern web framework
- **Uvicorn** - ASGI server
- **SQLAlchemy** - ORM
- **Alembic** - Database migrations
- **psycopg** - PostgreSQL driver
- **Pydantic Settings** - Configuration management
- **PyJWT** - JWT handling
- **Cryptography** - Cryptographic primitives
- **httpx** - HTTP client

### Development
- **pytest** - Testing framework
- **pytest-asyncio** - Async testing support
- **pytest-cov** - Coverage reporting
- **ruff** - Linting and formatting
- **mypy** - Static type checking
