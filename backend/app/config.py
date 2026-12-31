from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://adillocate:adillocate@localhost:5432/adillocate"
    upload_dir: str = "uploads"
    cookie_secure: bool = True
    session_hours: int = 8
    # Per server process. Processes x pool size must stay below PostgreSQL's connection limit.
    db_pool_size: int = 15
    scenario_time_limit_seconds: float = 10.0
    openrouter_url: str = "https://openrouter.ai/api/v1"
    api_docs: bool = False
    seed_demo: bool = False
    demo_password: str = ""


settings = Settings()
