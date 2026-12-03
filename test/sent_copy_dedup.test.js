// 테스트: 보낸편지함 가져오기는 툴 발송 사본을 다시 넣지 않는다 (기록 중복 → 상한 때문에 오래된 기록이 밀려나던 문제)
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
const S = require("../sync.js");
let ok = 0, bad = 0; const ck = (c, m) => { if (c) ok++; else { bad++; console.log("FAIL:", m); } };
const E = "event@dalbausa.com", L = "luna@dalbausa.com";
const day = d => new Date(Date.now() - d * 86400e3).toISOString();
const imap = (to, by, d) => ({ to, name: "", handle: "", at: day(d), by, byName: "", campaign: "VIP", source: "imap", messageId: "<" + to + "|" + d + ">" });
(async () => {
  for (const ready of [false, true]) {
    lists.clear(); sets.clear(); kv.clear();
    // 툴로 보낸 기록 (보낸편지함에도 같은 메일 사본이 있다)
    await H.log({ to: "a@x.com", handle: "aaa", at: day(3), by: E, byName: "Event", campaign: "VIP", subject: "VIP" });
    await H.log({ to: "b@x.com", at: day(3), by: E, byName: "Event", campaign: "VIP", subject: "VIP" });
    await H.log({ to: "c@x.com", at: day(3), by: L, byName: "Luna", campaign: "X" });     // 다른 담당자가 보낸 상대
    if (!ready) { kv.delete("outreach:own:ready"); sets.forEach((v, k) => { if (k.startsWith("outreach:own:")) sets.delete(k); }); }
    else kv.set("outreach:own:ready", "1");
    await new Promise(r => setTimeout(r, 30));
    const before = lists.get("outreach:log").length;
    const r = await S.writeSent({ email: E, name: "Event" }, [imap("a@x.com", E, 3), imap("b@x.com", E, 3), imap("c@x.com", E, 2), imap("new@x.com", E, 1)]);
    const log = lists.get("outreach:log").map(x => JSON.parse(x));
    const tag = ready ? "[index] " : "[log fallback] ";
    ck(r.known === 2 && r.imported === 2, tag + "tool copies skipped, new + other staff's contact imported: " + JSON.stringify(r));
    ck(log.length === before + 2 && log.some(x => x.to === "new@x.com" && x.source === "imap") && log.filter(x => x.to === "a@x.com").length === 1, tag + "no duplicate a@x.com in log");
    const again = await S.writeSent({ email: E, name: "Event" }, [imap("new@x.com", E, 1)]);
    ck(again.imported === 0, tag + "re-read imports nothing: " + JSON.stringify(again));
  }
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log("THREW", e.stack); process.exit(1); });
