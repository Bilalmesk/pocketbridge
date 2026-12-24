import {readFile,writeFile,mkdir,cp} from "node:fs/promises";
const file={"index.html":"text/html","style.css":"text/css","app.js":"text/javascript","crypto.js":"text/javascript","api-base.js":"text/javascript","live-app.js":"text/javascript","live-crypto.js":"text/javascript","icon.svg":"image/svg+xml","homepage-qr.svg":"image/svg+xml","manifest.webmanifest":"application/manifest+json"};
const assets={};for(const [name,mime] of Object.entries(file))assets["/"+name]={body:await readFile("public/"+name,"utf8"),mime:mime+"; charset=utf-8"};
assets["/"]=assets["/index.html"];
await writeFile("src/assets.generated.js","export const assets="+JSON.stringify(assets)+";\n");
await mkdir("dist/server",{recursive:true});await mkdir("dist/.openai",{recursive:true});
try { await cp(".openai/hosting.json","dist/.openai/hosting.json"); } catch (error) { if(error.code!=="ENOENT")throw error; }
await cp("drizzle","dist/drizzle",{recursive:true});
const base=await readFile("src/worker.js","utf8"),hosted=await readFile("src/hosted.js","utf8");
const live=await readFile("src/live.js","utf8");
const bundle=live+"\n"+base.replace(/^import .*;\n/gm,"").replace("export default {","const unusedOriginalWorker = {")+ "\nconst assets="+JSON.stringify(assets)+";\n"+hosted.replace(/^import .*;\n/gm,"");
await writeFile("dist/server/index.js",bundle);
