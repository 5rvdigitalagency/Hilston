// Read-only published event catalogue for the staging website.
const ORIGIN = 'https://hilston-park-ticketing.vercel.app';
module.exports = async function(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed'});}
  try {
    const upstream=await fetch(ORIGIN+'/api/public/catalogue',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});
    if(!upstream.ok)throw Error('Catalogue unavailable');
    const body=await upstream.json();
    if(!Array.isArray(body.events))throw Error('Invalid catalogue');
    const events=body.events.filter(e=>e&&e.published===true&&e.archived!==true&&e.bookingReady===true&&typeof e.id==='string'&&/^[0-9a-f-]{36}$/i.test(e.id)&&typeof e.title==='string'&&Number.isFinite(Date.parse(e.startsAt))&&Date.parse(e.endsAt||e.startsAt)>Date.now()).map(e=>{
      let imageUrl=null;
      try{if(typeof e.image==='string'&&e.image){const u=new URL(e.image,ORIGIN);if(u.protocol==='https:')imageUrl=u.href;}}catch{}
      const slug=e.title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100)+'-'+e.id; const remaining=Number(e.capacity)>0&&Number.isFinite(Number(e.issuedCount))?Math.max(0,Number(e.capacity)-Number(e.issuedCount)):null; return {id:e.id,slug,title:e.title,description:String(e.description||''),startsAt:e.startsAt,endsAt:e.endsAt||null,imageUrl,venue:typeof e.venue==='string'?e.venue:'',fromPrice:Number.isInteger(e.fromPrice)?e.fromPrice:null,remaining,soldOut:remaining===0,bookingUrl:'/event/'+slug};
    }).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
    const unique=[...new Map(events.map(e=>[e.id.toLowerCase(),e])).values()];return res.status(200).json({events:unique});
  }catch(e){return res.status(503).json({events:[],error:'Event listings temporarily unavailable'});}
};