<div align="center">

# MediFlow

**Clinic management platform for patients, appointments, medical records, prescriptions and billing.**

Role-based access · Audit trail · Exact money handling · Built for clinics in Ethiopia

FastAPI · MongoDB · React · TypeScript

</div>

---

**Status: in use.** MediFlow runs in a live clinic, where it is introduced step by step alongside the existing paper records. Hardening and new features continue; see the [roadmap](#roadmap).

> **Health data notice.** MediFlow handles health data. Anyone who runs it with real patient data is responsible for legal compliance (for example the Ethiopian Personal Data Protection Proclamation No. 1321/2024), hosting, backups and staff training. It is not a certified medical device. For testing, demos and screenshots, use made-up data only.

<!--
Screenshots: put your images in docs/screenshots/ (made-up data only),
then delete the lines "<!--" and "-->" around this block.

| Dashboard | Appointments (week) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Appointments](docs/screenshots/appointments.png) |

| Medical record | Monthly report |
|---|---|
| ![Medical record](docs/screenshots/record.png) | ![Monthly report](docs/screenshots/report.png) |
-->

## Contents

[Features](#features) · [Roles](#roles) · [Design decisions](#design-decisions) · [Tech stack](#tech-stack) · [API overview](#api-overview) · [Getting started](#getting-started) · [Testing](#testing) · [Deployment](#deployment) · [Backups](#backups) · [Roadmap](#roadmap)

## Features

**Front desk**
- Patient registration with unique IDs (`MF-000001`), search, gender filter, pagination
- Patient profile: edit details, medical history (blood group, allergies, chronic conditions, surgeries), visit timeline
- Appointments: day and week views, doctor working hours, free-slot picker, double-booking protection, rescheduling, no-show tracking
- Waiting list, served in the order patients were added

**Clinical**
- Electronic medical records: symptoms, vital signs (blood pressure, temperature, pulse, breathing, oxygen), BMI, clinical notes, diagnosis history
- Prescriptions linked to a visit, printable, cancelled only by the prescribing doctor
- Medical history and records are visible only to doctors and admins

**Billing and finance**
- Invoices with totals calculated on the server
- Partial and full payments, overpayment blocked, list of unpaid invoices, printable receipts
- Refunds (admin only, reason required), recorded as new lines
- Expenses, never deleted, only voided with a reason
- Daily and monthly reports: revenue, refunds, expenses, profit, per-day chart

**Administration**
- Role-aware dashboard (receptionists and doctors never see revenue)
- Staff accounts: create, block, unblock
- Audit log of logins, access to medical data, and financial actions
- Responsive interface for desktop, tablet and phone

## Roles

| | Admin | Doctor | Receptionist |
|---|:---:|:---:|:---:|
| Dashboard | with revenue | own appointments | without revenue |
| View and search patients | yes | yes | yes |
| Register and edit patients | yes | no | yes |
| Medical history | read | read and write | no |
| Book and move appointments | yes | no | yes |
| Complete appointments | yes | own only | no |
| Doctor schedules | any doctor | own | no |
| Waiting list | yes | no | yes |
| Medical records, prescriptions | read | read and write | no |
| Billing and receipts | yes | no | yes |
| Refunds, expenses, reports | yes | no | no |
| Staff and audit log | yes | no | no |

Every rule is enforced on the server, not only in the interface.

## Design decisions

- **Rules live on the server.** Hiding a button is not security. Each endpoint checks the caller's role, and the test suite proves it for every role.
- **Money is stored in whole santim.** Amounts are integers in the database and converted to birr only for display, so there are no floating point errors. Inputs with more than two decimals are rejected.
- **Payments are never edited.** A refund is a new line on the invoice with a reason. The original payment stays in the history.
- **Payments are race-safe.** The "not more than the balance" check runs inside the database update itself, so two requests at the same moment cannot overpay an invoice.
- **Nothing clinical is deleted.** Medical records cannot be deleted. Expenses are voided with a reason. Prescriptions are cancelled, not removed.
- **The audit log stays harmless.** It records who did what and to which record, never passwords, tokens or clinical text.
- **Time is explicit.** The database keeps UTC; the clinic works in Ethiopian time (UTC+3, no daylight saving), and reports are cut at the clinic's midnight.
- **A backup counts only if it was restored.** The repo includes a restore test, not only a backup script.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Tailwind CSS, Vite |
| Backend | Python, FastAPI, Pydantic |
| Database | MongoDB (Atlas) with the Beanie ODM |
| Auth | JWT, bcrypt |
| Tests | pytest, 29 tests |
| Hosting | Render (API and static site), MongoDB Atlas |

## API overview

Interactive documentation is generated at `/docs`.

| Area | Prefix |
|---|---|
| Authentication | `/auth` |
| Staff accounts | `/users` |
| Patients, medical history, visits | `/patients` |
| Doctor schedules and free slots | `/doctors` |
| Appointments | `/appointments` |
| Waiting list | `/waiting-list` |
| Medical records | `/records` |
| Prescriptions | `/prescriptions` |
| Invoices, payments, refunds | `/billing` |
| Expenses | `/expenses` |
| Daily and monthly reports | `/reports` |
| Dashboard | `/dashboard` |
| Audit log | `/audit` |

## Project structure

```
MediFlow/
├── backend/
│   ├── app/
│   │   ├── core/        # config, database, security, audit, money, clinic time
│   │   ├── models/      # Beanie documents
│   │   ├── schemas/     # request and response models
│   │   ├── routers/     # one file per area
│   │   ├── services/    # shared business logic (availability)
│   │   ├── deps.py      # authentication and role checks
│   │   └── main.py
│   ├── tests/
│   ├── backup_db.py
│   ├── restore_test.py
│   └── requirements.txt
└── frontend/
    └── src/
        ├── pages/       # one file per screen
        ├── components/
        └── api.ts       # all calls to the API
```

## Getting started

### Requirements

- Python 3.11 or newer
- Node.js 20 or newer
- A [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (the free tier is fine for trying it out; use a paid tier with backups for real use)

### 1. Backend

```bash
git clone https://github.com/tamirataklilu575-ctrl/mediflow.git
cd mediflow/backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill it in:

| Variable | Meaning |
|---|---|
| `MONGODB_URL` | Atlas connection string |
| `MONGODB_DB_NAME` | database name, for example `mediflow_dev` |
| `SECRET_KEY` | long random secret used to sign tokens |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | token lifetime, for example `30` |
| `ALLOWED_ORIGINS` | web app addresses allowed to call the API, comma separated |

Generate a secret key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Start the API:

```bash
python -m uvicorn app.main:app --reload
```

### 2. First admin

On an empty database, call `POST /auth/setup` once from `/docs` with an email, name and password. It works only while there are no users. After that, the admin creates every other account on the **Staff** page.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. To use another API address, set `VITE_API_URL` before building.

## Testing

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -v
```

The tests use a separate `mediflow_test` database that is dropped before and after the run, so real data is never touched. They cover permissions for every role, double-booking, schedules, refunds, exact money handling, reports, the audit trail and login lockout.

## Deployment

- **API:** Python web service, root directory `backend`, build command `pip install -r requirements.txt`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Web app:** static site, root directory `frontend`, build command `npm install && npm run build`, publish directory `dist`, with `VITE_API_URL` set to the API address
- Set `ALLOWED_ORIGINS` on the API to the web app address
- Use a separate database for production (for example `mediflow_prod`) and never share it with development

## Backups

```bash
cd backend
python backup_db.py
python restore_test.py backups/FILE.json.gz
```

`backup_db.py` writes a compressed copy of the database. `restore_test.py` restores it into a temporary database, compares the counts and deletes the temporary copy. Backups contain patient data: keep them encrypted, store a second copy elsewhere, and never commit them (`backups/` is ignored by Git).

## Roadmap

- Access by assignment: doctors see only the patients they treat, with a reasoned emergency override
- Password reset and token refresh
- Queue management: check-in, queue number, now serving
- Amharic and English interface, Ethiopian calendar display
- Notification centre and SMS reminders
- Laboratory, pharmacy inventory and document management
- Hosting inside Ethiopia and an automated backup schedule

## Author

Aklilu Tamirat, Machine Learning Engineer | Full-Stack Web Developer, Addis Ababa.