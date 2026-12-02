
"""Dedicated PostgreSQL connection for automated tests."""

import os

from dotenv import load_dotenv
from sqlalchemy import URL, create_engine
from sqlalchemy.engine import Engine

load_dotenv()

test_database_name = os.getenv(
    "TEST_DB_NAME",
    "commerceops_test",
)

# Safety check: tests must never connect to the development database.
if test_database_name != "commerceops_test":
    raise RuntimeError(
        "Automated tests must use the commerceops_test database."
    )

test_database_url = URL.create(
    drivername="postgresql+psycopg",
    username=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", "5432")),
    database=test_database_name,
)

test_engine: Engine = create_engine(
    test_database_url,
    pool_pre_ping=True,
    pool_size=2,
    max_overflow=3,
)
