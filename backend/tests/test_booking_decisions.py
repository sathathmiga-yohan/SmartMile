from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select

from app.config import Session, today
from app.models import AuditLog
from conftest import create_user
from test_mysql import API, request, transition, vehicle


def proposed(client, customer, booking, offset, days=3):
    start = today() + timedelta(days=offset)
    return client.post(f"{API}/bookings/{booking['id']}/date-changes", headers=customer,
                       json={"start_date": str(start), "end_date": str(start + timedelta(days=days))})


def decide(client, headers, change, status):
    return client.patch(f"{API}/admin/date-changes/{change['id']}", headers=headers,
                        json={"status": status, "reason": "Test decision"})


def test_date_change_preserves_then_moves_reservation(data_client):
    client = data_client
    admin, _ = create_user(client, admin=True)
    owner, _ = create_user(client)
    other, _ = create_user(client)
    car = vehicle(client, admin)
    booking = request(client, owner, car, offset=3)
    blocker = request(client, other, car, offset=8)
    assert transition(client, admin, booking, "CONFIRMED").status_code == 200
    assert proposed(client, other, booking, 8).status_code == 404
    response = proposed(client, owner, booking, 8)
    assert response.status_code == 201
    change = response.json()
    assert change["status"] == "PENDING"
    assert proposed(client, owner, booking, 12).status_code == 409
    current = client.get(f"{API}/bookings/{booking['id']}", headers=owner).json()
    assert current["start_date"] == booking["start_date"]
    assert current["date_changes"][0]["status"] == "PENDING"
    assert transition(client, admin, blocker, "CONFIRMED").status_code == 200
    assert decide(client, owner, change, "APPROVED").status_code == 403
    assert decide(client, admin, change, "APPROVED").status_code == 409
    assert transition(client, admin, blocker, "CANCELLED").status_code == 200
    assert decide(client, admin, change, "APPROVED").status_code == 200
    assert decide(client, admin, change, "REJECTED").status_code == 409
    updated = client.get(f"{API}/bookings/{booking['id']}", headers=owner).json()
    assert updated["start_date"] == change["start_date"]
    assert updated["status"] == "CONFIRMED"
    assert updated["rental_days"] == 3
    assert Decimal(updated["total_amount"]) == 3 * Decimal(booking["price_per_day"])
    assert updated["date_changes"][0]["status"] == "APPROVED"
    old_dates = {"start_date": booking["start_date"], "end_date": booking["end_date"]}
    assert client.get(f"{API}/vehicles/{car['id']}/availability", params=old_dates).json()["available"]
    with Session() as db:
        assert db.scalar(select(AuditLog.id).where(
            AuditLog.action == "booking.date_change", AuditLog.entity_id == change["id"],
            AuditLog.detail == "APPROVED",
        ))


def test_rejection_decisions_keep_history_and_require_reason(data_client):
    client = data_client
    admin, _ = create_user(client, admin=True)
    owner, _ = create_user(client)
    car = vehicle(client, admin)
    booking = request(client, owner, car, offset=4)
    change = proposed(client, owner, booking, 10).json()
    assert decide(client, admin, change, "REJECTED").status_code == 200
    current = client.get(f"{API}/bookings/{booking['id']}", headers=owner).json()
    assert current["start_date"] == booking["start_date"]
    assert current["date_changes"][0]["status"] == "REJECTED"
    assert transition(client, admin, booking, "REJECTED").status_code == 422
    replacement = proposed(client, owner, booking, 12).json()
    response = client.patch(f"{API}/admin/bookings/{booking['id']}/status", headers=admin,
                            json={"status": "REJECTED", "reason": "Unable to accommodate this rental"})
    assert response.status_code == 200
    rejected = response.json()
    assert rejected["status"] == "REJECTED"
    assert rejected["rejection_reason"] == "Unable to accommodate this rental"
    assert rejected["date_changes"][0]["id"] == replacement["id"]
    assert rejected["date_changes"][0]["status"] == "REJECTED"
    assert transition(client, admin, booking, "CONFIRMED").status_code == 409
    assert client.get(API + "/bookings", headers=owner, params={"period": "past"}).json()["total"] == 1

