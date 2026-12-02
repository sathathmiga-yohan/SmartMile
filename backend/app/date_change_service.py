from fastapi import HTTPException
from sqlalchemy import select

from .booking_service import locked_booking, validate_period
from .config import today, utcnow
from .models import BookingStatus as B, DateChange, DateChangeStatus as D, FleetStatus as V
from .repository import audit, conflicting


def ensure_eligible(booking, start, end):
    now = today()
    if not ((booking.status == B.PENDING and booking.start_date >= now)
            or (booking.status == B.CONFIRMED and booking.start_date > now)):
        raise HTTPException(409, "This booking can no longer be rescheduled")
    if (start, end) == (booking.start_date, booking.end_date):
        raise HTTPException(422, "Choose different rental dates")
    return validate_period(start, end)


def request_change(db, booking_id, customer, data):
    booking, _ = locked_booking(db, booking_id, customer.id)
    ensure_eligible(booking, data.start_date, data.end_date)
    if any(change.status == D.PENDING for change in booking.date_changes):
        raise HTTPException(409, "This booking already has a pending date change")
    request = DateChange(booking_id=booking.id, **data.model_dump(), status=D.PENDING)
    db.add(request)
    db.commit()
    return request


def review_change(db, request_id, admin, data):
    booking_id = db.scalar(select(DateChange.booking_id).where(DateChange.id == request_id))
    if booking_id is None:
        raise HTTPException(404, "Date change request not found")
    booking, vehicle = locked_booking(db, booking_id)
    request = db.get(DateChange, request_id, populate_existing=True)
    if request.status != D.PENDING:
        raise HTTPException(409, "This date change was already decided")
    if data.status == D.APPROVED:
        days = ensure_eligible(booking, request.start_date, request.end_date)
        if vehicle.status not in {V.AVAILABLE, V.RENTED} or conflicting(
            db, vehicle.id, request.start_date, request.end_date, booking.id
        ):
            raise HTTPException(409, "Vehicle unavailable for the requested dates")
        booking.start_date = request.start_date
        booking.end_date = request.end_date
        booking.rental_days = days
        booking.total_amount = days * booking.price_per_day
    request.status = data.status
    request.decision_reason = data.reason or None
    request.decided_at = utcnow()
    request.decided_by = admin.id
    audit(db, admin.id, "booking.date_change", "date_change", request.id, data.status.value)
    db.commit()
    return request

