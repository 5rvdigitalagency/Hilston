const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../api/staging-event-checkout.js'),'utf8');
const origin='https://hilston-park-ticketing.vercel.app', host='hilston-park.vercel.app';
const bookingId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', eventId='49c12ca0-26b4-496a-a147-3be591606c3f', sessionId='cs_test_ABCDEFGHIJKL123456789', statusToken='A'.repeat(48);
const valid={id:bookingId,sessionId,clientSecret:sessionId+'_secret_example',publishableKey:'pk_test_abcdefgh123456789',statusToken,livemode:false,uiMode:'embedded_page'};
const payload={eventId,requestId:bookingId,currency:'GBP',tickets:[{id:bookingId,quantity:1}],products:[],name:'QA Test',email:'qa@example.com',terms:true};
async function run({action='checkout',response=valid,enabled=true,body={},requestHost=host,requestOrigin='https://'+host,configured=true,httpStatus=200}={}){
 let result,status=200,request,headers={};
 const sandbox={module:{exports:{}},require:()=>({configuredOrigin:()=>configured?origin:null}),process:{env:{TICKETING_EMBEDDED_CHECKOUT_ENABLED:enabled?'true':'false'}},URL,AbortSignal,console:{warn(){}},fetch:async(url,opts)=>{request={url,body:JSON.parse(opts.body)};return {ok:httpStatus<400,status:httpStatus,headers:{get:()=> 'application/json'},json:async()=>response}}};
 vm.runInNewContext(source,sandbox);
 const res={setHeader:(k,v)=>headers[k]=v,status(n){status=n;return this},json(value){result=JSON.parse(JSON.stringify(value));return result}};
 await sandbox.module.exports({method:'POST',headers:{host:requestHost,origin:requestOrigin,'content-type':'application/json'},body:{...payload,action,...body}},res);
 return {status,result,request,headers};
}
test('embedded mode returns only a test session and fixes the return host',async()=>{const r=await run();assert.equal(r.status,200);assert.equal(r.result.paymentMode,'embedded');assert.equal(r.result.clientSecret,valid.clientSecret);assert.equal(r.request.body.checkoutMode,'embedded');assert.equal(r.request.body.returnUrl,'https://'+host+'/event/'+eventId+'?payment_return=1&session_id={CHECKOUT_SESSION_ID}');assert.equal(r.headers['Cache-Control'],'private, no-store')});
test('rejects hosted response when embedded mode enabled',async()=>{assert.equal((await run({response:{id:bookingId,url:'https://checkout.stripe.com/g/pay/cs_test_abcdefghijk'}})).status,502)});
test('rejects live mode and mismatched client secret',async()=>{for(const response of [{...valid,livemode:true},{...valid,publishableKey:'pk_live_abcdefghijk'},{...valid,sessionId:'cs_live_abcdefghijk'},{...valid,clientSecret:'cs_test_other_secret_example'},{...valid,statusToken:'short'}])assert.equal((await run({response})).status,502)});
test('hosted flow unchanged while disabled',async()=>{const url='https://checkout.stripe.com/g/pay/cs_test_abcdefghijk#demo';const r=await run({enabled:false,response:{id:bookingId,url}});assert.deepEqual(r.result,{url});assert.equal(r.request.body.checkoutMode,undefined)});
test('quote advertises enabled payment mode',async()=>{const r=await run({action:'quote',response:{total:550,fees:50,discount:0}});assert.equal(r.result.paymentMode,'embedded')});
test('status exposes only confirmed booking state and reference',async()=>{const r=await run({action:'status',body:{bookingId,sessionId,statusToken},response:{livemode:false,state:'confirmed',reference:'HP-QA-1',email:'private@example.com'}});assert.deepEqual(r.result,{state:'confirmed',reference:'HP-QA-1'});assert.equal(r.request.url,origin+'/api/public/checkout-status')});
test('status refuses invalid tokens, non-test sessions and disabled mode',async()=>{for(const options of [{body:{bookingId,sessionId,statusToken:'x'}},{body:{bookingId,sessionId:'cs_live_abcdefghijk',statusToken}},{enabled:false,body:{bookingId,sessionId,statusToken}}]){const r=await run({action:'status',...options});assert.equal(r.status,400);assert.equal(r.request,undefined)}});
test('status fails closed on unverified live response',async()=>{const r=await run({action:'status',body:{bookingId,sessionId,statusToken},response:{livemode:true,state:'confirmed'}});assert.equal(r.status,502)});
test('only approved staging hostname and origin can submit',async()=>{for(const opts of [{requestOrigin:'https://other.example'},{requestHost:'hilstonpark.com',requestOrigin:'https://hilstonpark.com'},{configured:false}]){const r=await run(opts);assert.ok(r.status>=400);assert.equal(r.request,undefined)}});
test('unapproved event denied before upstream request',async()=>{const r=await run({body:{eventId:bookingId}});assert.equal(r.status,400);assert.equal(r.request,undefined)});
