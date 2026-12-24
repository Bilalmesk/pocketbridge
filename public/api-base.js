export const API_BASE=location.origin==="https://bilalmesk.github.io"?"https://pocketbridge.creadv-5463.chatgpt.site":location.origin;
export async function request(path,body){
 const res=await fetch(API_BASE+"/api/"+path,{method:"POST",credentials:"omit",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const data=await res.json();if(!res.ok)throw Error(data.error||"Transfer failed.");return data;
}
