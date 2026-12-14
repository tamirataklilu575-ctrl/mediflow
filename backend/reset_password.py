import getpass

import bcrypt
from pymongo import MongoClient

from app.core.config import settings

print(f"Database that will be changed: {settings.mongodb_db_name}")
if input("Continue? (y/n): ").strip().lower() != "y":
    raise SystemExit("Stopped. Nothing was changed.")

email = input("Email of the account: ").strip().lower()
password = getpass.getpass("New password (at least 8 characters, hidden while typing): ")

if len(password) < 8:
    raise SystemExit("Password is too short. Nothing was changed.")

hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

client = MongoClient(settings.mongodb_url)
result = client[settings.mongodb_db_name]["users"].update_one(
    {"email": email}, {"$set": {"hashed_password": hashed}}
)
client.close()

if result.matched_count == 0:
    print("No account found with that email. Nothing was changed.")
else:
    print("Done. You can log in with the new password.")