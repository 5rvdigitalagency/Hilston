// The approved staging site can use the existing ticketing backend only in test mode.
// The main website's production deployment never gets this branch-scoped opt-in.
const EXISTING='https://hilston-park-ticketing.vercel.app';
function configuredOrigin() {
  const raw=process.env.TICKETING_STAGING_ORIGIN;
  if(!raw||process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='staging')return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!/^hilston-park-ticket[a-z0-9-]*\.vercel\.app$/i.test(url.hostname))return null;
    if(url.origin===EXISTING&&process.env.TICKETING_EXISTING_TEST_BACKEND_ENABLED!=='true')return null;
    return url.origin;
  }catch{return null}
}
function catalogueOrigin(){return configuredOrigin()||EXISTING}
module.exports={configuredOrigin,catalogueOrigin};
