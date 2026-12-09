import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = path.join(source, 'public');
const directory = path.join(publicRoot, 'print-network');
const dataPath = path.join(directory, 'businesses.json');
const registry = JSON.parse(await readFile(path.join(source, 'content/approved-printers.json'), 'utf8'));

if (!Array.isArray(registry)) throw new Error('Approved printers must be a JSON array.');
if (registry.length === 0) {
    console.log('No additional approved printers. The existing directory is ready.');
    process.exit(0);
}

const dataset = JSON.parse(await readFile(dataPath, 'utf8'));
const template = await readFile(path.join(directory, 'profile-template.html'), 'utf8');
const bySlug = new Map(dataset.businesses.map(business => [business.slug, business]));
const allowed = ['slug', 'name', 'town', 'region', 'summary', 'services', 'website'];
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));
const safeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');

for (const record of registry) {
    if (!record || Object.keys(record).some(key => !allowed.includes(key)) ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug ?? '') || record.slug.length > 90 ||
        !['name', 'town', 'region', 'summary'].every(key => typeof record[key] === 'string' && record[key].trim() && record[key].length <= 250) ||
        !Array.isArray(record.services) || record.services.length < 1 || record.services.length > 20 ||
        record.services.some(service => typeof service !== 'string' || !service.trim() || service.length > 100) ||
        (record.website && !['https:', 'http:'].includes(URL.parse(record.website)?.protocol))) {
        throw new Error('Invalid public printer record. Only approved public listing fields belong in the registry.');
    }
    const previous = bySlug.get(record.slug);
    if (previous && previous.id !== `approved-${record.slug}`) throw new Error(`Printer slug collides with existing listing: ${record.slug}`);
    bySlug.set(record.slug, { ...record, id: `approved-${record.slug}`, about: record.summary, sources: record.website ? [record.website] : [], checkedOnline: 'Approved by Eyiyce Studios', published: true });
}

const businesses = [...bySlug.values()];
const visible = businesses.filter(item => item.published !== false);
const publicFields = ['id', 'slug', 'name', 'town', 'region', 'neighbourhood', 'address', 'summary', 'services', 'phones', 'whatsapp'];
const copyFields = (row, fields) => Object.fromEntries(fields.filter(key => key in row).map(key => [key, row[key]]));
const embedded = (id, rows) => `<script id="${id}" type="application/json">${safeJson({ businesses: rows })}</script>`;
const related = business => visible.filter(item => item.slug !== business.slug && item.town === business.town).map(item => copyFields(item, ['slug', 'name', 'town', 'region']));

for (const item of visible) {
    const route = path.join(directory, item.slug, 'index.html');
    const data = embedded('pn-related-data', related(item));
    let page;
    if (registry.some(record => record.slug === item.slug)) {
        const title = `${item.name} in ${item.town} | Eyiyce Studios Print Network`;
        const schema = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: item.name, description: item.summary,
            url: `https://eyiycestudios.com/print-network/${item.slug}/`, address: { '@type': 'PostalAddress', addressLocality: item.town, addressRegion: item.region, addressCountry: 'CM' } };
        const values = { TITLE: escapeHtml(title), DESCRIPTION: escapeHtml(item.summary.slice(0, 155)), SLUG: item.slug,
            NAME: escapeHtml(item.name), TOWN: escapeHtml(item.town), REGION: escapeHtml(item.region), SCHEMA: safeJson(schema), BUSINESS: safeJson(item) };
        page = template.replace(/__([A-Z]+)__/g, (match, key) => values[key] ?? match);
        await mkdir(path.dirname(route), { recursive: true });
    } else {
        page = await readFile(route, 'utf8');
    }
    page = page.replace(/<script id="pn-related-data" type="application\/json">[^<]*<\/script>\s*/, '');
    const marker = '<script src="../../js/print-network-profile.js"></script>';
    if (!page.includes(marker)) throw new Error(`Print Network profile script missing on ${item.slug}`);
    await writeFile(route, page.replace(marker, () => `${data}\n${marker}`));
}

const indexPath = path.join(directory, 'index.html');
const index = await readFile(indexPath, 'utf8');
const directoryData = /<script id="pn-directory-data" type="application\/json">[^<]*<\/script>/;
if (!directoryData.test(index)) throw new Error('Print Network directory data element is missing.');
await writeFile(indexPath, index.replace(directoryData, () => embedded('pn-directory-data', visible.map(row => copyFields(row, publicFields)))));
await writeFile(dataPath, JSON.stringify({ ...dataset, businesses }, null, 2) + '\n');
await writeFile(path.join(publicRoot, 'sitemap-print-network.xml'), [
    '<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url><loc>https://eyiycestudios.com/print-network/</loc></url>',
    ...visible.map(row => `  <url><loc>https://eyiycestudios.com/print-network/${encodeURIComponent(row.slug)}/</loc></url>`), '</urlset>', '',
].join('\n'));
console.log(`Prepared ${registry.length} approved printer records and refreshed ${visible.length} public profiles.`);
