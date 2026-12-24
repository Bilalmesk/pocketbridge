import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {liveApi} from "../src/live.js";
import {ephemeral,sessionSecret,encryptLive,decryptLive,randomToken} from "../public/live-crypto.js";
function db(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(readFileSync(new URL("../drizzle/0001_live.sql",import.meta.url),"utf8"));
 return {sql,prepare(q){return {bind(...p){const s=sql.prepare(q);return {async first(){return s.get(...p)??null},async run(){return {meta:{changes:Number(s.run(...p).changes)}}}}}}}};
}
test("six-digit pairing requires unique receiver and authenticated sender confirmation",async()=>{
 const DB=db(), a=await ephemeral(),b=await ephemeral(),other=await ephemeral(), id=randomToken(), sender=randomToken(),receiver=randomToken(),impostor=randomToken(),pin="314159";let now=1000;
 const call=(op,body)=>liveApi(DB,op,body,now);
 assert.equal((await call("create",{id,pin,sender,pub:a.pub})).status,201);
 assert.equal((await call("receive",{id,receiver})).status,404);
 const claim=await call("claim",{pin,receiver,pub:b.pub});assert.equal(claim.status,200);assert.equal(claim.body.id,id);
 assert.equal((await call("claim",{pin,receiver,pub:b.pub})).status,200);
 assert.equal((await call("claim",{pin,receiver:impostor,pub:other.pub})).status,404);
 const x=await sessionSecret(a.key,b.pub,id,a.pub,b.pub),y=await sessionSecret(b.key,a.pub,id,a.pub,b.pub);
 assert.equal(x.sas,y.sas);const data=await encryptLive(x.key,id,"سلام PocketBridge");
 assert.equal((await call("receive",{id,receiver})).body.ready,false);
 assert.equal((await call("send",{id,sender:impostor,pub:b.pub,...data})).status,404);
 assert.equal((await call("send",{id,sender,pub:b.pub,...data})).status,200);
 const got=await call("receive",{id,receiver});assert.equal(await decryptLive(y.key,id,got.body),"سلام PocketBridge");
 assert.equal((await call("send",{id,sender,pub:b.pub,...data})).status,404);
 assert.equal((await call("receive",{id,receiver:impostor})).status,404);
 now+=121000;assert.equal((await call("receive",{id,receiver})).status,404);
 const dump=JSON.stringify(DB.sql.prepare("SELECT * FROM live_transfers").all());assert.ok(!dump.includes("سلام"));assert.ok(!dump.includes(sender));DB.sql.close();
});
