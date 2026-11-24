# API contract

The backend currently exposes only health checks:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Process health |
| `GET` | `/api/v1/health` | Versioned health check |
| `GET` | `/api/v1/health/ready` | Scaffold readiness response |

Interactive API documentation is served at `/api/v1/docs` and ReDoc at
`/api/v1/redoc`. No workspace, item, search, or authentication API contracts
have been implemented yet.
