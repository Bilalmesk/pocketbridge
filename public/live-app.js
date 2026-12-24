import {request} from "./api-base.js";
import {ephemeral,randomPin,randomToken,sessionSecret,encryptLive,decryptLive} from "./live-crypto.js";
import {safeLink} from "./crypto.js";
const $=id=>document.getElementById(id);
let send=null,receive=null;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function status(id,text){$(id).textContent=text}
function err(e){return e?.message||"Something went wrong. Try again."}
function resetSend(s){if(send!==s)return;send=null;$("live-start").disabled=false;$("live-cancel").hidden=true;$("live-confirm").hidden=true;$("live-pin-output").hidden=true}
function resetReceive(r){if(receive!==r)return;receive=null;$("live-join").disabled=false;$("live-recv-confirm").hidden=true;$("live-recv-cancel").hidden=true}
async function waitForReceiver(s){
 try{
  while(send===s&&Date.now()<s.expires){
   const a=await request("live/status",{id:s.id,sender:s.sender});if(send!==s)return;
   if(a.pub){
    const secret=await sessionSecret(s.keys.key,a.pub,s.id,s.keys.pub,a.pub);if(send!==s)return;
    s.secret=secret;s.peer=a.pub;status("live-sas",secret.sas);$("live-confirm").hidden=false;status("live-send-status","Check that both screens show the same verification number.");return;
   }
   await delay(1800);
  }
  if(send===s){status("live-send-status","PIN expired. Create a new one.");resetSend(s)}
 }catch(e){if(send===s){status("live-send-status",err(e));resetSend(s)}}
}
$("live-start").addEventListener("click",async()=>{
 if(send)return;
 const value=$("live-text").value;if(!value.trim()||new TextEncoder().encode(value).length>32768){status("live-send-status","Enter up to 32,768 UTF-8 bytes.");return}
 const s={sender:randomToken(),id:randomToken(),value};send=s;$("live-start").disabled=true;$("live-cancel").hidden=false;status("live-send-status","Preparing secure pairing…");status("live-sas","");
 try{
  s.keys=await ephemeral();if(send!==s)return;
  s.pin=randomPin();const a=await request("live/create",{id:s.id,pin:s.pin,sender:s.sender,pub:s.keys.pub});
  if(send!==s){await request("live/cancel",{id:s.id,sender:s.sender}).catch(()=>{});return}
  s.expires=a.expires;status("live-pin-output",s.pin.slice(0,3)+" "+s.pin.slice(3));$("live-pin-output").hidden=false;
  status("live-send-status","Keep this screen open. Enter the PIN on your other device.");void waitForReceiver(s);
 }catch(e){if(send===s){status("live-send-status",err(e));resetSend(s)}}
});
$("live-cancel").addEventListener("click",()=>{
 const s=send;if(!s)return;resetSend(s);status("live-send-status","Cancelled on this screen.");void request("live/cancel",{id:s.id,sender:s.sender}).catch(()=>{});
});
$("live-confirm").addEventListener("click",async()=>{
 const s=send;if(!s?.secret||s.sending)return;s.sending=true;$("live-confirm").disabled=true;
 try{
  const payload=await encryptLive(s.secret.key,s.id,s.value);if(send!==s)return;
  await request("live/send",{id:s.id,sender:s.sender,pub:s.peer,...payload});
  if(send===s){status("live-send-status","Sent securely. The other device can retrieve it now.");resetSend(s)}
 }catch(e){if(send===s){status("live-send-status",err(e));resetSend(s)}}finally{$("live-confirm").disabled=false}
});
$("live-join").addEventListener("click",async()=>{
 if(receive)return;const pin=$("live-recv-pin").value.replace(/\s/g,"");if(!/^\d{6}$/.test(pin)){status("live-recv-status","Enter six digits.");return}
 const r={receiver:randomToken()};receive=r;$("live-join").disabled=true;$("live-recv-cancel").hidden=false;$("live-result").hidden=true;status("live-recv-status","Joining…");status("live-recv-sas","");
 try{
  r.keys=await ephemeral();if(receive!==r)return;
  const a=await request("live/claim",{pin,receiver:r.receiver,pub:r.keys.pub});if(receive!==r)return;
  r.id=a.id;r.expires=a.expires;r.secret=await sessionSecret(r.keys.key,a.pub,a.id,a.pub,r.keys.pub);if(receive!==r)return;
  status("live-recv-sas",r.secret.sas);$("live-recv-confirm").hidden=false;
  status("live-recv-status","Compare this verification number with the sending screen.");
 }catch(e){if(receive===r){status("live-recv-status",err(e));resetReceive(r)}}
});
$("live-recv-cancel").addEventListener("click",()=>{const r=receive;if(r){resetReceive(r);status("live-recv-status","Cancelled on this screen.");}});
$("live-recv-confirm").addEventListener("click",async()=>{
 const r=receive;if(!r?.secret||r.waiting)return;r.waiting=true;$("live-recv-confirm").hidden=true;status("live-recv-status","Waiting for sender confirmation…");
 try{
  while(receive===r&&Date.now()<r.expires){
   const a=await request("live/receive",{id:r.id,receiver:r.receiver});if(receive!==r)return;
   if(a.ready){
    const text=await decryptLive(r.secret.key,r.id,a);if(receive!==r)return;
    $("live-clear").value=text;const u=safeLink(text);$("live-open").hidden=!u;if(u)$("live-open").href=u;else $("live-open").removeAttribute("href");
    $("live-result").hidden=false;status("live-recv-status","Transfer received.");resetReceive(r);return;
   }
   await delay(1800);
  }
  if(receive===r){status("live-recv-status","PIN expired. Ask for a new one.");resetReceive(r)}
 }catch(e){if(receive===r){status("live-recv-status",err(e));resetReceive(r)}}
});
$("live-copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("live-clear").value);status("live-recv-status","Copied.")}catch{status("live-recv-status","Select the text and copy it manually.")}});
