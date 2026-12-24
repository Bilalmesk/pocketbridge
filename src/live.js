const validToken=x=>typeof x==="string"&&/^[a-f0-9]{32}$/.test(x);
const validPin=x=>typeof x==="string"&&/^\d{6}$/.test(x);
function validB64(x,min,max){try{if(typeof x!=="string"||x.length>Math.ceil(max/3)*4)return false;const s=atob(x);return s.length>=min&&s.length<=max&&btoa(s)===x}catch{return false}}
function validPub(x){return validB64(x,65,65)&&atob(x).charCodeAt(0)===4}
async function hash(x){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(x))),v=>v.toString(16).padStart(2,"0")).join("")}
const reply=(status,body)=>({status,body});
const missing=()=>reply(404,{error:"PIN unavailable, expired, or already claimed."});
export async function liveApi(db,op,b,now=Date.now()){
 if(!b||typeof b!=="object")return reply(400,{error:"Invalid request."});
 if(op==="create"){
  if(!validToken(b.id)||!validToken(b.sender)||!validPin(b.pin)||!validPub(b.pub))return reply(400,{error:"Invalid request."});
  const expires=now+120000;
  const row=await db.prepare("INSERT OR IGNORE INTO live_transfers(id,pin,sender_hash,sender_pub,expires) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM live_transfers WHERE expires>?) < 1000 RETURNING expires").bind(b.id,b.pin,await hash(b.sender),b.pub,expires,now).first();
  return row?reply(201,{expires}):reply(409,{error:"Could not reserve PIN. Try again."});
 }
 if(op==="claim"){
  if(!validPin(b.pin)||!validToken(b.receiver)||!validPub(b.pub))return reply(400,{error:"Invalid request."});
  const h=await hash(b.receiver);
  const r=await db.prepare("UPDATE live_transfers SET receiver_hash=?,receiver_pub=? WHERE pin=? AND expires>? AND (receiver_hash IS NULL OR (receiver_hash=? AND receiver_pub=?)) RETURNING id,sender_pub,expires").bind(h,b.pub,b.pin,now,h,b.pub).first();
  return r?reply(200,{id:r.id,pub:r.sender_pub,expires:r.expires}):missing();
 }
 if(!validToken(b.id))return reply(400,{error:"Invalid request."});
 if(op==="status"||op==="send"||op==="cancel"){
  if(!validToken(b.sender))return reply(400,{error:"Invalid request."});
  const h=await hash(b.sender);
  if(op==="cancel"){
   const r=await db.prepare("DELETE FROM live_transfers WHERE id=? AND sender_hash=?").bind(b.id,h).run();return r.meta.changes?reply(200,{cancelled:true}):missing();
  }
  if(op==="status"){
   const r=await db.prepare("SELECT receiver_pub,ciphertext IS NOT NULL AS sent,expires FROM live_transfers WHERE id=? AND sender_hash=? AND expires>?").bind(b.id,h,now).first();
   return r?reply(200,{pub:r.receiver_pub,sent:Boolean(r.sent),expires:r.expires}):missing();
  }
  if(!validPub(b.pub)||!validB64(b.iv,12,12)||!validB64(b.ciphertext,17,32784))return reply(400,{error:"Invalid request."});
  const r=await db.prepare("UPDATE live_transfers SET iv=?,ciphertext=? WHERE id=? AND sender_hash=? AND receiver_pub=? AND ciphertext IS NULL AND expires>?").bind(b.iv,b.ciphertext,b.id,h,b.pub,now).run();
  return r.meta.changes?reply(200,{sent:true}):missing();
 }
 if(op==="receive"){
  if(!validToken(b.receiver))return reply(400,{error:"Invalid request."});
  const r=await db.prepare("SELECT iv,ciphertext,expires FROM live_transfers WHERE id=? AND receiver_hash=? AND expires>?").bind(b.id,await hash(b.receiver),now).first();
  return r?reply(200,{ready:Boolean(r.ciphertext),iv:r.iv,ciphertext:r.ciphertext,expires:r.expires}):missing();
 }
 return reply(404,{error:"Not found."});
}
