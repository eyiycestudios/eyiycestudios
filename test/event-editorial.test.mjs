import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDraft, commonsPhoto, verifyImageBytes, renderArticle, insertCard, sameSource, releaseHash, validateRelease, assertTestBranch, assertTestRemote, assertPublishPaths } from '../scripts/event-editorial.mjs';

const today='2026-12-09';
const trusted=new Set(['events.example.org']);
const entry={
 slug:'douala-maker-days-2026', title:'Douala Maker Days 2026', headline:'Douala Maker Days opens in Bonanjo',
 summary:'Local makers demonstrate printmaking and textile work at this two-day event.',
 startDate:'2026-12-12', endDate:'2026-12-13', checkedDate:today, location:'Bonanjo, Douala',
 source:{ label:'Official organiser programme', url:'https://events.example.org/maker-days', evidence:'Official programme gives the Bonanjo venue and 12–13 December dates.' },
 intro:'The organisers announce two days of workshops in Douala.',
 sections:[{heading:'What to expect',body:'Visitors can see local weaving and press demonstrations.'},{heading:'How to join',body:'Check the organisers’ programme before travelling.'}],
 images:[{ title:'File:Bonanjo douala.jpg', alt:'Buildings across Bonanjo', caption:'A street view in Bonanjo, where the event takes place.'},{title:'File:Test.png',alt:'Material in a workshop',caption:'An example of workshop equipment.'}],
};
const options={today,trusted};
const jpeg=new Uint8Array([0xff,0xd8,0xff,0xda,0x00,0xff,0xd9]);
const info={
  title:'File:Bonanjo douala.jpg',
  imageinfo:[{mime:'image/jpeg',thumbmime:'image/jpeg',thumburl:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/Test.jpg/960px-Test.jpg',thumbwidth:960,thumbheight:540,
  extmetadata:{Artist:{value:'<a href="/wiki/User:Person">A &amp; B</a>'},LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'}}}],
};
const shell={head:'<link rel="stylesheet" href="css/events.css">', nav:'<body class="event-page"><header>Studio</header>', foot:'<footer>Studio</footer></body></html>'};
const index='<main><div class="event-feature">Current slider</div><!-- EVENTS:UPCOMING --><article>Existing</article></main>';

test('structured drafts require recently checked official HTTPS evidence and real nonexpired dates',()=>{
 assert.equal(validateDraft(entry,options).slug,entry.slug);
 for(const draft of [
  {...entry, source:{...entry.source,url:'https://events.example.org.evil.org/x'}},
  {...entry, source:{...entry.source,url:'http://events.example.org/x'}},
  {...entry, checkedDate:'2026-11-20'},
  {...entry, startDate:'2026-11-12',endDate:'2026-11-13'},
  {...entry, startDate:'2026-12-30'},
  {...entry, startDate:'2027-02-30',endDate:'2027-02-30'},
  {...entry, images:[entry.images[0],entry.images[0]]},
 ]) assert.throws(()=>validateDraft(draft,options));
});

test('Commons photos require matching file, known license, artist, and Wikimedia thumbnail',()=>{
 const photo=commonsPhoto(info,entry.images[0]);
 assert.equal(photo.credit,'A & B');
 assert.equal(photo.license,'CC BY-SA 4.0');
 assert.match(photo.source,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
 assert.throws(()=>commonsPhoto({...info,title:'File:Other.jpg'},entry.images[0]));
 assert.throws(()=>commonsPhoto({...info,imageinfo:[{...info.imageinfo[0],thumburl:'https://evil.org/image.jpg'}]},entry.images[0]));
 const metadata={...info.imageinfo[0].extmetadata,LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-nc/4.0/'}};
 assert.throws(()=>commonsPhoto({...info,imageinfo:[{...info.imageinfo[0],extmetadata:metadata}]},entry.images[0]));
 assert.equal(commonsPhoto({...info,imageinfo:[{...info.imageinfo[0],thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Test.jpg/960px-Test.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail'}]},entry.images[0]).url,'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Test.jpg/960px-Test.jpg');
 const cc0={...info.imageinfo[0].extmetadata,LicenseShortName:{value:'CC0'},LicenseUrl:{value:'http://creativecommons.org/publicdomain/zero/1.0/deed.en'}};
 assert.equal(commonsPhoto({...info,imageinfo:[{...info.imageinfo[0],extmetadata:cc0}]},entry.images[0]).licenseUrl,'https://creativecommons.org/publicdomain/zero/1.0/');
 assert.doesNotThrow(()=>verifyImageBytes(jpeg,'image/jpeg'));
 assert.throws(()=>verifyImageBytes(Buffer.from('<html>'),'image/jpeg'));
});

test('review approval binds article facts and every byte of downloaded images',()=>{
 const article=validateDraft(entry,options);
 const [a,b]=article.images.map((img,i)=>({...commonsPhoto({...info,title:img.title},img),file:(i+1)+'.jpg'}));
 const manifest={article,photos:[a,b]};
 const files=[{name:'1.jpg',bytes:jpeg},{name:'2.jpg',bytes:jpeg}];
 const digest=releaseHash(manifest,files);
 assert.equal(validateRelease(manifest,files,digest,options).article.slug,entry.slug);
 assert.throws(()=>validateRelease({...manifest,article:{...article,title:'Changed after review'}},files,digest,options));
 assert.throws(()=>validateRelease(manifest,[files[0],{...files[1],bytes:Uint8Array.from([...jpeg,0])}],digest,options));
 assert.throws(()=>validateRelease({...manifest,photos:[{...a,file:'../../other.jpg'},b]},files,digest,options));
});

test('publication renders escaped article metadata, two illustrated figures and official evidence links',()=>{
 const article=validateDraft({...entry,headline:'Local work <not-markup>'},options);
 const photos=article.images.map((img,i)=>({...commonsPhoto({...info,title:img.title},img),file:(i+1)+'.jpg'}));
 const html=renderArticle(article,photos,shell,today);
 assert.match(html,/Local work &lt;not-markup&gt;/);
 assert.match(html,/"@type": "Article"/);
 assert.match(html,/rel="canonical" href="https:\/\/eyiycestudios.com\/event-douala-maker-days-2026.html"/);
 assert.equal((html.match(/<figure/g)||[]).length,2);
 assert.match(html,/Context photo; not a photo of this event/);
 assert.match(html,/A &amp; B/);
 assert.match(html,/https:\/\/events.example.org\/maker-days/);
 const next=insertCard(index,article);
 assert.ok(next.includes('Current slider'));
 assert.ok(next.includes('data-event-end="2026-12-13"'));
 assert.throws(()=>insertCard(next,article),/already/i);
 assert.throws(()=>insertCard('<main></main>',article),/marker/i);
 assert.ok(sameSource('https://www.events.example.org/a/?utm_source=test#details','https://events.example.org/a'));
 assert.ok(!sameSource('https://events.example.org/a?id=1','https://events.example.org/a?id=2'));
});

test('write-to-site is explicitly guarded to the Eyiyce test branch',()=>{
 assert.doesNotThrow(()=>assertTestBranch('preview/printer-onboarding-event-seo'));
 assert.throws(()=>assertTestBranch('main'));
 assert.throws(()=>assertTestBranch(''));
});

test('publish rejects another remote and unrelated or incomplete changes',()=>{
 const remote='https://github.com/eyiycestudios/eyiycestudios.git';
 assert.equal(assertTestRemote(remote),remote);
 assert.equal(assertTestRemote(remote.slice(0,-4)),remote);
 assert.throws(()=>assertTestRemote(remote+'\nhttps://github.com/example/else.git'));
 assert.throws(()=>assertTestRemote('https://example.org/eyiycestudios'));
 const files=['public/events.html','public/sitemap-events.xml','public/event-new.html'];
 assert.doesNotThrow(()=>assertPublishPaths([...files].reverse(),files));
 assert.throws(()=>assertPublishPaths(files.slice(1),files));
 assert.throws(()=>assertPublishPaths([...files,'public/index.html'],files));
});
