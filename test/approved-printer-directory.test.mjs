import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, cp, rm, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const source = fileURLToPath(new URL('../', import.meta.url));
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKACiiigAooooAKKKKAP/2Q==','base64');
const legacyPage = '<a href="../../index.html">Home</a><script src="../../js/print-network-profile.js"></script>';
const legacy = { slug:'legacy-listing', id:'old-directory-1', name:'Legacy Printer', town:'Yaounde', region:'Centre', published:true };
const slug = 'test-illustrated-printer';
const approved = () => ({ slug, name:'Example & Test', town:'Yaoundé', region:'Centre',
  summary:'Paper < ink', services:['Posters'], publicWhatsapp:'+237699000011', website:'https://example.com/',
  photos:Array.from({length:6}, (_, i) => ({file:'0' + (i+1) + '.jpg', alt:i === 0 ? 'Offset press & paper' : 'Image ' + (i+1)})) });

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'eyiyce-directory-test-'));
  t.after(() => rm(root,{ recursive:true, force:true }));
  const dir = path.join(root,'public','print-network');
  const content = path.join(root,'content');
  const assets = path.join(content,'approved-printer-photos',slug);
  await mkdir(path.join(root,'scripts'),{recursive:true});
  await mkdir(path.join(root,'netlify','functions'),{recursive:true});
  await cp(path.join(source,'netlify','functions','printer-application.mjs'),path.join(root,'netlify','functions','printer-application.mjs'));
  await mkdir(path.join(dir, legacy.slug),{recursive:true});
  await mkdir(assets,{recursive:true});
  await cp(path.join(source,'scripts','build-printers.mjs'),path.join(root,'scripts','build-printers.mjs'));
  const template = await readFile(path.join(source,'content','printer-profile-template.html'),'utf8')
    .catch(() => readFile(path.join(source,'public','print-network','profile-template.html'),'utf8'));
  await writeFile(path.join(dir,'profile-template.html'),template);
  await writeFile(path.join(content,'printer-profile-template.html'),template);
  await writeFile(path.join(dir,legacy.slug,'index.html'),legacyPage);
  await writeFile(path.join(dir,'index.html'),'<script id="pn-directory-data" type="application/json">{"businesses":[]}</script>');
  await writeFile(path.join(dir,'businesses.json'), JSON.stringify({meta:{title:'Test'},businesses:[legacy]}));
  await Promise.all(approved().photos.map(({file}) => writeFile(path.join(assets,file),jpeg)));
  return {
    dir, root, assets, build: async (rows) => {
      await writeFile(path.join(content,'approved-printers.json'), JSON.stringify(rows));
      return exec(process.execPath,[path.join(root,'scripts','build-printers.mjs')]);
    },
  };
}

test('builds ordered private-to-public galleries and related directory links only for approved records', async t => {
  const x = await fixture(t);
  await x.build([approved()]);
  const profile = await readFile(path.join(x.dir,slug,'index.html'),'utf8');
  assert.match(profile, /href="\.\.\/\.\.\/css\/studio-header\.css"/);
  assert.match(profile, /src="\.\.\/\.\.\/img\/eyiycestudioslogo\.png"/);
  assert.match(profile, /href="https:\/\/wa\.me\/237699000011"/);
  assert.match(profile, /alt="Offset press &amp; paper"/);
  assert.match(profile, /Paper &lt; ink/);
  assert.equal(profile.includes('__GALLERY__'), false);
  const gallery = [...profile.matchAll(/src="photos\/(0[1-6]\.jpg)"/g)].map(match => match[1]);
  assert.deepEqual(gallery, approved().photos.map(({file})=>file));
  assert.ok(profile.includes(legacy.slug), 'Town selector treats accented and unaccented spelling equally');
  assert.deepEqual(await readFile(path.join(x.dir,slug,'photos','06.jpg')),jpeg);
  const index = await readFile(path.join(x.dir,'index.html'),'utf8');
  assert.ok(index.includes(slug));
  assert.ok(index.includes(legacy.slug));
  assert.ok(index.includes('+237699000011'));
  await x.build([approved()]);
  assert.equal(await readFile(path.join(x.dir,slug,'index.html'),'utf8'), profile);
});

test('refuses private fields, non-approved inputs and ambiguous registry data before writing anything', async t => {
  const x = await fixture(t);
  const row = approved();
  const tests = [
    { ...row, contact_email:'private@example.com' },
    { ...row, publicWhatsapp:'https://evil.example' },
    { ...row, website:'javascript:alert(1)' },
    { ...row, website:'https://a:password@example.com/' },
    { ...row, slug:'join' },
    { ...row, slug:legacy.slug },
    { ...row, photos:row.photos.slice(1) },
    { ...row, photos:[{ file:'../_private.jpg', alt:'Traversal' }, ...row.photos.slice(1)] },
    { ...row, photos:[{ ...row.photos[0], contact_name:'Private' }, ...row.photos.slice(1)] },
  ];
  for (const value of tests) {
    await assert.rejects(x.build([value]));
    await assert.rejects(access(path.join(x.dir,slug,'index.html')));
    assert.equal(await readFile(path.join(x.dir,legacy.slug,'index.html'),'utf8'),legacyPage);
  }
  await assert.rejects(x.build([row,row]));
  await assert.rejects(access(path.join(x.dir,slug,'index.html')));
});

test('rejects a disguised or missing image without exposing the recording or photos', async t => {
  const x = await fixture(t);
  await writeFile(path.join(x.assets,'02.jpg'),Buffer.concat([jpeg,Buffer.from('<html>private</html>')]));
  await assert.rejects(x.build([approved()]));
  await assert.rejects(access(path.join(x.dir,slug,'index.html')));
  const missing = approved();
  missing.photos.push({file:'07.jpg',alt:'Not copied'});
  await assert.rejects(x.build([missing]));
});

test('omits WhatsApp without public approval and unpublishes withdrawn gallery files', async t => {
  const x = await fixture(t);
  const row = approved();
  delete row.publicWhatsapp;
  await x.build([row]);
  const profile = await readFile(path.join(x.dir,slug,'index.html'),'utf8');
  assert.equal(profile.includes('237699000011'),false);
  await x.build([]);
  await assert.rejects(access(path.join(x.dir,slug,'index.html')));
  await assert.rejects(access(path.join(x.dir,slug,'photos','01.jpg')));
  assert.ok(!(await readFile(path.join(x.dir,'index.html'),'utf8')).includes(slug));
  assert.ok((await readFile(path.join(x.dir,legacy.slug,'index.html'),'utf8')).includes('Home'));
});
