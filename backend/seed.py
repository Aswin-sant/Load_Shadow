"""Synthetic demo account."""
from main import *
with Session(engine) as s:
    if not s.query(User).filter_by(email="demo@loanshadow.in").first():
        p=Plan(savings=200000,loans=[Loan(name="Education loan",outstanding=800000,rate=10.5,months=84,liability="co-borrower")],dependants=[Dependant(relation="Mother",monthly=5000,years=10)])
        s.add(User(email="demo@loanshadow.in",pw=hashed("Demo@12345"),plan=p.model_dump_json())); s.commit()
