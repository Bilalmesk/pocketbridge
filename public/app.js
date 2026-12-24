import {createCode,normalizeCode,lookupFor,seal,unseal,safeLink} from "./crypto.js";
const $=id=>document.getElementById(id);
let lastCode="";
const group=c=>c.match(/.{4}/g).join("-");
async function api(path,body){
 const res=await fetch("/api/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const data=await res.json();if(!res.ok)throw Error(data.error||"Transfer failed.");return data;
}
async function busy(button,status,work){
 button.disabled=true;status.textContent="Working…";
 try{await work();status.textContent=""}catch(e){status.textContent=e?.message||"Try again."}finally{button.disabled=false}
}
async function copy(text,status){
 try{await navigator.clipboard.writeText(text);status.textContent="Copied."}
 catch{status.textContent="Clipboard blocked. Select and copy the displayed text instead."}
}
$("send").addEventListener("click",()=>busy($("send"),$("sendstatus"),async()=>{
 $("result").hidden=true;lastCode="";
 const value=$("message").value;
 const length=new TextEncoder().encode(value).length;
 if(!value.trim()||length>32768)throw Error("Enter text from 1 to 32,768 UTF-8 bytes.");
 const code=createCode(),lookup=await lookupFor(code),payload=await seal(code,value);
 const data=await api("drop",{lookup,...payload,ttl:Number($("ttl").value)});
 lastCode=code;$("code").textContent=group(code);$("expires").textContent="Expires "+new Date(data.expires).toLocaleString();
 $("result").hidden=false;
}));
$("copycode").addEventListener("click",()=>{if(lastCode)copy(group(lastCode),$("sendstatus"))});
$("copylink").addEventListener("click",()=>{if(lastCode)copy(location.origin+"/#"+group(lastCode),$("sendstatus"))});
$("receive").addEventListener("click",()=>busy($("receive"),$("recvstatus"),async()=>{
 $("received").hidden=true;$("clear").value="";$("openlink").hidden=true;$("openlink").removeAttribute("href");
 const code=normalizeCode($("receivecode").value);
 const data=await api("read",{lookup:await lookupFor(code)});
 let value;try{value=await unseal(code,data)}catch{throw Error("Could not decrypt this transfer. Check the code.")}
 $("clear").value=value;const link=safeLink(value);
 if(link){$("openlink").href=link;$("openlink").hidden=false}
 $("received").hidden=false;
}));
$("copytext").addEventListener("click",()=>copy($("clear").value,$("recvstatus")));
$("receivecode").addEventListener("keydown",e=>{if(e.key==="Enter"&&!$("receive").disabled)$("receive").click()});
if(location.hash){try{$("receivecode").value=group(normalizeCode(decodeURIComponent(location.hash.slice(1))));history.replaceState(null,"",location.pathname+location.search);$("receivecode").focus()}catch{}}
