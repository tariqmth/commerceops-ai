from sqlalchemy import select
from sqlalchemy.orm import Session

from database.connection import engine
from database.test_connection import test_engine
from database.models import Approval


databases = [
    ("DEVELOPMENT", engine),
    ("TEST", test_engine),
]

for label, db in databases:
    print(f"\n{label} DATABASE: {db.url.database}")

    with Session(db) as session:
        statement = select(Approval).order_by(Approval.created_at)
        approvals = session.scalars(statement).all()

        print(f"Approval count: {len(approvals)}")

        for approval in approvals:
            print(
                approval.approval_id,
                "|",
                approval.description,
                "|",
                approval.created_at.isoformat(),
            )