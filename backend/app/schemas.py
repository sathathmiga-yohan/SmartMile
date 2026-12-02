from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated, Generic, Literal, TypeVar

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from .config import today
from .models import BookingStatus, Category, DateChangeStatus, FleetStatus, Fuel, Role, Transmission


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9][0-9 ()-]{6,22}$")]
Money = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
Year = Annotated[int, Field(ge=1950), AfterValidator(lambda year: validate_year(year))]
UTC = Annotated[datetime, AfterValidator(lambda value: value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value)]


def validate_year(year):
    if year > today().year + 1:
        raise ValueError("Manufacturing year is too far in the future")
    return year


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserLogin(Input):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]

    model_config = ConfigDict(extra="forbid")


class UserCreate(UserLogin):
    full_name: Name
    phone_number: Phone
    password: Annotated[str, Field(min_length=12, max_length=128)]


class UserUpdate(Input):
    full_name: Name
    phone_number: Phone


class UserResponse(Output):
    id: int
    email: EmailStr
    full_name: str
    phone_number: str
    role: Role
    is_active: bool
    created_at: UTC


class AccountStatus(Input):
    is_active: bool


class SessionResponse(Output):
    access_token: str
    user: UserResponse


class VehicleFields(Input):
    name: Name
    brand: Annotated[str, Field(min_length=1, max_length=80)]
    model: Annotated[str, Field(min_length=1, max_length=80)]
    manufacturing_year: Year
    registration_number: Annotated[str, Field(pattern=r"^[A-Za-z0-9 -]{2,24}$")]
    category: Category
    transmission: Transmission
    fuel_type: Fuel
    seats: Annotated[int, Field(ge=1, le=30)]
    price_per_day: Money
    mileage: Annotated[int, Field(ge=0, le=2000000)]
    color: Annotated[str, Field(min_length=1, max_length=60)]
    description: Annotated[str, Field(min_length=1, max_length=4000)]


class VehicleCreate(VehicleFields):
    status: FleetStatus = FleetStatus.AVAILABLE


class VehicleUpdate(Input):
    name: Name = None
    brand: Annotated[str, Field(min_length=1, max_length=80)] = None
    model: Annotated[str, Field(min_length=1, max_length=80)] = None
    manufacturing_year: Year = None
    registration_number: Annotated[str, Field(pattern=r"^[A-Za-z0-9 -]{2,24}$")] = None
    category: Category = None
    transmission: Transmission = None
    fuel_type: Fuel = None
    seats: Annotated[int, Field(ge=1, le=30)] = None
    price_per_day: Money = None
    mileage: Annotated[int, Field(ge=0, le=2000000)] = None
    color: Annotated[str, Field(min_length=1, max_length=60)] = None
    description: Annotated[str, Field(min_length=1, max_length=4000)] = None
    status: FleetStatus = None


class ImageResponse(Output):
    id: int
    image_path: str
    alt_text: str
    is_primary: bool
    display_order: int


class VehicleResponse(Output):
    id: int
    name: str
    brand: str
    model: str
    manufacturing_year: int
    category: Category
    transmission: Transmission
    fuel_type: Fuel
    seats: int
    price_per_day: Decimal
    mileage: int
    color: str
    description: str
    status: FleetStatus
    images: list[ImageResponse]


class AdminVehicleResponse(VehicleResponse):
    registration_number: str


class BookingCreate(Input):
    vehicle_id: Annotated[int, Field(gt=0)]
    start_date: date
    end_date: date


class Cancellation(Input):
    reason: Annotated[str, Field(max_length=500)] = ""


class BookingUpdate(Cancellation):
    status: BookingStatus


class DateChangeCreate(Input):
    start_date: date
    end_date: date


class DateChangeReview(Cancellation):
    status: Literal[DateChangeStatus.APPROVED, DateChangeStatus.REJECTED]


class DateChangeResponse(Output):
    id: int
    booking_id: int
    start_date: date
    end_date: date
    status: DateChangeStatus
    decision_reason: str | None
    created_at: UTC
    decided_at: UTC | None


class BookingResponse(Output):
    id: int
    booking_reference: str
    customer_id: int
    vehicle_id: int
    vehicle: VehicleResponse
    start_date: date
    end_date: date
    rental_days: int
    price_per_day: Decimal
    total_amount: Decimal
    status: BookingStatus
    cancellation_reason: str | None
    rejection_reason: str | None
    rejected_at: UTC | None
    date_changes: list[DateChangeResponse]
    cancelled_at: UTC | None
    confirmed_at: UTC | None
    activated_at: UTC | None
    completed_at: UTC | None
    created_at: UTC


class Availability(Output):
    available: bool
    rental_days: int
    price_per_day: Decimal
    total_amount: Decimal


T = TypeVar("T")


class Page(Output, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class CustomerDetail(Output):
    user: UserResponse
    bookings: Page[BookingResponse]


class AdminDashboardResponse(Output):
    total_customers: int
    total_vehicles: int
    total_bookings: int
    fleet_status: dict[FleetStatus, int]
    booking_status: dict[BookingStatus, int]
    completed_rental_booking_value: Decimal
    recent_bookings: list[BookingResponse]

