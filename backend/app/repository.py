from typing import Annotated

from fastapi import HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from .models import AuditLog, Booking, BookingStatus, Vehicle


def pagination(page: Annotated[int, Query(ge=1, le=100000)] = 1,
               page_size: Annotated[int, Query(ge=1, le=100)] = 12):
    return page, page_size


def paginate(db, statement, pagination_args):
    page, size = pagination_args
    count = db.scalar(select(func.count()).select_from(statement.order_by(None).subquery()))
    rows = db.scalars(statement.offset((page - 1) * size).limit(size)).all()
    return {"items": rows, "total": count, "page": page, "page_size": size}


def vehicle_by_id(db, vehicle_id, lock=False):
    stmt = select(Vehicle).where(Vehicle.id == vehicle_id)
    if lock:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    vehicle = db.scalar(stmt)
    if vehicle is None:
        raise HTTPException(404, "Vehicle not found")
    return vehicle


RESERVED = (BookingStatus.CONFIRMED, BookingStatus.ACTIVE)


def overlaps(start, end):
    return (Booking.start_date < end, Booking.end_date > start)


def conflicting(db, vehicle_id, start, end, exclude_id=None):
    stmt = select(Booking.id).where(Booking.vehicle_id == vehicle_id, Booking.status.in_(RESERVED), *overlaps(start, end))
    if exclude_id is not None:
        stmt = stmt.where(Booking.id != exclude_id)
    return db.scalar(stmt.limit(1)) is not None


def audit(db, actor_id, action, entity_type, entity_id, detail=""):
    db.add(AuditLog(actor_id=actor_id, action=action, entity_type=entity_type, entity_id=entity_id, detail=detail))


def commit_unique(db, message):
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if getattr(error.orig, "args", (None,))[0] == 1062:
            raise HTTPException(409, message) from None
        raise

