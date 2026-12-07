const test=require('node:test');
const assert=require('node:assert/strict');
const {renderMetadata}=require('../api/staging-event-page');
const template='<title>Event details | Hilston Park</title>';
const id='49c12ca0-26b4-496a-a147-3be591606c3f';
const event={id,slug:'adventure-'+id,title:'Adventure & challenge <script>',description:'A "great" day <b>outside</b>',imageUrl:'https://example.com/cover.jpg'};
test('event metadata is present in initial HTML and escaped',()=>{
  const html=renderMetadata(template,event);
  assert.match(html,/<title>Adventure &amp; challenge &lt;script&gt; \| Hilston Park<\/title>/);
  assert.match(html,/property="og:title"/);
  assert.match(html,/property="og:image" content="https:\/\/example.com\/cover.jpg"/);
  assert.match(html,/name="twitter:card" content="summary_large_image"/);
  assert.match(html,/rel="canonical"/);
  assert.doesNotMatch(html,/<script>/);
});
test('missing event leaves generic template',()=>assert.equal(renderMetadata(template,null),template));
test('non-HTTPS image is not emitted',()=>assert.doesNotMatch(renderMetadata(template,{...event,imageUrl:'javascript:alert(1)'}),/og:image/));
