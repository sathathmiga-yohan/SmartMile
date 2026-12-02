from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select

from .config import today, utcnow
from .models import Booking, BookingStatus as B, DateChangeStatus as D, FleetStatus as V
from .repository import audit, conflicting, vehicle_by_id


TRANSITIONS = {B.PENDING: {B.CONFIRMED, B.CANCELLED, B.REJECTED},
               B.CONFIRMED: {B.ACTIVE, B.CANCELLED}, B.ACTIVE: {B.COMPLETED}}


def validate_period(start, end):
    days = (end - start).days
    if start < today() or days < 1:
        raise HTTPException(422, "Choose a start date from today and a rental of at least one day")
    return days


def quote(db, vehicle, start, end):
    days = validate_period(start, end)
    available = vehicle.status in {V.AVAILABLE, V.RENTED} and not conflicting(db, vehicle.id, start, end)
    return {"available": available, "rental_days": days, "price_per_day": vehicle.price_per_day,
            "total_amount": days * vehicle.price_per_day}


def create_booking(db, customer_id, data):
    vehicle = vehicle_by_id(db, data.vehicle_id, lock=True)
    pricing = quote(db, vehicle, data.start_date, data.end_date)
    if not pricing.pop("available"):
        raise HTTPException(409, "Vehicle unavailable for these dates")
    booking = Booking(**data.model_dump(), **pricing, customer_id=customer_id,
                      booking_reference=f"VEL-{uuid4().hex[:16].upper()}")
    db.add(booking)
    db.commit()
    return booking


def get_booking(db, booking_id, owner=None):
    stmt = select(Booking).where(Booking.id == booking_id)
    if owner is not None:
        stmt = stmt.where(Booking.customer_id == owner)
    booking = db.scalar(stmt)
    if booking is None:
        raise HTTPException(404, "Booking not found")
    return booking


def locked_booking(db, booking_id, owner=None):
    booking = get_booking(db, booking_id, owner)
    vehicle = vehicle_by_id(db, booking.vehicle_id, lock=True)
    db.refresh(booking)
    db.expire(booking, ["date_changes"])
    return booking, vehicle


def transition(db, booking_id, target, actor, reason="", customer_action=False):
    booking, vehicle = locked_booking(db, booking_id, actor.id if customer_action else None)
    if target not in TRANSITIONS.get(booking.status, set()):
        raise HTTPException(409, "Invalid booking status transition")
    now = utcnow()
    if target == B.CONFIRMED:
        if booking.start_date < today() or vehicle.status not in {V.AVAILABLE, V.RENTED} or conflicting(
            db, vehicle.id, booking.start_date, booking.end_date, booking.id
        ):
            raise HTTPException(409, "Vehicle unavailable for confirmation")
        booking.confirmed_at = now
    elif target == B.ACTIVE:
        if vehicle.status != V.AVAILABLE or not booking.start_date <= today() < booking.end_date:
            raise HTTPException(409, "Activation requires an available vehicle and a current rental period")
        booking.activated_at = now
        vehicle.status = V.RENTED
    elif target == B.COMPLETED:
        booking.completed_at = now
        if vehicle.status == V.RENTED:
            vehicle.status = V.AVAILABLE
    elif target == B.CANCELLED:
        if customer_action and booking.status == B.CONFIRMED and booking.start_date <= today():
            raise HTTPException(409, "Confirmed bookings can only be cancelled before pickup")
        booking.cancelled_at = now
        booking.cancellation_reason = reason or None
    elif target == B.REJECTED:
        if not reason.strip():
            raise HTTPException(422, "A rejection reason is required")
        booking.rejection_reason = reason
        booking.rejected_at = now
    if target in {B.ACTIVE, B.CANCELLED, B.REJECTED}:
        for change in booking.date_changes:
            if change.status == D.PENDING:
                change.status = D.REJECTED
                change.decision_reason = "Booking is no longer eligible for date changes"
                change.decided_at = now
                audit(db, actor.id, "booking.date_change", "date_change", change.id, D.REJECTED.value)
    booking.status = target
    audit(db, actor.id, "booking.status", "booking", booking.id, target.value)
    db.commit()
    return booking


