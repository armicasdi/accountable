from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from backend import db
from backend.main import create_app
from backend.seed import reset


def local_client(path):
    return TestClient(
        create_app(path),
        base_url="http://127.0.0.1",
        headers={"X-Accountable-Request": "1"},
    )


@pytest.fixture
def crm(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "local_now", lambda: datetime(2026, 6, 26, 12))
    with local_client(tmp_path / "crm.sqlite3") as client:
        yield client


def create(client, path, **body):
    response = client.post(f"/api/{path}", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def edit(client, path, **body):
    response = client.put(f"/api/{path}", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def read(client, path):
    response = client.get(f"/api/{path}")
    assert response.status_code == 200, response.text
    return response.json()


def remove(client, path, token=None):
    token = token or read(client, path + "/deletion-impact")["token"]
    return client.request("DELETE", f"/api/{path}", json={"token": token})


def deal_body(organization_id, /, **overrides):
    return {
        "name": "Field trial",
        "organization_id": organization_id,
        "stage": "New",
        "value_cents": 10005,
        "expected_close": "2026-06-25",
        **overrides,
    }


def move(client, record_id, stage, before_id=None):
    response = client.post(
        f"/api/deals/{record_id}/move", json={"stage": stage, "before_id": before_id}
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_record_constraints_and_profile(crm):
    first = create(crm, "organizations", name="Field Supply")
    second = create(crm, "organizations", name="Local Freight")
    assert first["profile_id"] == 1
    assert edit(crm, "profile", name="Lee")["id"] == 1
    assert crm.post("/api/organizations", json={"name": "   "}).status_code == 422
    assert (
        crm.post("/api/contacts", json={"name": "Alex", "status": "Lead"}).status_code
        == 422
    )
    assert (
        crm.post(
            "/api/contacts",
            json={"name": "Alex", "status": "Invalid", "organization_id": first["id"]},
        ).status_code
        == 422
    )
    person = create(
        crm, "contacts", name="Alex", status="Lead", organization_id=first["id"]
    )
    assert create(crm, "deals", **deal_body(first["id"]))["main_contact_id"] is None
    for fields in (
        {"probability": 101},
        {"stage": "Invalid"},
        {"value_cents": -1},
        {"organization_id": None},
    ):
        assert (
            crm.post("/api/deals", json=deal_body(first["id"], **fields)).status_code
            == 422
        )
    assert (
        crm.post(
            "/api/deals", json=deal_body(second["id"], main_contact_id=person["id"])
        ).status_code
        == 422
    )
    deal = create(crm, "deals", **deal_body(first["id"], main_contact_id=person["id"]))
    assert (
        crm.put(
            f"/api/deals/{deal['id']}",
            json=deal_body(
                second["id"],
                main_contact_id=person["id"],
                revision=deal["revision"],
            ),
        ).status_code
        == 422
    )
    assert (
        crm.put(
            f"/api/contacts/{person['id']}",
            json={"name": "Alex", "status": "Lead", "organization_id": second["id"]},
        ).status_code
        == 422
    )


def test_delete_preview_stale_contact_and_deal_cascades(crm):
    org = create(crm, "organizations", name="Aster")
    person = create(
        crm, "contacts", name="Alex", status="Lead", organization_id=org["id"]
    )
    deal = create(crm, "deals", **deal_body(org["id"], main_contact_id=person["id"]))
    move(crm, deal["id"], "Proposal")
    contact_path = f"contacts/{person['id']}"
    deal_path = f"deals/{deal['id']}"
    impact = read(crm, contact_path + "/deletion-impact")
    assert impact["cleared"] == [{"id": deal["id"], "name": "Field trial"}]
    contact_entry = create(
        crm,
        "activities",
        type="Note",
        description="Contact history",
        contact_id=person["id"],
    )
    deal_entry = create(
        crm, "activities", type="Note", description="Deal history", deal_id=deal["id"]
    )
    assert remove(crm, contact_path, impact["token"]).status_code == 409
    assert read(crm, contact_path)["name"] == "Alex"
    assert remove(crm, contact_path).status_code == 204
    assert read(crm, deal_path)["main_contact_id"] is None
    assert crm.get(f"/api/activities/{contact_entry['id']}").status_code == 404
    assert {item["description"] for item in read(crm, deal_path + "/timeline")} == {
        "Deal history",
        "Moved from New to Proposal",
    }
    assert read(crm, deal_path + "/deletion-impact")["removed"]["stage_changes"]
    assert remove(crm, deal_path).status_code == 204
    assert crm.get(f"/api/activities/{deal_entry['id']}").status_code == 404


def test_organization_cascades_and_foreign_key_rollback(crm, tmp_path):
    org = create(crm, "organizations", name="Juniper Testing")
    person = create(
        crm, "contacts", name="Alex", status="Lead", organization_id=org["id"]
    )
    deal = create(crm, "deals", **deal_body(org["id"]))
    entry = create(
        crm, "activities", type="Call", description="Check in", deal_id=deal["id"]
    )
    move(crm, deal["id"], "Qualified")
    path = f"organizations/{org['id']}"
    impact = read(crm, path + "/deletion-impact")
    assert all(
        impact["removed"][kind]
        for kind in (
            "organizations",
            "contacts",
            "deals",
            "activities",
            "stage_changes",
        )
    )
    assert remove(crm, path).status_code == 204
    for deleted_path in (
        path,
        f"contacts/{person['id']}",
        f"deals/{deal['id']}",
        f"activities/{entry['id']}",
    ):
        assert crm.get("/api/" + deleted_path).status_code == 404
    engine = db.make_engine(tmp_path / "rollback.sqlite3")
    db.initialize(engine)
    from sqlalchemy.exc import IntegrityError

    with pytest.raises(IntegrityError), engine.begin() as connection:
        connection.execute(db.organizations.insert().values(name="Should roll back"))
        connection.execute(
            db.organizations.insert().values(name="Invalid", profile_id=2)
        )
    with engine.connect() as connection:
        assert (
            connection.scalar(
                select(db.organizations.c.id).where(
                    db.organizations.c.name == "Should roll back"
                )
            )
            is None
        )
    engine.dispose()


def test_stage_probabilities_close_dates_and_order(crm):
    org = create(crm, "organizations", name="Aster")
    first = create(crm, "deals", **deal_body(org["id"], probability=38))
    second = create(crm, "deals", **deal_body(org["id"], name="Second"))
    assert second["probability"] == 10
    snapshot = move(crm, second["id"], "New", first["id"])
    new_order = [deal["id"] for deal in snapshot["deals"] if deal["stage"] == "New"]
    assert new_order.index(second["id"]) + 1 == new_order.index(first["id"])
    first_path = f"deals/{first['id']}"
    assert read(crm, first_path)["probability"] == 38
    assert read(crm, f"deals/{second['id']}/timeline") == []
    assert (
        crm.post(
            f"/api/{first_path}/move", json={"stage": "Won", "before_id": second["id"]}
        ).status_code
        == 422
    )
    assert read(crm, first_path)["stage"] == "New"
    won = edit(
        crm,
        first_path,
        **deal_body(org["id"], stage="Won", probability=38, revision=first["revision"]),
    )
    assert (won["probability"], won["actual_close"]) == (100, "2026-06-26")
    assert len(read(crm, first_path + "/timeline")) == 1
    move(crm, first["id"], "Proposal")
    assert read(crm, first_path)["actual_close"] is None
    move(crm, first["id"], "Lost")
    assert read(crm, first_path)["actual_close"] == "2026-06-26"
    closed = create(crm, "deals", **deal_body(org["id"], stage="Lost"))
    assert closed["actual_close"] == "2026-06-26"
    assert read(crm, f"deals/{closed['id']}/timeline") == []


def test_stale_deal_edit_preserves_stage_and_history(crm):
    org = create(crm, "organizations", name="Aster")
    original = create(crm, "deals", **deal_body(org["id"], probability=38))
    path = f"deals/{original['id']}"
    move(crm, original["id"], "Won")
    current = read(crm, path)
    assert current["revision"] != original["revision"]

    stale = deal_body(org["id"], name="Stale rename", revision=original["revision"])
    assert crm.put(f"/api/{path}", json=stale).status_code == 409
    assert read(crm, path) == current
    assert [item["description"] for item in read(crm, path + "/timeline")] == [
        "Moved from New to Won"
    ]

    renamed = edit(
        crm,
        path,
        **deal_body(
            org["id"], name="Fresh rename", stage="Won", revision=current["revision"]
        ),
    )
    assert (renamed["stage"], renamed["probability"], renamed["actual_close"]) == (
        "Won",
        100,
        "2026-06-26",
    )


def test_only_local_app_can_complete_a_followup(crm):
    activity = read(crm, "dashboard")["followups"][0]
    path = f"activities/{activity['id']}"
    del crm.headers["X-Accountable-Request"]
    assert crm.post(f"/api/{path}/complete").status_code == 403
    crm.headers["X-Accountable-Request"] = "1"
    assert (
        crm.post(
            f"/api/{path}/complete", headers={"Origin": "http://127.0.0.1:9999"}
        ).status_code
        == 403
    )
    assert (
        crm.get("/api/workspace", headers={"Host": "external.example"}).status_code
        == 400
    )
    assert read(crm, path)["done"] == 0
    assert (
        crm.post(
            f"/api/{path}/complete", headers={"Origin": "http://127.0.0.1"}
        ).status_code
        == 200
    )
    assert read(crm, path)["done"] == 1


def test_activity_timeline_dashboard_and_followup(crm):
    workspace = read(crm, "workspace")
    person, deal = workspace["contacts"][0], workspace["deals"][0]
    base = {"type": "Call", "description": "Call about the trial"}
    assert crm.post("/api/activities", json=base).status_code == 422
    assert (
        crm.post(
            "/api/activities",
            json={**base, "contact_id": person["id"], "deal_id": deal["id"]},
        ).status_code
        == 422
    )
    old = create(
        crm,
        "activities",
        **base,
        contact_id=person["id"],
        occurred_at="2026-06-25T19:00",
        follow_up="2026-06-25",
    )
    new = create(
        crm, "activities", **base, contact_id=person["id"], follow_up="2026-06-26"
    )
    ids = {old["id"], new["id"]}
    assert [
        row["id"]
        for row in read(crm, f"contacts/{person['id']}/timeline")
        if row["id"] in ids
    ] == [new["id"], old["id"]]
    followups = {item["id"]: item for item in read(crm, "dashboard")["followups"]}
    assert followups[old["id"]]["overdue"] and not followups[new["id"]]["overdue"]
    assert crm.post(f"/api/activities/{new['id']}/complete").json()["done"] == 1
    assert read(crm, f"activities/{new['id']}")["done"] == 1
    assert new["id"] not in [item["id"] for item in read(crm, "dashboard")["followups"]]
    edit(
        crm,
        f"activities/{old['id']}",
        **base,
        contact_id=person["id"],
        follow_up="2026-06-27",
    )
    assert not next(
        item for item in read(crm, "dashboard")["followups"] if item["id"] == old["id"]
    )["overdue"]
    move(crm, deal["id"], "Negotiation")
    assert {item["source"] for item in read(crm, "dashboard")["recent"]} == {
        "stage",
        "activity",
    }
    assert remove(crm, f"activities/{old['id']}").status_code == 204


def test_dashboard_rollover_rounding_and_reopen(crm, monkeypatch):
    monkeypatch.setattr(db, "local_now", lambda: datetime(2026, 7, 1, 0, 5))
    org = create(crm, "organizations", name="July Test")
    deal = create(
        crm,
        "deals",
        **deal_body(
            org["id"], stage="Proposal", value_cents=3, expected_close="2026-06-29"
        ),
    )
    initial = read(crm, "dashboard")
    assert initial["months"][-1] == {
        "month": "2026-07-01",
        "count": 0,
        "value_cents": 0,
    }
    assert len(initial["months"]) == 6
    assert (
        initial["open"]["weighted_cents"]
        == (
            sum(
                row["value_cents"] * row["probability"]
                for row in read(crm, "pipeline")["deals"]
                if row["stage"] in db.OPEN_STAGES
            )
            + 50
        )
        // 100
    )
    assert next(
        row for row in read(crm, "pipeline")["deals"] if row["id"] == deal["id"]
    )["late"]
    move(crm, deal["id"], "Won")
    closed = read(crm, "dashboard")
    assert closed["funnel"]["Proposal"] == initial["funnel"]["Proposal"] - 3
    assert closed["months"][-1] == {"month": "2026-07-01", "count": 1, "value_cents": 3}
    assert not next(
        row for row in read(crm, "pipeline")["deals"] if row["id"] == deal["id"]
    )["late"]
    move(crm, deal["id"], "Proposal")
    assert read(crm, "dashboard")["months"][-1]["count"] == 0


def test_seed_restart_and_targeted_reset(tmp_path):
    path = tmp_path / "existing.sqlite3"
    other = tmp_path / "other.sqlite3"
    with local_client(path) as client:
        seeded = read(client, "workspace")
        assert {deal["stage"] for deal in seeded["deals"]} == set(db.STAGES)
        assert {contact["status"] for contact in seeded["contacts"]} == set(db.STATUSES)
        assert any(deal["late"] for deal in seeded["deals"])
        edit(client, "profile", name="Saved profile")
    with local_client(other) as client:
        edit(client, "profile", name="Other database")
    with local_client(path) as client:
        assert read(client, "profile")["name"] == "Saved profile"
    engine = db.make_engine(path)
    reset(engine)
    engine.dispose()
    with local_client(path) as client:
        assert read(client, "profile")["name"] == "Morgan Lee"
    with local_client(other) as client:
        assert read(client, "profile")["name"] == "Other database"
