const alphabet="0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const encoder=new TextEncoder();
const bytes=s=>encoder.encode(s);
function b64(data){return btoa(String.fromCharCode(...new Uint8Array(data)))}
function from64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
export function createCode(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>alphabet[n&31]).join("");
}
export function normalizeCode(s){
  const code=String(s).toUpperCase().replace(/[\s-]/g,"");
  if(code.length!==16||Array.from(code).some(c=>!alphabet.includes(c)))throw new Error("Enter the 16-character code.");
  return code;
}
async function derive(code,label){
  return crypto.subtle.digest("SHA-256",bytes("PocketBridge/v1/"+label+"/"+normalizeCode(code)));
}
export async function lookupFor(code){
  return Array.from(new Uint8Array(await derive(code,"lookup")),n=>n.toString(16).padStart(2,"0")).join("");
}
async function keyFor(code){return crypto.subtle.importKey("raw",await derive(code,"key"),"AES-GCM",false,["encrypt","decrypt"])}
export async function seal(code,text){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:bytes("PocketBridge/v1")},await keyFor(code),bytes(text));
  return {iv:b64(iv),ciphertext:b64(ciphertext)};
}
export async function unseal(code,payload){
  const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:from64(payload.iv),additionalData:bytes("PocketBridge/v1")},await keyFor(code),from64(payload.ciphertext));
  return new TextDecoder("utf-8",{fatal:true}).decode(clear);
}
export function safeLink(text){
  if(typeof text!=="string"||/[\s\u0000-\u001f]/.test(text)||!/^https?:\/\//i.test(text))return null;
  try{const u=new URL(text);return u.username||u.password||!["https:","http:"].includes(u.protocol)?null:u.href}catch{return null}
}
