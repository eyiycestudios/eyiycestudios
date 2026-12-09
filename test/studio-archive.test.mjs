import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { config, createArchiveHandler } from '../netlify/functions/studio-archive.mjs';
import { can, makeAuthorizer } from '../netlify/shared/studio-auth.mjs';

const route = '/api/studio-desk/archive';
const owner = { id: 'fcbc6e58-2e9e-47d5-a957-d7f64a89c975', email: 'owner@example.test' };
const viewer = { id: 'c09a0e01-04d5-4a76-bcf5-2afe309ff6d0', email: 'accounts@example.test' };
const get = (query = '', method = 'GET') => new Request('https://desk.example.test' + route + query, {method});
const auth = (role, person=viewer) => makeAuthorizer({
  getUser: async () => person,
  lookup: async () => role,
  ownerId: owner.id,
  ownerEmail: owner.email,
  origin: 'https://desk.example.test',
});

test('production entry point rejects signed-out access and has the expected private route', async () => {
  assert.equal(config.path, route);
  for (const query of ['', '?format=csv']) {
    const result = await handler(get(query));
    assert.equal(result.status, 403);
    assert.match(result.headers.get('Cache-Control'), /no-store/i);
    assert.match(result.headers.get('X-Robots-Tag'), /noindex/i);
  }
});

test('an accounts viewer can read all 109 sourced records without finance ledger access', async () => {
  assert.equal(can('accounts-viewer','finance:sales-read'), false);
  const result = await createArchiveHandler({authorize:auth('accounts-viewer')})(get());
  assert.equal(result.status,200);
  const archive = await result.json();
  assert.equal(archive.ok,true);
  assert.deepEqual(archive.counts, {printer:65, 'business-profile':26, website:18});
  assert.equal(archive.rows.length,109);
  for (const row of archive.rows) {
    assert.deepEqual(Object.keys(row).sort(), ['category','estimate_fcfa','name','public_url','source_url']);
    assert.equal(row.estimate_fcfa,row.category==='website'?150000:300000);
    assert.equal(new URL(row.public_url).protocol,'https:');
    assert.equal(new URL(row.source_url).protocol,'https:');
  }
  assert.match(archive.estimate_notice,/not actual/i);
});

test('an owner can search and export the same filtered rows as an Excel-compatible UTF-8 CSV', async () => {
  const handle = createArchiveHandler({authorize:auth(null,owner)});
  const search = '?category=website&q=niyah';
  const view = await (await handle(get(search))).json();
  assert.deepEqual(view.rows.map(row=>row.name),['Niyah Security Group']);
  const response = await handle(get(search+'&format=csv'));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Content-Type'),'text/csv; charset=utf-8');
  assert.match(response.headers.get('Content-Disposition'),/attachment; filename="[^"]+\.csv"/);
  assert.match(response.headers.get('Cache-Control'),/no-store/i);
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.deepEqual(Array.from(bytes.slice(0,3)),[0xef,0xbb,0xbf]);
  const text = new TextDecoder().decode(bytes);
  assert.match(text,/Assigned estimate FCFA \(not actual\)/i);
  assert.match(text,/Niyah Security Group/);
  assert.doesNotMatch(text,/Halle Law|paid|actual amount received|verified completion date/i);
});

test('exports respect a separate capability and reject non-archive roles; no writes are accepted', async () => {
  const sales = createArchiveHandler({authorize:auth('sales-manager')});
  assert.equal((await sales(get())).status,403);
  assert.equal((await sales(get('?format=csv'))).status,403);
  const calls=[];
  const readOnly = createArchiveHandler({authorize:async (_, capability) => {
    calls.push(capability);
    return capability==='archive:read'?owner:null;
  }});
  assert.equal((await readOnly(get())).status,200);
  assert.equal((await readOnly(get('?format=csv'))).status,403);
  assert.equal((await readOnly(get('', 'POST'))).status,405);
  assert.deepEqual(calls,['archive:read','archive:export']);
});

test('rejects unknown filters and keeps even empty filtered CSV downloads valid', async () => {
  const handle = createArchiveHandler({authorize:auth('accounts-viewer')});
  for (const q of ['?category=other','?format=xlsx','?format=csv&format=json','?email=x']) {
    assert.equal((await handle(get(q))).status,400);
  }
  const response = await handle(get('?format=csv&q=123-usually-not-a-name'));
  assert.equal(response.status,200);
  assert.equal((await response.text()).trimEnd().split('\r\n').length,1);
});

test('CSV escapes quotes and emits formula-like text as plain, literal content', async () => {
  const handle = createArchiveHandler({authorize:auth('accounts-viewer'), rows:[{
    category:'website', name:'=plain "text", here', public_url:'https://example.test/',
    source_url:'https://example.test/', estimate_fcfa:150000,
  }]});
  const text = await (await handle(get('?format=csv'))).text();
  assert.ok(text.includes('"\'=plain ""text"", here"'));
});


test('the Accounts module filters named records and points its download at the same view', async () => {
  const {readFile} = await import('node:fs/promises');
  const bytes = await readFile(new URL('../public/admin/accounts-module.js',import.meta.url));
  const {render} = await import('data:text/javascript;base64,'+bytes.toString('base64'));
  class Element extends EventTarget {
    constructor(tag) { super(); this.tag=tag; this.children=[]; this.attributes={}; this.textContent=''; this.value=''; }
    setAttribute(key,value) { this.attributes[key]=value; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children=children; }
  }
  function find(node,predicate) {
    if(predicate(node)) return node;
    for(const child of node.children) { const found=find(child,predicate); if(found) return found; }
  }
  const view=await render({
    document:{createElement:tag=>new Element(tag)},
    fetcher:request=>createArchiveHandler({authorize:auth('accounts-viewer')})(
      new Request('https://desk.example.test'+request)),
  });
  const search=find(view,element=>element.tag==='input');
  const website=find(view,element=>element.tag==='button'&&element.textContent.startsWith('Websites'));
  website.dispatchEvent(new Event('click'));
  search.value='niyah';
  search.dispatchEvent(new Event('input'));
  const body=find(view,element=>element.tag==='tbody');
  const download=find(view,element=>element.tag==='a'&&element.textContent==='Download CSV (Excel)');
  assert.equal(body.children.length,1);
  assert.ok(find(body,element=>element.textContent==='Niyah Security Group'));
  const url=new URL(download.href,'https://desk.example.test');
  assert.equal(url.searchParams.get('format'),'csv');
  assert.equal(url.searchParams.get('category'),'website');
  assert.equal(url.searchParams.get('q'),'niyah');
});
