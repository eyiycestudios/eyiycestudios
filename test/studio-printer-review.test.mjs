import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrinterReviewHandler, config } from '../netlify/functions/studio-printer-review.mjs';

const base = 'https://test.example/api/studio-desk/printers';
const id = '078c3458-4890-4379-89c9-2e9ac5172837';
const pdfLike = Buffer.from('%PDF-1.0 private data').toString('base64');
const JPEG = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKACiiigAooooAKKKKAP/2Q==';
const example = {
  id, status:'pending',version:0, businessName:'Initial business',town:'Initial town',
  receivedAt:'2026-12-09T07:00:00.000Z',updatedAt:null,contactName:'Private person',
  contactEmail:'private@example.com',phone:'+237677001122',whatsapp:'+237699001122',website:null,
  services:'Signs', publishWhatsapp:false, publicProfile:null, photoPermissionConfirmed:false, photoPositions:[1,2,3,4,5,6],
  fingerprint:'never exposed',
};
const profile = {
  slug:'example-printer', name:'Corrected Print House', town:'Douala', region:'Littoral',
  summary:'Studio and commercial printing services.', services:['Large format', 'Signs'],
  photos:Array.from({length:6}, (_,i)=>({ordinal:i+1,alt:'Work photo ' + (i+1)})),
};
const permissions = {
  reviewer:['printers:read','printers:approve','printers:contact'],
  publisher:['printers:public-preview','printers:queue'],
  browser:['other'],
};
const request = ({url=base,who,method='GET',body,origin='https://test.example'}={}) => new Request(url,{
  method,headers:{ ...(body !== undefined && {'content-type':'application/json', origin} ), ...(who && {'x-test-role':who}) },
  ...(body !== undefined && {body:JSON.stringify(body)}),
});
const mutation = (who,action,version=0,publicProfile) => request({
  url:base+'/'+id,who,method:'PATCH',body:{action,version,...(action === 'approve' && {photoPermissionConfirmed:true}),...(publicProfile && {publicProfile})},
});
function setup(row = example, jpeg = JPEG) {
  const recorded = [];
  let current = structuredClone(row);
  const store = {
    async list(args) { recorded.push(['list',args]); return [current]; },
    async get(args) { recorded.push(['get',args]); return args.id === id ? current : null; },
    async photo(args) { recorded.push(['photo',args]); return jpeg; },
    async update(args) {
      recorded.push(['update',args]);
      if (args.version !== current.version) return {outcome:'conflict'};
      current = {...current,status: {save:'pending',approve:'approved',queue:'queued',reject:'rejected',reopen:'pending',unqueue:'approved'}[args.action],
        version:args.version + 1,publicProfile:args.publicProfile ?? current.publicProfile,
        photoPermissionConfirmed:args.action === 'approve' || current.photoPermissionConfirmed};
      return {outcome:'saved',status:current.status,version:current.version};
    },
  };
  const authorize = async (r, capability) => {
    const who = r.headers.get('x-test-role');
    return who === 'owner' || permissions[who]?.includes(capability) ? {id:'principal-' + who,role:who} : null;
  };
  return {handler:createPrinterReviewHandler({authorize,store}),recorded};
}

test('routes are authenticated before consulting intake data',async () => {
  const {handler,recorded} = setup();
  assert.ok(config.path.includes('/api/studio-desk/printers/:id/photos/:position'));
  for (const url of [base,base+'/'+id,base+'/'+id+'/photos/1']) {
    for (const who of [undefined,'browser']) {
      const res = await handler(request({url,who}));
      assert.equal(res.status,403);
      assert.match(res.headers.get('cache-control'),/private.*no-store/);
    }
  }
  assert.deepEqual(recorded,[]);
});

test('lists omit contact details and only a reviewer sees private detail; publisher stays redacted',async () => {
  const privateData = setup();
  const list = await privateData.handler(request({who:'reviewer'}));
  assert.equal(list.status,200);
  assert.equal((await list.text()).includes(example.contactEmail),false);
  const review = await privateData.handler(request({url:base+'/'+id,who:'reviewer'}));
  const item = (await review.json()).application;
  assert.equal(item.source.contactEmail,example.contactEmail);
  assert.deepEqual(item.photoPositions,example.photoPositions);
  assert.equal(Object.hasOwn(item,'fingerprint'),false);
  const publisherPending = await privateData.handler(request({url:base+'/'+id,who:'publisher'}));
  assert.equal(publisherPending.status,404);
  const {handler} = setup({...example,status:'approved',version:1,publicProfile:profile});
  const preview = await handler(request({url:base+'/'+id,who:'publisher'}));
  assert.equal(preview.status,200);
  const json = await preview.json();
  assert.equal(json.application.businessName,profile.name);
  assert.equal(Object.hasOwn(json.application,'source'),false);
  assert.equal(Object.hasOwn(json.application,'photoPositions'),false);
  assert.equal((await handler(request({url:base+'?status=pending',who:'publisher'}))).status,403);
  assert.equal((await handler(request({url:base+'/'+id+'/photos/1',who:'publisher'}))).status,403);
});

test('private photo is an authenticated uncached JPEG, and fails closed on invalid data',async () => {
  const {handler,recorded} = setup();
  const res = await handler(request({url:base+'/'+id+'/photos/1',who:'reviewer'}));
  assert.equal(res.status,200);
  assert.equal(res.headers.get('content-type'),'image/jpeg');
  assert.equal(res.headers.get('cross-origin-resource-policy'),'same-origin');
  assert.match(res.headers.get('cache-control'),/private.*no-store/);
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('base64'),JPEG);
  assert.deepEqual(recorded,[['photo',{id,position:1}]]);
  const bad = setup(example,pdfLike);
  const denied = await bad.handler(request({url:base+'/'+id+'/photos/1',who:'reviewer'}));
  assert.equal(denied.status,404);
  assert.doesNotMatch(await denied.text(),/PDF|private data/);
});

test('approval rejects private fields, never grants publication without consent and requires alternate text',async () => {
  const {handler,recorded} = setup();
  for (const candidate of [
    {...profile,privateNote:'private'},
    {...profile,publicWhatsapp:example.whatsapp},
    {...profile,website:'javascript:alert(1)'},
    {...profile,slug:'join'},
    {...profile,photos:[...profile.photos.slice(0,5),{ordinal:5,alt:'duplicate'}]},
    {...profile,photos:profile.photos.slice(0,5)},
  ]) assert.equal((await handler(mutation('reviewer','approve',0,candidate))).status,422);
  assert.equal(recorded.some(([name])=>name==='update'),false);
  const noPermission = await handler(request({url:base+'/'+id,who:'reviewer',method:'PATCH',body:{action:'approve',version:0,publicProfile:profile}}));
  assert.equal(noPermission.status,422);
  const review = setup({...example,publishWhatsapp:true});
  const allowed = await review.handler(mutation('reviewer','approve',0,{...profile,publicWhatsapp:example.whatsapp}));
  assert.equal(allowed.status,200);
  assert.deepEqual(await allowed.json(),{ok:true,id,status:'approved',version:1,published:false});
});

test('queue is an explicit publisher action separate from reviewing or live publishing',async () => {
  const {handler,recorded} = setup();
  assert.equal((await handler(mutation('publisher','queue'))).status,404);
  assert.equal((await handler(mutation('publisher','approve',0,profile))).status,403);
  assert.equal((await handler(mutation('reviewer','queue'))).status,403);
  assert.equal((await handler(mutation('reviewer','approve',1,profile))).status,409);
  assert.equal((await handler(mutation('reviewer','approve',0,profile))).status,200);
  assert.equal((await handler(mutation('publisher','queue',1,profile))).status,422);
  const queued = await handler(mutation('publisher','queue',1));
  assert.equal(queued.status,200);
  assert.deepEqual(await queued.json(),{ok:true,id,status:'queued',version:2,published:false});
  const updates = recorded.filter(([method])=> method==='update').map(([,args])=>args);
  assert.deepEqual(updates.map(x=>[x.action,x.principalId]),[['approve','principal-reviewer'],['queue','principal-publisher']]);
  const cross = await handler(request({url:base+'/'+id,who:'owner',method:'PATCH',body:{action:'unqueue',version:2},origin:'https://elsewhere.example'}));
  assert.equal(cross.status,403);
});
