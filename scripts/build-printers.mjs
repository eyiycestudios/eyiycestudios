import { mkdir, lstat, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanUploadJpeg, normalizeWhatsapp } from '../netlify/functions/printer-application.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = path.join(source, 'public');
const directory = path.join(publicRoot, 'print-network');
const content = path.join(source, 'content');
const dataPath = path.join(directory, 'businesses.json');
const registry = JSON.parse(await readFile(path.join(content, 'approved-printers.json'), 'utf8'));
const dataset = JSON.parse(await readFile(dataPath, 'utf8'));
if (!Array.isArray(registry) || !Array.isArray(dataset.businesses)) throw new Error('Invalid Print Network registry or directory data.');

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fileName = position => String(position).padStart(2, '0') + '.jpg';
const validSlug = slug => typeof slug === 'string' && slug.length <= 90 && slugPattern.test(slug) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(slug);
const trackedOutput = '<!-- EYIYCE_APPROVED_PRINTER -->';
const previous = new Map(dataset.businesses.filter(b => validSlug(b.slug) && b.id === 'approved-' + b.slug).map(b => [b.slug, b]));
const curated = dataset.businesses.filter(b => !previous.has(b.slug));
if (registry.length === 0 && previous.size === 0) {
    console.log('No additional approved printers. The existing directory is ready.');
    process.exit(0);
}

const template = await readFile(path.join(content, 'printer-profile-template.html'), 'utf8');
const allowed = ['slug', 'name', 'town', 'region', 'summary', 'services', 'website', 'publicWhatsapp', 'photos'];
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const required = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const optionalStat = pathname => lstat(pathname).catch(err => {
    if (err.code !== 'ENOENT') throw err;
    return null;
});
const optionalUnlink = pathname => unlink(pathname).catch(err => {
    if (err.code !== 'ENOENT') throw err;
});
const validWebsite = value => {
    if (!required(value, 500)) return false;
    const url = URL.parse(value);
    return url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
};

// The intake boundary and publisher accept the same bounded, metadata-free JPEGs.
function jpegDimensions(bytes) {
    if (!cleanUploadJpeg(bytes.toString('base64'))) return null;
    for (let offset = 2; offset < bytes.length;) {
        offset++;
        while (bytes[offset] === 0xff) offset++;
        const marker = bytes[offset++];
        if ([0xc0,0xc1,0xc2].includes(marker)) {
            return {height:bytes.readUInt16BE(offset + 3),width:bytes.readUInt16BE(offset + 5)};
        }
        offset += bytes.readUInt16BE(offset);
    }
    return null;
}

const seen = new Set(curated.map(business => business.slug));
const accepted = new Map();
// Validate every row and every image before updating the generated site.
for (const record of registry) {
    if (!object(record) || Object.keys(record).some(key => !allowed.includes(key)) ||
        !validSlug(record.slug) || ['join','profile-template'].includes(record.slug) || seen.has(record.slug) ||
        !['name','town','region','summary'].every(key => required(record[key], 250)) ||
        !Array.isArray(record.services) || record.services.length < 1 || record.services.length > 20 ||
        record.services.some(service => !required(service, 100)) ||
        ('website' in record && !validWebsite(record.website)) ||
        ('publicWhatsapp' in record && (typeof record.publicWhatsapp !== 'string' || normalizeWhatsapp(record.publicWhatsapp) !== record.publicWhatsapp)) ||
        !Array.isArray(record.photos) || record.photos.length < 6 || record.photos.length > 10 ||
        record.photos.some((photo, i) => !object(photo) || Object.keys(photo).length !== 2 ||
            photo.file !== fileName(i + 1) || !required(photo.alt, 160))) {
        throw new Error('Invalid or duplicate approved printer record. Use only allowed public fields and 6–10 ordered JPEGs.');
    }
    seen.add(record.slug);
    const route = path.join(directory, record.slug);
    const target = await optionalStat(route);
    if (target && (!target.isDirectory() || target.isSymbolicLink() || !previous.has(record.slug))) {
        throw new Error('Approved printer conflicts with an existing route: ' + record.slug);
    }
    const assetFolder = path.join(content, 'approved-printer-photos', record.slug);
    const physical = await realpath(assetFolder);
    const expected = path.join(await realpath(content), 'approved-printer-photos', record.slug);
    if (path.relative(expected, physical) !== '') throw new Error('Approved photo folder cannot use links: ' + record.slug);
    const photos = [];
    for (const photo of record.photos) {
        const pathname = path.join(assetFolder, photo.file);
        const stat = await lstat(pathname);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 230 * 1024) throw new Error('Invalid approved photo file: ' + photo.file);
        const bytes = await readFile(pathname);
        const dimensions = jpegDimensions(bytes);
        if (!dimensions) throw new Error('Approved images must be optimized, metadata-free JPEGs: ' + photo.file);
        photos.push({file:photo.file, alt:photo.alt.trim(), ...dimensions, bytes});
    }
    const item = {
        id:'approved-' + record.slug,
        slug:record.slug, name:record.name.trim(), town:record.town.trim(), region:record.region.trim(),
        summary:record.summary.trim(), about:record.summary.trim(), services:record.services.map(value => value.trim()),
        ...(record.website && {website:URL.parse(record.website).href}),
        ...(record.publicWhatsapp && {whatsapp:record.publicWhatsapp}),
        sources:record.website ? [URL.parse(record.website).href] : [],
        checkedOnline:'Approved by Eyiyce Studios', published:true
    };
    accepted.set(record.slug,{item,photos});
}

const businesses = [...curated,...[...accepted.values()].map(entry => entry.item)];
const visible = businesses.filter(item => item.published !== false);
const publicFields = ['id','slug','name','town','region','neighbourhood','address','summary','services','phones','whatsapp'];
const copyFields = (row, fields) => Object.fromEntries(fields.filter(key => Object.hasOwn(row,key)).map(key => [key,row[key]]));
const embedded = (id, rows) => '<script id="' + id + '" type="application/json">' + safeJson({businesses:rows}) + '</script>';
const normal = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
const related = business => visible.filter(item => item.slug !== business.slug && normal(item.town) === normal(business.town))
    .map(item => copyFields(item,['slug','name','town','region']));
const indexPath = path.join(directory,'index.html');
const index = await readFile(indexPath,'utf8');
const directoryData = /<script id="pn-directory-data" type="application\/json">[^<]*<\/script>/;
if (!directoryData.test(index)) throw new Error('Print Network directory data element is missing.');

const profileScript = '<script src="../../js/print-network-profile.js"></script>';
function renderGallery(photos) {
    return '<section class="catalog-shell pn-approved-gallery" aria-labelledby="work-gallery">' +
        '<div class="pn-approved-gallery__heading"><span class="catalog-eyebrow pn-eyebrow">Work samples</span>' +
        '<h2 id="work-gallery">See what this printer makes</h2></div>' +
        '<ol class="pn-approved-gallery__grid">' + photos.map((photo,i) =>
            '<li><a href="photos/' + photo.file + '" aria-label="Open full size: ' + escapeHtml(photo.alt) + '">' +
            '<img src="photos/' + photo.file + '" alt="' + escapeHtml(photo.alt) + '" width="' + photo.width + '" height="' + photo.height +
            '" loading="lazy" decoding="async"></a><span aria-hidden="true">' + String(i + 1).padStart(2,'0') + '</span></li>'
        ).join('') + '</ol></section>';
}
function generateProfile(item, photos) {
    const base = 'https://eyiycestudios.com/print-network/' + item.slug + '/';
    const schema = {'@context':'https://schema.org','@type':'LocalBusiness',name:item.name, description:item.summary,url:base,
        image:photos.map(photo => base + 'photos/' + photo.file),
        address:{'@type':'PostalAddress',addressLocality:item.town,addressRegion:item.region,addressCountry:'CM'}};
    const contact = item.whatsapp
        ? '<a href="https://wa.me/' + item.whatsapp.slice(1) + '" target="_blank" rel="noopener noreferrer"><i class="ion-logo-whatsapp" aria-hidden="true"></i> WhatsApp</a>'
        : '';
    const values = {TITLE:escapeHtml(item.name + ' in ' + item.town + ' | Eyiyce Studios Print Network'),
        DESCRIPTION:escapeHtml(item.summary.slice(0,155)), SLUG:item.slug, NAME:escapeHtml(item.name),
        TOWN:escapeHtml(item.town), REGION:escapeHtml(item.region), SCHEMA:safeJson(schema),
        BUSINESS:safeJson(item), GALLERY:renderGallery(photos), CONTACT:contact};
    return template.replace(/__([A-Z]+)__/g,(match,key) => values[key] ?? match);
}
const output = [];
for (const item of visible) {
    const route = path.join(directory,item.slug,'index.html');
    const approved = accepted.get(item.slug);
    const original = approved ? generateProfile(item, approved.photos) : await readFile(route,'utf8');
    const page = original.replace(/<script id="pn-related-data" type="application\/json">[^<]*<\/script>\s*/,'');
    if (!page.includes(profileScript)) throw new Error('Print Network profile script is missing on ' + item.slug);
    output.push({route, approved, page:page.replace(profileScript,() => embedded('pn-related-data',related(item)) + '\n' + profileScript)});
}

for (const {route,approved,page} of output) {
    if (approved) {
        const folder = path.join(path.dirname(route),'photos');
        const folderStat = await optionalStat(folder);
        if (folderStat && (!folderStat.isDirectory() || folderStat.isSymbolicLink())) throw new Error('Approved gallery destination must be a folder.');
        await mkdir(folder,{recursive:true});
        for (const photo of approved.photos) {
            const dest = path.join(folder,photo.file);
            if ((await optionalStat(dest))?.isSymbolicLink()) throw new Error('Approved photo destination cannot be a link.');
            await writeFile(dest,photo.bytes);
        }
        if (previous.has(approved.item.slug)) {
            for (let i = approved.photos.length + 1; i <= 10; i++) await optionalUnlink(path.join(folder,fileName(i)));
        }
    }
    if ((await optionalStat(route))?.isSymbolicLink()) throw new Error('Print Network profile destination cannot be a link.');
    await writeFile(route,page);
}
for (const slug of previous.keys()) {
    if (accepted.has(slug)) continue;
    const folder = path.join(directory,slug);
    const route = path.join(folder,'index.html');
    const folderStat = await optionalStat(folder);
    if (!folderStat || !folderStat.isDirectory() || folderStat.isSymbolicLink()) continue;
    const stat = await optionalStat(route);
    if (!stat || !stat.isFile() || stat.isSymbolicLink() || !(await readFile(route,'utf8')).includes(trackedOutput)) continue;
    const gallery = path.join(folder,'photos');
    const galleryStat = await optionalStat(gallery);
    if (galleryStat && galleryStat.isDirectory() && !galleryStat.isSymbolicLink()) {
        for (let i = 1; i <= 10; i++) await optionalUnlink(path.join(gallery,fileName(i)));
    }
    await unlink(route);
}
await writeFile(indexPath,index.replace(directoryData,() => embedded('pn-directory-data',visible.map(row => copyFields(row,publicFields)))));
await writeFile(dataPath,JSON.stringify({...dataset,businesses},null,2) + '\n');
await writeFile(path.join(publicRoot,'sitemap-print-network.xml'),[
    '<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url><loc>https://eyiycestudios.com/print-network/</loc></url>',
    ...visible.map(row => '  <url><loc>https://eyiycestudios.com/print-network/' + encodeURIComponent(row.slug) + '/</loc></url>'),
    '</urlset>','',
].join('\n'));
console.log('Prepared ' + registry.length + ' approved printer records and refreshed ' + visible.length + ' public profiles.');
