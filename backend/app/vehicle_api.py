from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select

from .booking_service import quote, validate_period
from .models import Booking, Category, FleetStatus as V, Fuel, Transmission, Vehicle
from .repository import RESERVED, overlaps, paginate, pagination, vehicle_by_id
from .schemas import AdminVehicleResponse, Availability, Page, VehicleResponse
from .security import Admin, DB


vehicles = APIRouter(prefix="/vehicles", tags=["fleet"])
admin_fleet = APIRouter(prefix="/admin/vehicles", tags=["fleet administration"])
Paging = Annotated[tuple, Depends(pagination)]


def fleet_query(
    search: Annotated[str, Query(max_length=100)] = "",
    category: Category | None = None,
    brand: Annotated[str | None, Query(max_length=80)] = None,
    min_price: Annotated[Decimal | None, Query(ge=0, le=9999999999)] = None,
    max_price: Annotated[Decimal | None, Query(ge=0, le=9999999999)] = None,
    transmission: Transmission | None = None, fuel_type: Fuel | None = None,
    seats: Annotated[int | None, Query(ge=1, le=30)] = None,
    start_date: date | None = None, end_date: date | None = None,
    sort: Annotated[str, Query(pattern="^(newest|price_asc|price_desc|name)$")] = "newest",
):
    stmt = select(Vehicle)
    if search.strip():
        stmt = stmt.where(or_(Vehicle.name.icontains(search.strip(), autoescape=True),
                              Vehicle.brand.icontains(search.strip(), autoescape=True),
                              Vehicle.model.icontains(search.strip(), autoescape=True)))
    for col, value in [(Vehicle.category, category), (Vehicle.brand, brand), (Vehicle.transmission, transmission),
                       (Vehicle.fuel_type, fuel_type), (Vehicle.seats, seats)]:
        if value is not None:
            stmt = stmt.where(col == value)
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(422, "Minimum price must be at most the maximum price")
    if min_price is not None:
        stmt = stmt.where(Vehicle.price_per_day >= min_price)
    if max_price is not None:
        stmt = stmt.where(Vehicle.price_per_day <= max_price)
    if (start_date is None) != (end_date is None):
        raise HTTPException(422, "Choose both pickup and return dates")
    if start_date is not None:
        validate_period(start_date, end_date)
        conflict = select(Booking.id).where(Booking.vehicle_id == Vehicle.id, Booking.status.in_(RESERVED),
                                            *overlaps(start_date, end_date)).exists()
        stmt = stmt.where(Vehicle.status.in_([V.AVAILABLE, V.RENTED]), ~conflict)
    orders = {"newest": Vehicle.id.desc(), "price_asc": Vehicle.price_per_day.asc(),
              "price_desc": Vehicle.price_per_day.desc(), "name": Vehicle.name.asc()}
    return stmt.order_by(orders[sort], Vehicle.id)


FleetQuery = Annotated[object, Depends(fleet_query)]


@vehicles.get("", response_model=Page[VehicleResponse])
def list_vehicles(db: DB, paging: Paging, query: FleetQuery):
    return paginate(db, query.where(Vehicle.status != V.INACTIVE), paging)


@admin_fleet.get("", response_model=Page[AdminVehicleResponse])
def list_admin_vehicles(db: DB, admin: Admin, paging: Paging, query: FleetQuery, status: V | None = None):
    if status is not None:
        query = query.where(Vehicle.status == status)
    return paginate(db, query, paging)


def public_vehicle(db, vehicle_id):
    vehicle = vehicle_by_id(db, vehicle_id)
    if vehicle.status == V.INACTIVE:
        raise HTTPException(404, "Vehicle not found")
    return vehicle


@vehicles.get("/{vehicle_id}", response_model=VehicleResponse)
def detail(vehicle_id: int, db: DB):
    return public_vehicle(db, vehicle_id)


@vehicles.get("/{vehicle_id}/availability", response_model=Availability)
def availability(vehicle_id: int, start_date: date, end_date: date, db: DB):
    return quote(db, public_vehicle(db, vehicle_id), start_date, end_date)

