import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "../src/worker.js";
import {createCode,seal,lookupFor,unseal} from "../public/crypto.js";
test("actual Worker routes and D1 SQL against SQLite",async()=>{
 const sql=new DatabaseSync(":memory:");
 sql.exec(readFileSync(new URL("../schema.sql",import.meta.url),"utf8"));
 const DB={prepare(q){return {bind(...p){const s=sql.prepare(q);return {async run(){return {meta:{changes:Number(s.run(...p).changes)}}},async first(){return s.get(...p)??null}}}}}};
 const allow={async limit(){return {success:true}}};
 const env={DB,CREATE_LIMIT:allow,READ_LIMIT:allow};
 const code=createCode(),lookup=await lookupFor(code),value="Real SQLite مرحبا",payload=await seal(code,value);
 function post(path,body){return worker.fetch(new Request("https://example.test/api/"+path,{method:"POST",headers:{"content-type":"application/json","origin":"https://example.test","CF-Connecting-IP":"127.0.0.1"},body:JSON.stringify(body)}),env)}
 assert.equal((await post("drop",{lookup,...payload,ttl:900})).status,201);
 assert.equal((await post("drop",{lookup,...payload,ttl:900})).status,409);
 let r=await post("read",{lookup});assert.equal(await unseal(code,await r.json()),value);
 const row=sql.prepare("SELECT * FROM drops").get();assert.equal(row.lookup,lookup);assert.equal(row.ciphertext,payload.ciphertext);assert.ok(!JSON.stringify(row).includes(value));assert.ok(!JSON.stringify(row).includes(code));
 sql.prepare("UPDATE drops SET expires=0").run();
 assert.equal((await post("read",{lookup})).status,404);
 await worker.scheduled({},env);assert.equal(sql.prepare("SELECT count(*) AS n FROM drops").get().n,0);
 sql.close();
});
