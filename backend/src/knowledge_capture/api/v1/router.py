from fastapi import APIRouter

from knowledge_capture.api.v1.endpoints import (
    accounts,
    captures,
    extension_auth,
    health,
    tags,
    workspaces,
)

api_router = APIRouter()

api_router.include_router(accounts.router, prefix="/accounts", tags=["accounts"])
api_router.include_router(health.router, prefix="/health", tags=["health"])
api_router.include_router(extension_auth.router, prefix="/extension", tags=["extension auth"])
api_router.include_router(workspaces.router, prefix="/workspaces", tags=["workspaces"])
api_router.include_router(captures.router, prefix="/captures", tags=["captures"])
api_router.include_router(tags.router, prefix="/tags", tags=["tags"])
