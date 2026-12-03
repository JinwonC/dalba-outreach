// 테스트: 메일을 작은 묶음으로 나눠 받는다 — 예산이 지나면 다음 묶음을 시작하지 않는다 (큰 보낸편지함 시간 초과 방지)
require("./helpers/stubs");
const M = require("../mail.js");
let ok = 0, bad = 0; const ck = (c, m) => { if (c) ok++; else { bad++; console.log("FAIL:", m); } };
const D = "2026-06-01T00:00:00Z";
const acct = { email: "event@dalbausa.com", appPassword: "x" };
const sent = k => Array.from({ length: k }, (_, i) => ({ uid: i + 1, id: "m" + i, date: D, subject: "VIP", from: "event@dalbausa.com", to: ["c" + i + "@gmail.com"], body: "hi" }));
(async () => {
  global.FAKE = { boxes: [{ path: "INBOX", name: "INBOX" }, { path: "Sent", name: "Sent", specialUse: "\\Sent" }], msgs: { INBOX: [], Sent: sent(250) } };
  global.FETCH_QUERIES = [];
  let r = await M.read(acct, { kind: "sent", since: "2026-05-01", limit: 20000 });
  ck(r.rows.length === 250 && !r.truncated, "all 250 read: " + r.rows.length);
  ck(global.FETCH_QUERIES.length === 3, "envelopes fetched in 3 chunks of 100: " + global.FETCH_QUERIES.length);
  global.FETCH_QUERIES = [];
  r = await M.read(acct, { kind: "sent", since: "2026-05-01", limit: 20000, withBody: true });
  ck(global.FETCH_QUERIES.length === 10, "bodies fetched in chunks of 25: " + global.FETCH_QUERIES.length);
  // 예산이 지나면 첫 묶음 뒤에서 멈춘다 — 커서는 받은 것까지만(오래된 것부터 이어서)
  const realNow = Date.now; let calls = 0;
  Date.now = () => realNow() + (calls++ > 3 ? 120e3 : 0);
  global.FETCH_QUERIES = [];
  r = await M.read(acct, { kind: "sent", since: "2026-05-01", limit: 20000, oldestFirst: true, budgetMs: 5000 });
  Date.now = realNow;
  ck(global.FETCH_QUERIES.length === 1 && r.rows.length >= 1 && r.rows.length <= 100 && r.truncated, "stops after first chunk when over budget: " + global.FETCH_QUERIES.length + " / " + r.rows.length);
  ck(Math.max(...r.rows.map(x => x.uid)) === r.rows.length && Math.min(...r.rows.map(x => x.uid)) === 1, "contiguous oldest-first rows (cursor safe)");
  // 대화 보기 offset: 한 상대에게 온 메일이 많을 때 최신 N통을 건너뛰고 그 앞을 본다
  const bounces = Array.from({ length: 7 }, (_, i) => ({ uid: i + 1, id: "b" + i, date: D, subject: "fail " + (i + 1), from: "no_reply@worksmobile.com", to: ["event@dalbausa.com"], body: "x" }));
  global.FAKE = { boxes: [{ path: "INBOX", name: "INBOX" }, { path: "Sent", name: "Sent", specialUse: "\\Sent" }], msgs: { INBOX: bounces, Sent: sent(3) } };
  let t = await M.readThread(acct, { peer: "no_reply@worksmobile.com", since: "2026-05-01", limit: 3 });
  ck(t.rows.map(x => x.subject).join(",") === "fail 5,fail 6,fail 7", "newest 3: " + t.rows.map(x => x.subject));
  t = await M.readThread(acct, { peer: "no_reply@worksmobile.com", since: "2026-05-01", limit: 3, offset: 3 });
  ck(t.rows.map(x => x.subject).join(",") === "fail 2,fail 3,fail 4", "offset 3: " + t.rows.map(x => x.subject));
  t = await M.readThread(acct, { peer: "no_reply@worksmobile.com", since: "2026-05-01", limit: 3, offset: 6 });
  ck(t.rows.map(x => x.subject).join(",") === "fail 1", "offset 6 → oldest only: " + t.rows.map(x => x.subject));
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log("THREW", e.stack); process.exit(1); });
