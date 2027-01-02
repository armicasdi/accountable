import hashlib
import json

from fastapi import HTTPException
from sqlalchemy import select

from . import db

TABLES = {
    "organizations": db.organizations,
    "contacts": db.contacts,
    "deals": db.deals,
    "activities": db.activities,
}


def rows(connection, statement):
    return [dict(row) for row in connection.execute(statement).mappings()]


def get(connection, table, record_id, message="Record not found."):
    record = (
        connection.execute(select(table).where(table.c.id == record_id))
        .mappings()
        .one_or_none()
    )
    if record is None:
        raise HTTPException(404, message)
    return dict(record)


def insert(connection, table, values):
    result = connection.execute(table.insert().values(**values))
    return get(connection, table, result.inserted_primary_key[0])


def update(connection, table, record_id, values):
    connection.execute(table.update().where(table.c.id == record_id).values(**values))
    return get(connection, table, record_id)


def validate_record(connection, kind, values, previous=None):
    if kind in ("contacts", "deals"):
        get(
            connection,
            db.organizations,
            values["organization_id"],
            "Organization not found.",
        )
    if (
        kind == "contacts"
        and previous
        and values["organization_id"] != previous["organization_id"]
    ):
        linked = connection.scalar(
            select(db.deals.c.id)
            .where(db.deals.c.main_contact_id == previous["id"])
            .limit(1)
        )
        if linked is not None:
            raise HTTPException(
                422, "Clear this contact from its deals before changing organization."
            )
    if kind == "deals" and values["main_contact_id"] is not None:
        contact = get(
            connection,
            db.contacts,
            values["main_contact_id"],
            "Main contact not found.",
        )
        if contact["organization_id"] != values["organization_id"]:
            raise HTTPException(
                422, "The main contact must belong to the deal's organization."
            )
    if kind == "activities":
        if values["contact_id"] is not None:
            get(connection, db.contacts, values["contact_id"])
        else:
            get(connection, db.deals, values["deal_id"])
        occurred = values["occurred_at"] or db.local_now()
        values["occurred_at"] = (
            occurred.astimezone().replace(tzinfo=None) if occurred.tzinfo else occurred
        )
        values["done"] = (
            previous["done"]
            if previous and values["follow_up"] == previous["follow_up"]
            else 0
        )


def target_table(kind):
    if kind not in TABLES:
        raise HTTPException(404, "Record type not found.")
    return TABLES[kind]


def deletion_impact(connection, kind, record_id):
    record = get(connection, target_table(kind), record_id)
    removed = {
        "organizations": [],
        "contacts": [],
        "deals": [],
        "activities": [],
        "stage_changes": [],
    }
    removed[kind] = [record]
    cleared = []
    if kind == "organizations":
        for key in ("contacts", "deals"):
            table = TABLES[key]
            removed[key] = rows(
                connection,
                select(table)
                .where(table.c.organization_id == record_id)
                .order_by(table.c.id),
            )
    elif kind == "contacts":
        cleared = rows(
            connection,
            select(db.deals)
            .where(db.deals.c.main_contact_id == record_id)
            .order_by(db.deals.c.id),
        )
    contact_ids = [row["id"] for row in removed["contacts"]]
    deal_ids = [row["id"] for row in removed["deals"]]
    if contact_ids or deal_ids:
        removed["activities"] = rows(
            connection,
            select(db.activities)
            .where(
                db.activities.c.contact_id.in_(contact_ids)
                | db.activities.c.deal_id.in_(deal_ids),
            )
            .order_by(db.activities.c.id),
        )
    if deal_ids:
        removed["stage_changes"] = rows(
            connection,
            select(db.stage_changes)
            .where(
                db.stage_changes.c.deal_id.in_(deal_ids),
            )
            .order_by(db.stage_changes.c.id),
        )
    fingerprint = json.dumps([removed, cleared], sort_keys=True, default=str)
    return {
        "token": hashlib.sha256(fingerprint.encode()).hexdigest(),
        "removed": {
            key: [
                {
                    "id": item["id"],
                    "name": item.get("name")
                    or item.get("description")
                    or stage_description(item),
                }
                for item in items
            ]
            for key, items in removed.items()
        },
        "cleared": [{"id": item["id"], "name": item["name"]} for item in cleared],
    }


def stage_description(row):
    return f"Moved from {row['previous_stage']} to {row['stage']}"


def timeline(connection, kind, record_id):
    get(connection, target_table(kind), record_id)
    owner = (
        db.activities.c.contact_id if kind == "contacts" else db.activities.c.deal_id
    )
    entries = [
        dict(row, source="activity")
        for row in rows(connection, select(db.activities).where(owner == record_id))
    ]
    if kind == "deals":
        changes = rows(
            connection,
            select(db.stage_changes).where(db.stage_changes.c.deal_id == record_id),
        )
        entries.extend(
            dict(
                row,
                source="stage",
                type="Stage change",
                description=stage_description(row),
            )
            for row in changes
        )
    return sorted(
        entries, key=lambda row: (row["occurred_at"], row["id"]), reverse=True
    )
