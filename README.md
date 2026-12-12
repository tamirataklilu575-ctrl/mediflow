# MediFlow: Clinic Management System

A full-stack clinic management platform that helps a small clinic manage patients, appointments, medical records, prescriptions, billing and daily reports, with role-based access for admins, doctors and receptionists.

> **Note:** This is a learning and portfolio project. It uses synthetic data only. Never enter real patient information.

## Features

- **Authentication:** login with JWT tokens, bcrypt password hashing
- **Roles and permissions:** admin, doctor, receptionist (each role sees and does only what it should)
- **Patients:** registration with unique IDs (MF-000001), search by name, phone or ID
- **Appointments:** booking with double-booking protection, complete or cancel
- **Medical records:** written by doctors, visible to doctors and admins
- **Prescriptions:** attached to a medical record, can be cancelled by the prescribing doctor
- **Billing:** invoices (totals calculated by the server), partial and full payments, overpayment blocked
- **Reports:** daily summary (patients, appointments, billing, payments, outstanding balance)
- **Staff management:** admins create, block and unblock staff accounts

## Roles

| Feature | Admin | Doctor | Receptionist |
|---|:---:|:---:|:---:|
| View patients | yes | yes | yes |
| Register patients | yes | no | yes |
| Book appointments | yes | no | yes |
| Complete appointments | yes | yes (own) | no |
| Medical records | read | read and write | no |
| Prescriptions | read | read and write | no |
| Billing | yes | no | yes |
| Reports | yes | no | no |
| Staff management | yes | no | no |

## Tech stack

- **Frontend:** React, TypeScript, Tailwind CSS (Vite)
- **Backend:** Python, FastAPI
- **Database:** MongoDB Atlas with the Beanie ODM
- **Auth:** JWT (PyJWT) and bcrypt

## Project structure

```
MediFlow/
├── backend/
│   ├── app/
│   │   ├── core/        # config, database, security
│   │   ├── models/      # Beanie documents
│   │   ├── schemas/     # Pydantic request/response models
│   │   ├── routers/     # API endpoints
│   │   ├── deps.py      # authentication and role checks
│   │   └── main.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    └── src/
        ├── pages/       # Login, Patients, Appointments, ...
        ├── api.ts       # API calls
        └── App.tsx
```

## Getting started

### Requirements

- Python 3.11 or newer
- Node.js 20 or newer
- A free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill in your values:

```
MONGODB_URL=your Atlas connection string
MONGODB_DB_NAME=mediflow_dev
SECRET_KEY=a long random secret
ACCESS_TOKEN_EXPIRE_MINUTES=30
```

Generate a secret key with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Start the API:

```bash
python -m uvicorn app.main:app --reload
```

API docs: http://localhost:8000/docs

### 2. Create the first admin

Open http://localhost:8000/docs, run `POST /auth/setup` with an email, name and password. This works only once, when there are no users yet. After that, the admin can create other staff accounts from the **Staff** page.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Security notes

- Passwords are hashed with bcrypt; they are never stored in plain text
- The `.env` file is ignored by Git, so secrets are never committed
- Every endpoint checks the user's role on the server, not only in the UI
- Invoice totals are calculated by the server, so clients cannot change them

## Roadmap

- Automated tests
- Audit logging
- Deployment (Docker and cloud)
- Laboratory and pharmacy modules
- SMS notifications

## Author

Aklilu Tamirat Aride, Machine Learning Engineering student at the Ethiopian Artificial Intelligence Institute (EAII), Addis Ababa.