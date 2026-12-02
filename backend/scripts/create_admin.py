from getpass import getpass

from pydantic import ValidationError
from sqlalchemy import select

from app.config import Session
from app.models import Role, User
from app.schemas import UserCreate
from app.security import hasher


def main():
    name = input("Full name: ")
    email = input("Email: ")
    phone = input("Phone: ")
    password = getpass("Password: ")
    if password != getpass("Confirm password: "):
        raise SystemExit("Passwords do not match")
    try:
        data = UserCreate(full_name=name.strip(), email=email.strip(), phone_number=phone.strip(), password=password)
    except ValidationError:
        raise SystemExit("Enter a valid name, email, phone, and a 12–128 character password") from None
    with Session.begin() as db:
        if db.scalar(select(User.id).where(User.email == data.email.casefold())):
            raise SystemExit("Email already belongs to an account")
        db.add(User(full_name=data.full_name, email=data.email.casefold(), phone_number=data.phone_number,
                    password_hash=hasher.hash(data.password), role=Role.ADMIN))
    print("Administrator created")


if __name__ == "__main__":
    main()

