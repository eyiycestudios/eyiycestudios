import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const counts = { scanned: 0, navigationAdded: 0, navigationFixed: 0, footerAdded: 0, footerFixed: 0 };

async function htmlFiles(folder) {
    const entries = await readdir(folder, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
        const absolute = path.join(folder, entry.name);
        if (entry.isDirectory()) {
            if (entry.name.toLowerCase() !== "lib") files.push(...await htmlFiles(absolute));
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
            files.push(absolute);
        }
    }
    return files;
}

function matchingElementEnd(html, start, tagName) {
    const pattern = new RegExp(`<${tagName}\\b[^>]*>|<\\/${tagName}\\s*>`, "gi");
    pattern.lastIndex = start;
    let depth = 0;
    let token;
    while ((token = pattern.exec(html))) {
        depth += /^<\//.test(token[0]) ? -1 : 1;
        if (depth === 0) return pattern.lastIndex;
    }
    return -1;
}

function normalizeLinks(markup) {
    return markup.replace(/<a\b[^>]*>\s*(?:Print Network|Browse printers)\s*<\/a>/gi, (anchor) => {
        if (!/\bhref\s*=/.test(anchor)) return anchor;
        return anchor.replace(/\bhref\s*=\s*(["']).*?\1/i, 'href="/print-network/"');
    });
}

function navOpening(html) {
    return /<div\b[^>]*\bclass\s*=\s*"[^"]*\bnavbar-nav\b[^"]*"[^>]*>/i.exec(html);
}

function updateNavigation(html) {
    const opening = navOpening(html);
    if (!opening) return html;
    const end = matchingElementEnd(html, opening.index, "div");
    if (end < 0) return html;
    const nav = html.slice(opening.index, end);
    if (/<a\b[^>]*>\s*Print Network\s*<\/a>/i.test(nav)) {
        const fixed = normalizeLinks(nav);
        if (fixed !== nav) {
            counts.navigationFixed += 1;
            return html.slice(0, opening.index) + fixed + html.slice(end);
        }
        return html;
    }

    const link = '<a href="/print-network/" class="nav-item nav-link">Print Network</a>';
    const cta = /<a\b(?=[^>]*nav-link--cta)[^>]*>/i.exec(nav);
    const home = /<a\b[^>]*>\s*Home\s*<\/a>/i.exec(nav);
    const insertion = cta?.index ?? (home ? home.index + home[0].length : opening[0].length);
    const updatedNav = nav.slice(0, insertion) + link + nav.slice(insertion);
    counts.navigationAdded += 1;
    return html.slice(0, opening.index) + updatedNav + html.slice(end);
}

function footerOpening(html) {
    const footerTag = /<footer\b[^>]*>/i.exec(html);
    const divTags = [...html.matchAll(/<div\b[^>]*\bclass\s*=\s*"([^"]*)"[^>]*>/gi)];
    const footerDiv = divTags.find((match) => match[1].split(/\s+/).includes("footer"));
    if (!footerTag || (footerDiv && footerDiv.index < footerTag.index)) {
        return footerDiv ? { ...footerDiv, tagName: "div" } : footerTag ? { ...footerTag, tagName: "footer" } : null;
    }
    return { ...footerTag, tagName: "footer" };
}

function updateFooter(html) {
    const opening = footerOpening(html);
    if (!opening) {
        const previewFooter = /<div\b[^>]*\bclass\s*=\s*"[^"]*\bpreview-footer\b[^"]*"[^>]*>[\s\S]*?<\/div>/i.exec(html);
        if (!previewFooter) return html;
        const following = html.slice(previewFooter.index + previewFooter[0].length, previewFooter.index + previewFooter[0].length + 180);
        if (/href="\/print-network\/"[^>]*>\s*Print Network\s*<\/a>/i.test(following)) return html;
        counts.footerAdded += 1;
        const link = '<a href="/print-network/">Print Network</a>';
        return html.slice(0, previewFooter.index + previewFooter[0].length) + link + html.slice(previewFooter.index + previewFooter[0].length);
    }

    const end = matchingElementEnd(html, opening.index, opening.tagName);
    if (end < 0) return html;
    const footer = html.slice(opening.index, end);
    if (/<a\b[^>]*>\s*(?:Print Network|Browse printers)\s*<\/a>/i.test(footer)) {
        const fixed = normalizeLinks(footer);
        if (fixed !== footer) {
            counts.footerFixed += 1;
            return html.slice(0, opening.index) + fixed + html.slice(end);
        }
        return html;
    }

    const linksOpening = /<div\b[^>]*\bclass\s*=\s*"[^"]*\bfooter-links\b[^"]*"[^>]*>[\s\S]*?<ul\b[^>]*>/i.exec(footer);
    let updatedFooter;
    if (linksOpening) {
        const afterList = footer.slice(linksOpening.index + linksOpening[0].length);
        const closeList = /<\/ul\s*>/i.exec(afterList);
        if (closeList) {
            const insertion = linksOpening.index + linksOpening[0].length + closeList.index;
            const item = '<li><i class="ion-ios-arrow-forward" aria-hidden="true"></i> <a href="/print-network/">Print Network</a></li>';
            updatedFooter = footer.slice(0, insertion) + item + footer.slice(insertion);
        }
    }
    if (!updatedFooter) {
        const closeTag = `</${opening.tagName}>`;
        const item = '<a class="pn-footer-link" href="/print-network/">Print Network</a>';
        updatedFooter = footer.slice(0, -closeTag.length) + item + closeTag;
    }

    counts.footerAdded += 1;
    return html.slice(0, opening.index) + updatedFooter + html.slice(end);
}

for (const file of await htmlFiles(root)) {
    counts.scanned += 1;
    const original = await readFile(file, "utf8");
    const updated = updateFooter(updateNavigation(original));
    if (updated !== original) await writeFile(file, updated, "utf8");
}

console.log(`HTML scanned: ${counts.scanned}; nav added: ${counts.navigationAdded}; footer added: ${counts.footerAdded}; nav normalized: ${counts.navigationFixed}; footer normalized: ${counts.footerFixed}`);