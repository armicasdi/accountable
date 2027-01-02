import os
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import (
    URL,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
    event,
    select,
)

STAGES = ("New", "Qualified", "Proposal", "Negotiation", "Won", "Lost")
OPEN_STAGES = STAGES[:4]
PROBABILITIES = dict(zip(STAGES, (10, 25, 50, 75, 100, 0), strict=True))
STATUSES = ("Lead", "Qualified", "Customer")
ACTIVITY_TYPES = ("Note", "Call", "Email")
metadata = MetaData()

profiles = Table(
    "profiles",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    CheckConstraint("id = 1", name="single_profile"),
)
organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("profile_id", ForeignKey("profiles.id"), nullable=False, default=1),
    Column("name", String, nullable=False),
    Column("website", String, nullable=False, default=""),
    Column("industry", String, nullable=False, default=""),
    Column("notes", String, nullable=False, default=""),
)
contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column(
        "organization_id",
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column("name", String, nullable=False),
    Column("email", String, nullable=False, default=""),
    Column("phone", String, nullable=False, default=""),
    Column("job_title", String, nullable=False, default=""),
    Column("status", String, nullable=False),
    CheckConstraint(
        "status IN ('Lead', 'Qualified', 'Customer')", name="contact_status"
    ),
)
deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column(
        "organization_id",
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column(
        "main_contact_id", ForeignKey("contacts.id", ondelete="SET NULL"), index=True
    ),
    Column("name", String, nullable=False),
    Column("stage", String, nullable=False, index=True),
    Column("value_cents", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("expected_close", Date, nullable=False),
    Column("actual_close", Date),
    Column("position", Integer, nullable=False),
    CheckConstraint(
        "value_cents >= 0 AND probability BETWEEN 0 AND 100", name="deal_amounts"
    ),
    CheckConstraint(
        "stage IN ('New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')",
        name="deal_stage",
    ),
)
activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("contact_id", ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("deal_id", ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("type", String, nullable=False),
    Column("description", String, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up", Date),
    Column("done", Integer, nullable=False, default=0),
    CheckConstraint(
        "(contact_id IS NULL) != (deal_id IS NULL)", name="one_activity_owner"
    ),
    CheckConstraint("type IN ('Note', 'Call', 'Email')", name="activity_type"),
)
stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column(
        "deal_id",
        ForeignKey("deals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column("previous_stage", String, nullable=False),
    Column("stage", String, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
)


def local_now():
    return datetime.now()


def local_today():
    return local_now().date()


def database_path():
    return Path(
        os.getenv("ACCOUNTABLE_DB", ".accountable-data/accountable.sqlite3")
    ).resolve()


def make_engine(path):
    path = Path(path)
    engine = create_engine(URL.create("sqlite", database=str(path)))

    @event.listens_for(engine, "do_connect")
    def create_directory(*_):
        path.parent.mkdir(parents=True, exist_ok=True)

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _):
        connection.autocommit = True
        connection.execute("PRAGMA foreign_keys=ON")
        connection.autocommit = False

    return engine


def initialize(engine):
    from .seed import populate

    metadata.create_all(engine)
    with engine.begin() as connection:
        if connection.scalar(select(profiles.c.id)) is None:
            populate(connection, local_today())


def month_at(day: date, offset: int) -> date:
    year, month = divmod(day.year * 12 + day.month - 1 + offset, 12)
    return date(year, month + 1, 1)
