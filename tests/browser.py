"""Browser checks against a served production build. All student names are fictional."""
import argparse
import csv
import json
import os
import re
import secrets
import tempfile
from datetime import timedelta, datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
from openpyxl import load_workbook

parser = argparse.ArgumentParser()
parser.add_argument("url")
parser.add_argument("--check-update", action="store_true", help="Only for a disposable local dist served at URL")
args = parser.parse_args()
base = args.url.rstrip("/") + "/"
now = datetime.now(ZoneInfo("Asia/Kolkata")).date()
this = now.strftime("%Y-%m")
last = (now.replace(day=1)-timedelta(days=1)).strftime("%Y-%m")
password, new_password = secrets.token_urlsafe(20), secrets.token_urlsafe(20)
names = [f"Fictional Learner {i:02}" for i in range(1,16)]
classes = [(6,600)]*2 + [(7,400)]*3 + [(8,450)]*2 + [(9,800)]*4 + [(10,600)]*4
fixture = "name,class,monthly_fee\n" + "\n".join(f"{n},Class {c},{a}" for n,(c,a) in zip(names,classes))
checks = []
def passed(title):
    checks.append(title)
    print("PASS", title, flush=True)

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_BIN") or None,
                                  args=["--no-sandbox","--disable-dev-shm-usage"])
    ctx = browser.new_context(viewport={"width":1440,"height":940}, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(7000)
    errors, requests = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda req: requests.append(req.url))
    page.goto(base)
    def go(route):
        page.evaluate("(route) => location.hash = route",route)
        page.wait_for_timeout(80)
    def action(key, root=None):
        (root or page).locator(f'[data-act="{key}"]:visible').first.click()
    def submit(text):
        scope = page.locator("dialog[open]") if page.locator("dialog[open]").count() else page
        scope.get_by_role("button", name=text, exact=True).click()
    def unlock(pg=None, pwd=password):
        pg = pg or page
        pg.locator("#gateform [name=password]").fill(pwd)
        pg.get_by_role("button", name="Unlock ledger", exact=True).click()
        expect(pg.locator(".shell")).to_be_visible()
    def dlg():
        return page.locator("dialog[open]")
    def val(name,value):
        dlg().locator(f'[name="{name}"]').fill(value)
    def closed():
        expect(page.locator("dialog")).not_to_be_visible()
    page.locator('#gateform [name=password]').fill(password)
    page.locator('#gateform [name=confirm]').fill(password)
    page.locator('#gateform [name=start]').fill(last)
    submit("Create encrypted ledger")
    expect(page.get_by_role("heading",name="Dashboard",exact=True)).to_be_visible()
    action("import")
    val("rows",fixture)
    submit("Preview import")
    submit("Import 15 students")
    closed()
    expect(page.locator(".metric").filter(has_text="Expected fees")).to_contain_text("₹8,900")
    passed("private setup, paste import, class totals and dashboard")
    go("reports")
    expect(page.locator(".metric").filter(has_text="Projected annual")).to_contain_text("₹1,06,800")
    go("students")
    action("import")
    dlg().locator('[name=file]').set_input_files({"name":"fictional.csv","mimeType":"text/csv","buffer":fixture.encode()})
    submit("Preview import")
    expect(dlg()).to_contain_text("Existing matches skipped")
    expect(dlg().get_by_role("button",name="Import 0 students")).to_be_visible()
    action("close",dlg())
    passed("file import duplicate detection and projection")
    go("tracker")
    row=page.get_by_role("row").filter(has_text=names[7])
    row.get_by_role("button",name="Mark as paid").click()
    val("amount","500")
    submit("Confirm payment")
    closed()
    expect(row).to_contain_text("Partial")
    expect(row).to_contain_text("₹300")
    row.get_by_role("button",name="Mark as paid").click()
    submit("Confirm payment")
    closed()
    expect(row.locator(".badge")).to_have_text("Paid")
    passed("partial, full and multiple payments from the tracker")
    page.locator('[name=period]').fill(last)
    row.get_by_role("button",name="Mark as paid").click()
    submit("Confirm payment")
    closed()
    go("dashboard")
    expect(page.locator(".hero-value")).to_have_text("₹0")
    page.locator('[name=period]').fill(this)
    expect(page.locator(".hero-value")).to_have_text("₹1,600")
    passed("late fee updates original bill and current calendar cash")
    go("transactions")
    action("receipt")
    expect(dlg()).to_contain_text("ST-")
    action("refund",dlg())
    val("amount","100")
    val("reason","Fictional adjustment")
    submit("Confirm refund")
    closed()
    expect(page.locator("tbody").first).to_contain_text("Refund")
    go("expenses")
    action("expense"); val("amount","45.50");submit("Save");closed()
    expect(page.locator(".metric").filter(has_text="Net income")).to_contain_text("₹1,454.50")
    passed("linked refund receipt, gross and expense-adjusted net")
    go("annual")
    expect(page.locator(".register")).to_be_visible()
    page.locator(".register .cell").first.click()
    expect(dlg()).to_contain_text("Base fee")
    action("close",dlg())
    go("reports")
    page.locator('[name=report]').select_option("Calendar year income")
    with page.expect_download() as file:
        page.locator('[data-act=export][data-id=xlsx]').click()
    path=Path(tmp)/"financial.xlsx"
    file.value.save_as(path)
    sheet=load_workbook(path,data_only=True).active
    assert sheet.cell(sheet.max_row,4).value == 1500
    assert sheet.cell(sheet.max_row,6).value == 1454.5
    with page.expect_download() as file:
        page.locator('[data-act=export][data-id=csv]').click()
    file.value.save_as(Path(tmp)/"report.csv")
    with (Path(tmp)/"report.csv").open(encoding="utf-8-sig") as f:
        assert list(csv.reader(f))[-1][-1] == "1454.5"
    passed("annual cell details, independent XLSX/CSV reader totals")
    go("settings")
    with page.expect_download() as down:
        action("backup")
    backup=Path(tmp)/"test.stmbackup"
    down.value.save_as(backup)
    envelope=json.loads(backup.read_text())
    assert envelope["iterations"]==600000 and names[0] not in backup.read_text()
    expect(page.get_by_text(now.strftime("%d/%m/%Y"),exact=True)).to_be_visible()
    page.reload()
    expect(page.locator("#gateform")).to_be_visible()
    page.locator("#gateform [name=password]").fill(secrets.token_urlsafe())
    submit("Unlock ledger")
    expect(page.locator("#gateform .error")).to_contain_text("Unable to unlock")
    unlock()
    go("dashboard")
    expect(page.locator(".hero-value")).to_have_text("₹1,500")
    passed("encrypted backup, lock after refresh, wrong-key rejection and persistence")
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    page.reload()
    unlock()
    go("tracker")
    page.get_by_role("row").filter(has_text=names[0]).get_by_role("button",name="Mark as paid").click()
    submit("Confirm payment");closed()
    ctx.set_offline(False)
    passed("offline reload, unlock and payment with network disabled")
    go("settings")
    action("restore")
    dlg().locator('[name=file]').set_input_files(backup)
    val("password",password);submit("Validate and preview")
    expect(dlg()).to_contain_text("Matching transaction IDs")
    val("confirm","RESTORE");submit("Replace ledger");closed()
    go("dashboard");expect(page.locator(".hero-value")).to_have_text("₹1,500")
    go("settings");action("snapshot");val("password",password);submit("Validate and preview")
    val("confirm","RESTORE");submit("Replace ledger");closed()
    go("dashboard");expect(page.locator(".hero-value")).to_have_text("₹2,100")
    passed("validated backup replacement and pre-restore snapshot recovery")
    tab=ctx.new_page();tab.goto(base);unlock(tab)
    go("expenses");action("expense");val("amount","1");submit("Save");closed()
    tab.evaluate("location.hash='expenses'")
    tab.locator('[data-act=expense]').click()
    tab.locator("dialog [name=amount]").fill("3")
    tab.get_by_role("button",name="Save",exact=True).click()
    expect(tab.locator("dialog .error")).to_contain_text("Another tab")
    tab.close()
    passed("concurrent tab writes cannot overwrite newer data")
    go("settings");action("password");val("old",password);val("next",new_password);val("confirm",new_password);submit("Change password");closed()
    action("lock");unlock(pwd=new_password)
    go("tracker")
    page.set_viewport_size({"width":390,"height":844})
    expect(page.locator(".bottom-nav")).to_be_visible()
    page.locator('[name=search]').fill(names[1])
    expect(page.locator(".student-cards article")).to_have_count(1)
    page.locator(".bottom-nav [data-id=annual]").click()
    expect(page.locator(".mobile-register")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator(".bottom-nav [data-act=more]").click()
    dlg().get_by_role("button",name="Settings",exact=True).click()
    action("preferences");dlg().locator('[name=theme]').select_option("Dark");submit("Save");closed()
    expect(page.locator("body")).to_have_class("dark")
    passed("Android-sized navigation, searching, annual cards, dark mode and password change")
    db_info=page.evaluate("""async () => {
      const dbs = await indexedDB.databases();
      const name = dbs.find(x=>x.name.startsWith('sujit-tuition-manager:')).name;
      return await new Promise((ok,fail)=>{let q=indexedDB.open(name);q.onsuccess=()=>{const r=q.result.transaction('vault').objectStore('vault').getAll();r.onsuccess=()=>ok(JSON.stringify(r.result));r.onerror=fail;};});}""")
    assert names[0] not in db_info and '"cipher"' in db_info
    contents=page.evaluate("async()=>{const c=await caches.open((await caches.keys()).find(k=>k.startsWith('sujit-tuition:')));return (await c.keys()).map(x=>x.url);}")
    assert len(contents)==15 and all(u.startswith(base) for u in contents)
    assert not [u for u in requests if not u.startswith(base) and not u.startswith("blob:")]
    assert not errors,errors
    passed("ciphertext-only IndexedDB, allowlisted app cache, zero third-party requests or JS errors")
    if args.check_update:
        assert base.startswith("http://127.0.0.1:") or base.startswith("http://localhost:")
        worker=Path("dist/sw.js")
        original=worker.read_text()
        try:
            updated, count = re.subn(r"(cacheName=prefix\+')[0-9a-f]{18}", r"\g<1>browser-test-version", original)
            assert count == 1
            worker.write_text(updated)
            page.evaluate("async()=>{const r=await navigator.serviceWorker.ready;await r.update();}")
            page.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)")
            page.close()
            page=ctx.new_page();page.goto(base)
            unlock(pwd=new_password)
            go("dashboard");expect(page.locator(".hero-value")).to_have_text("₹2,100")
            page.wait_for_function("caches.keys().then(keys=>keys.some(k=>k.endsWith('browser-test-version')))")
            passed("real service worker update activates after close and retains encrypted database")
        finally:
            worker.write_text(original)
    browser.close()
print(f"{len(checks)} browser scenarios passed.")

