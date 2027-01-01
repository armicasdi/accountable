from datetime import datetime, time, timedelta

from . import db


def populate(connection, today):
    connection.execute(db.profiles.insert().values(id=1, name="Morgan Lee"))
    companies = [
        ("Northline Studio", "Design", "Retail rollout", 18500, 0, 18, "Avery Chen"),
        (
            "Juniper Supply",
            "Distribution",
            "Warehouse review",
            9200,
            0,
            24,
            "Owen Shah",
        ),
        ("Brightforge Energy", "Energy", "Site onboarding", 24000, 1, 14, "Rae Brooks"),
        ("Morrow Health", "Healthcare", "Service renewal", 12000, 1, 12, "Leah Grant"),
        (
            "Atlas Fieldworks",
            "Construction",
            "Field team pilot",
            34000,
            2,
            -4,
            "Nina Reyes",
        ),
        (
            "Common Ground Coffee",
            "Food and beverage",
            "West coast launch",
            26500,
            2,
            7,
            "Sam Kim",
        ),
        ("Harbor & Pine", "Retail", "Annual agreement", 48000, 3, 4, "Alex Martin"),
        (
            "Evergreen Print",
            "Manufacturing",
            "Support package",
            16000,
            3,
            6,
            "Casey Reed",
        ),
        (
            "Cedar House",
            "Hospitality",
            "Regional expansion",
            38200,
            4,
            -8,
            "Sofia Ward",
        ),
        (
            "Juniper Supply",
            "Distribution",
            "Q3 supply order",
            24000,
            4,
            -17,
            "Owen Shah",
        ),
        ("Mercer Logistics", "Logistics", "Fleet upgrade", 17000, 5, -9, "Ezra Allen"),
    ]
    organization_ids = {}
    contact_ids = {}
    deal_ids = []
    positions = dict.fromkeys(db.STAGES, 0)
    for index, (company, industry, name, value, stage_index, days, person) in enumerate(
        companies
    ):
        if company not in organization_ids:
            organization_ids[company] = connection.execute(
                db.organizations.insert().values(
                    name=company,
                    industry=industry,
                    notes=f"Sales and service account for {company}.",
                    website=f"https://{company.lower().replace(' ', '').replace('&', '')}.example",
                )
            ).inserted_primary_key[0]
            contact_ids[company] = connection.execute(
                db.contacts.insert().values(
                    name=person,
                    organization_id=organization_ids[company],
                    email=f"{person.split()[0].lower()}@{company.split()[0].lower()}.example",
                    job_title="Operations lead",
                    status=db.STATUSES[min(stage_index, 2)],
                )
            ).inserted_primary_key[0]
        stage = db.STAGES[stage_index]
        expected = today + timedelta(days=days)
        actual = (
            max(expected, db.month_at(today, 0))
            if stage not in db.OPEN_STAGES
            else None
        )
        deal_ids.append(
            connection.execute(
                db.deals.insert().values(
                    name=name,
                    organization_id=organization_ids[company],
                    main_contact_id=contact_ids[company],
                    value_cents=value * 100,
                    probability=db.PROBABILITIES[stage],
                    stage=stage,
                    expected_close=expected,
                    actual_close=actual,
                    position=positions[stage],
                )
            ).inserted_primary_key[0]
        )
        positions[stage] += 1
    for offset, value in enumerate((46000, 52000, 31000, 38000, 22000), 1):
        close = db.month_at(today, -offset) + timedelta(days=10)
        company = companies[offset][0]
        connection.execute(
            db.deals.insert().values(
                name=f"{company} service agreement",
                organization_id=organization_ids[company],
                stage="Won",
                value_cents=value * 100,
                probability=100,
                expected_close=close,
                actual_close=close,
                position=positions["Won"],
            )
        )
        positions["Won"] += 1
    close = db.month_at(today, -2) + timedelta(days=17)
    connection.execute(
        db.deals.insert().values(
            name="Print equipment lease",
            organization_id=organization_ids["Evergreen Print"],
            stage="Lost",
            value_cents=1450000,
            probability=0,
            expected_close=close,
            actual_close=close,
            position=positions["Lost"],
        )
    )

    for index, (kind, description, relative, company) in enumerate(
        [
            ("Call", "Call Nina about the pilot", -3, "Atlas Fieldworks"),
            ("Email", "Send the renewal estimate", -1, "Morrow Health"),
            ("Note", "Confirm the start date", 0, "Cedar House"),
            ("Call", "Review the agreement with Alex", 3, "Harbor & Pine"),
        ]
    ):
        connection.execute(
            db.activities.insert().values(
                contact_id=contact_ids[company],
                type=kind,
                description=description,
                occurred_at=datetime.combine(
                    today - timedelta(days=2 + index), time(10)
                ),
                follow_up=today + timedelta(days=relative),
            )
        )
    connection.execute(
        db.stage_changes.insert().values(
            deal_id=deal_ids[6],
            previous_stage="Proposal",
            stage="Negotiation",
            occurred_at=datetime.combine(today - timedelta(days=1), time(14)),
        )
    )


def reset(engine):
    db.metadata.create_all(engine)
    with engine.begin() as connection:
        for table in reversed(db.metadata.sorted_tables):
            connection.execute(table.delete())
        populate(connection, db.local_today())


if __name__ == "__main__":
    reset(db.make_engine(db.database_path()))
    print("Sample data restored.")
