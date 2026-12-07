// One source for catalogue and transactional requests. Preview may read published
// live events, but never send writes there without a separately configured test backend.
const LIVE='https://hilston-park-ticketing.vercel.app';
function configuredOrigin() {
  const raw=process.env.TICKETING_STAGING_ORIGIN;
  if(!raw)return null;
  try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||url.origin===LIVE||!/^hilston-park-ticket[a-z0-9-]*\.vercel\.app$/i.test(url.hostname))return null;return url.origin}catch{return null}
}
function catalogueOrigin(){return configuredOrigin()||LIVE}
module.exports={configuredOrigin,catalogueOrigin};
