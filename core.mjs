import {parse as parseHtml} from 'parse5';
export function publicUrl(value){
 let u;try{u=new URL(value)}catch{throw Error('Invalid URL')}
 const h=u.hostname.toLowerCase();
 if(u.protocol!=='https:'||u.username||u.password||u.port||!h.includes('.')||h.includes(':')||/^\d+(\.\d+){3}$/.test(h)||/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(h))throw Error('Use a public HTTPS hostname without credentials or a custom port');
 u.hash='';return u.href;
}
function resolve(value,base){try{const u=new URL(value,base);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return null;u.hash='';return u.href}catch{return null}}
export function extract(html,page){
 if(typeof html!=='string'||html.length>524288)throw Error('HTML exceeds 512 KiB');
 const base=publicUrl(page),doc=parseHtml(html),rows=[];let effective=base;
 function visit(n){if(n.tagName==='base'){const a=n.attrs?.find(x=>x.name==='href');if(a){const v=resolve(a.value,base);if(v&&!effectiveChanged){effective=v;effectiveChanged=true}}}for(const c of n.childNodes??[])visit(c)}
 let effectiveChanged=false;visit(doc);
 function walk(n){
 const tag=n.tagName,attrs=Object.fromEntries((n.attrs??[]).map(a=>[a.name,a.value]));
 const add=(v,kind,attr)=>{const url=resolve(v,effective);if(url)rows.push({url,kind,page:base,attribute:attr,...(tag==='img'?{alt:attrs.alt??null}:{})})};
 if(['img','source','video','audio','track','embed'].includes(tag)){
 if(attrs.src)add(attrs.src,tag==='img'?'image':tag,'src');
 if(attrs.poster)add(attrs.poster,'image','poster');
 if(attrs['data-src'])add(attrs['data-src'],tag==='img'?'image':tag,'data-src');
 for(const key of ['srcset','data-srcset'])if(attrs[key]&&!attrs[key].trim().startsWith('data:'))for(const part of attrs[key].split(',')){const v=part.trim().split(/\s+/)[0];if(v)add(v,tag==='source'?'source':'image',key)}
 }
 if(tag==='meta'&&/^(og:image|og:video|og:audio|twitter:image)(:url|:secure_url)?$/i.test(attrs.property??attrs.name??'' )&&attrs.content)add(attrs.content,'social','content');
 if(tag==='a'&&attrs.href&&/\.(pdf|zip|mp4|webm|mp3|wav|png|jpe?g|gif|webp|svg)(?:[?#]|$)/i.test(attrs.href))add(attrs.href,'download','href');
 if(attrs.style)for(const m of attrs.style.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi))add(m[1],'css','style');
 for(const c of n.childNodes??[])walk(c);
 }walk(doc);return rows;
}
export function inventory(pages,limit=3){
 if(!Array.isArray(pages)||!pages.length||pages.length>limit)throw Error('Page limit exceeded');
 const refs=pages.flatMap(p=>extract(p.html,p.url));const map=new Map();
 for(const r of refs){if(!map.has(r.url))map.set(r.url,{url:r.url,kinds:new Set(),pages:new Set(),references:0,missingAlt:false});const a=map.get(r.url);a.kinds.add(r.kind);a.pages.add(r.page);a.references++;if(r.kind==='image'&&r.alt===null)a.missingAlt=true}
 return {pages:pages.length,references:refs.length,assets:[...map.values()].map(a=>({...a,kinds:[...a.kinds],pages:[...a.pages]}))};
}
export function compare(before,after){const a=new Set(before.assets.map(x=>x.url)),b=new Set(after.assets.map(x=>x.url));return {added:[...b].filter(x=>!a.has(x)),removed:[...a].filter(x=>!b.has(x)),retained:[...b].filter(x=>a.has(x))}}
export function csv(report){const cell=x=>{let s=String(x??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};return [['url','kinds','pages','references','missingAlt'],...report.assets.map(a=>[a.url,a.kinds.join('|'),a.pages.join('|'),a.references,a.missingAlt])].map(r=>r.map(cell).join(',')).join('\n')}


