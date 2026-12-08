import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(await readFile(path.join(root, "print-network/businesses.json"), "utf8"));
const dossier = JSON.parse(await readFile(path.join(root, "print-network/businesslist-dossier-import.json"), "utf8"));
const template = await readFile(path.join(root, "print-network/profile-template.html"), "utf8");

function mergeText(existing, incoming) {
    const parts = [existing, incoming].filter(Boolean).flatMap((value) => String(value).split("\n"));
    return [...new Set(parts)].join("\n");
}

function mergeSources(existing, incoming) {
    return [...new Set([...(existing || []), ...(incoming || [])].filter(Boolean))];
}

function normalizedBusiness(record) {
    const summary = record.summary || `BusinessList lists ${record.name} in its printing category in ${record.town}.`;
    return {
        id: record.id,
        slug: record.slug,
        name: record.name,
        town: record.town,
        region: record.region,
        neighbourhood: record.neighbourhood || null,
        address: record.address || null,
        summary,
        about: record.about || summary,
        services: record.services || ["Printing (BusinessList category listing)"],
        phones: record.phones || [],
        whatsapp: null,
        email: null,
        website: record.website || null,
        social: [],
        hours: record.hours || null,
        delivery: null,
        images: [],
        sources: record.sources || [],
        checkedOnline: dossier.checkedOnline,
        verificationStatus: "BusinessList source listing; not independently verified by EyiyceSTUDIOS.",
        partner: false,
        internalNotes: [
            `Imported from BusinessList dossier record(s): ${(record.sourceRecords || []).join(", ")}.`,
            record.internalNotes
        ].filter(Boolean).join(" "),
        published: record.published !== false
    };
}

function mergeDossierIntoDataset() {
    const bySlug = new Map(data.businesses.map((business) => [business.slug, business]));
    const imported = new Map();
    for (const rawRecord of dossier.records) {
        const record = normalizedBusiness(rawRecord);
        const previous = imported.get(record.slug);
        if (previous) {
            previous.sources = mergeSources(previous.sources, record.sources);
            previous.phones = mergeSources(previous.phones, record.phones);
            previous.internalNotes = mergeText(previous.internalNotes, record.internalNotes);
            continue;
        }
        imported.set(record.slug, record);
    }

    for (const record of imported.values()) {
        const existing = bySlug.get(record.slug);
        if (existing) {
            existing.sources = mergeSources(existing.sources, record.sources);
            existing.internalNotes = mergeText(existing.internalNotes, record.internalNotes);
            continue;
        }
        data.businesses.push(record);
        bySlug.set(record.slug, record);
    }

    for (const update of dossier.sourceUpdates || []) {
        const existing = bySlug.get(update.slug);
        if (!existing) continue;
        existing.sources = mergeSources(existing.sources, update.sources);
        existing.phones = mergeSources(existing.phones, update.phonesToAdd);
        existing.services = mergeSources(existing.services, update.servicesToAdd);
        existing.internalNotes = mergeText(existing.internalNotes, update.internalNote);
    }

    data.meta.sourcesChecked = mergeSources(data.meta.sourcesChecked, [dossier.source]);
}

mergeDossierIntoDataset();
await writeFile(path.join(root, "print-network/businesses.json"), JSON.stringify(data, null, 2) + "\n", "utf8");
const published = data.businesses.filter((business) => business.published !== false);

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function safeJson(value) {
    return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url><loc>https://eyiycestudios.com/print-network/</loc></url>',
    ...published.map((business) => `  <url><loc>https://eyiycestudios.com/print-network/${encodeURIComponent(business.slug)}/</loc></url>`),
    '</urlset>',
    ""
].join("\n");

for (const business of published) {
    const title = `${business.name} in ${business.town} | EyiyceSTUDIOS Print Network`;
    const description = business.summary.slice(0, 155);
    const schema = {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        name: business.name,
        url: `https://eyiycestudios.com/print-network/${business.slug}/`,
        description: business.summary,
        telephone: business.phones?.length ? business.phones : undefined,
        address: {
            "@type": "PostalAddress",
            streetAddress: business.address || undefined,
            addressLocality: business.town,
            addressRegion: business.region,
            addressCountry: "CM"
        },
        sameAs: business.social?.length ? business.social : undefined
    };
    const schemaJson = safeJson(schema).replace(/,"[^"]+":undefined/g, "");
    const html = template
        .replaceAll("__TITLE__", escapeHtml(title))
        .replaceAll("__DESCRIPTION__", escapeHtml(description))
        .replaceAll("__SLUG__", encodeURIComponent(business.slug))
        .replaceAll("__NAME__", escapeHtml(business.name))
        .replaceAll("__TOWN__", escapeHtml(business.town))
        .replaceAll("__REGION__", escapeHtml(business.region || "Cameroon"))
        .replaceAll("__SCHEMA__", schemaJson)
        .replaceAll("__BUSINESS__", safeJson(business));
    const target = path.join(root, "print-network", business.slug, "index.html");
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, html, "utf8");
}

await writeFile(path.join(root, "sitemap-print-network.xml"), sitemap, "utf8");
console.log(`Generated ${published.length} printer profile pages and sitemap-print-network.xml`);