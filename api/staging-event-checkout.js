const {configuredOrigin}=require('../lib/ticketing-origin');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function lines(list,required){if(!Array.isArray(list)||list.length>50||(required&&!list.length))throw Error('Select your tickets.');const merged=new Map();for(const l of list){if(!l||!UUID.test(l.id)||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>100)throw Error('Check your quantities.');const key=l.id.toLowerCase(),q=(merged.get(key)||0)+l.quantity;if(q>100)throw Error('Check your quantities.');merged.set(key,q)}return [...merged].map(([id,quantity])=>({id,quantity}));}
function text(v,max){if(typeof v!=='string')return '';if(v.length>max)throw Error('Please check your details.');return v.trim();}
function basket(b,action){if(!b||!UUID.test(b.eventId)||!UUID.test(b.requestId)||!['GBP','EUR','USD'].includes(b.currency))throw Error('Invalid booking details.');const name=text(b.name,120),email=text(b.email,254).toLowerCase();if(name.length<2||!EMAIL.test(email)||b.terms!==true)throw Error('Check your contact details and booking terms.');return {eventId:b.eventId,requestId:b.requestId,currency:b.currency,tickets:lines(b.tickets,true),products:lines(b.products||[],false),code:text(b.code,40),accessCode:text(b.accessCode,100),name,email,phone:text(b.phone,40),accessibility:text(b.accessibility,1000),marketing:b.marketing===true,recommendations:b.recommendations===true,guardianConfirmed:b.guardianConfirmed===true,terms:true};}
function safeUrl(value,origin,kind){try{const u=new URL(value,origin);if(u.protocol!=='https:'||u.username||u.password)return null;if(kind==='stripe'&&u.hostname==='checkout.stripe.com'&&/^\/c\/pay\/cs_test_[A-Za-z0-9]+(?:\/|$)/.test(u.pathname))return u.href;if(kind==='ticket'&&u.origin===origin&&/^\/(tickets|booking)\/[^/]+$/.test(u.pathname))return u.href;return null}catch{return null}}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
 try{const u=new URL(req.headers.origin);if(u.protocol!=='https:'||u.host!==req.headers.host)return res.status(403).json({error:'Please submit from the event page.'});}catch{return res.status(403).json({error:'Please submit from the event page.'});}
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return res.status(415).json({error:'Invalid request format.'});
 if(req.headers.host!=='hilston-park.vercel.app')return res.status(403).json({error:'Test checkout is only available on the approved staging website.'});
 const origin=configuredOrigin();
 if(!origin)return res.status(503).json({error:'Payment testing is not connected on this preview. No booking or payment has been made.'});
 let b,action,payload;
 try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;action=b?.action;if(!['quote','checkout'].includes(action))throw Error('Invalid booking action.');payload=basket(b,action);if(origin==='https://hilston-park-ticketing.vercel.app'&&payload.eventId.toLowerCase()!=='49c12ca0-26b4-496a-a147-3be591606c3f')throw Error('This event is not enabled for test bookings.')}catch(e){return res.status(400).json({error:e.message||'Check your booking details.'});}
 try{
  const upstream=await fetch(origin+'/api/public/'+action,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',Origin:origin},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000),redirect:'error'});
  const responseType=upstream.headers.get('content-type')||'';
  let data;try{data=await upstream.json()}catch{console.warn('Ticketing upstream non-JSON response',{action,status:upstream.status,contentType:responseType.slice(0,80)});return res.status(502).json({error:'Ticketing checkout returned an unexpected response ('+upstream.status+').'})}
  if(!upstream.ok)return res.status(upstream.status===429?429:upstream.status>=500?503:400).json({error:typeof data.error==='string'?data.error.slice(0,250):'The ticketing system could not complete this request.'});
  if(action==='quote'){if(!['total','fees','discount'].every(k=>Number.isInteger(data[k])&&data[k]>=0))throw Error('Invalid quote');return res.status(200).json({total:data.total,fees:data.fees,discount:data.discount});}
  const paymentLink=data.url||data.checkoutUrl||data.checkout_url||data.redirectUrl;
  const url=paymentLink?safeUrl(paymentLink,origin,'stripe'):safeUrl(data.ticketUrl,origin,'ticket');
  if(!url){console.warn('Ticketing checkout rejected response URL',{action,status:upstream.status,keys:Object.keys(data).slice(0,20),hasPaymentLink:typeof paymentLink==='string'});return res.status(502).json({error:'Ticketing checkout did not return an approved Stripe test session.'})}return res.status(200).json({url});
 }catch(e){console.warn('Ticketing checkout transport error',{action,name:e?.name||'Error',cause:e?.cause?.code||null});return res.status(502).json({error:action==='checkout'?'Checkout could not be confirmed. Retry without changing your details, or contact Hilston Park. Do not start a second booking.':'The ticketing system is temporarily unavailable.'});}
};
