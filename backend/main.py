from contextlib import asynccontextmanager, contextmanager
from threading import RLock

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select

from . import db, records, sales, schemas


async def protect_writes(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        local_origin = f"{request.url.scheme}://{request.url.netloc}"
        if request.headers.get("x-accountable-request") != "1" or (
            origin is not None and origin != local_origin
        ):
            return JSONResponse(
                {"detail": "Write requests must come from the local application."},
                status_code=403,
            )
    return await call_next(request)


def create_app(path=None):
    engine = db.make_engine(path or db.database_path())
    write_lock = RLock()

    @asynccontextmanager
    async def lifespan(_):
        db.initialize(engine)
        try:
            yield
        finally:
            engine.dispose()

    @contextmanager
    def write():
        with write_lock, engine.begin() as connection:
            yield connection

    app = FastAPI(title="Accountable", lifespan=lifespan)

    app.middleware("http")(protect_writes)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    register_workspace_routes(app, engine, write)
    register_record_routes(app, engine, write)
    return app


def register_workspace_routes(app, engine, write):
    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.get("/api/workspace")
    def workspace():
        with engine.connect() as connection:
            return {
                "today": db.local_today(),
                "profile": records.get(connection, db.profiles, 1),
                "organizations": records.rows(
                    connection,
                    select(db.organizations).order_by(db.organizations.c.name),
                ),
                "contacts": records.rows(
                    connection, select(db.contacts).order_by(db.contacts.c.name)
                ),
                "deals": sales.deal_rows(connection),
            }

    @app.get("/api/profile")
    def profile():
        with engine.connect() as connection:
            return records.get(connection, db.profiles, 1)

    @app.put("/api/profile")
    def edit_profile(body: schemas.Profile):
        with write() as connection:
            return records.update(connection, db.profiles, 1, body.model_dump())

    @app.get("/api/pipeline")
    def pipeline():
        with engine.connect() as connection:
            return sales.board(connection)

    @app.get("/api/dashboard")
    def dashboard():
        with engine.connect() as connection:
            return sales.dashboard(connection)


def register_record_routes(app, engine, write):
    @app.get("/api/{kind}/{record_id}/timeline")
    def timeline(kind: str, record_id: int):
        if kind not in ("contacts", "deals"):
            raise HTTPException(404, "Timeline not found.")
        with engine.connect() as connection:
            return records.timeline(connection, kind, record_id)

    @app.get("/api/{kind}/{record_id}/deletion-impact")
    def impact(kind: str, record_id: int):
        with engine.connect() as connection:
            return records.deletion_impact(connection, kind, record_id)

    @app.delete("/api/{kind}/{record_id}", status_code=204)
    def delete(kind: str, record_id: int, payload: schemas.DeleteConfirmation):
        with write() as connection:
            current = records.deletion_impact(connection, kind, record_id)
            if payload.token != current["token"]:
                raise HTTPException(
                    409,
                    "Linked records changed. Review the updated impact before deleting.",
                )
            table = records.target_table(kind)
            connection.execute(table.delete().where(table.c.id == record_id))
        return Response(status_code=204)

    def save(kind, body, record_id=None):
        table = records.target_table(kind)
        with write() as connection:
            previous = (
                records.get(connection, table, record_id)
                if record_id is not None
                else None
            )
            values = body.model_dump()
            if (
                kind == "deals"
                and previous
                and values.pop("revision") != sales.deal_revision(previous)
            ):
                raise HTTPException(
                    409,
                    "This deal changed since you opened it. Reload the page before editing it again.",
                )
            records.validate_record(connection, kind, values, previous)
            if kind == "deals":
                return sales.deal_view(
                    sales.save_deal(connection, values, previous), db.local_today()
                )
            if previous:
                return records.update(connection, table, record_id, values)
            return records.insert(connection, table, values)

    register_sales_routes(app, write, save)
    register_activity_routes(app, write, save)

    @app.get("/api/{kind}/{record_id}")
    def read(kind: str, record_id: int):
        with engine.connect() as connection:
            record = records.get(connection, records.target_table(kind), record_id)
            return (
                sales.deal_view(record, db.local_today()) if kind == "deals" else record
            )


def register_sales_routes(app, write, save):
    @app.post("/api/organizations", status_code=201)
    def add_organization(body: schemas.Organization):
        return save("organizations", body)

    @app.put("/api/organizations/{record_id}")
    def edit_organization(record_id: int, body: schemas.Organization):
        return save("organizations", body, record_id)

    @app.post("/api/contacts", status_code=201)
    def add_contact(body: schemas.Contact):
        return save("contacts", body)

    @app.put("/api/contacts/{record_id}")
    def edit_contact(record_id: int, body: schemas.Contact):
        return save("contacts", body, record_id)

    @app.post("/api/deals", status_code=201)
    def add_deal(body: schemas.Deal):
        return save("deals", body)

    @app.put("/api/deals/{record_id}")
    def edit_deal(record_id: int, body: schemas.DealEdit):
        return save("deals", body, record_id)

    @app.post("/api/deals/{record_id}/move")
    def move(record_id: int, body: schemas.Move):
        with write() as connection:
            previous = records.get(connection, db.deals, record_id)
            sales.transition(connection, previous, body.stage, body.before_id)
            return sales.board(connection)


def register_activity_routes(app, write, save):
    @app.post("/api/activities", status_code=201)
    def add_activity(body: schemas.Activity):
        return save("activities", body)

    @app.put("/api/activities/{record_id}")
    def edit_activity(record_id: int, body: schemas.Activity):
        return save("activities", body, record_id)

    @app.post("/api/activities/{record_id}/complete")
    def complete(record_id: int):
        with write() as connection:
            activity = records.get(connection, db.activities, record_id)
            if activity["follow_up"] is None:
                raise HTTPException(422, "Set a follow-up date before marking it done.")
            return records.update(connection, db.activities, record_id, {"done": 1})


app = create_app()
