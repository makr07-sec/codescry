"""codescry optional FastAPI backend.

Serves the public website's admin console: "Login with HelveticLabs" SSO and
admin-gated analytics + payment reporting.
`GET /health` -> {"status":"ok"} is the same canon as web-template.

The desktop app does not use any of this. It stays local-first: no accounts, no
sync, no telemetry (see features.md § 2).
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes.admin import router as admin_router
from app.routes.auth_helvetic import router as auth_router
from app.security import check_session_secret


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    check_session_secret()
    yield


app = FastAPI(title="codescry", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    # The session cookie is sent cross-origin (codescry.app -> api.codescry.app),
    # so credentials must be allowed and the origin list must stay explicit.
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(admin_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
