from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)
]
Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10000)
]
Id = Annotated[int, Field(gt=0)]
Stage = Literal["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Profile(Input):
    name: Name


class Organization(Input):
    name: Name
    industry: str = ""
    website: str = ""
    notes: str = ""


class Contact(Input):
    name: Name
    organization_id: Id
    status: Literal["Lead", "Qualified", "Customer"]
    email: str = ""
    phone: str = ""
    job_title: str = ""


class Deal(Input):
    name: Name
    organization_id: Id
    main_contact_id: Id | None = None
    stage: Stage
    value_cents: Annotated[int, Field(ge=0, le=999_999_999_999)]
    probability: Annotated[int, Field(ge=0, le=100)] | None = None
    expected_close: date


class DealEdit(Deal):
    revision: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class Activity(Input):
    contact_id: Id | None = None
    deal_id: Id | None = None
    type: Literal["Note", "Call", "Email"]
    description: Description
    occurred_at: datetime | None = None
    follow_up: date | None = None

    @model_validator(mode="after")
    def one_owner(self):
        if (self.contact_id is None) == (self.deal_id is None):
            raise ValueError("Choose exactly one contact or deal.")
        return self


class Move(Input):
    stage: Stage
    before_id: Id | None = None


class DeleteConfirmation(Input):
    token: str
