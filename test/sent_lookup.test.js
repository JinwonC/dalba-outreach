// 테스트: 📤 발송 조회 — 제목으로 찾기, 담당자 거르기, 보낸 뒤 회신 여부, 다른 관리자 메일함 제목 숨김
require("./helpers/stubs");
process.env.KV_REST_API_URL = "https://stub.local";
process.env.KV_REST_API_TOKEN = "stub";
process.env.NW_ACCOUNTS = JSON.stringify([
  { id: "seoyeon", pw: "x", appPassword: "y", email: "seoyeon@dalba.com", name: "Seoyeon" },
  { id: "luna", pw: "x", appPassword: "y", email: "luna@dalbausa.com", name: "Luna" },
  { id: "jinwon", pw: "x", appPassword: "y", email: "jinwon.choi@dalba.com", name: "Jinwon" }
]);
process.env.ADMIN_EMAILS = "jinwon.choi@dalba.com, hannie@dalbausa.com";
// ---- in-memory Upstash REST ----
const kv = new Map();          // string keys
const hashes = new Map();      // key -> Map
const sets = new Map();        // key -> Set
const lists = new Map();       // key -> array
function run1(a) {
  const op = String(a[0]).toUpperCase(), k = a[1];
  switch (op) {
    case "SET": { const nx = a.includes("NX"); if (nx && kv.has(k)) return null; kv.set(k, a[2]); return "OK"; }
    case "GET": return kv.has(k) ? kv.get(k) : null;
    case "MGET": return a.slice(1).map(x => kv.has(x) ? kv.get(x) : null);
    case "DEL": { const had = kv.delete(k) || hashes.delete(k) || sets.delete(k) || lists.delete(k); return had ? 1 : 0; }
    case "HSET": { const h = hashes.get(k) || new Map(); let n = 0; for (let i = 2; i + 1 < a.length; i += 2) { if (!h.has(a[i])) n++; h.set(a[i], a[i + 1]); } hashes.set(k, h); return n; }
    case "HGET": { const h = hashes.get(k); return h && h.has(a[2]) ? h.get(a[2]) : null; }
    case "HMGET": { const h = hashes.get(k); return a.slice(2).map(f => (h && h.has(f)) ? h.get(f) : null); }
    case "HLEN": { const h = hashes.get(k); return h ? h.size : 0; }
    case "HSETNX": { const h = hashes.get(k) || new Map(); if (h.has(a[2])) return 0; h.set(a[2], a[3]); hashes.set(k, h); return 1; }
    case "INCRBY": { const v = (Number(kv.get(k)) || 0) + Number(a[2]); kv.set(k, String(v)); return v; }
    case "HGETALL": { const h = hashes.get(k); const out = []; if (h) h.forEach((v, f) => out.push(f, v)); return out; }
    case "HDEL": { const h = hashes.get(k); let n = 0; if (h) for (let i = 2; i < a.length; i++) if (h.delete(a[i])) n++; return n; }
    case "SADD": { const s = sets.get(k) || new Set(); let n = 0; for (let i = 2; i < a.length; i++) if (!s.has(a[i])) { s.add(a[i]); n++; } sets.set(k, s); return n; }
    case "SMEMBERS": return [...(sets.get(k) || [])];
    case "SISMEMBER": return (sets.get(k) || new Set()).has(a[2]) ? 1 : 0;
    case "SMISMEMBER": { const s = sets.get(k) || new Set(); return a.slice(2).map(x => s.has(x) ? 1 : 0); }
    case "LPUSH": { const l = lists.get(k) || []; l.unshift(a[2]); lists.set(k, l); return l.length; }
    case "LTRIM": { const l = lists.get(k) || []; lists.set(k, l.slice(Number(a[2]), Number(a[3]) + 1)); return "OK"; }
    case "LRANGE": { const l = lists.get(k) || []; const e = Number(a[3]); return l.slice(Number(a[2]), e < 0 ? undefined : e + 1); }
    case "LLEN": return (lists.get(k) || []).length;
    case "EXPIRE": return 1;
    default: return null;
  }
}
global.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  if (String(url).endsWith("/pipeline")) return { json: async () => body.map(c => ({ result: run1(c) })) };
  return { json: async () => ({ result: run1(body) }) };
};




process.env.NW_ACCOUNTS = JSON.stringify([
  { id: "jinwon", pw: "x", appPassword: "y", email: "jinwon.choi@dalba.com", name: "Jinwon" },
  { id: "luna", pw: "x", appPassword: "y", email: "luna@dalbausa.com", name: "Luna" },
  { id: "seoyeon", pw: "x", appPassword: "y", email: "seoyeon@dalba.com", name: "Seoyeon" },
  { id: "hannie", pw: "x", appPassword: "y", email: "hannie@dalbausa.com", name: "Hannie" },
  { id: "event", pw: "x", appPassword: "y", email: "event@dalbausa.com", name: "Event" }]);
process.env.ADMIN_EMAILS = "jinwon.choi@dalba.com, hannie@dalbausa.com";


const H = require("../history.js");
const A = require("../auth.js");
let ok = 0, bad = 0; const ck = (c, m) => { if (c) ok++; else { bad++; console.log("FAIL:", m); } };
const J = "jinwon.choi@dalba.com", E = "event@dalbausa.com", L = "luna@dalbausa.com", HN = "hannie@dalbausa.com";
const day = d => new Date(Date.now() - d * 86400e3).toISOString();
const call = (mod, user, req) => new Promise(res => { A.currentUser = () => user; const o = { _s: 0, setHeader() {}, status(x) { this._s = x; return this; }, json(b) { res({ status: this._s, body: b }); } }; mod(Object.assign({ headers: {}, query: {} }, req), o); });
(async () => {
  const VIP = "You're our VIP: Get our NEW Volufiline Multi Balm before launch🎁";
  lists.set("outreach:log", [
    { to: "a@x.com", name: "A", handle: "aaa", at: day(5), by: E, byName: "Event", campaign: "Balm", subject: "[d'Alba x A💛] " + VIP, subjectTpl: VIP },
    { to: "b@x.com", name: "Bo", at: day(5), by: E, byName: "Event", campaign: "Balm", subject: "[d'Alba x Bo💛] " + VIP },
    { to: "c@x.com", name: "Cy", at: day(5), by: E, byName: "Event", campaign: "Balm", subject: "[d'Alba x Cy💛] " + VIP },
    { to: "d@x.com", at: day(4), by: L, byName: "Luna", campaign: "Volufiline webmail", source: "imap" },
    { to: "e@x.com", at: day(4), by: E, byName: "Event", campaign: "Other", subject: "Something else" },
    { to: "f@x.com", at: day(4), by: HN, byName: "Hannie", campaign: "Secret", subject: "Volufiline admin secret" }
  ].map(x => JSON.stringify(x)));
  lists.set("outreach:replies", [
    { from: "a@x.com", inbox: E, at: day(3) },                 // 보낸 뒤 → 회신
    { from: "b@x.com", inbox: E, at: day(10) },                // 보내기 전 → 회신 아님
    { from: "zzz@x.com", handle: "aaa", inbox: E, at: day(2) } // 같은 핸들
  ].map(x => JSON.stringify(x)));
  const admin = require("../api/admin.js");
  let r = await call(admin, { email: J, name: "Jinwon" }, { method: "GET", query: { view: "sent", q: "volufiline" } });
  ck(r.status === 200, "status " + r.status);
  const tos = r.body.rows.map(x => x.to).sort().join(",");
  ck(tos === "a@x.com,b@x.com,c@x.com,d@x.com", "subject search finds tool + mailbox sends, hides other admin's by subject: " + tos);
  const by = Object.fromEntries(r.body.rows.map(x => [x.to, x]));
  ck(by["a@x.com"].replied === true && by["b@x.com"].replied === false && by["c@x.com"].replied === false, "reply only after send");
  ck(by["a@x.com"].subject.indexOf("Volufiline") > 0 && by["d@x.com"].subject === "Volufiline webmail" && by["d@x.com"].source === "imap", "subject shown (imap uses campaign)");
  ck(r.body.people === 4 && r.body.repliedPeople === 1 && r.body.total === 4, "counts: " + JSON.stringify([r.body.people, r.body.repliedPeople, r.body.total]));
  r = await call(admin, { email: J, name: "Jinwon" }, { method: "GET", query: { view: "sent", q: "volufiline", by: E } });
  ck(r.body.rows.length === 3 && r.body.rows.every(x => x.by === E), "staff filter");
  r = await call(admin, { email: J, name: "Jinwon" }, { method: "GET", query: { view: "sent", q: "f@x.com" } });
  ck(r.body.rows.length === 1 && r.body.rows[0].subject === "" && r.body.rows[0].campaign === "", "other admin's send: found by address, subject hidden");
  // 📈 성과 제목 틀로 열기 — 툴 발송은 subjectTpl, 다른 관리자 메일함 발송은 같은 제목이어도 제외
  lists.set("outreach:log", lists.get("outreach:log").concat([JSON.stringify({ to: "g@x.com", at: day(4), by: HN, byName: "Hannie", subject: VIP, subjectTpl: VIP })]));
  r = await call(admin, { email: J, name: "Jinwon" }, { method: "GET", query: { view: "sent", subj: VIP } });
  ck(r.body.rows.map(x => x.to).join(",") === "a@x.com" && r.body.subject === VIP, "subj = template match only: " + r.body.rows.map(x => x.to));
  const F = require("../funnel-lib.js");
  const tplB = F.subjectOf({ subject: "[d'Alba x Bo💛] " + VIP, name: "Bo" });
  r = await call(admin, { email: J, name: "Jinwon" }, { method: "GET", query: { view: "sent", subj: tplB } });
  ck(tplB === "[d'Alba x {{name}}💛] " + VIP && r.body.rows.map(x => x.to).sort().join(",") === "b@x.com,c@x.com", "normalized subject group: " + tplB + " → " + r.body.rows.map(x => x.to));
  r = await call(admin, { email: L, name: "Luna" }, { method: "GET", query: { view: "sent" } });
  ck(r.status === 403, "non-admin refused: " + r.status);
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log("THREW", e.stack); process.exit(1); });
