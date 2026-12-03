// 화면 테스트: 📈 성과 제목 → 받은 사람 목록 (탭 없음), subj 전달, 회신 필터, CSV, 돌아가기, 번역
import { chromium } from "playwright";
import { fileURLToPath } from "url";
import fs from "fs"; import path from "path";
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let ok = 0, bad = 0; const ck = (c, m) => { if (c) ok++; else { bad++; console.log("FAIL:", m); } };
const now = "2026-11-28T00:18:13Z";
const DATA = { historyEnabled: true, subject: "[d'Alba x {{name}}💛] You're our VIP", me: { email: "jinwon.choi@dalba.com" }, accounts: [{ email: "event@dalbausa.com", name: "Event" }], hiddenMailboxes: [],
  people: 3, repliedPeople: 1, total: 3,
  rows: [
    { at: now, to: "a@x.com", name: "Ann", handle: "ann", by: "event@dalbausa.com", byName: "Event", subject: "[d'Alba x Ann💛] You're our VIP: Get our NEW Volufiline Multi Balm before launch🎁", source: "tool", replied: true },
    { at: now, to: "b@x.com", name: "Bo", handle: "", by: "event@dalbausa.com", byName: "Event", subject: "[d'Alba x Bo💛] You're our VIP", source: "tool", replied: false },
    { at: now, to: "c@x.com", name: "", handle: "", by: "event@dalbausa.com", byName: "Event", subject: "Volufiline", source: "imap", replied: false }] };
async function mk(lang) {
  const page = await browser.newPage({ acceptDownloads: true });
  page.on("pageerror", e => { if (/sandboxed/.test(e.message)) return; bad++; console.log("PAGEERROR", e.message); });
  await page.addInitScript(l => { try { localStorage.setItem("nwtoken","t"); localStorage.setItem("outreach_lang", l); } catch(_){} }, lang);
  const seen = [];
  await page.route("**/*", async route => {
    const u = new URL(route.request().url());
    const json = o => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/admin" && u.searchParams.get("view") === "sent") { seen.push(u.search); return json(DATA); }
    if (u.pathname === "/api/admin" && u.searchParams.get("view") === "performance") return json({ historyEnabled: true, me: {}, accounts: [], totals: { contacted: 3, replied: 1, collab: 0 }, staff: [], campaigns: [],
      subjects: [{ subject: "[d'Alba x {{name}}💛] You're our VIP", contacted: 6, replied: 1 }] });
    if (u.pathname === "/api/admin" && u.searchParams.get("view") === "health") return json({ ok: true, items: [] });
    if (u.pathname === "/api/admin") return json({ historyEnabled: true, me: {}, accounts: [], rows: [], staff: [], totals: {}, weeks: [] });
    if (u.pathname.startsWith("/api/")) return json({});
    const f = path.join(ROOT, u.pathname);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, contentType: f.endsWith(".js") ? "application/javascript" : "text/html", body: fs.readFileSync(f) });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto("http://app.local/admin.html");
  await page.waitForTimeout(400);
  return { page, seen };
}
{
  const { page, seen } = await mk("ko");
  ck(await page.locator('.tab[data-v="sent"]').count() === 0, "no separate tab");
  await page.evaluate(() => go("performance"));
  await page.waitForSelector(".subjlink");
  await page.click(".subjlink");
  await page.waitForFunction(() => SENT_DATA);
  await page.waitForTimeout(100);
  ck(seen.some(s => new URLSearchParams(s).get("subj") === "[d'Alba x {{name}}💛] You're our VIP"), "subj sent to server: " + seen.join(" | "));
  ck(await page.evaluate(() => document.querySelector('.tab.active').dataset.v) === "performance", "performance tab stays active");
  ck(await page.locator("#body tbody tr").count() === 3, "3 rows");
  const txt = await page.locator("#body").innerText();
  ck(/받은 사람 3명/.test(txt) && /회신 1명/.test(txt) && /\(33(\.3)?%\)/.test(txt), "summary: " + txt.slice(0, 300));
  ck(/💬 회신/.test(txt) && /메일함/.test(txt), "reply + source tags");
  await page.evaluate(() => sentFilter("replied"));
  ck(await page.locator("#body tbody tr").count() === 1, "replied filter");
  await page.evaluate(() => sentFilter("noreply"));
  ck(await page.locator("#body tbody tr").count() === 2, "no-reply filter");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => downloadSentCsv())]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  ck(/^﻿Sent at,Staff/.test(csv) && csv.split("\r\n").length === 3 && /b@x\.com/.test(csv) && !/a@x\.com/.test(csv), "CSV follows filter: " + csv);
  ck(/^sent_d_Alba_x_You_re_our_VIP_/.test(dl.suggestedFilename()), "filename: " + dl.suggestedFilename());
  await page.evaluate(() => backToPerf());
  await page.waitForSelector(".subjlink");
  ck(await page.evaluate(() => VIEW === "performance" && SENT_SUBJ === ""), "back to performance");
  await page.close();
}
{
  const { page } = await mk("en");
  await page.evaluate(() => openSubject("x"));
  await page.waitForFunction(() => SENT_DATA);
  await page.waitForTimeout(300);
  const txt = await page.locator("#body").innerText();
  ck(/3 recipients/.test(txt) && /1 replied/.test(txt) && /No reply/.test(txt) && /Sent at/i.test(txt), "english: " + txt.slice(0, 700));
  ck(/Recipients of this subject/.test(txt) && /Back to/.test(txt), "header translated");
  await page.close();
}
await browser.close();
console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
