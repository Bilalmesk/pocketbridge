// Loopback-only development server: exercises the actual Worker, using SQLite
// in memory and a local rate limiter. It is intentionally not an Internet host.
import http from "node:http";
import {readFile} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import worker from "../src/worker.js";
const db=new DatabaseSync(":memory:");
db.exec(await readFile(new URL("../schema.sql",import.meta.url),"utf8"));
const DB={prepare(sql){return {bind(...params){const statement=db.prepare(sql);return {
  async first(){return statement.get(...params)??null},
  async run(){return {meta:{changes:Number(statement.run(...params).changes)}}}
}}}}};
function rate(limit){let count=0,start=Date.now();return {async limit(){if(Date.now()-start>=60000){count=0;start=Date.now()}return {success:++count<=limit}}}}
const assets={"/":"index.html","/index.html":"index.html","/style.css":"style.css","/app.js":"app.js","/crypto.js":"crypto.js","/api-base.js":"api-base.js","/live-app.js":"live-app.js","/live-crypto.js":"live-crypto.js","/icon.svg":"icon.svg","/homepage-qr.svg":"homepage-qr.svg","/manifest.webmanifest":"manifest.webmanifest"};
const ASSETS={async fetch(request){const file=assets[new URL(request.url).pathname];if(!file)return new Response("Not found",{status:404});
 const mime=file.endsWith(".html")?"text/html":file.endsWith(".css")?"text/css":file.endsWith(".svg")?"image/svg+xml":file.endsWith(".webmanifest")?"application/manifest+json":"text/javascript";return new Response(await readFile(new URL("../public/"+file,import.meta.url)),{headers:{"content-type":mime+"; charset=utf-8"}})}};
const env={DB,ASSETS,CREATE_LIMIT:rate(10),READ_LIMIT:rate(120)};
const server=http.createServer(async(req,res)=>{
 try{
  const URL="http://127.0.0.1:"+server.address().port+req.url;
  const headers=new Headers(req.headers);headers.set("CF-Connecting-IP","127.0.0.1");
  const options={method:req.method,headers};
  if(!["GET","HEAD"].includes(req.method)){options.body=req;options.duplex="half"}
  const answer=await worker.fetch(new Request(URL,options),env);
  res.writeHead(answer.status,Object.fromEntries(answer.headers));res.end(Buffer.from(await answer.arrayBuffer()));
 }catch{res.writeHead(500);res.end("Preview error")}
});
server.listen(Number(process.env.PORT||8787),"127.0.0.1",()=>console.log("Preview: http://127.0.0.1:"+server.address().port));
const timer=setInterval(()=>worker.scheduled({},env),60000);timer.unref();
