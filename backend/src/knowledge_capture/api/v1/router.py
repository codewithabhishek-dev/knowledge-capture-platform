from fastapi import APIRouter

from knowledge_capture.api.v1.endpoints import extension_auth, health, workspaces

api_router = APIRouter()

api_router.include_router(health.router, prefix="/health", tags=["health"])
api_router.include_router(extension_auth.router, prefix="/extension", tags=["extension auth"])
api_router.include_router(workspaces.router, prefix="/workspaces", tags=["workspaces"])
