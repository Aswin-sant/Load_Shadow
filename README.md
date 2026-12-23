# LoanShadow
Financial dependency and protection simulator. Hackathon prototype, not an SBI Life product.

## Windows
Needs Python 3.10+ and Node.js 20+. Extract the ZIP, run SETUP.bat once, then START.bat. STOP.bat closes it.
App: http://localhost:5173. API documentation: http://localhost:8000/docs.
Demo login (synthetic, local use only): demo@loanshadow.in / Demo@12345

## Structure
backend/ (API, calculations, database, seed), frontend/ (React), tests/.
Run tests: `.venv\Scripts\python -m pytest tests`

## Calculation
Family exposure = shared or pledged loan balances after that loan's own cover, plus future support.
Gap = exposure - savings (less sole debts) - other life cover, never below zero.

## Deployment
Set the DATABASE_URL environment variable (.env is not auto-loaded). For PostgreSQL, install psycopg and use postgresql+psycopg://user:password@host/db. Run `npm run build`, serve frontend/dist and proxy /api to uvicorn over HTTPS. Do not seed the demo account on a public server.

## Limitations
No admin dashboard, email verification, password reset or migrations. Login rate limit is in memory. No inflation or returns. PostgreSQL, the Windows scripts and browser workflows are untested.
