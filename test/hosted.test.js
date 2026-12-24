import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker,{allow} from "../src/hosted.js";
import {createCode,lookupFor,seal,unseal} from "../public/crypto.js";
function fixture(){
 const sql=new DatabaseSync(":memory:");sql.exec(readFileSync(new URL("../drizzle/0000_drops.sql",import.meta.url),"utf8"));sql.exec(readFileSync(new URL("../drizzle/0001_live.sql",import.meta.url),"utf8"));
 const DB={prepare(q){return {bind(...p){const s=sql.prepare(q);return {async first(){return s.get(...p)??null},async run(){return {meta:{changes:Number(s.run(...p).changes)}}}}}}},async batch(items){return Promise.all(items.map(x=>x.run()))}};
 return {sql,DB};
}
test("hosted worker serves assets and relays encrypted text, no raw secrets in DB",async()=>{
 const {sql,DB}=fixture(),env={DB};
 let r=await worker.fetch(new Request("https://site.test/"),env);assert.equal(r.status,200);assert.match(await r.text(),/PocketBridge/);
 const code=createCode(),lookup=await lookupFor(code),payload=await seal(code,"hello مرحبا");
 const post=(path,body)=>worker.fetch(new Request("https://site.test/api/"+path,{method:"POST",headers:{"origin":"https://site.test","content-type":"application/json","CF-Connecting-IP":"192.0.2.7"},body:JSON.stringify(body)}),env);
 assert.equal((await post("drop",{lookup,...payload,ttl:900})).status,201);
 r=await post("read",{lookup});assert.equal(await unseal(code,await r.json()),"hello مرحبا");
 const dump=JSON.stringify([sql.prepare("SELECT * FROM drops").all(),sql.prepare("SELECT * FROM rate_windows").all()]);
 for(const secret of ["hello",code,"192.0.2.7"])assert.ok(!dump.includes(secret));
 sql.prepare("UPDATE drops SET expires=0").run();assert.equal((await post("read",{lookup})).status,404);
 assert.equal(sql.prepare("SELECT count(*) AS n FROM drops").get().n,0);sql.close();
});
test("hosted send rate limit is persistent and bounded per minute",async()=>{
 const {sql,DB}=fixture(),req=new Request("https://site.test/api/drop",{headers:{"CF-Connecting-IP":"192.0.2.8"}});
 for(let i=0;i<10;i++)assert.equal(await allow(DB,req,"/api/drop",60000),true);
 assert.equal(await allow(DB,req,"/api/drop",60000),false);
 assert.equal(await allow(DB,req,"/api/drop",120000),true);sql.close();
});
test("GitHub Pages origin is allowed, arbitrary origins are rejected",async()=>{
 const {sql,DB}=fixture(),env={DB};
 const url="https://site.test/api/live/status";
 const options={method:"OPTIONS",headers:{origin:"https://bilalmesk.github.io","access-control-request-method":"POST","access-control-request-headers":"content-type"}};
 const r=await worker.fetch(new Request(url,options),env);
 assert.equal(r.status,204);assert.equal(r.headers.get("access-control-allow-origin"),"https://bilalmesk.github.io");
 const bad=await worker.fetch(new Request(url,{method:"OPTIONS",headers:{origin:"https://example.org"}}),env);
 assert.equal(bad.status,403);assert.equal(bad.headers.get("access-control-allow-origin"),null);
 sql.close();
});
test("launcher assets are same-origin, homepage-only and relative for Pages",async()=>{
 const origin="https://site.test";
 const home=await worker.fetch(new Request(origin+"/"),{});
 const html=await home.text();
 assert.match(html,/src="\.\/homepage-qr\.svg"/);
 assert.match(html,/href="\.\/manifest\.webmanifest"/);
 assert.match(html,/href="#live-recv-pin"/);
 assert.ok(home.headers.get("content-security-policy").includes("manifest-src 'self'"));
 const image=await worker.fetch(new Request(origin+"/homepage-qr.svg"),{});
 assert.equal(image.status,200);assert.match(image.headers.get("content-type"),/image\/svg\+xml/);
 assert.match(await image.text(),/QR code for PocketBridge homepage/);
 const manifest=await worker.fetch(new Request(origin+"/manifest.webmanifest"),{});
 const m=await manifest.json();assert.equal(m.start_url,"./");assert.equal(m.scope,"./");
 assert.equal(m.icons[0].src,"./icon.svg");
});
