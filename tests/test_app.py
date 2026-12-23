import os, sys, tempfile
os.environ["DATABASE_URL"]="sqlite:///"+os.path.join(tempfile.mkdtemp(),"t.db"); sys.path.insert(0,"backend")
from fastapi.testclient import TestClient
from main import *
c=TestClient(app)
def loan(**k): return Loan(**{"name":"E","outstanding":800000,"liability":"co-borrower",**k})
def test_example_gap(): assert assess(Plan(savings=200000,loans=[loan()]))["gap"]==600000
def test_verdicts():
    assert assess(Plan())["verdict"]=="Not yet"
    assert assess(Plan(loans=[loan(cover=800000)]))["verdict"]=="Review later"
    assert assess(Plan(loans=[loan(cover=None)]))["verdict"]=="Check your documents"
def test_sole_debt_uses_savings(): assert assess(Plan(savings=100,loans=[loan(liability="none",outstanding=100)],dependants=[Dependant(relation="M",monthly=10,years=1)]))["gap"]==120
def test_amortisation():
    assert balance(loan(rate=0,months=10,outstanding=100),5)==50
    assert balance(loan(),60)==0 and 0<balance(loan(),12)<800000
def test_auth_persistence_and_validation():
    who={"email":"a@b.co","password":"password123"}
    assert c.get("/api/plan").status_code==401
    h={"Authorization":"Bearer "+c.post("/api/register",json=who).json()["token"]}
    assert c.post("/api/register",json=who).status_code==409
    assert c.post("/api/login",json={**who,"password":"wrongpass1"}).status_code==401
    assert c.put("/api/plan",json={"savings":-1},headers=h).status_code==422
    c.put("/api/plan",json={"savings":5,"loans":[loan().model_dump()]},headers=h)
    assert c.get("/api/plan",headers=h).json()["savings"]==5
    r=c.post("/api/scenarios",json={"new_loan":100},headers=h).json()
    assert len(r)==11
    assert c.delete("/api/account",headers=h).status_code==200
    assert c.get("/api/plan",headers=h).status_code==401
