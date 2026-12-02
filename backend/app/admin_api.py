from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError

from .booking_api import booking_list
from .config import utcnow
from .models import Booking, BookingStatus as B, FleetStatus as V, RefreshSession, Role, User, Vehicle, VehicleImage
from .repository import RESERVED, audit, commit_unique, paginate, vehicle_by_id
from .schemas import AccountStatus, AdminDashboardResponse, AdminVehicleResponse, CustomerDetail, ImageResponse, Page, UserResponse, VehicleCreate, VehicleUpdate
from .security import Admin, DB
from .storage import purge_image, store_image
from .vehicle_api import Paging, admin_fleet


admin_api = APIRouter(prefix="/admin", tags=["administration"])


def protect_status(db, vehicle, status):
    if status is None or status == vehicle.status:
        return
    if status == V.RENTED or vehicle.status == V.RENTED:
        raise HTTPException(409, "Change rental status through booking operations")
    if status in {V.INACTIVE, V.MAINTENANCE} and db.scalar(
        select(Booking.id).where(Booking.vehicle_id == vehicle.id, Booking.status.in_(RESERVED)).limit(1)
    ):
        raise HTTPException(409, "Resolve confirmed and active bookings before changing vehicle status")


@admin_fleet.post("", status_code=201, response_model=AdminVehicleResponse)
def add_vehicle(body: VehicleCreate, db: DB, admin: Admin):
    if body.status == V.RENTED:
        raise HTTPException(422, "Rental status comes from an active booking")
    vehicle = Vehicle(**body.model_dump())
    vehicle.registration_number = vehicle.registration_number.upper()
    db.add(vehicle)
    try:
        db.flush()
    except IntegrityError as error:
        if getattr(error.orig, "args", (None,))[0] == 1062:
            db.rollback()
            raise HTTPException(409, "Registration number already exists") from None
        raise
    audit(db, admin.id, "vehicle.create", "vehicle", vehicle.id)
    commit_unique(db, "Registration number already exists")
    return vehicle


@admin_fleet.get("/{vehicle_id}", response_model=AdminVehicleResponse)
def admin_vehicle(vehicle_id: int, db: DB, admin: Admin):
    return vehicle_by_id(db, vehicle_id)


@admin_fleet.patch("/{vehicle_id}", response_model=AdminVehicleResponse)
def edit_vehicle(vehicle_id: int, body: VehicleUpdate, db: DB, admin: Admin):
    vehicle = vehicle_by_id(db, vehicle_id, lock=True)
    data = body.model_dump(exclude_unset=True)
    protect_status(db, vehicle, data.get("status"))
    if "registration_number" in data:
        data["registration_number"] = data["registration_number"].upper()
    for key, value in data.items():
        setattr(vehicle, key, value)
    audit(db, admin.id, "vehicle.update", "vehicle", vehicle.id, ",".join(data))
    commit_unique(db, "Registration number already exists")
    return vehicle


@admin_fleet.delete("/{vehicle_id}")
def remove_vehicle(vehicle_id: int, db: DB, admin: Admin):
    vehicle = vehicle_by_id(db, vehicle_id, lock=True)
    protect_status(db, vehicle, V.INACTIVE)
    has_history = db.scalar(select(Booking.id).where(Booking.vehicle_id == vehicle.id).limit(1)) is not None
    photos = []
    if has_history:
        vehicle.status = V.INACTIVE
    else:
        photos = [image.image_path for image in vehicle.images]
        db.delete(vehicle)
    audit(db, admin.id, "vehicle.deactivate" if has_history else "vehicle.delete", "vehicle", vehicle_id)
    db.commit()
    for photo in photos:
        purge_image(photo)
    return {"deactivated": has_history}


@admin_fleet.post("/{vehicle_id}/images", response_model=ImageResponse, status_code=201)
def upload_image(vehicle_id: int, db: DB, admin: Admin, file: Annotated[UploadFile, File()],
                 alt_text: Annotated[str, Form(max_length=150)] = "",
                 primary: Annotated[bool, Form()] = False):
    vehicle = vehicle_by_id(db, vehicle_id, lock=True)
    if len(vehicle.images) >= 12:
        raise HTTPException(409, "A vehicle can have up to 12 images")
    path = store_image(file)
    try:
        if primary:
            for image in vehicle.images:
                image.is_primary = False
        image = VehicleImage(vehicle_id=vehicle_id, image_path=f"/uploads/{path.name}",
                             alt_text=alt_text.strip() or vehicle.name, is_primary=primary or not vehicle.images,
                             display_order=max((i.display_order for i in vehicle.images), default=-1) + 1)
        db.add(image)
        audit(db, admin.id, "vehicle.image.add", "vehicle", vehicle_id)
        db.commit()
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return image


@admin_fleet.delete("/{vehicle_id}/images/{image_id}", status_code=204)
def remove_image(vehicle_id: int, image_id: int, db: DB, admin: Admin):
    vehicle = vehicle_by_id(db, vehicle_id, lock=True)
    image = next((image for image in vehicle.images if image.id == image_id), None)
    if image is None:
        raise HTTPException(404, "Image not found")
    if image.is_primary:
        replacement = next((other for other in vehicle.images if other.id != image_id), None)
        if replacement:
            replacement.is_primary = True
    filename = image.image_path
    db.delete(image)
    audit(db, admin.id, "vehicle.image.remove", "vehicle", vehicle_id)
    db.commit()
    purge_image(filename)


def lookup_customer(db, customer_id, lock=False):
    stmt = select(User).where(User.id == customer_id, User.role == Role.CUSTOMER)
    if lock:
        stmt = stmt.with_for_update()
    user = db.scalar(stmt)
    if user is None:
        raise HTTPException(404, "Customer not found")
    return user


@admin_api.get("/customers", response_model=Page[UserResponse])
def customers(db: DB, admin: Admin, paging: Paging, search: str = ""):
    if len(search) > 100:
        raise HTTPException(422, "Search is too long")
    stmt = select(User).where(User.role == Role.CUSTOMER).order_by(User.id.desc())
    if search.strip():
        term = search.strip()
        stmt = stmt.where(or_(User.full_name.icontains(term, autoescape=True),
                              User.email.icontains(term, autoescape=True)))
    return paginate(db, stmt, paging)


@admin_api.get("/customers/{customer_id}", response_model=CustomerDetail)
def customer_detail(customer_id: int, db: DB, admin: Admin, paging: Paging):
    return {"user": lookup_customer(db, customer_id),
            "bookings": paginate(db, booking_list().where(Booking.customer_id == customer_id), paging)}


@admin_api.patch("/customers/{customer_id}/status", response_model=UserResponse)
def customer_status(customer_id: int, body: AccountStatus, db: DB, admin: Admin):
    user = lookup_customer(db, customer_id, lock=True)
    user.is_active = body.is_active
    if not user.is_active:
        db.execute(update(RefreshSession).where(RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None))
                   .values(revoked_at=utcnow()))
    audit(db, admin.id, "customer.status", "user", user.id, "active" if user.is_active else "inactive")
    db.commit()
    return user


@admin_api.get("/dashboard", response_model=AdminDashboardResponse)
def dashboard(db: DB, admin: Admin):
    fleet = dict(db.execute(select(Vehicle.status, func.count()).group_by(Vehicle.status)).all())
    booking = dict(db.execute(select(Booking.status, func.count()).group_by(Booking.status)).all())
    return {
        "total_customers": db.scalar(select(func.count()).select_from(User).where(User.role == Role.CUSTOMER)),
        "total_vehicles": sum(fleet.values()),
        "total_bookings": sum(booking.values()),
        "fleet_status": {status: fleet.get(status, 0) for status in V},
        "booking_status": {status: booking.get(status, 0) for status in B},
        "completed_rental_booking_value": db.scalar(select(func.coalesce(func.sum(Booking.total_amount), 0))
                                                     .where(Booking.status == B.COMPLETED)),
        "recent_bookings": db.scalars(booking_list().limit(8)).all(),
    }




