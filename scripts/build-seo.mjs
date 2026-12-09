import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const origin = 'https://eyiycestudios.com';
const pages = await readdir(root, { withFileTypes: true });
const eventFiles = pages.filter(item => item.isFile() && /^event-[a-z0-9-]+\.html$/.test(item.name)).map(item => item.name).sort();
const eventsIndex = await readFile(path.join(root, 'events.html'), 'utf8');

for (const file of eventFiles) {
    const article = await readFile(path.join(root, file), 'utf8');
    const scripts = [...article.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    const structured = scripts.map(match => JSON.parse(match[1]));
    if (!article.includes(`href="${origin}/${file}"`) || !article.includes('name="description"') ||
        !structured.some(value => value['@type'] === 'Article') || !eventsIndex.includes(`href="${file}"`)) {
        throw new Error(`Missing canonical, description, Article metadata, or Events index link for ${file}`);
    }
}

const xml = routes => [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...routes.map(route => `  <url><loc>${origin}/${route}</loc></url>`),
    '</urlset>', '',
].join('\n');

const landingPages = ['index.html', 'portfolio.html', 'service.html', 'pricing.html', 'print-network/', 'business_feed.html', 'christmas-bonus.html', 'christmas-calendars.html'];
for (const route of landingPages) {
    await readFile(path.join(root, route.endsWith('/') ? `${route}index.html` : route));
}
await writeFile(path.join(root, 'sitemap-site.xml'), xml(landingPages.map(route => route === 'index.html' ? '' : route)));
await writeFile(path.join(root, 'sitemap-events.xml'), xml(['events.html', ...eventFiles]));

const robotsPath = path.join(root, 'robots.txt');
const robots = (await readFile(robotsPath, 'utf8')).trimEnd();
const sitemaps = ['sitemap-site.xml', 'sitemap-events.xml', 'sitemap-print-network.xml'].map(name => `Sitemap: ${origin}/${name}`);
await writeFile(robotsPath, [robots, ...sitemaps.filter(line => !robots.split(/\r?\n/).includes(line)), ''].join('\n'));

console.log(`SEO validated ${eventFiles.length} event articles and refreshed ${landingPages.length} key site URLs.`);
