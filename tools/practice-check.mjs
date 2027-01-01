// Plays all four Practice missions in headless Chrome (en, ko). Run from the repo root after a build.
import {spawn} from 'node:child_process';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const D=path.resolve('dist');const T={'.html':'text/html','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let f=path.join(D,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/')||fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(0,r));const B='http://127.0.0.1:'+srv.address().port;
const prof=fs.mkdtempSync(path.resolve('.chrome-'));
const c=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--no-first-run','--user-data-dir='+prof,'--remote-debugging-port=0','--window-size=500,900','about:blank'],{stdio:['ignore','ignore','pipe']});
const u=await new Promise(r=>{let b='';c.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\/\/\S+/);m&&r(m[0])})});
const ws=new WebSocket(u);await new Promise(r=>ws.onopen=r);let n=0;const P=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);P.get(m.id)?.(m.result??m)};
const send=(method,params={},sessionId)=>new Promise(r=>{P.set(++n,r);ws.send(JSON.stringify({id:n,method,params,sessionId}))});
const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId:S}=await send('Target.attachToTarget',{targetId,flatten:true});
const ev=async x=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true},S);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value};
const nap=m=>new Promise(r=>setTimeout(r,m));const click=async s=>{await ev(`document.querySelector(${JSON.stringify(s)}).click()`);await nap(700)};
let bad=0;const ok=(l,v)=>{console.log(v?'ok  ':'FAIL',l);if(!v)bad++};
try{for(const lang of ['en','ko'])for(const k of ['spot','exit','help','call']){
 await send('Page.navigate',{url:`${B}/${lang}/practice/`},S);await nap(1200);
 await click(`.mission[data-story=${k}] input`);await click(`.mission[data-story=${k}] .mission-launch`);await nap(900);
 const open=await ev(`location.hash==='#rehearsal-start'&&document.querySelector('.practice').open`);
 const y=()=>ev(`document.querySelector('[data-frame-next]').getBoundingClientRect().top+scrollY`);
 const vis=()=>ev(`[...document.querySelectorAll('.rehearsal-frame')].map(f=>getComputedStyle(f).visibility+getComputedStyle(f).display).join()`);
 const a=await y(),v1=await vis();await click('[data-frame-next]');const b=await y();await click('[data-frame-next]');const d=await y(),v3=await vis();
 ok(`${lang} ${k}: opens, steps 1→3`,open&&v1.startsWith('visible')&&v3.split(',').findIndex(x=>x.startsWith('visible'))===2);
 ok(`${lang} ${k}: Next stays put (${a},${b},${d})`,a===b&&b===d);
 await click('.mission-finish button');const h=await ev(`(()=>{const a=document.querySelector('.mission-finish a');return !a.hidden&&a.getAttribute('href')})()`);ok(`${lang} ${k}: finish link`,h===`/${lang}/practice/`);
 await click('.mission-finish a');await nap(900);ok(`${lang} ${k}: marked done`,await ev(`document.querySelector('.mission[data-story=${k}]').classList.contains('rehearsed')&&!document.querySelector('.mission[data-story=${k}] .mission-done').hidden`));
}
await send('Page.navigate',{url:`${B}/en/run/crowd-help/`},S);await nap(1200);await ev(`document.querySelector('.practice summary').click()`);await nap(300);await send('Emulation.setEmulatedMedia',{media:'print'},S);
ok('print shows all 3 frames',await ev(`[...document.querySelectorAll('.rehearsal-frame')].every(f=>{const c=getComputedStyle(f);return c.display==='block'&&c.visibility==='visible'&&f.getBoundingClientRect().height>0})`));
}finally{ws.close();c.kill();srv.close();await nap(500);fs.rmSync(prof,{recursive:true,force:true})}
process.exit(bad?1:0)
