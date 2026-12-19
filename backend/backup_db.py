import gzip
from datetime import datetime
from pathlib import Path

from bson import json_util
from pymongo import MongoClient

from app.core.config import settings

print(f"Database that will be backed up: {settings.mongodb_db_name}")
if input("Continue? (y/n): ").strip().lower() != "y":
    raise SystemExit("Stopped.")

out_dir = Path("backups")
out_dir.mkdir(exist_ok=True)
stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
target = out_dir / f"{settings.mongodb_db_name}_{stamp}.json.gz"

client = MongoClient(settings.mongodb_url)
db = client[settings.mongodb_db_name]

collections = {}
for name in sorted(db.list_collection_names()):
    collections[name] = list(db[name].find({}))
client.close()

payload = {"database": settings.mongodb_db_name, "created": stamp, "collections": collections}
with gzip.open(target, "wt", encoding="utf-8") as f:
    f.write(json_util.dumps(payload))

print(f"Backup saved: {target}")
for name, docs in collections.items():
    print(f"  {name}: {len(docs)}")