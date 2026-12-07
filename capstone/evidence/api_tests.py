"""
Retention Marketers - Milestone II API test suite.

Runs the real FastAPI app against a real PostgreSQL test database. Only Meta's
Graph API is replaced by a stub, so no WhatsApp message is ever sent.

    set DATABASE_URL=postgresql+asyncpg://postgres@127.0.0.1:55432/rm_test
    backend\\env\\Scripts\\python.exe capstone\\evidence\\api_tests.py

The database is emptied at the start of the run, so the script refuses to run
against anything that is not on this machine.
"""
import asyncio, hashlib, hmac, json, os, pathlib, sys, time

URL = os.environ.get("DATABASE_URL", "")
if "@127.0.0.1" not in URL and "@localhost" not in URL:
    sys.exit("Refusing to run: DATABASE_URL must point at a local test database.")
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
os.environ["WHATSAPP_ACCESS_TOKEN"] = "stub-token"
os.environ["WHATSAPP_PHONE_NUMBER_ID"] = "1000000001"
os.environ["WHATSAPP_VERIFY_TOKEN"] = "stub-verify"
os.environ["WHATSAPP_APP_SECRET"] = ""

import httpx

Real = httpx.AsyncClient
graph, DELAY = [], {"s": 0.0}


async def stub(req: httpx.Request) -> httpx.Response:
    """Stand-in for graph.facebook.com."""
    body = json.loads(req.content) if req.method == "POST" else None
    graph.append({"method": req.method, "url": str(req.url), "body": body})
    if req.method == "POST":
        await asyncio.sleep(DELAY["s"])
        if body["to"].endswith("0000"):
            return httpx.Response(400, json={"error": {"message": "(#131030) Recipient not in allowed list", "code": 131030}})
        return httpx.Response(200, json={"messages": [{"id": f"wamid.{len(graph)}"}]})
    if "BADID" in req.url.path:
        return httpx.Response(400, json={"error": {"message": "Unsupported get request", "code": 100, "error_subcode": 33}})
    return httpx.Response(200, json={"display_phone_number": "+91 00000 00000", "verified_name": "Stub"})


class Stubbed(Real):
    def __init__(self, *a, **k):
        k.setdefault("transport", httpx.MockTransport(stub))
        super().__init__(*a, **k)


httpx.AsyncClient = Stubbed

import logging

logging.disable(logging.CRITICAL)
from sqlalchemy import text
from app.core.config import settings
from app.core.phone import normalize_phone
from app.db.session import engine
from app.main import app as api

rows = []


def check(tid, area, what, ok, got=""):
    rows.append({"id": tid, "area": area, "case": what, "pass": bool(ok)})
    print(f"{'PASS' if ok else 'FAIL'}  {tid}  {area:<10} {what}" + ("" if ok else f"   got: {got}"))


async def main():
    async with engine.begin() as c:
        await c.execute(text("truncate companies, contacts, templates, campaigns, campaign_messages, replies, webhook_events cascade"))
    async with Real(transport=httpx.ASGITransport(app=api), base_url="http://t", timeout=60) as c:

        async def acct(email):
            await c.post("/api/auth/register", json={"company_name": "Co", "email": email, "password": "secret123"})
            r = await c.post("/api/auth/login", json={"email": email, "password": "secret123"})
            return {"Authorization": "Bearer " + r.json()["access_token"]}

        async def upload(h, data, name="c.csv"):
            return await c.post("/api/contacts/upload", headers=h, files={"file": (name, data, "text/csv")})

        # ---- Authentication
        r = await c.post("/api/auth/register", json={"company_name": "A", "email": "A@Test.com", "password": "secret123"})
        check("TC01", "Auth", "New company can register", r.status_code == 201, r.text)
        r = await c.post("/api/auth/register", json={"company_name": "A", "email": "a@test.com", "password": "secret123"})
        check("TC02", "Auth", "Same email in different case is rejected", r.status_code == 400, r.text)
        r = await c.post("/api/auth/login", json={"email": "a@test.com", "password": "nope"})
        check("TC03", "Auth", "Wrong password returns 401", r.status_code == 401)
        r = await c.post("/api/auth/register", json={"company_name": "A", "email": "s@test.com", "password": "123"})
        check("TC04", "Auth", "Password under 6 characters is rejected", r.status_code == 422)
        r = await c.post("/api/auth/register", json={"company_name": "L", "email": "l@test.com", "password": "e" * 100})
        r2 = await c.post("/api/auth/login", json={"email": "l@test.com", "password": "e" * 100})
        check("TC05", "Auth", "100-character password works end to end", r.status_code == 201 and r2.status_code == 200, r.text)
        paths = ("/api/contacts", "/api/templates", "/api/campaigns", "/api/dashboard/overview", "/api/whatsapp/status")
        codes = [(await c.get(p)).status_code for p in paths]
        check("TC06", "Auth", "Protected routes refuse a missing token", all(x in (401, 403) for x in codes), codes)
        r = await c.get("/api/contacts", headers={"Authorization": "Bearer junk"})
        check("TC07", "Auth", "Tampered token returns 401", r.status_code == 401)
        H = {"Authorization": "Bearer " + (await c.post("/api/auth/login", json={"email": "a@test.com", "password": "secret123"})).json()["access_token"]}
        H2 = await acct("b@test.com")

        # ---- Contacts
        csv = b"\xef\xbb\xbfName,Phone Number,Email\nAsha,+91 98100-00001,a@x.in\n\nNo Mail,919810000000,\nDup,+919810000001,\nBad,12,\n,14155550123,\n"
        r = await upload(H, csv)
        check("TC08", "Contacts", "Import counts added, duplicate and invalid rows", r.json() == {"total_rows": 5, "inserted": 3, "duplicates": 1, "invalid": 1}, r.text)
        ph = sorted(x["phone_number"] for x in (await c.get("/api/contacts", headers=H)).json()["contacts"])
        check("TC09", "Contacts", "Numbers stored clean (no spaces, dashes, '.0')", ph == ["+919810000001", "14155550123", "919810000000"], ph)
        ok = normalize_phone("0091 98100 00001") == "+919810000001" and normalize_phone("919810000001.0") == "919810000001"
        check("TC10", "Contacts", "Normaliser handles 00-prefix and float text", ok)
        r = await upload(H, csv)
        check("TC11", "Contacts", "Re-uploading the same file adds nothing", r.json()["inserted"] == 0, r.text)
        r = await upload(H, b"foo,bar\n1,2\n")
        check("TC12", "Contacts", "CSV without a phone column returns 400", r.status_code == 400)
        r = await upload(H, b"x", "c.pdf")
        check("TC13", "Contacts", "Non-CSV file is refused", r.status_code == 400)
        s = (await c.get("/api/contacts", headers=H, params={"search": "ash"})).json()
        p2 = (await c.get("/api/contacts", headers=H, params={"page": 2, "limit": 2})).json()
        check("TC14", "Contacts", "Search and paging return the right rows", s["total"] == 1 and len(p2["contacts"]) == 1 and p2["total"] == 3, (s, p2))

        # ---- Templates
        async def tmpl(h=H, **k):
            d = {"template_name": "Hello", "meta_template_name": "hello_world", "message_body": "Hello", "language_code": "en_US", "header_image_url": ""}
            d.update(k)
            return await c.post("/api/templates", headers=h, json=d)

        r = await tmpl()
        tid = r.json()["id"]
        check("TC15", "Templates", "Template saves; blank image stored as null", r.status_code == 201 and r.json()["header_image_url"] is None)
        r = await tmpl(header_image_url="ftp://x")
        check("TC16", "Templates", "Non-http image URL is rejected", r.status_code == 422)

        # ---- Tenant isolation
        async def camp(t, h=H):
            return (await c.post("/api/campaigns", headers=h, json={"campaign_name": "C", "template_id": t})).json()["id"]

        r = await c.post("/api/campaigns", headers=H2, json={"campaign_name": "x", "template_id": tid})
        check("TC17", "Tenancy", "Company B cannot use company A's template", r.status_code == 400, r.text)
        cid = await camp(tid)
        codes = [(await c.get(f"/api/campaigns/{cid}{x}", headers=H2)).status_code for x in ("", "/stats", "/messages", "/replies")]
        check("TC18", "Tenancy", "Company B cannot read company A's campaign", codes == [404] * 4, codes)

        # ---- Campaigns
        cb = await camp((await tmpl(H2)).json()["id"], H2)
        r = await c.post(f"/api/campaigns/{cb}/start", headers=H2)
        check("TC19", "Campaigns", "Cannot start with zero contacts", r.status_code == 400 and "contacts" in r.text, r.text)
        graph.clear()
        r = await c.post(f"/api/campaigns/{cid}/start", headers=H)
        cm = (await c.get(f"/api/campaigns/{cid}", headers=H)).json()
        check("TC20", "Campaigns", "Campaign runs to Completed for all contacts", r.status_code == 200 and cm["status"] == "Completed" and cm["total_contacts"] == 3, cm)
        ms = {m["contact_phone_number"]: m for m in (await c.get(f"/api/campaigns/{cid}/messages", headers=H)).json()["messages"]}
        check("TC21", "Campaigns", "One bad number fails alone; the rest are sent", ms["919810000000"]["status"] == "Failed" and ms["+919810000001"]["status"] == "Sent")
        check("TC22", "Campaigns", "Meta's error is stored in readable form", "allowed list" in (ms["919810000000"]["error_reason"] or ""))
        check("TC23", "Campaigns", "Numbers reach Meta as digits only", all(g["body"]["to"].isdigit() for g in graph if g["body"]))
        r = await c.post(f"/api/campaigns/{cid}/start", headers=H)
        check("TC24", "Campaigns", "A finished campaign cannot be started again", r.status_code == 400)

        H3 = await acct("c@test.com")
        await upload(H3, b"name,phone_number\n" + b"".join(b"P%d,+9170000%05d\n" % (i, i + 10001) for i in range(40)))
        t3 = (await tmpl(H3)).json()["id"]
        dbl = await camp(t3, H3)
        graph.clear()
        a, b = await asyncio.gather(*(c.post(f"/api/campaigns/{dbl}/start", headers=H3) for _ in range(2)))
        sent = len([g for g in graph if g["method"] == "POST"])
        check("TC25", "Campaigns", "Two simultaneous starts send only once", sorted([a.status_code, b.status_code]) == [200, 400] and sent == 40, (a.status_code, b.status_code, sent))

        st = await camp(t3, H3)
        DELAY["s"] = 0.05
        graph.clear()
        task = asyncio.create_task(c.post(f"/api/campaigns/{st}/start", headers=H3))
        await asyncio.sleep(0.8)
        d = await c.delete(f"/api/campaigns/{st}", headers=H3)
        r = await c.post(f"/api/campaigns/{st}/stop", headers=H3)
        at = len(graph)
        await task
        DELAY["s"] = 0
        cm = (await c.get(f"/api/campaigns/{st}", headers=H3)).json()
        check("TC26", "Campaigns", "A running campaign cannot be deleted", d.status_code == 400, d.status_code)
        ok = r.status_code == 200 and cm["status"] == "Stopped" and 0 < len(graph) < 40 and len(graph) - at <= 1
        check("TC27", "Campaigns", "Stop halts sending mid-way and stays Stopped", ok, (r.status_code, cm["status"], at, len(graph)))
        r = await c.post(f"/api/campaigns/{cid}/stop", headers=H)
        check("TC28", "Campaigns", "Stop is refused on a finished campaign", r.status_code == 400)
        t = (await tmpl(message_body="Hi {{1}}!", meta_template_name="hi", header_image_url="https://x.in/a.jpg")).json()["id"]
        v = await camp(t)
        graph.clear()
        await c.post(f"/api/campaigns/{v}/start", headers=H)
        comp = {g["body"]["to"]: g["body"]["template"]["components"] for g in graph if g["body"]}
        ok = comp["919810000001"][1]["parameters"][0]["text"] == "Asha" and comp["14155550123"][1]["parameters"][0]["text"] == "Customer"
        check("TC29", "Campaigns", "{{1}} becomes the contact's name, with a fallback", ok, comp)

        # ---- Webhooks
        def verify(tok):
            return c.get("/api/webhooks/whatsapp", params={"hub.mode": "subscribe", "hub.verify_token": tok, "hub.challenge": "42"})

        r, r2 = await verify("stub-verify"), await verify("bad")
        check("TC30", "Webhooks", "Verification handshake accepts the right token only", r.text == "42" and r2.status_code == 403)
        wid = ms["+919810000001"]["whatsapp_message_id"]

        async def hook(*statuses, **k):
            value = {"statuses": [{"id": wid, "status": x} for x in statuses], **k}
            return await c.post("/api/webhooks/whatsapp", json={"entry": [{"changes": [{"value": value}]}]})

        for x in ("read", "delivered", "read", "delivered"):
            await hook(x)
        stt = (await c.get(f"/api/campaigns/{cid}/stats", headers=H)).json()
        check("TC31", "Webhooks", "Repeated and out-of-order receipts count once", (stt["sent"], stt["delivered"], stt["read"], stt["failed"]) == (2, 1, 1, 1), stt)
        await hook(messages=[{"from": "919810000001", "type": "button", "button": {"text": "Yes"}}])
        rp = (await c.get("/api/dashboard/recent-replies", headers=H)).json()
        rp2 = (await c.get("/api/dashboard/recent-replies", headers=H2)).json()
        check("TC32", "Webhooks", "Button reply is saved for the right company", len(rp) == 1 and rp[0]["message"] == "Yes" and rp2 == [], (rp, rp2))
        r = await c.post("/api/webhooks/whatsapp", content=b"not json")
        check("TC33", "Webhooks", "Malformed payload returns 400, not a crash", r.status_code == 400)
        settings.WHATSAPP_APP_SECRET, raw = "s3", b'{"entry":[]}'
        sig = "sha256=" + hmac.new(b"s3", raw, hashlib.sha256).hexdigest()
        g1 = await c.post("/api/webhooks/whatsapp", content=raw, headers={"X-Hub-Signature-256": sig})
        g2 = await c.post("/api/webhooks/whatsapp", content=raw, headers={"X-Hub-Signature-256": "sha256=0"})
        settings.WHATSAPP_APP_SECRET = ""
        check("TC34", "Webhooks", "Forged signature is refused when a secret is set", g1.status_code == 200 and g2.status_code == 403)

        # ---- Dashboard, WhatsApp settings, data
        f = (await c.get("/api/dashboard/funnel", headers=H)).json()
        check("TC35", "Dashboard", "Funnel counts people, never above the audience", f["contacts"] >= f["sent"] >= f["delivered"] >= f["read"] and f["sent"] == 2, f)
        o = (await c.get("/api/dashboard/overview", headers=H)).json()
        check("TC36", "Dashboard", "Overview totals match the message table", (o["messages_sent"], o["failed"], o["replies"]) == (4, 2, 1), o)
        r = await c.post("/api/whatsapp/connect", headers=H, json={"phone_number_id": "BADID", "access_token": "x" * 30})
        check("TC37", "WhatsApp", "Wrong credentials are refused with Meta's reason", r.status_code == 400 and "Unsupported" in r.text)
        await c.post("/api/whatsapp/connect", headers=H, json={"phone_number_id": "1234567", "access_token": "x" * 30})
        s1 = (await c.get("/api/whatsapp/status", headers=H)).json()
        await c.delete("/api/whatsapp/connect", headers=H)
        s2 = (await c.get("/api/whatsapp/status", headers=H)).json()
        check("TC38", "WhatsApp", "Connect and disconnect switch the credential source", s1["source"] == "company" and s2["source"] == "env", (s1, s2))
        check("TC39", "WhatsApp", "Status response never contains the access token", "x" * 30 not in json.dumps(s1))
        r = await c.delete(f"/api/campaigns/{cid}", headers=H)
        async with engine.connect() as k:
            left = (await k.execute(text("select count(*) from campaign_messages where campaign_id = :i"), {"i": cid})).scalar()
        check("TC40", "Data", "Deleting a campaign removes its messages", r.status_code == 204 and left == 0, left)

    n = sum(r["pass"] for r in rows)
    print(f"\n{n}/{len(rows)} passed  (PostgreSQL, {time.strftime('%d %b %Y %H:%M')})")
    (pathlib.Path(__file__).parent / "api_test_results.json").write_text(json.dumps(rows, indent=1))
    await engine.dispose()


asyncio.run(main())
