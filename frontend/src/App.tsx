
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ReactFlow } from "@xyflow/react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from "recharts";

const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

async function api(path: string, method = "GET", body?: unknown) {
  const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

  const r = await fetch(`${API_BASE}/api/${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (sessionStorage.getItem("t") || "")
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const j = await r.json().catch(() => ({
    detail: "Server unavailable. Is the backend running?"
  }));

  if (!r.ok) {
    throw new Error(
      typeof j.detail === "string"
        ? j.detail
        : "Check your entries: " + j.detail[0].loc.at(-1) + " is invalid"
    );
  }

  return j;
}

const Num = ({
  label,
  value,
  set
}: {
  label: string;
  value: number;
  set: (n: number) => void;
}) => (
  <label>
    {label}
    <input
      type="number"
      min={0}
      value={value}
      onChange={e => set(Number(e.target.value))}
    />
  </label>
);

const PAGES = [
  "Dashboard",
  "My details",
  "Dependency map",
  "Future scenarios",
  "Account"
];

export default function App() {
  const [auth, setAuth] = useState(!!sessionStorage.getItem("t"));
  const [page, setPage] = useState(0);
  const [err, setErr] = useState("");

  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [dark, setDark] = useState(false);

  const [plan, setPlan] = useState<any>(null);
  const [res, setRes] = useState<any>(null);

  const [sc, setSc] = useState({
    new_loan: 0,
    new_loan_year: 2,
    new_support: 0,
    new_support_year: 3
  });

  const [years, setYears] = useState<any[]>([]);

  const fail = (e: Error) => {
    setErr(e.message);

    if (e.message === "Please sign in") {
      sessionStorage.clear();
      setAuth(false);
    }
  };

  const load = async () => {
    setPlan(await api("plan"));
    setRes(await api("assessment"));
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    if (auth) load().catch(fail);
  }, [auth]);

  useEffect(() => {
    if (auth && page === 3) {
      api("scenarios", "POST", sc)
        .then(setYears)
        .catch(fail);
    }
  }, [auth, page, sc]);

  const enter = async (path: string) => {
    try {
      setErr("");

      const j = await api(path, "POST", {
        email,
        password: pw
      });

      sessionStorage.setItem("t", j.token);
      setPage(0);
      setAuth(true);
    } catch (e) {
      fail(e as Error);
    }
  };

  const out = () => {
    sessionStorage.clear();
    setPlan(null);
    setRes(null);
    setYears([]);
    setAuth(false);
  };

  if (!auth) {
    return (
      <main className="min-h-screen grid place-items-center p-4">
        <div className="card w-full max-w-sm space-y-3">
          <h1 className="text-3xl font-bold">LoanShadow</h1>

          <p>If something happened to you, who would pay?</p>

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </label>

          <label>
            Password (8 characters or more)
            <input
              type="password"
              value={pw}
              onChange={e => setPw(e.target.value)}
            />
          </label>

          <button onClick={() => enter("login")}>Sign in</button>{" "}
          <button onClick={() => enter("register")}>Create account</button>

          <p role="alert" className="text-red-600">{err}</p>

          <p className="text-sm">
            Demo: demo@loanshadow.in / Demo@12345 (synthetic data)
          </p>
        </div>
      </main>
    );
  }

  const edit = (
    key: string,
    i: number,
    field: string,
    v: unknown
  ) => {
    setPlan({
      ...plan,
      [key]: plan[key].map((x: any, j: number) =>
        j === i ? { ...x, [field]: v } : x
      )
    });
  };

  const add = (key: string, item: object) => {
    setPlan({
      ...plan,
      [key]: [...plan[key], item]
    });
  };

  const drop = (key: string, i: number) => {
    setPlan({
      ...plan,
      [key]: plan[key].filter((_: unknown, j: number) => j !== i)
    });
  };

  const save = async () => {
    try {
      setErr("");
      await api("plan", "PUT", plan);
      await load();
      setPage(0);
    } catch (e) {
      fail(e as Error);
    }
  };

  let view: any = <p>Loading…</p>;

  if (plan && res) {
    const people = [
      ...res.loans.map((l: any) => ({
        label: `${l.name}: ${inr(l.exposed)} falls on ${
          l.liability === "none" ? "your estate only" : l.liability
        }`,
        risk: l.exposed > 0
      })),
      ...plan.dependants.map((d: any) => ({
        label: `${d.relation}: ${inr(d.monthly)} a month`,
        risk: true
      }))
    ];

    view = [
      <div className="space-y-4">
        <div className="card">
          <p className="text-4xl font-bold">{res.verdict}</p>
          <p>Protection gap: {inr(res.gap)}</p>
        </div>

        <div className="card">
          <h2>What your family would need, and what is available</h2>

          <ResponsiveContainer height={260}>
            <BarChart
              data={[
                { n: "Loans", v: res.debt },
                { n: "Support", v: res.support },
                { n: "Savings", v: res.usable_savings },
                { n: "Life cover", v: res.life_cover },
                { n: "Gap", v: res.gap }
              ]}
            >
              <XAxis dataKey="n" />
              <YAxis width={80} />
              <Tooltip />
              <Bar dataKey="v" name="Rupees" fill="#3b82f6" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <p className="text-sm">
          Guidance only, not legal or financial advice. Check your loan
          agreements and policy terms. No inflation or investment returns
          are assumed.
        </p>
      </div>,

      <div className="space-y-4">
        <div className="card grid sm:grid-cols-2 gap-3">
          <Num
            label="Savings usable by family (₹)"
            value={plan.savings}
            set={v => setPlan({ ...plan, savings: v })}
          />

          <Num
            label="Existing life cover, excluding loan cover (₹)"
            value={plan.life_cover}
            set={v => setPlan({ ...plan, life_cover: v })}
          />
        </div>

        {plan.loans.map((l: any, i: number) => (
          <div key={i} className="card grid sm:grid-cols-3 gap-3">
            <label>
              Loan name
              <input
                value={l.name}
                onChange={e => edit("loans", i, "name", e.target.value)}
              />
            </label>

            <Num
              label="Outstanding (₹)"
              value={l.outstanding}
              set={v => edit("loans", i, "outstanding", v)}
            />

            <Num
              label="Interest % a year"
              value={l.rate}
              set={v => edit("loans", i, "rate", v)}
            />

            <Num
              label="Months left"
              value={l.months}
              set={v => edit("loans", i, "months", v)}
            />

            <label>
              Who else is exposed?
              <select
                value={l.liability}
                onChange={e => edit("loans", i, "liability", e.target.value)}
              >
                {[
                  "none",
                  "co-borrower",
                  "guarantor",
                  "pledged asset",
                  "unsure"
                ].map(o => <option key={o}>{o}</option>)}
              </select>
            </label>

            <label>
              Loan life cover (blank if unsure)
              <input
                type="number"
                min={0}
                value={l.cover ?? ""}
                onChange={e =>
                  edit(
                    "loans",
                    i,
                    "cover",
                    e.target.value === "" ? null : Number(e.target.value)
                  )
                }
              />
            </label>

            <button onClick={() => drop("loans", i)}>Remove loan</button>
          </div>
        ))}

        {plan.dependants.map((d: any, i: number) => (
          <div key={i} className="card grid sm:grid-cols-4 gap-3">
            <label>
              Relationship
              <input
                value={d.relation}
                onChange={e => edit("dependants", i, "relation", e.target.value)}
              />
            </label>

            <Num
              label="Monthly support (₹)"
              value={d.monthly}
              set={v => edit("dependants", i, "monthly", v)}
            />

            <Num
              label="Years needed"
              value={d.years}
              set={v => edit("dependants", i, "years", v)}
            />

            <button onClick={() => drop("dependants", i)}>
              Remove person
            </button>
          </div>
        ))}

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() =>
              add("loans", {
                name: "New loan",
                outstanding: 0,
                rate: 10,
                months: 60,
                liability: "unsure",
                cover: null
              })
            }
          >
            Add loan
          </button>

          <button
            onClick={() =>
              add("dependants", {
                relation: "Parent",
                monthly: 0,
                years: 5
              })
            }
          >
            Add person
          </button>

          <button onClick={save}>Save and assess</button>
        </div>
      </div>,

      <div className="card h-[500px] text-slate-900">
        <ReactFlow
          fitView
          colorMode={dark ? "dark" : "light"}
          nodes={[
            {
              id: "me",
              position: { x: 0, y: Math.max(0, people.length - 1) * 45 },
              data: { label: "Your income" }
            },
            ...people.map((p: any, i: number) => ({
              id: String(i),
              position: { x: 330, y: i * 90 },
              data: { label: p.label },
              style: {
                width: 240,
                border: p.risk
                  ? "2px solid #dc2626"
                  : "1px solid #94a3b8"
              }
            }))
          ]}
          edges={people.map((p: any, i: number) => ({
            id: "e" + i,
            source: "me",
            target: String(i),
            animated: p.risk
          }))}
        />
      </div>,

      <div className="space-y-4">
        <div className="card grid sm:grid-cols-2 gap-3">
          <Num
            label="Possible new shared loan (₹)"
            value={sc.new_loan}
            set={v => setSc({ ...sc, new_loan: v })}
          />

          <Num
            label="Taken in year (0 to 10)"
            value={sc.new_loan_year}
            set={v => setSc({ ...sc, new_loan_year: v })}
          />

          <Num
            label="New monthly family support (₹)"
            value={sc.new_support}
            set={v => setSc({ ...sc, new_support: v })}
          />

          <Num
            label="Starting in year (0 to 10)"
            value={sc.new_support_year}
            set={v => setSc({ ...sc, new_support_year: v })}
          />
        </div>

        <div className="card">
          <h2>Gap if income stopped due to death in each year</h2>

          <ResponsiveContainer height={300}>
            <AreaChart data={years}>
              <XAxis dataKey="year" />
              <YAxis width={80} />
              <Tooltip />
              <Area
                dataKey="gap"
                name="Gap (₹)"
                stroke="#3b82f6"
                fill="#3b82f655"
              />
            </AreaChart>
          </ResponsiveContainer>

          <p className="text-sm">
            A new loan is held at its full amount. New support is counted
            for 10 years.
          </p>
        </div>
      </div>,

      <div className="card space-y-3">
        <p>Your data is stored in this app’s database. Passwords are hashed.</p>

        <button onClick={() => api("logout", "POST").then(out).catch(fail)}>
          Sign out
        </button>{" "}

        <button
          onClick={() =>
            confirm("Delete your account and data permanently?") &&
            api("account", "DELETE").then(out).catch(fail)
          }
        >
          Delete account
        </button>
      </div>
    ][page];
  }

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <header className="flex flex-wrap gap-2 items-center">
        <b className="text-xl mr-auto">LoanShadow</b>

        {PAGES.map((p, i) => (
          <button
            key={p}
            aria-current={i === page}
            style={{ opacity: i === page ? 1 : 0.65 }}
            onClick={() => setPage(i)}
          >
            {p}
          </button>
        ))}

        <button onClick={() => setDark(!dark)}>
          {dark ? "Light" : "Dark"} theme
        </button>
      </header>

      <p role="alert" className="text-red-600">{err}</p>

      <motion.main
        key={page}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        {view}
      </motion.main>
    </div>
  );
}
