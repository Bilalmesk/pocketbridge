import {createHandler,d1,headers} from "./worker.js";
import {assets} from "./assets.generated.js";
const rateSql="INSERT INTO rate_windows (window,key,count) VALUES (?,?,1) ON CONFLICT(window,key) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count";
async function digest(str){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(str))),x=>x.toString(16).padStart(2,"0")).join("")}
export async function allow(db,request,path,time=Date.now()){
 const window=Math.floor(time/60000),category=path==="/api/drop"?"send":"read";
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 const key=await digest("pocketbridge-rate/"+window+"/"+category+"/"+ip);
 const global=await db.prepare(rateSql).bind(window,"global:"+category,category==="send"?200:500).first();
 if(!global)return false;
 const result=await db.prepare(rateSql).bind(window,key,category==="send"?10:30).first();
 if(!result)return false;
 await db.batch([db.prepare("DELETE FROM rate_windows WHERE window < ?").bind(window-1),db.prepare("DELETE FROM drops WHERE expires <= ?").bind(time)]);
 return true;
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path.startsWith("/api/"))return createHandler(d1(env.DB),{allow:(request,p)=>allow(env.DB,request,p)})(req);
  const item=assets[path];
  if(!item)return new Response("Not found",{status:404,headers});
  if(!["GET","HEAD"].includes(req.method))return new Response("Method not allowed",{status:405,headers});
  return new Response(req.method==="HEAD"?null:item.body,{headers:{...headers,"content-type":item.mime}});
 }
};
