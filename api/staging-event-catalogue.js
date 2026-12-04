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
      return {id:e.id,title:e.title,description:String(e.description||'').slice(0,1000),startsAt:e.startsAt,endsAt:e.endsAt||null,imageUrl,bookingUrl:ORIGIN+'/events/'+encodeURIComponent(e.id),soldOut:Number(e.capacity)>0&&Number(e.issuedCount)>=Number(e.capacity)};
    }).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
    return res.status(200).json({events});
  }catch(e){return res.status(503).json({events:[],error:'Event listings temporarily unavailable'});}
};