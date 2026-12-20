import robotsParser from 'robots-parser';
import {publicUrl,inventory} from './core.mjs';
const agent='WebMediaInventoryStudio/1.0';
async function readLimited(r,max){
 if(!r.body)return '';const reader=r.body.getReader(),chunks=[];let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('Response exceeds size limit')}chunks.push(value)}
 const out=new Uint8Array(n);let i=0;for(const c of chunks){out.set(c,i);i+=c.length}return new TextDecoder().decode(out);
}
export function validateScan(input,limit=3){
 if(input?.authorized!==true)throw Error('Confirm permission to scan these public pages');
 if(!Array.isArray(input.urls)||!input.urls.length||input.urls.length>limit)throw Error('Page limit exceeded');
 return [...new Set(input.urls.map(publicUrl))];
}
export async function scan(input,limit=3,fetcher=fetch){
 const urls=validateScan(input,limit),origins=[...new Set(urls.map(x=>new URL(x).origin))],rules=new Map();
 const get=async url=>fetcher(url,{redirect:'manual',headers:{'User-Agent':agent,Accept:'text/html,text/plain;q=0.9'},signal:AbortSignal.timeout(8000)});
 for(const origin of origins){
 const address=origin+'/robots.txt';
 try{const r=await get(address);if(r.status===404||r.status===410)rules.set(origin,()=>true);
 else if(r.ok){const policy=robotsParser(address,await readLimited(r,65536));rules.set(origin,u=>policy.isAllowed(u,agent)!==false)}
 else rules.set(origin,()=>false)}catch{rules.set(origin,()=>false)}
 }
 const pages=[],errors=[];
 for(let i=0;i<urls.length;i+=3){
 const results=await Promise.all(urls.slice(i,i+3).map(async url=>{
 try{if(!rules.get(new URL(url).origin)(url))throw Error('robots.txt unavailable or disallows page');
 const r=await get(url);if(!r.ok)throw Error('HTTP '+r.status);
 if(!r.headers.get('content-type')?.toLowerCase().includes('text/html'))throw Error('Expected text/html');
 return {url,html:await readLimited(r,524288)};
 }catch(e){errors.push({url,error:e.message});return null}
 }));pages.push(...results.filter(Boolean));
 }
 return {...(pages.length?inventory(pages,limit):{pages:0,references:0,assets:[]}),errors};
}
