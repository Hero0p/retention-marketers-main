"""
Retention Marketers - Milestone II performance measurements.

Real uvicorn + PostgreSQL on one laptop. Meta's API is replaced by a stub with a
fixed response time, so no WhatsApp message is sent. Local test database only.
"""
import asyncio, json, os, pathlib, statistics, subprocess, sys, time, uuid
from datetime import datetime, timezone

URL = os.environ.get("DATABASE_URL", "")
if "@127.0.0.1" not in URL and "@localhost" not in URL:
    sys.exit("Refusing to run: DATABASE_URL must point at a local test database.")
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
os.environ.update(WHATSAPP_ACCESS_TOKEN="stub", WHATSAPP_PHONE_NUMBER_ID="1", WHATSAPP_APP_SECRET="")

import httpx

Real, DELAY = httpx.AsyncClient, {"s": 0.0}


async def stub(req):
    await asyncio.sleep(DELAY["s"])
    return httpx.Response(200, json={"messages": [{"id": "wamid." + uuid.uuid4().hex}]})


class Stubbed(Real):
    def __init__(self, *a, **k):
        k.setdefault("transport", httpx.MockTransport(stub))
        super().__init__(*a, **k)


httpx.AsyncClient = Stubbed
import logging

logging.disable(logging.CRITICAL)
from sqlalchemy import text
from app.db.session import engine
from app.main import app as api

PORT, out = 8077, {}


def pct(xs, p):
    xs = sorted(xs)
    return round(xs[min(len(xs) - 1, int(len(xs) * p))], 1)


async def main():
    async with engine.begin() as c:
        await c.execute(text("truncate companies, contacts, templates, campaigns, campaign_messages, replies, webhook_events cascade"))
    inproc = Real(transport=httpx.ASGITransport(app=api), base_url="http://t", timeout=600)

    async def acct(email):
        await inproc.post("/api/auth/register", json={"company_name": "Perf", "email": email, "password": "secret123"})
        r = await inproc.post("/api/auth/login", json={"email": email, "password": "secret123"})
        return {"Authorization": "Bearer " + r.json()["access_token"]}

    def csv(n, base):
        return b"name,phone_number,email\n" + b"".join(b"Person %d,+91%010d,p%d@x.in\n" % (i, base + i, i) for i in range(n))

    # 1. CSV import
    out["csv_import"] = {}
    for n in (1000, 5000, 10000):
        ts = []
        for k in range(3):
            h = await acct(f"csv{n}_{k}@t.com")
            t = time.perf_counter()
            r = await inproc.post("/api/contacts/upload", headers=h, files={"file": ("c.csv", csv(n, 7000000000), "text/csv")})
            ts.append(time.perf_counter() - t)
            assert r.json()["inserted"] == n, r.text
        out["csv_import"][n] = round(statistics.median(ts), 2)
    print("csv_import (s):", out["csv_import"])

    # 2. Campaign send rate at fixed Meta response times
    out["send_rate"] = {}
    for ms, n in ((0, 400), (100, 200), (200, 100)):
        h = await acct(f"send{ms}@t.com")
        await inproc.post("/api/contacts/upload", headers=h, files={"file": ("c.csv", csv(n, 8000000000), "text/csv")})
        t = (await inproc.post("/api/templates", headers=h, json={"template_name": "T", "meta_template_name": "t", "message_body": "hi"})).json()["id"]
        cid = (await inproc.post("/api/campaigns", headers=h, json={"campaign_name": "C", "template_id": t})).json()["id"]
        DELAY["s"] = ms / 1000
        s = time.perf_counter()
        await inproc.post(f"/api/campaigns/{cid}/start", headers=h)
        e = time.perf_counter() - s
        out["send_rate"][ms] = round(n / e, 1)
    DELAY["s"] = 0
    print("send_rate (msg/s by Meta latency ms):", out["send_rate"])

    # 3. Dataset: 5,000 contacts x 10 campaigns = 50,000 messages
    h = await acct("big@t.com")
    await inproc.post("/api/contacts/upload", headers=h, files={"file": ("c.csv", csv(5000, 9000000000), "text/csv")})
    t = (await inproc.post("/api/templates", headers=h, json={"template_name": "T", "meta_template_name": "t", "message_body": "hi"})).json()["id"]
    for i in range(10):
        await inproc.post("/api/campaigns", headers=h, json={"campaign_name": f"C{i}", "template_id": t})
    async with engine.begin() as c:
        await c.execute(text("""
          insert into campaign_messages (id, campaign_id, contact_id, whatsapp_message_id, status, created_at)
          select gen_random_uuid(), ca.id, co.id, 'wamid.' || gen_random_uuid()::text,
                 (array['Sent','Delivered','Read','Failed'])[1 + floor(random()*4)::int], now()
          from campaigns ca join companies k on k.id = ca.company_id and k.email = 'big@t.com'
          join contacts co on co.company_id = k.id"""))
        await c.execute(text("update campaigns set status='Completed', total_contacts=5000 where company_id=(select id from companies where email='big@t.com')"))
        out["messages"] = (await c.execute(text("select count(*) from campaign_messages"))).scalar()
        big = (await c.execute(text("select id from campaigns where company_id=(select id from companies where email='big@t.com') limit 1"))).scalar()
        wids = [r[0] for r in (await c.execute(text("select whatsapp_message_id from campaign_messages where status='Sent' order by random() limit 300"))).all()]
    async with engine.connect() as c:
        await (await c.execution_options(isolation_level="AUTOCOMMIT")).execute(text("analyze"))

    # 4. API latency over HTTP
    env = dict(os.environ, PYTHONPATH=str(ROOT / "backend"))
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(PORT), "--log-level", "warning"],
                           env=env, cwd=ROOT / "backend", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with Real(base_url=f"http://127.0.0.1:{PORT}", timeout=60, transport=httpx.AsyncHTTPTransport()) as c:
            for _ in range(60):
                try:
                    await c.get("/")
                    break
                except httpx.HTTPError:
                    await asyncio.sleep(0.5)
            urls = {"Contacts list": "/api/contacts?page=1&limit=25", "Contact search": "/api/contacts?search=4321",
                    "Campaign list with stats": "/api/campaigns", "Campaign messages": f"/api/campaigns/{big}/messages",
                    "Dashboard overview": "/api/dashboard/overview", "Dashboard funnel": "/api/dashboard/funnel"}
            out["latency_ms"] = {}
            for name, u in urls.items():
                for _ in range(5):
                    await c.get(u, headers=h)
                xs = []
                for _ in range(100):
                    s = time.perf_counter()
                    r = await c.get(u, headers=h)
                    xs.append((time.perf_counter() - s) * 1000)
                    assert r.status_code == 200, r.text
                out["latency_ms"][name] = {"p50": pct(xs, .5), "p95": pct(xs, .95)}
            xs = []
            for _ in range(15):
                s = time.perf_counter()
                await c.post("/api/auth/login", json={"email": "big@t.com", "password": "secret123"})
                xs.append((time.perf_counter() - s) * 1000)
            out["latency_ms"]["Login (bcrypt)"] = {"p50": pct(xs, .5), "p95": pct(xs, .95)}
            for k, v in out["latency_ms"].items():
                print(f"  {k:<26} p50 {v['p50']:>7} ms   p95 {v['p95']:>7} ms")

            # 5. Delivery receipts, before and after an index on whatsapp_message_id
            async def receipts(ids):
                xs = []
                for w in ids:
                    s = time.perf_counter()
                    r = await c.post("/api/webhooks/whatsapp", json={"entry": [{"changes": [{"value": {"statuses": [{"id": w, "status": "delivered"}]}}]}]})
                    xs.append((time.perf_counter() - s) * 1000)
                    assert r.status_code == 200
                return {"p50": pct(xs, .5), "p95": pct(xs, .95), "per_second": round(1000 / statistics.mean(xs), 1)}

            out["receipt_no_index"] = await receipts(wids[:150])
            async with engine.begin() as k:
                await k.execute(text("create index ix_tmp_wamid on campaign_messages (whatsapp_message_id)"))
            out["receipt_with_index"] = await receipts(wids[150:])
            async with engine.begin() as k:
                await k.execute(text("drop index ix_tmp_wamid"))
            print("receipt_no_index:", out["receipt_no_index"], "\nreceipt_with_index:", out["receipt_with_index"])
    finally:
        srv.terminate()

    # 6. Known gap check: same number with and without '+', and a bare 10-digit number
    g = await acct("gap@t.com")
    r = await inproc.post("/api/contacts/upload", headers=g, files={"file": ("c.csv", b"phone_number\n+919810000001\n919810000001\n9810000001\n", "text/csv")})
    out["gap_same_number_three_ways"] = r.json()
    print("gap (one person, three spellings):", out["gap_same_number_three_ways"])
    await inproc.aclose()
    await engine.dispose()
    out["when"] = datetime.now(timezone.utc).isoformat(timespec="minutes")
    (pathlib.Path(__file__).parent / "perf_results.json").write_text(json.dumps(out, indent=1))


asyncio.run(main())
