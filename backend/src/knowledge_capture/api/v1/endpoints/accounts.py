"""Account lookup for the password-reset screen."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from knowledge_capture.core.rate_limit import limit_by_client_address
from knowledge_capture.db.session import get_db
from knowledge_capture.schemas.account import AccountExistsRequest, AccountExistsResponse
from knowledge_capture.services.accounts import account_exists

router = APIRouter()

# Public and answers "does this email have an account?", so it can be used to probe addresses.
# That is accepted for the reset screen (it must tell people to register); the tight per-address
# limit (per minute) keeps bulk probing slow. A person resetting a password needs one or two calls.
exists_by_address = limit_by_client_address(10)


@router.post(
    "/exists",
    response_model=AccountExistsResponse,
    dependencies=[Depends(exists_by_address)],
)
async def check_account_exists(
    request: AccountExistsRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccountExistsResponse:
    return AccountExistsResponse(exists=await account_exists(db, request.email))
