from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import update

from app.config import Session, today, utcnow
from app.main import app
from app.models import RefreshSession
from conftest import ORIGIN, PASSWORD, create_user, identity


API = "/api/v1"


def vehicle(client, admin):
    tag = uuid4().hex[:12].upper()
    response = client.post(API+"/admin/vehicles", headers=admin, json={
        "name": "QA sedan", "brand": "QA-"+tag, "model": "Sedan", "manufacturing_year": 2024,
        "registration_number": "QA-"+tag, "category": "SEDAN", "transmission": "AUTOMATIC",
        "fuel_type": "HYBRID", "seats": 5, "price_per_day": "12000.25", "mileage": 21000,
        "color": "Blue", "description": "Private test database inventory",
    })
    assert response.status_code == 201, response.text
    return response.json()


def request(client, customer, car, offset=0, duration=2):
    start = today()+timedelta(days=offset)
    response = client.post(API+"/bookings", headers=customer, json={
        "vehicle_id": car["id"], "start_date": str(start), "end_date": str(start+timedelta(days=duration)),
    })
    assert response.status_code == 201, response.text
    return response.json()


def transition(client, headers, item, target):
    return client.patch(f"{API}/admin/bookings/{item['id']}/status", headers=headers, json={"status":target})


def test_registration_login_rotation_logout_and_expiry(data_client):
    client = data_client
    body = identity()
    response = client.post(API+"/auth/register", json=body)
    assert response.status_code == 201 and "password_hash" not in response.json()
    assert client.post(API+"/auth/register", json={**body,"email":body["email"].upper()}).status_code == 409
    credentials = {"email":body["email"],"password":PASSWORD}
    bad_login = client.post(API+"/auth/login", json={**credentials,"password":"incorrect"}, headers=ORIGIN)
    assert bad_login.status_code == 401
    login = client.post(API+"/auth/login", json=credentials, headers=ORIGIN)
    assert login.status_code == 200 and "HttpOnly" in login.headers["set-cookie"]
    original = client.cookies.get("velora_refresh")
    refreshed = client.post(API+"/auth/refresh", headers=ORIGIN)
    assert refreshed.status_code == 200 and original != client.cookies.get("velora_refresh")
    with TestClient(app, cookies={"velora_refresh": original}) as replay:
        assert replay.post(API+"/auth/refresh", headers=ORIGIN).status_code == 401
    token = {"Authorization":"Bearer "+refreshed.json()["access_token"]}
    assert client.post(API+"/auth/logout", headers=ORIGIN).status_code == 204
    assert client.get(API+"/auth/me", headers=token).status_code == 401
    client.post(API+"/auth/login",json=credentials,headers=ORIGIN)
    session_id = client.cookies.get("velora_refresh").split(".")[0]
    with Session.begin() as db:
        db.execute(update(RefreshSession).where(RefreshSession.id==session_id).values(expires_at=utcnow()-timedelta(seconds=1)))
    assert client.post(API+"/auth/refresh",headers=ORIGIN).status_code == 401


def test_permissions_profile_and_account_status(data_client):
    client=data_client
    admin,administrator=create_user(client,admin=True)
    customer,user=create_user(client)
    assert client.get(API+"/admin/dashboard",headers=customer).status_code==403
    assert client.patch(API+"/users/me",headers=customer,json={"full_name":"Updated QA name","phone_number":"+94771234567"}).status_code==200
    assert client.patch(API+"/users/me",headers=customer,json={"full_name":"QA name","phone_number":"+94771234567","role":"ADMIN"}).status_code==422
    assert client.patch(f"{API}/admin/customers/{administrator['id']}/status",headers=admin,json={"is_active":False}).status_code==404
    assert client.patch(f"{API}/admin/customers/{user['id']}/status",headers=admin,json={"is_active":False}).status_code==200
    assert client.get(API+"/auth/me",headers=customer).status_code==401
    assert client.post(API+"/auth/refresh",headers=ORIGIN).status_code==401
    assert client.post(API+"/auth/login",json={"email":user["email"],"password":PASSWORD},headers=ORIGIN).status_code==401


def test_fleet_booking_rules_and_real_dashboard(data_client):
    client=data_client
    admin,_=create_user(client,admin=True)
    customer,_=create_user(client)
    other,_=create_user(client)
    car=vehicle(client,admin)
    before=client.get(API+"/admin/dashboard",headers=admin).json()
    assert client.get(API+"/vehicles",params={"brand":car["brand"],"fuel_type":"HYBRID"}).json()["total"]==1
    assert client.get(API+"/vehicles",params={"brand":car["brand"],"seats":4}).json()["total"]==0
    item=request(client,customer,car)
    assert item["rental_days"]==2 and item["total_amount"]=="24000.50"
    assert client.get(f"{API}/bookings/{item['id']}",headers=other).status_code==404
    assert client.post(f"{API}/bookings/{item['id']}/cancel",headers=other,json={}).status_code==404
    assert transition(client,admin,item,"COMPLETED").status_code==409
    assert transition(client,admin,item,"CONFIRMED").status_code==200
    overlap=client.get(API+"/vehicles",params={"brand":car["brand"],"start_date":str(today()),"end_date":str(today()+timedelta(days=1))})
    assert overlap.json()["total"]==0
    assert client.patch(f"{API}/admin/vehicles/{car['id']}",headers=admin,json={"status":"MAINTENANCE"}).status_code==409
    assert client.patch(f"{API}/admin/vehicles/{car['id']}",headers=admin,json={"price_per_day":"10000"}).status_code==200
    cancelled=request(client,customer,car,offset=2)
    assert transition(client,admin,cancelled,"CONFIRMED").status_code==200
    assert client.post(f"{API}/bookings/{cancelled['id']}/cancel",headers=customer,json={}).status_code==200
    assert transition(client,admin,item,"ACTIVE").status_code==200
    assert request(client,customer,car,offset=2)["status"]=="PENDING"
    completed=transition(client,admin,item,"COMPLETED")
    assert completed.status_code==200 and completed.json()["total_amount"]=="24000.50"
    after=client.get(API+"/admin/dashboard",headers=admin).json()
    assert after["booking_status"]["COMPLETED"]==before["booking_status"]["COMPLETED"]+1
    assert client.delete(f"{API}/admin/vehicles/{car['id']}",headers=admin).json()=={"deactivated":True}


def test_mysql_serializes_concurrent_confirmations(data_client):
    client=data_client
    admin,_=create_user(client,admin=True)
    second_admin,_=create_user(client,admin=True)
    customer,_=create_user(client)
    car=vehicle(client,admin)
    first=request(client,customer,car,offset=5)
    second=request(client,customer,car,offset=6)
    barrier=Barrier(2)

    def confirm(headers,item):
        with TestClient(app) as thread_client:
            barrier.wait(timeout=10)
            return transition(thread_client,headers,item,"CONFIRMED").status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        first_result=pool.submit(confirm,admin,first)
        second_result=pool.submit(confirm,second_admin,second)
        assert sorted([first_result.result(timeout=15),second_result.result(timeout=15)])==[200,409]



def test_invalid_dates_fleet_image_roundtrip_and_contact(data_client):
    from io import BytesIO
    from PIL import Image

    client = data_client
    admin, _ = create_user(client, admin=True)
    customer, user = create_user(client)
    car = vehicle(client, admin)
    valid_date = str(today())
    assert client.post(API+"/bookings", headers=customer, json={
        "vehicle_id": car["id"], "start_date": valid_date, "end_date": valid_date,
    }).status_code == 422
    photo_path = f"{API}/admin/vehicles/{car['id']}/images"
    assert client.post(photo_path, headers=customer, files={"file": ("a.png", b"not an image", "image/png")}).status_code == 403
    assert client.post(photo_path, headers=admin, files={"file": ("a.png", b"not an image", "image/png")}).status_code == 422
    buffer = BytesIO()
    Image.new("RGB", (96, 64), color="blue").save(buffer, "PNG")
    upload = client.post(photo_path, headers=admin, files={"file": ("a.png", buffer.getvalue(), "image/png")},
                         data={"alt_text": "Blue test image", "primary": "true"})
    assert upload.status_code == 201, upload.text
    photo = upload.json()
    assert photo["is_primary"]
    assert client.get(photo["image_path"]).headers["content-type"] == "image/webp"
    assert client.get(f"{API}/vehicles/{car['id']}").json()["images"][0]["id"] == photo["id"]
    assert client.delete(f"{photo_path}/{photo['id']}", headers=admin).status_code == 204
    assert not client.get(f"{API}/vehicles/{car['id']}").json()["images"]
    assert client.get(photo["image_path"]).status_code == 404
    inquiry = client.post(API+"/contact", json={
        "name": user["full_name"], "email": user["email"], "message": "Question about my pickup time",
    })
    assert inquiry.status_code == 201
    assert client.get(API+"/admin/inquiries", headers=customer).status_code == 403
    assert client.get(API+"/admin/inquiries", headers=admin).json()["items"][0]["id"] == inquiry.json()["id"]

