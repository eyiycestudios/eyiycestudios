const endpoint = '/api/studio-desk/archive';
const groups = [
  ['all','All records',''],
  ['printer','Printers','Printer'],
  ['business-profile','Business profiles','Business profile'],
  ['website','Websites','Website'],
];
const names = Object.fromEntries(groups.map(([key,,name])=>[key,name]));
const number = new Intl.NumberFormat('en-GB');
const fold = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const pageSize = 25;

export async function render({document: doc=globalThis.document, fetcher=globalThis.fetch} = {}) {
  function make(tag,text,cls) {
    const node = doc.createElement(tag);
    if (text != null) node.textContent=text;
    if (cls) node.className=cls;
    return node;
  }
  function group(tag,text,cls,...children) {
    const node=make(tag,text,cls);
    node.append(...children);
    return node;
  }
  function button(label,action,cls='btn') {
    const node=make('button',label,cls);
    node.type='button';
    node.addEventListener('click',action);
    return node;
  }
  function publicLink(label,value) {
    if (!value) return make('span','Not available');
    let url;
    try { url=new URL(value); } catch { return make('span','Not available'); }
    if (url.protocol!=='https:' || url.username || url.password) return make('span','Not available');
    const node=make('a',label);
    node.href=url.href;
    node.target='_blank';
    node.rel='noopener noreferrer';
    return node;
  }
  const response=await fetcher(endpoint,{cache:'no-store',credentials:'same-origin'});
  const data=await response.json().catch(()=>null);
  if (!response.ok || data?.ok!==true || !Array.isArray(data.rows)) {
    throw new Error(data?.error || 'The Accounts archive is not available.');
  }

  const controls=make('div',null,'archive-tools buttons');
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Archive categories');
  const search=make('input',null,'filter');
  search.type='search';
  search.maxLength=100;
  search.placeholder='Search the archive';
  const searchLabel=group('label','Search by name',null,search);
  const stats=make('p',null,'small-intro');
  stats.setAttribute('role','status');
  stats.setAttribute('aria-live','polite');
  const download=make('a','Download CSV (Excel)','btn primary');
  download.download='eyiyce-accounts-archive.csv';
  const more=button('Show more',()=>{ limit+=pageSize;refresh(); });
  const empty=make('p','No archive records match this search.','empty');
  const tableHeader=make('tr');
  for(const label of ['Name','Category','Assigned estimate','Links']) {
    const column=make('th',label);
    column.scope='col';
    tableHeader.append(column);
  }
  const tableBody=make('tbody');
  const table=group('table',null,null,group('thead',null,null,tableHeader),tableBody);
  table.setAttribute('aria-label','Accounts archive results');
  const tableRegion=group('div',null,'archive-table',table);
  tableRegion.tabIndex=0;
  tableRegion.setAttribute('role','region');
  tableRegion.setAttribute('aria-label','Scrollable Accounts archive table');

  let current='all';
  let limit=pageSize;
  const filters=groups.map(([key,label])=>{
    const value=key==='all'?data.rows.length:data.counts[key];
    const toggle=button(label+' ('+number.format(value)+')',()=>{
      current=key;
      limit=pageSize;
      refresh();
    },'btn archive-filter');
    controls.append(toggle);
    return [key,toggle];
  });

  function row(item) {
    const money=Number.isSafeInteger(item.estimate_fcfa)?number.format(item.estimate_fcfa)+' FCFA':'Not available';
    const refs=group('div',null,'buttons',publicLink('Open project',item.public_url));
    if (item.source_url && item.source_url!==item.public_url) refs.append(publicLink('Source',item.source_url));
    const title=group('td',null,null,make('strong',item.name));
    return group('tr',null,null,title,make('td',names[item.category]),make('td',money),group('td',null,null,refs));
  }
  function refresh() {
    const query=search.value.trim();
    const filtered=data.rows.filter(item=>(current==='all' || item.category===current) &&
      (!query || fold(item.name).includes(fold(query))));
    const visible=filtered.slice(0,limit);
    for (const [key,toggle] of filters) toggle.setAttribute('aria-pressed',String(key===current));
    stats.textContent='Showing '+number.format(visible.length)+' of '+number.format(filtered.length)+' matching records.';
    tableBody.replaceChildren(...visible.map(row));
    empty.hidden=filtered.length!==0;
    tableRegion.hidden=filtered.length===0;
    more.hidden=visible.length>=filtered.length;
    const params=new URLSearchParams({format:'csv'});
    if (current!=='all') params.set('category',current);
    if (query) params.set('q',query);
    download.href=endpoint+'?'+params;
  }
  search.addEventListener('input',()=>{limit=pageSize;refresh();});
  refresh();
  return group('section',null,'panel',
    group('header',null,'panel-head',make('h2','Accounts archive'),
      make('p','Read-only record of Print Network listings, Business Feed profiles and verified websites.')),
    group('div',null,'extra',
      make('p',data.estimate_notice,'hint'),
      controls,searchLabel,stats,
      group('div',null,'archive-tools buttons',download),
      tableRegion,empty,
      group('div',null,'record-actions',more)));
}

export default render;
