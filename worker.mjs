import {Hono} from 'hono';
import {declareDiscoveryExtension} from '@x402/extensions/bazaar';
import {HTTPFacilitatorClient} from '@x402/core/server';
import {paymentMiddleware,x402ResourceServer} from '@x402/hono';
import {ExactEvmScheme} from '@x402/evm/exact/server';
import {inventory,compare,csv} from './core.mjs';
import {scan,validateScan} from './scan.mjs';
const wallet='0x8CDcbCAC0453b1e94aFf0DDB552d409fea6b7F9F';
const json=(v,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store'}});
const str={type:'string'},obj=(properties,required=[])=>({type:'object',properties,required});
const urls={type:'array',items:str,maxItems:25};
const request=obj({urls,authorized:{type:'boolean'}},['urls','authorized']);
const page=obj({url:str,html:str},['url','html']);
const supplied=obj({pages:{type:'array',items:page,maxItems:3}},['pages']);
const tools=[
 ['extract_inventory','Extract media references from supplied HTML.',supplied],
 ['scan_public_pages','Scan up to three explicitly authorized public pages.',request],
 ['compare_inventories','Compare two inventory reports.',obj({before:{type:'object'},after:{type:'object'}},['before','after'])],
 ['export_csv','Export an inventory report as CSV.',obj({report:{type:'object'}},['report'])],
 ['payment_options','Get payment and batch scan information.',obj({})]
].map(([name,description,inputSchema])=>({name,description,inputSchema}));
const discovery=declareDiscoveryExtension({method:'POST',bodyType:'json',input:{urls:['https://www.cloudflare.com/'],authorized:true},inputSchema:request,output:{example:{pages:1,references:0,assets:[],errors:[]}}});
const server=new x402ResourceServer(new HTTPFacilitatorClient({url:'https://facilitator.payai.network'})).register('eip155:8453',new ExactEvmScheme());
const paid=new Hono();paid.onError(()=>json({error:'Payment service unavailable'},503));
paid.use('/v1/batch-scan',paymentMiddleware({'POST /v1/batch-scan':{accepts:{scheme:'exact',network:'eip155:8453',price:'$25.00',payTo:wallet},description:'Website media inventory batch scan',mimeType:'application/json',serviceName:'Web Media Inventory Studio',tags:['web','media','migration'],extensions:discovery}},server));
paid.post('/v1/batch-scan',async c=>c.json(await scan(c.env.input,25)));
function options(origin){return {priceUsd:25,endpoint:origin+'/v1/batch-scan',asset:'USDC',network:'eip155:8453',manual:{evm:wallet,bitcoin:'bc1q7x4n86m5u8lkekzlqjwqnx2fdjdzm0elgwuud5',interac:'jeremy@jeremycarter.ca',paypal:'jeremy@jeremycarter.ca'},terms:'Manual payments require delivery arrangement.'}}
async function call(n,a,origin){
 if(n==='extract_inventory')return inventory(a.pages);
 if(n==='scan_public_pages')return scan(a);
 if(n==='compare_inventories')return compare(a.before,a.after);
 if(n==='export_csv')return {csv:csv(a.report)};
 if(n==='payment_options')return options(origin);
 throw Error('Unknown tool');
}
async function mcp(m,origin){
 if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string')return json({jsonrpc:'2.0',id:m?.id??null,error:{code:-32600,message:'Invalid request'}});
 if(m.id===undefined)return new Response(null,{status:202});
 const reply=result=>json({jsonrpc:'2.0',id:m.id,result});
 if(m.method==='initialize')return reply({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'web-media-inventory-studio',version:'1.0.0'}});
 if(m.method==='ping')return reply({});
 if(m.method==='tools/list')return reply({tools});
 if(m.method==='tools/call')try{return reply({content:[{type:'text',text:JSON.stringify(await call(m.params?.name,m.params?.arguments||{},origin))}]})}catch(e){return reply({isError:true,content:[{type:'text',text:e.message}]})}
 return json({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}});
}
async function body(req){const reader=req.body?.getReader();if(!reader)throw Error('Body required');let n=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>1048576){await reader.cancel();throw Error('Body exceeds 1 MiB')}parts.push(value)}const b=new Uint8Array(n);let i=0;for(const p of parts){b.set(p,i);i+=p.length}return JSON.parse(new TextDecoder().decode(b))}
function quote(u){const q={x402Version:2,error:'Payment required',resource:{url:u.origin+u.pathname,description:'Website media inventory batch scan',mimeType:'application/json',serviceName:'Web Media Inventory Studio',tags:['web','media']},accepts:[{scheme:'exact',network:'eip155:8453',amount:'25000000',asset:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',payTo:wallet,maxTimeoutSeconds:300,extra:{name:'USD Coin',version:'2'}}],extensions:discovery};return Response.json(q,{status:402,headers:{'payment-required':btoa(JSON.stringify(q)),'cache-control':'no-store'}})}
async function hash(v){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,'0')).join('')}
async function stripe(path,input,req,env,origin){
 if(!env.STUDIO_STRIPE_SECRET_KEY)return json({error:'Stripe checkout not configured'},503);
 validateScan(input,25);const fingerprint=await hash(input),headers={authorization:'Bearer '+env.STUDIO_STRIPE_SECRET_KEY};
 if(path==='/v1/checkout'){const body=new URLSearchParams({mode:'payment',success_url:origin+'/?session_id={CHECKOUT_SESSION_ID}',cancel_url:origin+'/','line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':'2500','line_items[0][price_data][product_data][name]':'Website media inventory scan','line_items[0][quantity]':'1','metadata[product]':'web-media-inventory-studio','metadata[request_hash]':fingerprint});const r=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers,body});const s=await r.json();return r.ok&&s.url?json({checkoutUrl:s.url,sessionId:s.id}):json({error:'Checkout failed'},502)}
 const id=req.headers.get('stripe-checkout-session');if(!/^cs_[A-Za-z0-9_]+$/.test(id||''))return json({error:'Session required'},400);
 const r=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(id),{headers}),s=await r.json();
 if(!r.ok||s.payment_status!=='paid'||s.amount_total!==2500||s.currency!=='usd'||s.metadata?.product!=='web-media-inventory-studio'||s.metadata?.request_hash!==fingerprint)return json({error:'Payment does not match request'},402);
 return json(await scan(input,25));
}
export default {async fetch(req,env={}){const u=new URL(req.url),p=u.pathname;
 if(p==='/payments'&&req.method==='GET')return json(options(u.origin));
 if(req.method!=='POST'||!['/mcp','/v1/extract','/v1/scan','/v1/batch-scan','/v1/checkout','/v1/stripe-report'].includes(p))return json({error:'Not found'},404);
 const paymentRequest=p==='/v1/batch-scan'&&req.headers.has('payment-signature')?req.clone():null;
 let input;try{input=await body(req)}catch(e){return json({error:e.message},400)}
 try{if(p==='/mcp')return await mcp(input,u.origin);
 if(p==='/v1/extract')return json(inventory(input.pages));
 if(p==='/v1/scan')return json(await scan(input));
 if(p==='/v1/checkout'||p==='/v1/stripe-report')return await stripe(p,input,req,env,u.origin);
 validateScan(input,25);if(!paymentRequest)return quote(u);
 const r=await paid.fetch(paymentRequest,{input});if(r.status===402&&r.headers.has('payment-required')){const h=new Headers(r.headers);h.set('content-type','application/json');return new Response(atob(h.get('payment-required')),{status:402,headers:h})}return r;
 }catch(e){return json({error:e.message},400)}
}};
