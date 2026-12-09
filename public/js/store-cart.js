(function(){
 'use strict';
 // Only shop routes collect shop behavior; the shared service cart stays unchanged.
 const path=location.pathname;
 const inShop=/^\/shop(?:\.html)?\/?$/.test(path)||/^\/shop-products\/[^/]+\/?$/.test(path);
 const shopMetrics=inShop?import('/js/studio-shop-metrics.js').catch(()=>null):null;
 function trackMetric(type){if(shopMetrics)void shopMetrics.then(m=>m?.trackShopMetric(type)).catch(()=>{});}
 const model=window.EYIYCE_CART_MODEL;
 const items=[...(window.EYIYCE_ORAIMO_PRODUCTS||[]).map(p=>({id:p.id,name:p.name,price:p.sellingPrice,billing:'one-off',type:'product'})),...((window.EYIYCE_CATALOG||{}).items||[]).map(p=>({id:p.id,name:p.name,price:p.price,billing:p.billing,type:'service'}))];
 const key='eyiyce_store_cart_v1'; let saved={};
 try {const parsed=JSON.parse(localStorage.getItem(key)||'{}');if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))saved=parsed;}catch(e){}
 saved=Object.fromEntries(model.normalize(saved,items).map(p=>[p.id,p.quantity]));
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const host=document.createElement('div');host.className='ey-cart';
 host.innerHTML=`<button type="button" class="ey-cart-launch" data-cart-open>Cart <span data-cart-count>0</span></button>
 <dialog class="ey-cart-dialog" aria-labelledby="ey-cart-title"><header><div><small>EYIYCE STUDIOS</small><h2 id="ey-cart-title">Your cart</h2></div><button type="button" data-cart-close aria-label="Close cart">×</button></header>
 <div class="ey-cart-content"><div data-cart-lines></div><div data-cart-totals></div><p class="ey-cart-note">Delivery costs are confirmed before payment. Service prices are starting estimates; monthly charges are shown separately.</p>
 <form data-cart-checkout><h3>Where should your order go?</h3><label>Full name<input name="name" autocomplete="name" required maxlength="100"></label><label>Phone / WhatsApp<input name="phone" type="tel" autocomplete="tel" required maxlength="40"></label><label>Email (optional)<input name="email" type="email" autocomplete="email" maxlength="150"></label><label>Delivery or pickup<select name="delivery"><option>Delivery</option><option>Pickup</option><option>Digital services only</option></select></label><label>City / delivery address<input name="address" autocomplete="street-address" maxlength="300"></label><label>Colour, preferences or project details<textarea name="notes" rows="3" maxlength="1500"></textarea></label><p class="ey-cart-note">Complete your order to prepare a WhatsApp message and submit an email copy of your order and contact details to Eyiyce Studios.</p><button class="ey-cart-complete" type="submit">Complete order</button></form>
 <div role="status" aria-live="polite" data-cart-status></div><div class="ey-cart-links" data-cart-links hidden></div></div></dialog><div class="ey-cart-toast" role="status" aria-live="polite"></div>`;
 document.body.appendChild(host);
 const dialog=host.querySelector('dialog'),form=host.querySelector('form'),status=host.querySelector('[data-cart-status]'),links=host.querySelector('[data-cart-links]');
 let busy=false,toastTimer,opener;
 function rows(){return model.normalize(saved,items);}
 function render(){
  const selected=rows(),sum=model.totals(selected);
  host.querySelector('[data-cart-count]').textContent=selected.reduce((n,p)=>n+p.quantity,0);
  host.querySelector('[data-cart-lines]').innerHTML=selected.length?selected.map(p=>`<article class="ey-cart-line"><div><strong>${esc(p.name)}</strong><small>${esc(p.id)} · ${model.money(p.price)}${p.type==='service'?' / '+esc(p.billing):''}</small></div><div class="ey-cart-quantity"><button type="button" data-cart-minus="${p.id}" aria-label="Decrease quantity of ${esc(p.name)}">−</button><span>${p.quantity}</span><button type="button" data-cart-plus="${p.id}" aria-label="Increase quantity of ${esc(p.name)}">+</button><button type="button" data-cart-remove="${p.id}" aria-label="Remove ${esc(p.name)}">Remove</button></div></article>`).join(''):'<p class="ey-cart-empty">Your cart is empty. Add products or services, then complete your order here.</p>';
  host.querySelector('[data-cart-totals]').innerHTML=`<div class="ey-cart-total"><span>Products & one-off services</span><strong>${model.money(sum.oneOff)}</strong></div>${sum.monthly?`<div class="ey-cart-total"><span>Monthly services</span><strong>${model.money(sum.monthly)}/month</strong></div>`:''}`;
  form.hidden=!selected.length;
  try{localStorage.setItem(key,JSON.stringify(saved));}catch(e){}
 }
 function open(){opener=document.activeElement;render();if(!dialog.open)dialog.showModal();}
 function add(id,measure=false){if(busy)return;const item=items.find(p=>p.id===id);if(!item)return;const prior=saved[id]||0;saved[id]=Math.min(prior+1,999);render();if(measure&&saved[id]>prior)trackMetric('cart_add');const toast=host.querySelector('.ey-cart-toast');toast.textContent=item.name+' added to cart';toast.classList.add('is-visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('is-visible'),2200);}
 document.addEventListener('click',event=>{
  const addButton=event.target.closest('[data-cart-add]');if(addButton){event.preventDefault();add(addButton.dataset.cartAdd,event.isTrusted);return;}
  const button=event.target.closest('button');if(!button)return;
  if(button.hasAttribute('data-cart-open'))open();
  if(button.hasAttribute('data-cart-close'))dialog.close();
  if(event.isTrusted&&!busy&&!form.hidden&&button.matches('.ey-cart-complete'))trackMetric('checkout_intent');
  if(busy)return;
  if(button.dataset.cartPlus){saved[button.dataset.cartPlus]=Math.min(saved[button.dataset.cartPlus]+1,999);render();}
  if(button.dataset.cartMinus){const id=button.dataset.cartMinus;if(--saved[id]<=0)delete saved[id];render();}
  if(button.dataset.cartRemove){delete saved[button.dataset.cartRemove];render();}
 });
 dialog.addEventListener('close',()=>{if(opener&&opener.isConnected)opener.focus();});
 window.addEventListener('storage',e=>{if(e.key===key){try{saved=JSON.parse(e.newValue||'{}')||{};render();}catch(error){}}});
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!form.reportValidity()||!rows().length)return;
  const customer=Object.fromEntries(new FormData(form));
  if(!customer.name.trim()||!customer.phone.trim()){status.textContent='Please enter your name and phone number.';return;}
  if(customer.delivery==='Delivery'&&!customer.address.trim()){status.textContent='Please enter your city and delivery address.';form.elements.address.focus();return;}
  const reference='EYS-'+Date.now().toString(36).toUpperCase();const message=model.message(rows(),customer,reference);
  const wa='https://wa.me/237673455986?text='+encodeURIComponent(message);
  links.hidden=false;links.innerHTML=`<a target="_blank" rel="noopener" href="${esc(wa)}">Open order in WhatsApp</a><a href="mailto:eyiycestudios@gmail.com?subject=${encodeURIComponent('Order '+reference)}&body=${encodeURIComponent(message)}">Send email manually</a>`;
  // Open during the click gesture so popup blockers do not swallow the WhatsApp handoff.
  const opened=window.open(wa,'_blank');if(opened)opened.opener=null;
  busy=true;form.querySelector('button[type=submit]').disabled=true;
  status.textContent='Your WhatsApp message is ready. Tap Send in WhatsApp. Submitting your email copy…';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch('https://formsubmit.co/ajax/eyiycestudios@gmail.com',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({name:customer.name,email:customer.email||undefined,phone:customer.phone,_subject:'Eyiyce Studios order '+reference,_template:'table',order:message,_honey:''}),signal:controller.signal});
   const result=await response.json();
   if(!response.ok||!(result.success===true||result.success==='true'))throw new Error('Email submission was not accepted');
   status.textContent='Email submission accepted. Tap Send in WhatsApp to send your order. Eyiyce Studios will confirm availability and the final amount before payment.';
  }catch(error){status.textContent='The automatic email copy could not be confirmed. You can still send your order on WhatsApp, or use “Send email manually” below.';}
  finally{clearTimeout(timer);busy=false;form.querySelector('button[type=submit]').disabled=false;}
 });
 render();window.EYIYCE_CART={add,open};
})();
