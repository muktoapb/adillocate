from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

engine = create_engine(
    settings.database_url, pool_size=settings.db_pool_size, max_overflow=0, pool_pre_ping=True
)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


async def get_db():
    """One session per HTTP request.

    Async on purpose: a sync version would need a worker thread to close the session. Under heavy
    load every thread could be waiting for a connection that only a closing session can free.
    """
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
