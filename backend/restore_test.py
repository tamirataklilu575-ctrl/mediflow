import gzip
import sys
from pathlib import Path

from bson import json_util
from pymongo import MongoClient

from app.core.config import settings

TEST_DB = "mediflow_restore_test"

if len(sys.argv) != 2:
    raise SystemExit("Usage: python restore_test.py backups\\FILE.json.gz")
if settings.mongodb_db_name == TEST_DB:
    raise SystemExit("Wrong database. Stopped.")

with gzip.open(Path(sys.argv[1]), "rt", encoding="utf-8") as f:
    backup = json_util.loads(f.read())

client = MongoClient(settings.mongodb_url)
client.drop_database(TEST_DB)
db = client[TEST_DB]

ok = True
for name, docs in backup["collections"].items():
    if docs:
        db[name].insert_many(docs)
    restored = db[name].count_documents({})
    same = restored == len(docs)
    ok = ok and same
    print(f"{name}: backup {len(docs)}, restored {restored} {'OK' if same else 'MISMATCH'}")

client.drop_database(TEST_DB)
client.close()
print("RESTORE TEST PASSED" if ok else "RESTORE TEST FAILED")