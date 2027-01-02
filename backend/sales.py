import json
from hashlib import sha256

from fastapi import HTTPException
from sqlalchemy import func, select

from . import db
from .records import get, insert, rows, stage_description, update


def summarize(deals):
    return {
        "count": len(deals),
        "value_cents": sum(deal["value_cents"] for deal in deals),
        "weighted_cents": (
            sum(deal["value_cents"] * deal["probability"] for deal in deals) + 50
        )
        // 100,
    }


def deal_revision(deal):
    # A reorder alone does not change anything the deal editor can overwrite.
    editable_snapshot = {key: value for key, value in deal.items() if key != "position"}
    return sha256(
        json.dumps(editable_snapshot, sort_keys=True, default=str).encode()
    ).hexdigest()


def deal_view(deal, today):
    return dict(
        deal,
        revision=deal_revision(deal),
        late=deal["stage"] in db.OPEN_STAGES and deal["expected_close"] < today,
    )


def deal_rows(connection):
    today = db.local_today()
    return [
        deal_view(row, today)
        for row in rows(
            connection, select(db.deals).order_by(db.deals.c.position, db.deals.c.id)
        )
    ]


def board(connection):
    deals = deal_rows(connection)
    return {
        "deals": deals,
        "stages": {
            stage: summarize([deal for deal in deals if deal["stage"] == stage])
            for stage in db.STAGES
        },
        "open": summarize([deal for deal in deals if deal["stage"] in db.OPEN_STAGES]),
    }


def order(connection, stage, except_id=0):
    return list(
        connection.scalars(
            select(db.deals.c.id)
            .where(
                db.deals.c.stage == stage,
                db.deals.c.id != except_id,
            )
            .order_by(db.deals.c.position, db.deals.c.id)
        )
    )


def transition(connection, previous, stage, before_id=None, values=None):
    deal_id = previous["id"]
    destination = order(connection, stage, deal_id)
    if before_id is not None and before_id not in destination:
        raise HTTPException(
            422, "The target position is outside the destination stage."
        )
    destination.insert(
        destination.index(before_id) if before_id is not None else len(destination),
        deal_id,
    )
    changed = previous["stage"] != stage
    if changed:
        update(
            connection,
            db.deals,
            deal_id,
            {
                **(values or {}),
                "stage": stage,
                "probability": db.PROBABILITIES[stage],
                "actual_close": db.local_today()
                if stage not in db.OPEN_STAGES
                else None,
            },
        )
        insert(
            connection,
            db.stage_changes,
            {
                "deal_id": deal_id,
                "previous_stage": previous["stage"],
                "stage": stage,
                "occurred_at": db.local_now(),
            },
        )
    for position, item_id in enumerate(destination):
        connection.execute(
            db.deals.update().where(db.deals.c.id == item_id).values(position=position)
        )
    return get(connection, db.deals, deal_id)


def save_deal(connection, values, previous=None):
    stage = values["stage"]
    if previous is None:
        final_position = connection.scalar(
            select(func.max(db.deals.c.position)).where(db.deals.c.stage == stage)
        )
        return insert(
            connection,
            db.deals,
            {
                **values,
                "position": 0 if final_position is None else final_position + 1,
                "probability": db.PROBABILITIES[stage]
                if values["probability"] is None
                else values["probability"],
                "actual_close": db.local_today()
                if stage not in db.OPEN_STAGES
                else None,
            },
        )
    if previous["stage"] != stage:
        return transition(connection, previous, stage, values=values)
    if values["probability"] is None:
        values["probability"] = previous["probability"]
    return update(connection, db.deals, previous["id"], values)


def dashboard(connection):
    today = db.local_today()
    snapshot = board(connection)
    months = {
        db.month_at(today, i): {"count": 0, "value_cents": 0} for i in range(-5, 1)
    }
    for deal in snapshot["deals"]:
        if deal["stage"] == "Won" and deal["actual_close"]:
            bucket = months.get(deal["actual_close"].replace(day=1))
            if bucket is not None:
                bucket["count"] += 1
                bucket["value_cents"] += deal["value_cents"]
    contact_names = dict(
        connection.execute(select(db.contacts.c.id, db.contacts.c.name)).tuples().all()
    )
    deal_names = {deal["id"]: deal["name"] for deal in snapshot["deals"]}
    followups, recent = [], []
    for activity in rows(connection, select(db.activities)):
        is_deal = activity["deal_id"] is not None
        owner_id = activity["deal_id"] if is_deal else activity["contact_id"]
        row = dict(
            activity,
            owner_kind="deals" if is_deal else "contacts",
            owner_id=owner_id,
            owner_name=(deal_names if is_deal else contact_names)[owner_id],
            source="activity",
        )
        recent.append(row)
        if row["follow_up"] and not row["done"]:
            followups.append(dict(row, overdue=row["follow_up"] < today))
    recent.extend(
        dict(
            row,
            source="stage",
            type="Stage change",
            description=stage_description(row),
            owner_kind="deals",
            owner_id=row["deal_id"],
            owner_name=deal_names[row["deal_id"]],
        )
        for row in rows(connection, select(db.stage_changes))
    )
    return {
        "today": today,
        "open": snapshot["open"],
        "funnel": {
            stage: snapshot["stages"][stage]["value_cents"] for stage in db.OPEN_STAGES
        },
        "months": [{"month": month, **bucket} for month, bucket in months.items()],
        "followups": sorted(followups, key=lambda row: (row["follow_up"], row["id"])),
        "recent": sorted(
            recent, key=lambda row: (row["occurred_at"], row["id"]), reverse=True
        )[:8],
    }
