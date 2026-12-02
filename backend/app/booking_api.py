from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import or_, select

from .booking_service import create_booking, get_booking, transition
from .config import today
from .date_change_service import request_change, review_change
from .models import Booking, BookingStatus, DateChange, DateChangeStatus, User, Vehicle
from .repository import overlaps, paginate
from .schemas import BookingCreate, BookingResponse, BookingUpdate, Cancellation, DateChangeCreate, DateChangeResponse, DateChangeReview, Page
from .security import Admin, Customer, DB
from .vehicle_api import Paging


bookings = APIRouter(prefix="/bookings", tags=["customer bookings"])
admin_bookings = APIRouter(prefix="/admin/bookings", tags=["booking operations"])
admin_date_changes = APIRouter(prefix="/admin/date-changes", tags=["booking operations"])


def booking_list():
    return select(Booking).order_by(Booking.id.desc())


@bookings.post("", response_model=BookingResponse, status_code=201)
def create(body: BookingCreate, db: DB, customer: Customer):
    return create_booking(db, customer.id, body)


@bookings.get("", response_model=Page[BookingResponse])
def my_bookings(db: DB, customer: Customer, paging: Paging, status: BookingStatus | None = None,
                period: Literal["upcoming", "past"] | None = None):
    stmt = booking_list().where(Booking.customer_id == customer.id)
    if status is not None:
        stmt = stmt.where(Booking.status == status)
    open_statuses = (BookingStatus.PENDING, BookingStatus.CONFIRMED)
    if period == "upcoming":
        stmt = stmt.where(Booking.status.in_(open_statuses), Booking.start_date >= today())
        stmt = stmt.order_by(None).order_by(Booking.start_date, Booking.id)
    elif period == "past":
        stmt = stmt.where(or_(Booking.status.in_([BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REJECTED]),
                              Booking.status.in_(open_statuses) & (Booking.start_date < today())))
    return paginate(db, stmt, paging)


@bookings.get("/{booking_id}", response_model=BookingResponse)
def mine(booking_id: int, db: DB, customer: Customer):
    return get_booking(db, booking_id, customer.id)


@bookings.post("/{booking_id}/cancel", response_model=BookingResponse)
def cancel(booking_id: int, body: Cancellation, db: DB, customer: Customer):
    return transition(db, booking_id, BookingStatus.CANCELLED, customer, body.reason, customer_action=True)


@admin_bookings.get("", response_model=Page[BookingResponse])
def all_bookings(db: DB, admin: Admin, paging: Paging, status: BookingStatus | None = None,
                 search: Annotated[str, Query(max_length=100)] = "",
                 start_date: date | None = None, end_date: date | None = None):
    stmt = booking_list()
    if status is not None:
        stmt = stmt.where(Booking.status == status)
    if search.strip():
        term = search.strip()
        stmt = stmt.join(User, User.id == Booking.customer_id).join(Vehicle, Vehicle.id == Booking.vehicle_id)
        stmt = stmt.where(or_(Booking.booking_reference.icontains(term, autoescape=True),
                              User.full_name.icontains(term, autoescape=True),
                              Vehicle.name.icontains(term, autoescape=True)))
    if start_date and end_date and start_date >= end_date:
        raise HTTPException(422, "Return must follow pickup")
    if start_date:
        stmt = stmt.where(Booking.end_date > start_date)
    if end_date:
        stmt = stmt.where(Booking.start_date < end_date)
    return paginate(db, stmt, paging)


@admin_bookings.get("/{booking_id}", response_model=BookingResponse)
def admin_detail(booking_id: int, db: DB, admin: Admin):
    return get_booking(db, booking_id)


@admin_bookings.patch("/{booking_id}/status", response_model=BookingResponse)
def change_status(booking_id: int, body: BookingUpdate, db: DB, admin: Admin):
    return transition(db, booking_id, body.status, admin, body.reason)




@bookings.post("/{booking_id}/date-changes", response_model=DateChangeResponse, status_code=201)
def submit_date_change(booking_id: int, body: DateChangeCreate, db: DB, customer: Customer):
    return request_change(db, booking_id, customer, body)


@admin_date_changes.get("", response_model=Page[DateChangeResponse])
def date_changes(db: DB, admin: Admin, paging: Paging, status: DateChangeStatus | None = None):
    stmt = select(DateChange)
    if status is not None:
        stmt = stmt.where(DateChange.status == status)
    return paginate(db, stmt.order_by(DateChange.id.desc()), paging)


@admin_date_changes.patch("/{request_id}", response_model=DateChangeResponse)
def decide_date_change(request_id: int, body: DateChangeReview, db: DB, admin: Admin):
    return review_change(db, request_id, admin, body)
