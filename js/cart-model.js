(function (root) {
 'use strict';
 const money = n => new Intl.NumberFormat('en-US').format(n) + ' FCFA';
 function normalize(saved, items) {
  return items.filter(p => Number.isInteger(saved[p.id]) && saved[p.id] > 0 && saved[p.id] <= 999)
   .map(p => Object.assign({}, p, {quantity: saved[p.id]}));
 }
 function totals(rows) {
  return rows.reduce((sum,p)=>{sum[/^month/.test(p.billing)?'monthly':'oneOff']+=p.price*p.quantity;return sum;},{oneOff:0,monthly:0});
 }
 function message(rows, customer, reference) {
  const sum=totals(rows);
  return ['Hello Eyiyce Studios,','I would like to place this order.','Order reference: '+reference,'',
   ...rows.map(p=>`${p.quantity} × ${p.name} (${p.id}) — ${money(p.price*p.quantity)}${/^month/.test(p.billing)?'/month':''}${p.type==='service'?' [starting price; '+p.billing+']':''}`),'',
   'Products & one-off services: '+money(sum.oneOff),'Monthly services: '+money(sum.monthly)+'/month',
   'Delivery charges and service scope will be confirmed before payment.','',
   'Name: '+customer.name,'Phone / WhatsApp: '+customer.phone,'Email: '+(customer.email||'Not provided'),
   'Delivery / pickup: '+customer.delivery,'City / address: '+(customer.address||'Not provided'),
   'Notes: '+(customer.notes||'None'),'','Please confirm availability, the final amount and the next steps. Thank you.'].join('\n');
 }
 root.EYIYCE_CART_MODEL={money,normalize,totals,message};
})(window);
