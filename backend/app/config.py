"""Application configuration loaded from backend/.env."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE_PATH = BACKEND_DIR / ".env"
CREDENTIALS_FILE_PATH = BACKEND_DIR / "credentials.json"


def _clean_env_secret(value: Any) -> str:
    """Trim whitespace and strip matching surrounding single or double quotes."""
    if value is None:
        return ""
    s = str(value).strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ('"', "'"):
        s = s[1:-1].strip()
    return s


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    port: int = 8000
    database_path: str = "./mailmind.db"
    frontend_url: str = "http://localhost:5173"
    backend_url: str = "http://localhost:8000"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    session_secret: str = "mailmind-local-dev-secret"

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/auth/callback"

    force_demo_fallback: bool = False
    prompt_version: str = "v2.0"

    @field_validator(
        "gemini_api_key",
        "google_client_id",
        "google_client_secret",
        "session_secret",
        "frontend_url",
        "backend_url",
        "google_redirect_uri",
        mode="before",
    )
    @classmethod
    def _strip_quotes_and_spaces(cls, v: Any) -> str:
        return _clean_env_secret(v)

    @property
    def token_file_path(self) -> Path:
        return BACKEND_DIR / "token.json"

    @property
    def credentials_file_path(self) -> Path:
        return CREDENTIALS_FILE_PATH

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        if self.frontend_url and self.frontend_url not in origins:
            origins.append(self.frontend_url)
        return origins

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip()) and not self.force_demo_fallback

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id.strip() and self.google_client_secret.strip())

    def check_credentials_json_match(self) -> dict:
        """Compare .env client_id/client_secret against backend/credentials.json (booleans ONLY)."""
        result = {
            "credentials_file_exists": self.credentials_file_path.exists(),
            "credentials_type": None,
            "client_id_match": False,
            "client_secret_match": False,
            "redirect_uri_in_credentials": False,
        }
        if not result["credentials_file_exists"]:
            return result
        try:
            with open(self.credentials_file_path, "r", encoding="utf-8") as fh:
                raw = json.load(fh)
        except Exception:
            return result

        section = None
        if isinstance(raw, dict):
            if "web" in raw and isinstance(raw["web"], dict):
                section = raw["web"]
                result["credentials_type"] = "web"
            elif "installed" in raw and isinstance(raw["installed"], dict):
                section = raw["installed"]
                result["credentials_type"] = "installed"

        if section:
            cred_id = _clean_env_secret(section.get("client_id"))
            cred_secret = _clean_env_secret(section.get("client_secret"))
            cred_redirects = [str(u).strip() for u in (section.get("redirect_uris") or [])]
            result["client_id_match"] = bool(self.google_client_id and cred_id and self.google_client_id == cred_id)
            result["client_secret_match"] = bool(
                self.google_client_secret and cred_secret and self.google_client_secret == cred_secret
            )
            result["redirect_uri_in_credentials"] = "http://localhost:8000/auth/callback" in cred_redirects
        return result


@lru_cache
def get_settings() -> Settings:
    return Settings()
