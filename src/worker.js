import {liveApi} from "./live.js";
const LIMIT=44100, MAX_CIPHER=32784;
export const headers={"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","permissions-policy":"camera=(),microphone=(),geolocation=()"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...headers,"content-type":"application/json; charset=utf-8"}})}
function valid64(s,min,max){
 if(typeof s!=="string"||s.length>Math.ceil(max/3)*4||!(/^[A-Za-z0-9+/]*={0,2}$/).test(s))return false;
 try{const d=atob(s);return d.length>=min&&d.length<=max&&btoa(d)===s}catch{return false}
}
export async function readBody(req){
 if(!req.body)throw Error("Missing body");
 const reader=req.body.getReader();let size=0;const chunks=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();throw Error("Too large")}chunks.push(value)}}finally{reader.releaseLock()}
 const all=new Uint8Array(size);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(all));
}
export function createHandler(store,{now=Date.now,allow=async()=>false,originAllowed=(req)=>req.headers.get("origin")===new URL(req.url).origin}={}){
 return async req=>{
  const url=new URL(req.url);const path=url.pathname;
  if(!["/api/drop","/api/read"].includes(path))return json({error:"Not found"},404);
  if(req.method!=="POST")return json({error:"POST required"},405);
  if(!originAllowed(req))return json({error:"Origin refused"},403);
  if(!(req.headers.get("content-type")||"").startsWith("application/json"))return json({error:"JSON required"},415);
  try{
   if(!await allow(req,path))return json({error:"Too many requests. Try shortly."},429);
   let data;try{data=await readBody(req)}catch{return json({error:"Invalid or oversized data"},400)}
   if(!data||typeof data!=="object"||typeof data.lookup!=="string"||!(/^[0-9a-f]{64}$/).test(data.lookup))return json({error:"Invalid request"},400);
   const time=now();
   if(path==="/api/read"){
     const row=await store.get(data.lookup);
     if(!row||row.expires<=time)return json({error:"Code not found or expired"},404);
     return json({iv:row.iv,ciphertext:row.ciphertext,expires:row.expires});
   }
   if(![900,3600,86400].includes(data.ttl)||!valid64(data.iv,12,12)||!valid64(data.ciphertext,17,MAX_CIPHER))return json({error:"Invalid drop"},400);
   const row={iv:data.iv,ciphertext:data.ciphertext,expires:time+data.ttl*1000};
   const result=await store.put(data.lookup,row,time);
   if(result==="full")return json({error:"Relay temporarily full"},503);
   if(!result)return json({error:"Code already exists"},409);
   return json({expires:row.expires},201);
  }catch{return json({error:"Relay temporarily unavailable"},503)}
 }
}
export function d1(db){
 return {
  async put(id,row,time){
   const result=await db.prepare("INSERT OR IGNORE INTO drops (lookup, iv, ciphertext, expires) SELECT ?,?,?,? WHERE (SELECT count(*) FROM drops WHERE expires > ?) < 10000").bind(id,row.iv,row.ciphertext,row.expires,time).run();
   if(result.meta.changes>0)return true;
   const existing=await db.prepare("SELECT lookup FROM drops WHERE lookup=?").bind(id).first();
   return existing?false:"full";
  },
  get(id){return db.prepare("SELECT iv,ciphertext,expires FROM drops WHERE lookup=?").bind(id).first()},
  async purge(time){await db.prepare("DELETE FROM drops WHERE expires <= ?").bind(time).run();await db.prepare("DELETE FROM live_transfers WHERE expires <= ?").bind(time).run()}
 };
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path.startsWith("/api/")){
   const allow=async(request,p)=>{const limiter=(p==="/api/drop"||p.endsWith("/create")||p.endsWith("/claim"))?env.CREATE_LIMIT:env.READ_LIMIT;const ip=request.headers.get("CF-Connecting-IP");return Boolean(limiter&&ip&&(await limiter.limit({key:ip})).success)};
   if(path.startsWith("/api/live/")){
    if(req.method!=="POST")return json({error:"POST required"},405);
    if(req.headers.get("origin")!==new URL(req.url).origin)return json({error:"Origin refused"},403);
    if(!(req.headers.get("content-type")||"").startsWith("application/json"))return json({error:"JSON required"},415);
    try{
     if(!await allow(req,path))return json({error:"Too many requests. Try shortly."},429);
     let body;try{body=await readBody(req)}catch{return json({error:"Invalid or oversized request"},400)}
     const r=await liveApi(env.DB,path.slice(10),body);return json(r.body,r.status);
    }catch{return json({error:"Relay temporarily unavailable"},503)}
   }
   return createHandler(d1(env.DB),{allow})(req);
  }
  const result=await env.ASSETS.fetch(req);
  const h=new Headers(result.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);
  return new Response(result.body,{status:result.status,headers:h});
 },
 async scheduled(_,env){await d1(env.DB).purge(Date.now())}
};
