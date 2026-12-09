import rows from '../shared/studio-archive-data.mjs';
import { authorizeStudio, json, noStore } from '../shared/studio-auth.mjs';

export const config = { path: '/api/studio-desk/archive' };
const privateHeaders = { ...noStore, vary: 'Cookie, Authorization' };
const labels = Object.freeze({ printer: 'Printer', 'business-profile': 'Business profile', website: 'Website' });
const knownParams = ['category','format','q'];
const notice = 'Assigned estimates are for planning only, not actual sales, payments, or receipts. A directory listing or profile does not establish a client engagement. Verified completion dates are not on file.';
const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[=+\-@]/.test(text.trimStart()) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"','""') + '"';
}

function archiveCsv(rows) {
  const lines = [['Category', 'Name', 'Assigned estimate FCFA (not actual)', 'Public URL', 'Source URL'].map(csvCell).join(',')];
  for (const row of rows) {
    lines.push([labels[row.category], row.name, row.estimate_fcfa, row.public_url, row.source_url].map(csvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function createArchiveHandler({authorize=authorizeStudio, rows: archiveRows=rows} = {}) {
  const counts = { printer: 0, 'business-profile': 0, website: 0 };
  for (const row of archiveRows) counts[row.category]++;
  return async function archive(request, context) {
    if (request.method !== 'GET') {
      return json({ok:false,error:'Only GET is supported.'},405,{...privateHeaders, allow:'GET'});
    }
    const params = new URL(request.url).searchParams;
    const format = params.get('format') ?? 'json';
    const actor = await authorize(request,format==='csv' ? 'archive:export' : 'archive:read',context);
    if (!actor) return json({ok:false,error:'Archive access required.'},403,privateHeaders);
    const category = params.get('category') ?? 'all';
    const query = (params.get('q') ?? '').trim();
    if ([...params.keys()].some(key=>!knownParams.includes(key)) ||
        knownParams.some(key=>params.getAll(key).length>1) ||
        !['json','csv'].includes(format) ||
        (category !== 'all' && !Object.hasOwn(labels,category)) ||
        query.length > 100 || /[\u0000-\u001f\u007f]/.test(query)) {
      return json({ok:false,error:'Choose a valid Archive category, search or download format.'},400,privateHeaders);
    }
    const match = fold(query);
    const filtered = archiveRows.filter(row=>(category==='all' || row.category===category) &&
      (!match || fold(row.name).includes(match)));
    if (format==='csv') {
      const csv = archiveCsv(filtered);
      return new Response(csv,{headers:{...privateHeaders,
        'Content-Type':'text/csv; charset=utf-8',
        'Content-Disposition':'attachment; filename="eyiyce-accounts-archive.csv"',
      }});
    }
    return json({ok:true,counts,estimate_notice:notice,rows:filtered},200,privateHeaders);
  };
}

export default createArchiveHandler();
