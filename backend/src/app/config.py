"""Runtime configuration from environment variables."""

from pydantic_settings import BaseSettings, SettingsConfigDict

# Public (it is in this repo), so the server refuses to start with it.
DEV_SESSION_SECRET = "dev-only-insecure-secret-change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    cors_origins: str = "http://localhost:5173,tauri://localhost,capacitor://localhost"
    supabase_url: str = ""
    supabase_key: str = ""

    # Public website origin — where the OAuth flow returns the browser to.
    app_base_url: str = "http://localhost:5173"

    # SQLite file backing the admin console (users, sessions, events, payments).
    # The desktop app never touches this; it has its own local DB.
    admin_db_path: str = "codescry-admin.db"

    # Signs OAuth state and session cookies. MUST be set to a random value of at
    # least 32 characters: startup fails on a weak one (security.py).
    session_secret: str = DEV_SESSION_SECRET
    # Local development only: start even though session_secret is weak.
    dev_allow_weak_session_secret: bool = False
    session_max_age_seconds: int = 14 * 24 * 3600  # 14 days
    session_cookie_name: str = "cs_session"
    # Set to ".codescry.app" so the cookie set by api.codescry.app is readable
    # by codescry.app. Empty = host-only cookie (correct for localhost).
    session_cookie_domain: str = ""
    session_cookie_secure: bool = True

    # HelveticOAuth ("Login with HelveticLabs") — the only login method.
    helveticoauth_client_id: str = ""
    helveticoauth_client_secret: str = ""
    helveticoauth_base_url: str = "https://helveticlabs.org"
    helveticoauth_api_base_url: str = "https://api.helveticlabs.org"
    helveticoauth_redirect_uri: str = ""
    helveticoauth_scope: str = "openid email profile"

    # How many reverse proxies sit in front of this server (Caddy = 1). The
    # rate limiter on the unauthenticated sign-in routes uses this to find the
    # caller's real address: our proxy appends the peer it saw to the end of
    # X-Forwarded-For, so the value this many entries from the right is the
    # last one we can trust. 0 ignores the header and keys on the socket peer.
    # Never set it higher than the number of proxies you actually run — entries
    # further left are client-supplied and can be forged to dodge the limit.
    trusted_proxy_hops: int = 0

    # Comma-separated emails always granted admin. Leave empty to rely on the
    # bootstrap rule instead (the first account ever created becomes admin).
    admin_emails: str = ""

    # Plausible Stats API — the admin console reports the website analytics the
    # landing page already sends (PRIVACY.md "The website"). Server-side only:
    # the API key must never be exposed to the browser. Unset = console shows
    # "traffic analytics not configured".
    plausible_site_id: str = ""
    plausible_api_key: str = ""
    plausible_api_base_url: str = "https://plausible.io"

    # Payment provider. "" = no payments wired yet; the admin console then shows
    # an explicit "not configured" state instead of fake numbers.
    payments_provider: str = ""
    stripe_secret_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_email_list(self) -> list[str]:
        return [e.strip().lower() for e in self.admin_emails.split(",") if e.strip()]

    @property
    def oauth_configured(self) -> bool:
        return bool(self.helveticoauth_client_id and self.helveticoauth_client_secret)


settings = Settings()
