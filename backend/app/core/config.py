from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    mongodb_url: str
    mongodb_db_name: str = "mediflow_dev"
    secret_key: str
    access_token_expire_minutes: int = 30
    # Websites allowed to talk to this API, separated by commas
    allowed_origins: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env")


settings = Settings()