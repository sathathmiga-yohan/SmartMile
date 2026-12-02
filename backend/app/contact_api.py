from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import EmailStr, Field
from sqlalchemy import select

from .models import ContactInquiry
from .repository import paginate
from .schemas import Input, Output, Page, UTC
from .security import Admin, DB, rate_limit
from .vehicle_api import Paging


contact = APIRouter(tags=["contact"])


class InquiryCreate(Input):
    name: Annotated[str, Field(min_length=2, max_length=120)]
    email: EmailStr
    message: Annotated[str, Field(min_length=10, max_length=3000)]


class InquiryResponse(Output):
    id: int
    name: str
    email: EmailStr
    message: str
    created_at: UTC


@contact.post("/contact", status_code=201, dependencies=[Depends(rate_limit)])
def send_inquiry(body: InquiryCreate, db: DB):
    inquiry = ContactInquiry(**body.model_dump())
    db.add(inquiry)
    db.commit()
    return {"id": inquiry.id}


@contact.get("/admin/inquiries", response_model=Page[InquiryResponse])
def inbox(db: DB, admin: Admin, paging: Paging):
    return paginate(db, select(ContactInquiry).order_by(ContactInquiry.id.desc()), paging)

