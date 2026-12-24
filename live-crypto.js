const enc=new TextEncoder(), dec=new TextDecoder("utf-8",{fatal:true});
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function randomToken(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("")}
export function randomPin(){let x;do{x=crypto.getRandomValues(new Uint32Array(1))[0]}while(x>=4294000000);return String(x%1000000).padStart(6,"0")}
export async function ephemeral(){
 const pair=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},false,["deriveBits"]);
 return {key:pair.privateKey,pub:b64(await crypto.subtle.exportKey("raw",pair.publicKey))};
}
export async function sessionSecret(priv,peer,id,senderPub,receiverPub){
 const pub=await crypto.subtle.importKey("raw",un64(peer),{name:"ECDH",namedCurve:"P-256"},false,[]);
 const shared=await crypto.subtle.deriveBits({name:"ECDH",public:pub},priv,256);
 const material=await crypto.subtle.importKey("raw",shared,"HKDF",false,["deriveBits"]);
 const salt=await crypto.subtle.digest("SHA-256",enc.encode("PocketBridge live v1/"+id+"/"+senderPub+"/"+receiverPub));
 const bits=async(label,len)=>crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info:enc.encode(label)},material,len);
 const key=await crypto.subtle.importKey("raw",await bits("encryption",256),"AES-GCM",false,["encrypt","decrypt"]);
 const number=new DataView(await bits("verify",32)).getUint32(0)%100000000;
 return {key,sas:String(number).padStart(8,"0").replace(/(.{4})/,"$1 ")};
}
export async function encryptLive(key,id,text){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return {iv:b64(iv),ciphertext:b64(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode("PocketBridge live v1/"+id)},key,enc.encode(text)))};
}
export async function decryptLive(key,id,data){
 const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(data.iv),additionalData:enc.encode("PocketBridge live v1/"+id)},key,un64(data.ciphertext));return dec.decode(bytes);
}
