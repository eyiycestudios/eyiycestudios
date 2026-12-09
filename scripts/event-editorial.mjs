import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SITE = 'https://eyiycestudios.com';
const COMMONS = 'https://commons.wikimedia.org';
const TEST_BRANCH = 'preview/printer-onboarding-event-seo';
const SHELL_ARTICLE = 'event-biztech-conf-online-2026.html';
const DAY = 86_400_000;
const MAX_IMAGE = 2_000_000;
const imageName = /^(?:[1-3])\.(?:jpg|png)$/;
const uuid = () => createHash('sha256').update(process.pid + ':' + process.hrtime.bigint()).digest('hex').slice(0,12);
const fail = error => { throw new Error(error); };
const digest = content => createHash('sha256').update(content).digest('hex');
const exactHost = name => name.toLowerCase().replace(/^www\./, '');
const normalizeTitle = title => title.trim().replace(/_/g, ' ').toLowerCase();
const safeText = (v, min, max, label) => {
 if (typeof v !== 'string' || v.trim().length < min || v.trim().length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(v)) fail('Invalid ' + label);
 return v.trim();
};
function day(v) {
 if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail('Use a valid ISO date (YYYY-MM-DD)');
 const d = new Date(v + 'T00:00:00Z');
 if (!Number.isFinite(+d) || d.toISOString().slice(0,10) !== v) fail('Use a valid calendar date');
 return +d;
}
function doualaDate() {
 const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Douala',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts().map(({type,value}) => [type,value]));
 return p.year + '-' + p.month + '-' + p.day;
}
function https(v) {
 if (typeof v !== 'string' || v.length > 700) fail('Invalid HTTPS URL');
 let url;
 try { url = new URL(v); } catch { fail('Invalid HTTPS URL'); }
 if (url.protocol !== 'https:' || url.username || url.password || url.port) fail('Use a standard HTTPS URL without credentials');
 return url;
}
function array(v,min,max,label) {
 if (!Array.isArray(v) || v.length < min || v.length > max) fail('Require ' + min + '–' + max + ' ' + label);
 return v;
}
export function validateDraft(raw, {today=doualaDate(),trusted=new Set()}={}) {
 if (!raw || typeof raw !== 'object' || !raw.source || !/^[a-z0-9]+(?:-[a-z0-9]+){2,12}$/.test(raw.slug ?? '') || raw.slug.length > 90) fail('Use a unique event slug');
 const now = day(today), start = day(raw.startDate), end = day(raw.endDate), checked = day(raw.checkedDate);
 if (end < start || end < now || end - start > 31*DAY || start - now > 120*DAY) fail('Event dates are expired or inconsistent');
 if (checked > now || now - checked > 3*DAY) fail('Recheck organizer evidence within three days of approval/publication');
 const u = https(raw.source.url);
 if (!trusted.has(exactHost(u.hostname))) fail('Organizer source host is not allow-listed');
 if ((u.pathname === '/' || u.pathname === '') && !u.search) fail('Use an event-specific page, not the organizer homepage');
 if (u.searchParams.has('redirect') || u.searchParams.has('url')) fail('Use a direct organizer link');
 const images = array(raw.images,2,3,'source photos').map(p => {
  const title = safeText(p?.title,9,220,'Commons file title');
  if (!/^File:[^|<>\r\n]+\.(jpe?g|png)$/i.test(title)) fail('Use an exact Commons JPEG or PNG file title');
  return {title,alt:safeText(p.alt,10,150,'photo alt text'),caption:safeText(p.caption,12,240,'photo caption')};
 });
 if (new Set(images.map(x=>normalizeTitle(x.title))).size !== images.length) fail('Use different photos');
 return {
  slug:raw.slug, title:safeText(raw.title,8,110,'title'), headline:safeText(raw.headline,8,125,'headline'),
  summary:safeText(raw.summary,35,165,'article summary'), startDate:raw.startDate, endDate:raw.endDate, checkedDate:raw.checkedDate,
  location:safeText(raw.location,3,130,'location'),
  source:{label:safeText(raw.source.label,5,120,'source label'),url:u.href,evidence:safeText(raw.source.evidence,20,800,'event evidence')},
  intro:safeText(raw.intro,30,2500,'introduction'),
  sections:array(raw.sections,2,6,'sections').map(s=>({heading:safeText(s?.heading,4,110,'section heading'),body:safeText(s?.body,20,3500,'section body')})),
  images,
 };
}
export function sameSource(left,right) {
 const normalize = s => {
  const u = https(s);
  u.hash = '';
  for (const name of [...u.searchParams.keys()]) if (/^utm_/i.test(name) || /^(?:fbclid|gclid)$/i.test(name)) u.searchParams.delete(name);
  u.searchParams.sort();
  return exactHost(u.hostname) + u.pathname.replace(/\/+$/,'') + u.search;
 };
 try { return normalize(left) === normalize(right); } catch { return false; }
}
const licenseNames = [
 ['CC0 1.0','/publicdomain/zero/1.0/'],
 ...['4.0','3.0','2.5','2.0'].flatMap(v=>[['CC BY '+v,'/licenses/by/'+v+'/'],['CC BY-SA '+v,'/licenses/by-sa/'+v+'/']]),
];
const licenses=new Map(licenseNames);
const html = (v) => String(v).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const metadataText = v => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (raw,key)=>{
 const map={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
 if (key[0]!=='#') return map[key.toLowerCase()] ?? raw;
 const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
 return n>31 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff) ? String.fromCodePoint(n) : '';
 }).replace(/\s+/g,' ').trim();
function licenseUrl(name,url) {
 const p = licenses.get(name);
 const u = https(url);
 const canonicalPath=u.pathname.replace(/\/deed\.[a-z]{2,3}(?:-[a-z]{2,8})*\/?$/i,'/');
 if (!p || u.hostname !== 'creativecommons.org' || ![p,p.slice(0,-1)].includes(canonicalPath) || u.search || u.hash) fail('Image requires a recognized CC0, CC BY or CC BY-SA license');
 return 'https://creativecommons.org' + p;
}
function uploadURL(v) {
 const u = https(v);
 const allowed=['upload.wikimedia.org','thumb.wikimedia.org'];
 if (!allowed.includes(u.hostname) || !u.pathname.startsWith('/wikipedia/commons/thumb/') || u.hash || [...u.searchParams.keys()].some(k=>!['utm_source','utm_campaign','utm_content'].includes(k))) fail('Unexpected Commons image URL');
 u.search='';
 return u.href;
}
function normalizedDimension(v,max) {
 if (!Number.isSafeInteger(v) || v<1 || v>max) fail('Unexpected Commons image dimensions');
 return v;
}
function commonsSource(title) {
 const filename = title.replace(/^[Ff]ile:/,'').replace(/ /g, '_');
 return COMMONS + '/wiki/File:' + encodeURIComponent(filename);
}
export function commonsPhoto(page, requested) {
 if (!page || typeof page.title !== 'string' || normalizeTitle(page.title) !== normalizeTitle(requested.title)) fail('Commons returned a different file');
 const info=page.imageinfo?.[0], md=info?.extmetadata;
 if (!info || !md || !['image/jpeg','image/png'].includes(info.mime) || !['image/jpeg','image/png'].includes(info.thumbmime)) fail('Only Commons JPEG or PNG photographs are accepted');
 if (metadataText(md.Restrictions?.value)) fail('Commons lists additional reuse restrictions; choose another photo');
 const credit=safeText(metadataText(md.Attribution?.value || md.Artist?.value),2,180,'photo credit');
 if (/^(?:unknown|anonymous|n\/a|own work|not available)(?: author)?$/i.test(credit)) fail('Commons image has no reliable attribution');
 const short=metadataText(md.LicenseShortName?.value);
 const license=short==='CC0'?'CC0 1.0':short;
 const raw=metadataText(md.LicenseUrl?.value);
 const canonical=licenseUrl(license,raw.startsWith('//')?'https:'+raw:raw.replace(/^http:\/\/creativecommons\.org\//i,'https://creativecommons.org/'));
 return {
  title:page.title, source:commonsSource(page.title), url:uploadURL(info.thumburl), credit, license, licenseUrl:canonical,
  mime:info.thumbmime,width:normalizedDimension(info.thumbwidth,1280),height:normalizedDimension(info.thumbheight,2400),
  alt:requested.alt,caption:requested.caption,
 };
}
export function verifyImageBytes(bytes,mime) {
 const b=Buffer.from(bytes);
 if (b.length<7 || b.length>MAX_IMAGE) fail('Commons image size exceeds the limit');
 const isJpeg=b[0]===0xff && b[1]===0xd8 && b[2]===0xff && b.at(-2)===0xff && b.at(-1)===0xd9;
 const isPng=b.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
 if (!(mime==='image/jpeg' && isJpeg || mime==='image/png' && isPng)) fail('Photo bytes do not match the expected image format');
}
export function releaseHash(manifest,files) {
 const hashes = files.map(x=>[x.name,digest(x.bytes)]).sort((a,b)=>a[0].localeCompare(b[0]));
 return digest(JSON.stringify([manifest,hashes]));
}
export function validateRelease(manifest, files, expected, options) {
 if (!/^[0-9a-f]{64}$/.test(expected ?? '') || releaseHash(manifest,files) !== expected) fail('Review hash does not match all article and image bytes');
 const article=validateDraft(manifest.article,options);
 const photos=array(manifest.photos,article.images.length,article.images.length,'reviewed images');
 if (files.length!==photos.length) fail('Missing or unexpected photo files');
 photos.forEach((photo,i)=>{
  const name=String(i+1)+(photo.mime==='image/jpeg'?'.jpg':'.png');
  const requested=article.images[i];
  if (photo.file!==name || !imageName.test(name) || normalizeTitle(photo.title)!==normalizeTitle(requested.title) ||
   photo.source!==commonsSource(photo.title) || photo.alt!==requested.alt || photo.caption!==requested.caption) fail('Unexpected image metadata');
  uploadURL(photo.url);
  safeText(photo.credit,2,180,'photo credit');
  if (photo.licenseUrl!==licenseUrl(photo.license,photo.licenseUrl)) fail('Unexpected license link');
  normalizedDimension(photo.width,1280);
  normalizedDimension(photo.height,2400);
  const asset=files.find(f=>f.name===name);
  if (!asset) fail('Missing reviewed image');
  verifyImageBytes(asset.bytes,photo.mime);
 });
 return {article,photos};
}
const dateText = iso => new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
const timeTag = iso => '<time datetime="'+iso+'">'+dateText(iso)+'</time>';
const dateRange = article => timeTag(article.startDate)+(article.startDate === article.endDate?'':' to '+timeTag(article.endDate));
export function renderArticle(article, photos, shell, today, {privatePreview=false}={}) {
 const canonical=SITE+'/event-'+article.slug+'.html';
 const prefix=privatePreview?'':'img/events/'+article.slug+'/';
 const image=SITE+'/img/events/'+article.slug+'/'+photos[0].file;
 const schema=JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:article.headline,description:article.summary,datePublished:today,mainEntityOfPage:canonical,
 image:photos.map(p=>SITE+'/img/events/'+article.slug+'/'+p.file),author:{'@type':'Organization',name:'Eyiyce Studios',url:SITE+'/'},publisher:{'@type':'Organization',name:'Eyiyce Studios',url:SITE+'/'}},null,2).replace(/</g,'\\u003c');
 const figure=p=>'<figure class="eyiyce-event-photo"><img src="'+prefix+p.file+'" alt="'+html(p.alt)+'" width="'+p.width+'" height="'+p.height+'" loading="lazy" decoding="async"><figcaption>'+html(p.caption)+' Context photo; not a photo of this event. Photo: <a href="'+html(p.source)+'">'+html(p.credit)+'</a>, <a href="'+p.licenseUrl+'">'+html(p.license)+'</a>. Wikimedia thumbnail.</figcaption></figure>';
 const blocks=article.sections.map(({heading,body},i)=>'<h2>'+html(heading)+'</h2><p>'+html(body).replace(/\n\n/g,'</p><p>')+'</p>'+(photos[i+1]?figure(photos[i+1]):'')).join('\n');
 const robots=privatePreview?'<meta name="robots" content="noindex, nofollow">':'';
 const review=privatePreview?'<p><strong>PRIVATE REVIEW:</strong> verify the official event link, dates, venue, photography and wording before approval.</p><p>'+html(article.source.evidence)+'</p>':'';
 return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+robots+
 '<title>'+html(article.headline)+' | Eyiyce Studios Events</title><meta name="description" content="'+html(article.summary)+'"><link rel="canonical" href="'+canonical+'">'+
 '<meta property="og:site_name" content="Eyiyce Studios"><meta property="og:type" content="article"><meta property="og:url" content="'+canonical+'"><meta property="og:title" content="'+html(article.headline)+'"><meta property="og:description" content="'+html(article.summary)+'"><meta property="og:image" content="'+image+'"><meta property="og:image:alt" content="'+html(photos[0].alt)+'"><meta name="twitter:card" content="summary_large_image"><meta property="article:published_time" content="'+today+'">'+
 '<script type="application/ld+json">'+schema+'</script>\n'+shell.head+
 '<style>.eyiyce-event-photo{margin:1.3rem 0 1.8rem}.eyiyce-event-photo img{display:block;width:100%;height:auto;border-radius:12px}.eyiyce-event-photo figcaption{margin-top:.55rem}.eyiyce-event-photo a{text-decoration:underline}</style></head>\n'+shell.nav+
 '<main id="main-content"><article class="event-story" data-event-id="'+article.slug+'"><header class="event-hero"><div class="container"><nav class="event-breadcrumb" aria-label="Breadcrumb"><a href="events.html">Events</a></nav><p class="event-label">Event preview</p><h1>'+html(article.headline)+'</h1><p class="event-byline">Eyiyce Studios &middot; '+timeTag(today)+'</p></div></header>'+
 '<div class="container event-story-container"><div class="event-story-content">'+review+'<dl class="event-facts"><div><dt>When</dt><dd>'+dateRange(article)+'</dd></div><div><dt>Where</dt><dd>'+html(article.location)+'</dd></div></dl><p>'+html(article.intro).replace(/\n\n/g,'</p><p>')+'</p>'+figure(photos[0])+'\n'+blocks+
 '<section class="event-sources" aria-labelledby="sources-heading"><h2 id="sources-heading">Sources</h2><ul><li><a href="'+html(article.source.url)+'">'+html(article.source.label)+'</a></li></ul></section><a class="event-article-link" href="events.html">&larr; Back to Events</a></div></div></article></main>\n'+shell.foot.trimEnd()+'\n';
}
export function insertCard(index, article) {
 const marker='<!-- EVENTS:UPCOMING -->';
 const url='event-'+article.slug+'.html';
 if (index.includes('data-event-id="'+article.slug+'"') || index.includes('href="'+url+'"')) fail('Event is already listed');
 if (index.split(marker).length!==2) fail('Events index insertion marker is missing or duplicated');
 const card='<article class="event-card" data-event-date="'+article.startDate+'" data-event-end="'+article.endDate+'" data-event-id="'+article.slug+'">\n            <p class="event-meta">'+dateRange(article)+' &middot; '+html(article.location)+'</p>\n            <h3><a href="'+url+'">'+html(article.title)+'</a></h3>\n            <p>'+html(article.summary)+'</p>\n            <a class="event-article-link" href="'+url+'" aria-label="'+html('Read the '+article.title+' preview')+'">Read the preview <span aria-hidden="true">&rarr;</span></a>\n          </article>';
 return index.replace(marker, marker+'\n          '+card);
}
export function assertTestBranch(branch) {
 if (branch!==TEST_BRANCH) fail('Only '+TEST_BRANCH+' can receive reviewed events. No changes were made.');
}
const readJson=async file=>JSON.parse(await readFile(file,'utf8'));
async function getTrusted(file) {
 const raw=await readJson(file);
 return new Set(array(raw,1,50,'trusted organizer hosts').map(host=>{
  if (typeof host!=='string' || !/^[a-z0-9]+(?:[.-][a-z0-9]+)+\.[a-z]{2,24}$/i.test(host) && !/^[a-z0-9][a-z0-9-]*\.[a-z]{2,24}$/i.test(host)) fail('Expected a trusted host name, not a URL');
  return exactHost(host);
 }));
}
const fetchHeaders={'User-Agent':'EyiyceStudiosEditorial/1.0 (https://eyiycestudios.com/contact.html)'};
async function boundedGet(url,limit,media) {
 const res=await fetch(url,{headers:fetchHeaders,redirect:'error',signal:AbortSignal.timeout(15000)});
 if (!res.ok) fail('Wikimedia response '+res.status+'; retry or choose a different photo');
 if (res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!==media) fail('Unexpected Wikimedia media format');
 const size=Number(res.headers.get('content-length'));
 if (size>limit) fail('Wikimedia response exceeded the size limit');
 const parts=[];let count=0;
 for await (const part of res.body) { count+=part.length; if (count>limit) fail('Wikimedia response exceeded the size limit'); parts.push(part); }
 return Buffer.concat(parts,count);
}
async function acquireImage(draftPhoto, i) {
 const api=new URL('/w/api.php', COMMONS);
 api.search=new URLSearchParams({action:'query',format:'json',formatversion:'2',titles:draftPhoto.title.replace(/_/g,' '),prop:'imageinfo',iiprop:'mime|thumbmime|size|url|extmetadata',iiurlwidth:'960',iiextmetadatalanguage:'en',iiextmetadatafilter:'Artist|Attribution|LicenseShortName|LicenseUrl|Restrictions'}).toString();
 const data=JSON.parse(await boundedGet(api,256_000,'application/json'));
 const photo=commonsPhoto(data.query?.pages?.[0],draftPhoto);
 const file=String(i+1)+(photo.mime==='image/jpeg'?'.jpg':'.png');
 const bytes=await boundedGet(photo.url,MAX_IMAGE,photo.mime);
 verifyImageBytes(bytes,photo.mime);
 return {photo:{...photo,file},file:{name:file,bytes}};
}
async function withinParent(dir) {
 const absolute=path.resolve(dir);
 const parent=await realpath(path.dirname(absolute));
 return path.join(parent,path.basename(absolute));
}
function guardPrivate(dir, realRoot) {
 const rel=path.relative(realRoot,dir);
 if (!rel || (!rel.startsWith('..'+path.sep) && rel!=='..' && !path.isAbsolute(rel))) fail('The draft bundle must be outside the entire Git checkout');
}
async function getBundle(dir) {
 const real=await realpath(dir);
 guardPrivate(real,await realpath(ROOT));
 const bundle=await readJson(path.join(real,'review.json'));
 if (!Array.isArray(bundle?.photos) || bundle.photos.length<2 || bundle.photos.length>3 || bundle.photos.some(p=>!imageName.test(p.file))) fail('Malformed private review bundle');
 const files=await Promise.all(bundle.photos.map(async p=>({name:p.file,bytes:await readFile(path.join(real,p.file))})));
 return {real,bundle,files};
}
function git(...args) {
 const gitOptions={cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}};
 const portable=process.platform==='win32' && process.env.USERPROFILE ?
  path.join(process.env.USERPROFILE,'.cache','codex-runtimes','codex-primary-runtime','dependencies','native','git','cmd','git.exe') : null;
 try { return execFileSync('git',args,gitOptions).trim(); }
 catch (err) { if (err.code!=='ENOENT' || !portable) throw err; }
 return execFileSync(portable,args,gitOptions).trim();
}
async function buildShell(publicDir) {
 const exemplar=await readFile(path.join(publicDir,SHELL_ARTICLE),'utf8');
 const head=exemplar.match(/<link rel="icon"[\s\S]*?(?=<style>|<\/head>)/)?.[0];
 const nav=exemplar.match(/<body[^>]*>[\s\S]*?(?=<main id="main-content">)/)?.[0];
 const foot=exemplar.match(/<footer class="event-footer">[\s\S]*?<\/html>/)?.[0];
 if (!head || !nav || !foot) fail('The event article shell was not found; review the article template before applying');
 return {head,nav,foot};
}
async function prepare(draftFile,bundlePath,trusted) {
 const today=doualaDate();
 const article=validateDraft(await readJson(draftFile),{today,trusted});
 const bundleDir=await withinParent(bundlePath);
 guardPrivate(bundleDir,await realpath(ROOT));
 const obtained=[];
 for (const [i,photo] of article.images.entries()) obtained.push(await acquireImage(photo,i));
 const manifest={article,photos:obtained.map(x=>x.photo)}, files=obtained.map(x=>x.file);
 const hash=releaseHash(manifest,files);
 const previewShell={head:'<style>body{max-width:720px;margin:2rem auto;padding:0 1rem;font:17px/1.6 system-ui,sans-serif}a{color:#771633}img{max-width:100%}</style>',nav:'<body>',foot:'</body></html>'};
 await mkdir(bundleDir);
 for (const asset of files) await writeFile(path.join(bundleDir,asset.name),asset.bytes,{flag:'wx'});
 await writeFile(path.join(bundleDir,'review.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 await writeFile(path.join(bundleDir,'preview.html'),renderArticle(article,manifest.photos,previewShell,today,{privatePreview:true}),{flag:'wx'});
 console.log('Private review bundle prepared. Open preview.html locally. Review hash: '+hash);
}
async function checkApproval(dir,hash,trusted) {
 const {real,bundle,files}=await getBundle(dir);
 const release=validateRelease(bundle,files,hash,{trusted});
 return {real,files,...release};
}
async function approve(dir,hash,trusted) {
 const {real}=await checkApproval(dir,hash,trusted);
 await writeFile(path.join(real,'approved.sha256'),hash+'\n',{flag:'wx'});
 console.log('Saved approval of these exact facts and image bytes for the test branch only.');
}
async function applyToTest(dir,trusted) {
 assertTestBranch(git('branch','--show-current'));
 if (git('status','--porcelain','--','public')) fail('The public tree must be clean before applying articles. Commit or set aside other public changes first.');
 const real=await realpath(dir);
 guardPrivate(real,await realpath(ROOT));
 const proof=String(await readFile(path.join(real,'approved.sha256'),'utf8')).trim();
 const {article,photos,files}=await checkApproval(real,proof,trusted);
 const publicDir=path.join(ROOT,'public');
 const indexFile=path.join(publicDir,'events.html');
 const articleFile=path.join(publicDir,'event-'+article.slug+'.html');
 const old=await readFile(indexFile,'utf8');
 const next=insertCard(old,article);
 for(const name of await readdir(publicDir)) {
  if (!/^event-[a-z0-9-]+\.html$/.test(name)) continue;
  const existing=await readFile(path.join(publicDir,name),'utf8');
  for(const [,url] of existing.matchAll(/href="(https:\/\/[^"]+)"/g))
   if(sameSource(metadataText(url),article.source.url)) fail('Organizer event source is already used by '+name);
 }
 const out=renderArticle(article,photos,await buildShell(publicDir),doualaDate());
 const assets=path.join(publicDir,'img','events',article.slug);
 const temporary=indexFile+'.tmp-'+uuid();
 const written=[];
 let madeDirectory=false;
 try {
  await mkdir(assets);
  madeDirectory=true;
  for(const asset of files) {const file=path.join(assets,asset.name);await writeFile(file,asset.bytes,{flag:'wx'});written.push(file);}
  await writeFile(articleFile,out,{flag:'wx'});written.push(articleFile);
  await writeFile(temporary,next,{flag:'wx'});written.push(temporary);
  await rename(temporary,indexFile);
 } catch(error) {
  for(const file of written) await rm(file,{force:true});
  if(madeDirectory) {await import('node:fs/promises').then(fs=>fs.rmdir(assets));}
  throw error;
 }
 console.log('Added '+article.slug+' and its index card in the test checkout.');
 return {slug:article.slug,assetPaths:photos.map(photo=>'public/img/events/'+article.slug+'/'+photo.file)};
}
const TEST_REMOTE = 'https://github.com/eyiycestudios/eyiycestudios.git';
const TEST_REF = 'refs/heads/' + TEST_BRANCH;
export function assertTestRemote(pushUrl) {
 if (pushUrl !== TEST_REMOTE && pushUrl !== TEST_REMOTE.slice(0,-4)) fail('The one push remote must be Eyiyce Studios’ HTTPS repository');
 return TEST_REMOTE;
}
export function assertPublishPaths(actual,expected,required=expected) {
 if (new Set(actual).size!==actual.length || actual.some(file=>!expected.includes(file)) || required.some(file=>!actual.includes(file)))
  fail('The test release includes missing or unrelated changes. Review the working tree before pushing.');
}
const commandPaths = output => output.split('\0').filter(Boolean);
function gitNetwork(label,...args) {
 try { return git(...args); }
 catch { fail(label+' failed. Check GitHub write access for the Eyiyce repository and the preview branch. No credentials were logged.'); }
}
function runNodeStep(label,...args) {
 try {
  execFileSync(process.execPath,args,{cwd:ROOT,stdio:'inherit'});
 } catch { fail(label+' did not pass; no push was attempted.'); }
}
async function publishTest(dir,trusted) {
 assertTestBranch(git('branch','--show-current'));
 if(git('status','--porcelain')) fail('Publish requires a clean test checkout before starting');
 const remote=assertTestRemote(git('remote','get-url','--push','--all','origin'));
 const current=git('rev-parse','HEAD');
 const remoteHead=gitNetwork('Check of the remote test branch','ls-remote','--exit-code',remote,TEST_REF).split(/\s+/);
 if(remoteHead.length!==2 || remoteHead[0]!==current || remoteHead[1]!==TEST_REF) fail('Local HEAD does not match the exact remote test branch; no publish was attempted');
 const {slug,assetPaths}=await applyToTest(dir,trusted);
 console.log('Running tests and rebuilding the Events sitemap before publishing.');
 runNodeStep('Tests','--test');
 runNodeStep('Events sitemap build','scripts/build-seo.mjs');
 const expected=['public/events.html','public/sitemap-events.xml','public/event-'+slug+'.html',...assetPaths];
 const changed=commandPaths(git('diff','--name-only','-z','HEAD'));
 const untracked=commandPaths(git('ls-files','--others','--exclude-standard','-z'));
 assertPublishPaths([...new Set([...changed,...untracked])],expected);
 git('add','--',...expected);
 assertPublishPaths(commandPaths(git('diff','--cached','--name-only','-z')),expected);
 git('diff','--cached','--check');
 try { git('commit','-m','Publish reviewed event: '+slug); }
 catch { fail('Git could not create the test commit. Check local Git identity; nothing was pushed.'); }
 try { gitNetwork('Test-branch push','push','--no-follow-tags',remote,'HEAD:'+TEST_REF); }
 catch { fail('The test push did not confirm success. The local commit remains; verify the remote test branch before retrying. No credentials were logged.'); }
 const pushed=git('rev-parse','HEAD');
 const observed=gitNetwork('Post-push test branch verification','ls-remote','--exit-code',remote,TEST_REF).split(/\s+/);
 if(observed.length!==2 || observed[0]!==pushed || observed[1]!==TEST_REF) fail('Push returned success, but the remote commit could not be verified');
 console.log('GitHub test branch updated to '+pushed+'. Check the eyiycestudios27 Netlify deploy and test-site page before calling it live.');
}

async function main(args) {
 const [command,input,operand,config]=args;
 if(command==='publish-test' && input && operand && !config && args.length===3) return publishTest(input,await getTrusted(operand));
 if(command==='apply-test' && input && operand && !config && args.length===3) return applyToTest(input,await getTrusted(operand));
 if(command==='prepare' && input && operand && config && args.length===4) return prepare(input,operand,await getTrusted(config));
 if(command==='approve-test' && input && operand && config && args.length===4) return approve(input,operand,await getTrusted(config));
 fail('Usage: event-editorial.mjs prepare <draft.json> <new-private-folder> <trusted-hosts.json> | approve-test <bundle> <review-hash> <trusted-hosts.json> | apply-test <bundle> <trusted-hosts.json> | publish-test <bundle> <trusted-hosts.json>');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 main(process.argv.slice(2)).catch(({message})=>{console.error('Events: '+message);process.exitCode=1;});
}
