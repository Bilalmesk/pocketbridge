import test from "node:test";
import assert from "node:assert/strict";
import { createCode, normalizeCode, seal, unseal, lookupFor, safeLink } from "../public/crypto.js";
import { createHandler } from "../src/worker.js";
test("code is human-readable and normalizes separators",()=>{
  const code=createCode(); assert.match(code,/^[0-9A-HJKMNP-TV-Z]{16}$/);
  assert.equal(normalizeCode(code.toLowerCase().match(/.{4}/g).join("-")),code);
  assert.throws(()=>normalizeCode("test"));
});
test("different browser-side capabilities cannot decrypt the same content",async()=>{
  const code=createCode(), other=createCode(), message="Bonjour مرحبا 🔗 https://example.org";
  const payload=await seal(code,message);
  assert.notEqual(payload.ciphertext,message);
  assert.equal(await unseal(code,payload),message);
  await assert.rejects(unseal(other,payload));
  assert.equal((await lookupFor(code)).length,64);
  assert.notEqual(await lookupFor(code),await lookupFor(other));
  const damaged={...payload,ciphertext:(payload.ciphertext[0]==="A"?"B":"A")+payload.ciphertext.slice(1)};
  await assert.rejects(unseal(code,damaged));
});
test("only full HTTP(S) links can be opened",()=>{
  assert.equal(safeLink("https://example.org/a"),"https://example.org/a");
  for(const v of ["javascript:alert(1)","file:///tmp/a","https://user:pass@example.org","foo https://example.org","https://example.org\nfoo"])assert.equal(safeLink(v),null);
});
function db(){const m=new Map();return {m,async put(id,v){if(m.has(id))return false;m.set(id,v);return true},async get(id){return m.get(id)},async purge(now){for(const [k,v] of m)if(v.expires<=now)m.delete(k)}}}
test("relay round trip, duplicate and expiry preserve ciphertext-only contract",async()=>{
 const store=db();let time=1000;const handler=createHandler(store,{now:()=>time,allow:async()=>true});
 const code=createCode(),lookup=await lookupFor(code),sealed=await seal(code,"hello");
 const req=(path,body,options={})=>handler(new Request("https://bridge.test"+path,{method:"POST",headers:{"content-type":"application/json","origin":"https://bridge.test"},body:JSON.stringify(body),...options}));
 assert.equal((await req("/api/drop",{lookup,...sealed,ttl:900})).status,201);
 assert.equal((await req("/api/drop",{lookup,...sealed,ttl:900})).status,409);
 const response=await req("/api/read",{lookup});assert.equal(response.status,200);
 assert.equal(await unseal(code,await response.json()),"hello");
 assert.equal(JSON.stringify([...store.m.values()]).includes("hello"),false);
 time+=900000;assert.equal((await req("/api/read",{lookup})).status,404);
 assert.equal((await req("/api/drop",{lookup,...sealed,ttl:5})).status,400);
});
test("reject malformed, cross-origin, and rate-limited requests",async()=>{
 const store=db();const handler=createHandler(store,{allow:async()=>true});
 const form=(origin)=>new Request("https://bridge.test/api/drop",{method:"POST",headers:{"content-type":"application/json",origin},body:'{}'});
 assert.equal((await handler(form("https://evil.test"))).status,403);
 assert.equal((await handler(form("https://bridge.test"))).status,400);
 assert.equal((await createHandler(store,{allow:async()=>false})(form("https://bridge.test"))).status,429);
});
