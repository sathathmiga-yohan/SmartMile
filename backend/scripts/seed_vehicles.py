from decimal import Decimal
from pathlib import Path

from sqlalchemy import select

from app.config import Session
from app.models import Category, Fuel, Transmission, Vehicle, VehicleImage


DEMO = [
    ("Mercedes-Benz", "CLA", "LUXURY", "PETROL", "Ocean blue", 28000),
    ("BMW", "3 Series", "LUXURY", "PETROL", "Silver", 26000),
    ("Audi", "A4", "LUXURY", "PETROL", "Black", 24500),
    ("Toyota", "Corolla", "SEDAN", "PETROL", "Silver", 10500),
    ("Toyota", "Prius", "SEDAN", "HYBRID", "White", 12500),
    ("Honda", "Civic", "SEDAN", "PETROL", "Dark grey", 13500),
    ("Honda", "Fit", "HATCHBACK", "HYBRID", "Blue", 8500),
    ("Suzuki", "Swift", "HATCHBACK", "PETROL", "Red", 7800),
    ("Toyota", "RAV4", "SUV", "HYBRID", "Green", 18500),
    ("Hyundai", "Tucson", "SUV", "PETROL", "Grey", 17500),
    ("Kia", "Sportage", "SUV", "DIESEL", "White", 16900),
    ("Nissan", "Leaf", "ELECTRIC", "ELECTRIC", "White", 11500),
]


def main():
    created = 0
    with Session.begin() as db:
        for index, (brand, model, category, fuel, color, price) in enumerate(DEMO, 1):
            registration = f"VEL-DEMO-{index:03}"
            if db.scalar(select(Vehicle.id).where(Vehicle.registration_number == registration)):
                continue
            name = f"{brand} {model}"
            vehicle = Vehicle(name=name, brand=brand, model=model, manufacturing_year=2022,
                              registration_number=registration, category=Category(category),
                              fuel_type=Fuel(fuel), transmission=Transmission.AUTOMATIC, seats=5,
                              price_per_day=Decimal(price), color=color, mileage=14000 + 1300 * index,
                              description=f"Demonstration inventory. This {name} illustrates VELORA’s {category.lower()} collection.")
            filename = f"vehicle-{index:02}.webp"
            if (Path(__file__).resolve().parents[2] / "frontend/public/images" / filename).is_file():
                vehicle.images.append(VehicleImage(image_path=f"/images/{filename}", alt_text=f"{name} illustrative photo", is_primary=True))
            db.add(vehicle)
            created += 1
    print(f"Added {created} demonstration vehicles")


if __name__ == "__main__":
    main()

