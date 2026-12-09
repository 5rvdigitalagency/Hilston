// Forward eligible waiting-list requests to the existing ticketing system.
const catalogue = require('./staging-event-catalogue');
const {configuredOrigin}=require('../lib/ticketing-origin');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const unavailable='This event is no longer accepting waiting-list entries. Refresh the event page to see the latest availability.';
const uncertain='We could not confirm your request. Please contact Hilston Park before submitting again.';
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
  // Do not accept cross-site browser submissions.
  try{
    const origin=new URL(req.headers.origin);
    if(origin.host!==req.headers.host||origin.protocol!=='https:')return res.status(403).json({error:'Please submit from the event page.'});
  }catch{return res.status(403).json({error:'Please submit from the event page.'});}
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return res.status(415).json({error:'Invalid request format.'});
  let body;
  try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'Invalid request.'});}
  if(!body||typeof body!=='object'||Array.isArray(body))return res.status(400).json({error:'Invalid request.'});
  const clean=v=>typeof v==='string'?v.trim():'';
  const eventId=clean(body.eventId),firstName=clean(body.firstName),lastName=clean(body.lastName),email=clean(body.email),quantity=body.quantity;
  if(!UUID.test(eventId)||!firstName||firstName.length>80||!lastName||lastName.length>80||/[\r\n\u0000-\u001f]/.test(firstName+lastName)||email.length>254||!EMAIL.test(email)||!Number.isInteger(quantity)||quantity<1||quantity>100){
    return res.status(400).json({error:'Please check your name, email address and ticket quantity.'});
  }
  const ORIGIN=configuredOrigin();
  if(!ORIGIN)return res.status(503).json({error:'Waiting-list registration is not connected to a test database on this preview.'});
  // Recheck the authoritative event catalogue immediately before forwarding.
  let checkedStatus=503, checked;
  const reply={setHeader(){},status(n){checkedStatus=n;return this},json(value){checked=value;return this}};
  try{await catalogue({method:'GET',query:{eventId}},reply);}catch{return res.status(503).json({error:'Waiting list temporarily unavailable. Please try again later.'});}
  if(checkedStatus===404)return res.status(409).json({error:unavailable});
  if(checkedStatus!==200)return res.status(503).json({error:'Waiting list temporarily unavailable. Please try again later.'});
  const e=checked?.event;
  if(!e||e.soldOut!==true||e.waitlist!==true||e.bookingReady!==true)return res.status(409).json({error:unavailable});
  try{
    const upstream=await fetch(ORIGIN+'/api/public/waitlist',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',Origin:ORIGIN},body:JSON.stringify({eventId:e.id,name:firstName+' '+lastName,email,quantity}),signal:AbortSignal.timeout(8000),redirect:'error'});
    if(upstream.status===429)return res.status(429).json({error:'Too many requests. Please wait before trying again.'});
    if(upstream.status===409)return res.status(409).json({error:'The ticketing system could not accept this entry. Refresh the page or contact Hilston Park.'});
    if(!upstream.ok)return res.status(upstream.status>=500?502:400).json({error:upstream.status>=500?uncertain:'The ticketing system could not accept these details. Please check them and try again.'});
    const result=await upstream.json();
    if(!result||typeof result!=='object'||result.error||result.ok===false||result.success===false)return res.status(502).json({error:uncertain});
    return res.status(200).json({ok:true,message:'Thank you. The organiser will contact you if suitable tickets become available.'});
  }catch{return res.status(502).json({error:uncertain});}
};

