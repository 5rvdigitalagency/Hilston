// Read-only published event catalogue for the staging website.
const {catalogueOrigin,configuredOrigin}=require('../lib/ticketing-origin');
module.exports = async function(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed'});}
  try {
    const ORIGIN=catalogueOrigin();
    const upstream=await fetch(ORIGIN+'/api/public/catalogue',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!upstream.ok)throw Error('Catalogue unavailable');
    const body=await upstream.json();
    if(!Array.isArray(body.events))throw Error('Invalid catalogue');
    const events=body.events.filter(e=>e&&e.published===true&&e.archived!==true&&e.bookingReady===true&&typeof e.id==='string'&&/^[0-9a-f-]{36}$/i.test(e.id)&&typeof e.title==='string'&&Number.isFinite(Date.parse(e.startsAt))&&Date.parse(e.endsAt||e.startsAt)>Date.now()).map(e=>{
      let imageUrl=null;
      try{if(typeof e.image==='string'&&e.image){const u=new URL(e.image,ORIGIN);if(u.protocol==='https:')imageUrl=u.href;}}catch{}
      const slug=e.title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100)+'-'+e.id; const remaining=Number(e.capacity)>0&&Number.isFinite(Number(e.issuedCount))?Math.max(0,Number(e.capacity)-Number(e.issuedCount)):null; return {id:e.id,slug,title:e.title,description:String(e.description||''),startsAt:e.startsAt,endsAt:e.endsAt||null,imageUrl,venue:typeof e.venue==='string'?e.venue:'',fromPrice:Number.isInteger(e.fromPrice)?e.fromPrice:null,remaining,soldOut:remaining===0,bookingReady:e.bookingReady===true,bookingUrl:'/event/'+slug};
    }).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
    const unique=[...new Map(events.map(e=>[e.id.toLowerCase(),e])).values()];
    const eventId=req.query?.eventId;
    if(eventId===undefined)return res.status(200).json({events:unique});
    if(typeof eventId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId))return res.status(400).json({error:'Invalid event'});
    const selected=unique.find(e=>e.id.toLowerCase()===eventId.toLowerCase());
    if(!selected)return res.status(404).json({error:'Event unavailable'});
    const response=await fetch(ORIGIN+'/api/public/catalogue?eventId='+encodeURIComponent(selected.id),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!response.ok)throw Error('Event information unavailable');
    const detail=await response.json(), event=detail.event, config=detail.config;
    if(!event||event.id!==selected.id||event.published!==true||event.archived===true||!config)return res.status(404).json({error:'Event unavailable'});
    const end=typeof config.endsAt==='string'&&Number.isFinite(Date.parse(config.endsAt))&&Date.parse(config.endsAt)>Date.parse(selected.startsAt)?config.endsAt:selected.endsAt;
    if(end&&Date.parse(end)<=Date.now())return res.status(404).json({error:'Event unavailable'});
    const clean=v=>typeof v==='string'?v.trim():'';
    const currency=typeof config.currency==='string'&&/^[A-Z]{3}$/.test(config.currency)?config.currency:'GBP';
    const tickets=(Array.isArray(config.tickets)?config.tickets:[]).filter(t=>t&&!t.hidden&&typeof t.id==='string'&&Number.isInteger(t.price)&&t.price>=0&&Number.isInteger(t.fee??0)&&(t.fee??0)>=0&&clean(t.name)).map(t=>({id:t.id,name:clean(t.name),price:t.price+(t.fee??0),fee:t.fee??0,min:Math.max(1,Number(t.min)||1),max:Math.min(100,Math.max(1,Number(t.max)||1)),group:clean(t.group),remaining:Number.isFinite(detail.availability?.tickets?.[t.id])?Math.max(0,detail.availability.tickets[t.id]):0}));
    const remaining=detail.availability?.remaining;
    const visible=(Array.isArray(config.tickets)?config.tickets:[]).filter(t=>t&&!t.hidden);
    const stock=detail.availability?.tickets;
    const soldOut=(Number.isFinite(remaining)?remaining<=0:selected.soldOut)||(visible.length>0&&stock&&visible.every(t=>Number.isFinite(stock[t.id])&&stock[t.id]<=0));
    const start=Date.parse(selected.startsAt), now=Date.now();
    const open=Number.isFinite(Date.parse(config.salesStart))?Date.parse(config.salesStart):Number.isFinite(config.salesOpenDaysBefore)?start-config.salesOpenDaysBefore*86400000:null;
    const close=Number.isFinite(Date.parse(config.salesEnd))?Date.parse(config.salesEnd):Number.isFinite(config.salesCloseHoursBefore)?start-config.salesCloseHoursBefore*3600000:start;
    const before=open!==null&&now<open, after=now>=close;
    const ready=detail.bookingStatus?.ready===true&&!before&&!after&&tickets.length>0;
    const bookingMessage=before?clean(config.beforeSalesMessage)||'Tickets are not on sale yet.':after?clean(config.afterSalesMessage)||'Online booking has closed.':clean(detail.bookingStatus?.message);
    return res.status(200).json({event:{...selected,endsAt:end,location:[selected.venue,clean(config.address),clean(config.postcode),clean(config.country)].filter(Boolean).join(', '),refundPolicy:clean(config.refundPolicy),currency,tickets,soldOut,bookingReady:ready,bookingMessage,waitlist:config.waitlist===true,hasBookingFees:(Array.isArray(config.tickets)?config.tickets:[]).some(t=>t&&!t.hidden&&Number(t.fee)>0),checkoutEnabled:Boolean(configuredOrigin()),remaining:Number.isFinite(remaining)?Math.max(0,remaining):null,groupMin:Math.max(1,Number(config.groupMin)||1),groupMax:Math.min(100,Math.max(1,Number(config.groupMax)||1)),groups:(Array.isArray(config.groups)?config.groups:[]).map(g=>({name:clean(g.name),min:Math.max(1,Number(g.min)||1),max:Math.min(100,Math.max(1,Number(g.max)||1))})),requiresAccessCode:config.requiresAccessCode===true,audiencePolicy:clean(event.audiencePolicy),products:(Array.isArray(detail.products)?detail.products:[]).filter(p=>p&&typeof p.id==='string'&&clean(p.name)&&Number.isInteger(p.price)&&p.price>=0&&Number.isInteger(p.fee??0)&&(p.fee??0)>=0).map(p=>({id:p.id,name:clean(p.name),description:clean(p.description),price:p.price+(p.fee??0),fee:p.fee??0,remaining:p.unlimitedStock?100:Math.min(100,Math.max(0,Number(p.remainingStock??p.stock)||0))}))}});
  }catch(e){return res.status(503).json({events:[],error:'Event listings temporarily unavailable'});}
};
