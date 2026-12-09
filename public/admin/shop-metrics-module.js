const path='/api/studio/shop-metrics';
const noSales='These are anonymous activity counts, not orders, visitors, confirmed sales, or revenue.';

function el(doc,tag,text,className) {
  const node=doc.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (className) node.className=className;
  return node;
}

export async function renderShopMetrics(container,{days=30,fetchImpl=globalThis.fetch}={}) {
  const doc=container.ownerDocument;
  const panel=el(doc,'section',undefined,'panel');
  const header=el(doc,'header',undefined,'panel-head');
  header.append(el(doc,'h2','Shop activity'),el(doc,'p',noSales));
  const body=el(doc,'div',undefined,'pad');
  const status=el(doc,'p','Loading shop activity…');
  status.setAttribute('role','status');
  body.append(status);panel.append(header,body);container.replaceChildren(panel);
  try {
    const valid=Number.isInteger(days)&&days>=1&&days<=90?days:30;
    const response=await fetchImpl(path+'?days='+valid,{credentials:'same-origin',cache:'no-store',redirect:'error'});
    if (!response.ok) throw new Error('unavailable');
    const data=await response.json();
    if (!data.ok || !data.totals || !Array.isArray(data.series) || !data.window) throw new Error('missing');
    status.textContent=(data.collection_enabled?'Collection configured. ':'Collection is off. ')+
      'Cameroon dates: '+data.window.start+' to '+data.window.end+'.';
    const counts=el(doc,'div',undefined,'metrics');
    for(const [label,value] of [['Cart additions',data.totals.cart_additions],['Checkout intent clicks',data.totals.checkout_intents]]) {
      const item=el(doc,'div',undefined,'metric');
      item.append(el(doc,'span',label),el(doc,'b',new Intl.NumberFormat().format(value)));
      counts.append(item);
    }
    body.append(counts);
    const daysWithCounts=data.series.filter(day=>day.cart_additions||day.checkout_intents).reverse();
    if (!daysWithCounts.length) { body.append(el(doc,'p','No activity has been recorded in this period.'));return; }
    const details=el(doc,'details');
    details.append(el(doc,'summary','Activity by day'));
    const table=el(doc,'table'),head=el(doc,'thead'),titleRow=el(doc,'tr'),items=el(doc,'tbody');
    for (const title of ['Date','Cart additions','Checkout intent clicks']) {
      const cell=el(doc,'th',title);cell.scope='col';titleRow.append(cell);
    }
    head.append(titleRow);
    for(const day of daysWithCounts) {
      const row=el(doc,'tr');
      row.append(el(doc,'td',day.date),el(doc,'td',day.cart_additions),el(doc,'td',day.checkout_intents));
      items.append(row);
    }
    table.append(head,items);details.append(table);body.append(details);
  }catch{
    status.textContent='Shop activity is unavailable. It does not affect the shop or checkout.';
  }
}
