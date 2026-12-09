// Server-rendered metadata for the existing event detail template.
// The catalogue remains the only data source; nothing is written.
const fs=require('node:fs');
const path=require('node:path');
const catalogue=require('./staging-event-catalogue');
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function renderMetadata(template,event,origin='https://hilston-park.vercel.app'){
  if(!event||!uuid.test(event.id)||typeof event.slug!=='string'||!event.slug.endsWith(event.id))return template;
  const title=event.title+' | Hilston Park';
  const description=String(event.description||'').replace(/<[^>]*>/g,' ').replace(/[#*]/g,'').replace(/\s+/g,' ').trim().slice(0,200)||'Explore this event at Hilston Park.';
  const url=origin+'/event/'+encodeURIComponent(event.slug);
  const meta=(key,value,property=false)=>'<meta '+(property?'property':'name')+'="'+key+'" content="'+escapeHtml(value)+'">';
  const tags=[meta('description',description),meta('og:title',title,true),meta('og:description',description,true),meta('og:type','website',true),meta('og:url',url,true),meta('twitter:card',event.imageUrl?'summary_large_image':'summary'),meta('twitter:title',title),meta('twitter:description',description),'<link rel="canonical" href="'+escapeHtml(url)+'">'];
  if(event.imageUrl){try{const img=new URL(event.imageUrl);if(img.protocol==='https:'){tags.push(meta('og:image',img.href,true),meta('twitter:image',img.href))}}catch{}}
  return template.replace('<title>Event details | Hilston Park</title>',()=>'<title>'+escapeHtml(title)+'</title>'+tags.join('\n'));
}
module.exports=async function(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');return res.status(405).send('Method not allowed')}
  let template;
  try{template=fs.readFileSync(path.join(process.cwd(),'event-detail.html'),'utf8')}catch{return res.status(500).send('Event details temporarily unavailable.')}
  const slug=typeof req.query?.slug==='string'?req.query.slug:'';
  const id=slug.match(uuid)?.[0]?.toLowerCase();
  if(!id)return res.status(404).send(template);
  let status=200,body;
  try{await catalogue({method:'GET',query:{eventId:id}},{setHeader(){},status(n){status=n;return this},json(v){body=v;return this}})}catch{status=503}
  const page=body?.event?renderMetadata(template,body.event):template;
  return res.status(status===404?404:status===503?503:200).send(req.method==='HEAD'?'':page);
};
module.exports.renderMetadata=renderMetadata;
