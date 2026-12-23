import hashlib, hmac, json, os, secrets, time
from typing import Literal
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, String, Text, ForeignKey
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://load-shadow.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class Loan(BaseModel):
    name:str=Field(min_length=1,max_length=40)
    outstanding:float=Field(ge=0,le=1e9)
    rate:float=Field(10,ge=0,le=60)
    months:int=Field(60,ge=1,le=480)
    liability:Literal["none","co-borrower","guarantor","pledged asset","unsure"]="none"
    cover:float|None=Field(0,ge=0,le=1e9)  # None means unsure
class Dependant(BaseModel):
    relation:str=Field(min_length=1,max_length=40)
    monthly:float=Field(ge=0,le=1e7); years:int=Field(ge=0,le=60)
class Plan(BaseModel):
    savings:float=Field(0,ge=0,le=1e9); life_cover:float=Field(0,ge=0,le=1e10)
    loans:list[Loan]=Field([],max_length=20); dependants:list[Dependant]=Field([],max_length=20)
class Scenario(BaseModel):
    new_loan:float=Field(0,ge=0,le=1e9); new_loan_year:int=Field(2,ge=0,le=10)
    new_support:float=Field(0,ge=0,le=1e7); new_support_year:int=Field(3,ge=0,le=10)

def balance(l:Loan,k:int):
    if k>=l.months: return 0.0
    i=l.rate/1200
    if i==0: return l.outstanding*(1-k/l.months)
    g=(1+i)**l.months
    return l.outstanding*(g-(1+i)**k)/(g-1)

def assess(p:Plan,year=0,s:Scenario|None=None):
    """Exposure in today's rupees. No inflation or investment returns. Credit cover only offsets its own loan."""
    rows=[]
    for l in p.loans:
        b=balance(l,year*12); c=min(l.cover or 0,b)
        rows.append({"name":l.name,"liability":l.liability,"balance":round(b),"exposed":round(0 if l.liability=="none" else b-c)})
    if s and s.new_loan and year>=s.new_loan_year:
        rows.append({"name":"Future loan","liability":"co-borrower","balance":round(s.new_loan),"exposed":round(s.new_loan)})
    support=sum(d.monthly*12*max(0,d.years-year) for d in p.dependants)
    if s and year>=s.new_support_year: support+=s.new_support*12*10
    sole=sum(r["balance"] for r in rows if r["liability"]=="none")
    debt=sum(r["exposed"] for r in rows); need=debt+support
    # sole debts may be recovered from savings (the estate) before the family can use them
    savings=max(0,p.savings-sole)
    gap=max(0,need-savings-p.life_cover)
    unsure=any(l.liability=="unsure" or l.cover is None for l in p.loans)
    verdict="Check your documents" if unsure else "Consider now" if gap>0 else "Review later" if need>0 or p.loans else "Not yet"
    return {"loans":rows,"debt":round(debt),"support":round(support),"usable_savings":round(savings),"life_cover":round(p.life_cover),"gap":round(gap),"verdict":verdict}

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__="users"
    id:Mapped[int]=mapped_column(primary_key=True); email:Mapped[str]=mapped_column(String(120),unique=True)
    pw:Mapped[str]=mapped_column(String(200)); plan:Mapped[str]=mapped_column(Text,default="{}")
class Token(Base):
    __tablename__="tokens"
    digest:Mapped[str]=mapped_column(String(64),primary_key=True); user_id:Mapped[int]=mapped_column(ForeignKey("users.id")); expires:Mapped[float]
engine=create_engine(os.getenv("DATABASE_URL","sqlite:///loanshadow.db")); Base.metadata.create_all(engine)
app=FastAPI(title="LoanShadow API")
def db():
    with Session(engine) as s: yield s
def hashed(pw,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+"$"+hashlib.scrypt(pw.encode(),salt=bytes.fromhex(salt),n=2**14,r=8,p=1).hex()
sha=lambda t:hashlib.sha256(t.encode()).hexdigest()
class Creds(BaseModel):
    email:str=Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",max_length=120); password:str=Field(min_length=8,max_length=100)
fails:dict[str,list[float]]={}
def issue(s,u):
    t=secrets.token_urlsafe(32); s.add(Token(digest=sha(t),user_id=u.id,expires=time.time()+8*3600)); s.commit(); return {"token":t,"email":u.email}
@app.post("/api/register",status_code=201)
def register(c:Creds,s:Session=Depends(db)):
    if s.query(User).filter_by(email=c.email.lower()).first(): raise HTTPException(409,"Email already registered")
    u=User(email=c.email.lower(),pw=hashed(c.password)); s.add(u); s.commit(); return issue(s,u)
@app.post("/api/login")
def login(c:Creds,s:Session=Depends(db)):
    key=c.email.lower(); fails[key]=[t for t in fails.get(key,[]) if t>time.time()-300]
    if len(fails[key])>=5: raise HTTPException(429,"Too many attempts. Wait 5 minutes")
    u=s.query(User).filter_by(email=key).first()
    if not u or not hmac.compare_digest(hashed(c.password,u.pw.split("$")[0]),u.pw):
        fails[key].append(time.time()); raise HTTPException(401,"Wrong email or password")
    return issue(s,u)
def me(authorization:str=Header(""),s:Session=Depends(db)):
    t=s.get(Token,sha(authorization.removeprefix("Bearer ")))
    if not t or t.expires<time.time(): raise HTTPException(401,"Please sign in")
    return s.get(User,t.user_id)
def plan_of(u): return Plan(**json.loads(u.plan))
@app.get("/api/plan")
def get_plan(u:User=Depends(me)): return plan_of(u)
@app.put("/api/plan")
def put_plan(p:Plan,u:User=Depends(me),s:Session=Depends(db)):
    s.merge(u).plan=p.model_dump_json(); s.commit(); return p
@app.get("/api/assessment")
def assessment(u:User=Depends(me)): return assess(plan_of(u))
@app.post("/api/scenarios")
def scenarios(sc:Scenario,u:User=Depends(me)):
    p=plan_of(u); return [{"year":y,**{k:v for k,v in assess(p,y,sc).items() if k!="loans"}} for y in range(11)]
@app.post("/api/logout")
def logout(authorization:str=Header(""),u:User=Depends(me),s:Session=Depends(db)):
    s.query(Token).filter_by(digest=sha(authorization.removeprefix("Bearer "))).delete(); s.commit(); return {}
@app.delete("/api/account")
def remove(u:User=Depends(me),s:Session=Depends(db)):
    s.query(Token).filter_by(user_id=u.id).delete(); s.delete(s.merge(u)); s.commit(); return {}
