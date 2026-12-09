const app=document.querySelector('#app'), prefix='/api/studio-desk/';
const mk=(name,value,cls)=>{const n=document.createElement(name);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n};
const add=(n,...children)=>{n.append(...children);return n};
const button=(label,act,cls='btn')=>{const b=mk('button',label,cls);b.type='button';b.addEventListener('click',()=>act(b));return b};
const msg=(t)=>mk('p',t,'hint');
const rawHash=location.hash;
const current=/^#(invite_token|recovery_token)=([A-Za-z0-9_.-]{8,4096})$/.exec(rawHash);
let passwordFlow=current?{action:current[1]==='recovery_token'?'recover':'accept',token:current[2]}:null;
if(/^#(?:invite_token|recovery_token)=/.test(rawHash))history.replaceState(null,'',location.pathname);
let actor;
const role=()=>actor.role;
const is=(...k)=>role()==='owner'||k.includes(role());
const date=x=>x?new Date(x).toLocaleString('en-GB',{timeZone:'Africa/Douala',dateStyle:'medium',timeStyle:'short'}):'—';
const fcfa=x=>Number(x).toLocaleString('en')+' FCFA';
async function api(path,body,method='POST'){
 const url=path.startsWith('/')?path:prefix+path;
 const r=await fetch(url,{cache:'no-store',credentials:'same-origin',...(body?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 let out;try{out=await r.json()}catch{}
 if(!r.ok||out?.ok!==true)throw Error(out?.error&&typeof out.error==='string'?out.error:'This connection is not available.');
 return out;
}
function field(label,type,name,required=true){
 const l=mk('label',label),i=mk('input');i.type=type;i.name=name;i.required=required;l.append(i);return l;
}
function select(label,name,choices){const l=mk('label',label),s=mk('select');s.name=name;for(const [k,v] of choices){const o=mk('option',v);o.value=k;s.append(o)}l.append(s);return l}
function login(){
 const flow=passwordFlow;
 const box=mk('section',null,'access'),p=mk('div',null,'panel'),form=mk('form');
 const status=mk('p',null,'error');status.setAttribute('role','status');
 const heading=flow?.action==='recover'?'Reset your password':flow?'Set up your Studio Desk account':'Sign in';
 const blurb=flow?.action==='recover'?'Choose a new password for your private Eyiyce Studios account.':flow?'You have been invited to Eyiyce Studios. Create your own password to activate your access.':'This workspace is private. Use the email you were invited with.';
 const lockup=mk('header',null,'access-brand'),logo=mk('img');
 logo.src='/img/eyiycestudioslogo.png';logo.alt='Eyiyce Studios';logo.width=116;logo.height=54;
 add(lockup,logo,mk('span','STUDIO DESK / PRIVATE WORKSPACE','access-kicker'));
 add(p,lockup,mk('h1',heading),msg(blurb));
 if(!flow){const label=field('Email address','email','email');label.lastChild.autocomplete='username';form.append(label)}
 const password=field(flow?'New password':'Password','password','password');password.lastChild.autocomplete=flow?'new-password':'current-password';password.lastChild.maxLength=256;
 if(flow){password.lastChild.minLength=12;password.lastChild.setAttribute('aria-describedby','studio-password-hint')}
 form.append(password);
 if(flow){
   const confirm=field('Confirm new password','password','confirmation');
   confirm.lastChild.autocomplete='new-password';confirm.lastChild.minLength=12;confirm.lastChild.maxLength=256;
   const hint=mk('p','Use at least 12 characters. Never share your password or this email link.','access-hint');hint.id='studio-password-hint';
   add(form,hint,confirm);
 }
 const submit=mk('button',flow?.action==='recover'?'Save new password':flow?'Create password':'Sign in','btn primary');submit.type='submit';
 add(form,submit,status);add(box,add(p,form));app.replaceChildren(box);
 form.addEventListener('submit',async e=>{
  e.preventDefault();status.textContent='';
  const data=Object.fromEntries(new FormData(form));
  if(flow&&data.password!==data.confirmation){status.textContent='The two passwords do not match.';form.elements.confirmation.focus();return}
  submit.disabled=true;
  form.elements.password.value='';
  if(flow)form.elements.confirmation.value='';
  try{
   await api('session',flow?{action:flow.action,token:flow.token,password:data.password}:{action:'login',email:data.email,password:data.password});
   passwordFlow=null;
   try{actor=(await api('session')).user;desk()}
   catch{
    login();
    document.querySelector('.access [role="status"]').textContent=flow?'Your password was saved, but Studio Desk access could not be verified. Try signing in again or contact the site administrator.':'The account has no Studio Desk access. Contact the site administrator.';
   }
  }catch(x){status.textContent=x.message}finally{submit.disabled=false}
 });
}
function brand(){return add(mk('div',null,'brand'),mk('span','E','logo'),add(mk('div'),mk('b','Eyiyce Studios'),mk('small','Studio Desk')))}
const modules=[
 ['Overview','◉',()=>true,overview],
 ['Projects','▣',()=>is('project-manager'),projects],
 ['Print Network','◇',()=>is('print-reviewer','publisher'),printers],
 ['Affiliate research','LINK',()=>is('affiliate-reviewer'),affiliate],
 ['Events & articles','✎',()=>is('events-editor','publisher'),editorial],
 ['Accounts archive','CSV',()=>is('accounts-viewer'),accounts],
 ['Sales & expenses','₣',()=>is('sales-manager','bookkeeper'),finance],
 ['Analytics','◔',()=>is('analyst'),analytics],
 ['Investor summary','PDF',()=>is(),investor],
 ['Review requests','★',()=>is('sales-manager'),reviews],
 ['Team access','◎',()=>is(),team],
 ['Staff audit','☷',()=>is(),audit]
];
let panel,nav,active=0,sequence=0;
function desk(){
 const side=mk('aside',null,'side');nav=mk('nav',null,'nav');nav.setAttribute('aria-label','Workspace');
 add(side,brand(),mk('p','WORKSPACE','side-label'),nav,add(mk('div',null,'safe'),mk('strong','Private workspace'),mk('p','Access follows your assigned role.')));
 panel=mk('div',null,'wrap');
 const bar=add(mk('header',null,'topbar'),mk('strong','Studio Desk','crumb'),
 add(mk('div',null,'top-right'),mk('strong',actor.email),button('Sign out',async b=>{b.disabled=true;try{await api('session',{action:'logout'});actor=null;sequence++;login()}catch{b.disabled=false;b.textContent='Retry sign-out'}})));
 app.replaceChildren(add(mk('div',null,'frame'),side,add(mk('main'),bar,panel)));
 draw(0);
}
async function draw(index){
 active=index;const id=++sequence;
 nav.replaceChildren();modules.forEach(([label,icon,allowed],i)=>{
  if(!allowed())return;
  const b=button('',()=>draw(i),'');b.setAttribute('aria-pressed',String(i===active));add(b,mk('span',icon),mk('span',label));nav.append(b)
 });
 const [title,,,run]=modules[index];
 const frame=mk('div');panel.replaceChildren(hero(title),frame);frame.append(msg('Loading…'));
 try{const content=await run();if(id===sequence)frame.replaceChildren(content)}catch(e){if(id===sequence)frame.replaceChildren(section('Connection not ready',e.message,button('Retry',()=>draw(index))))}
}
function hero(title){return add(mk('section',null,'hero'),
 add(mk('div'),mk('span','EYIYCE STUDIOS / PRIVATE WORKSPACE','kicker'),mk('h1',title),
 mk('p','Manage activity from the Eyiyce Studios website.')),
 add(mk('div',null,'hero-aside'),mk('small','SIGNED IN AS'),mk('b',role().replaceAll('-',' '))))}
function section(title,sub,...parts){return add(mk('section',null,'panel'),add(mk('header',null,'panel-head'),mk('h2',title),mk('p',sub)),...parts)}
function list(entries){return entries.length?add(mk('div',null,'list'),...entries):mk('p','No records in this view yet.','empty')}
function row(title,sub,...details){
 return add(mk('details',null,'row'),add(mk('summary',null,'row-copy'),mk('b',title),mk('small',sub)),...details);
}
function overview(){
 const cards=modules.flatMap(([label,icon,allowed],i)=>i&&allowed()?[button('',()=>draw(i),'metric')]:[]);
 let n=0;
 modules.forEach(([label,icon,allowed],i)=>{if(i&&allowed())add(cards[n++],mk('label',icon),mk('b',label))});
 return add(mk('div'),add(mk('div',null,'metrics'),...cards),section('Your workspace','Only sections you have permission to access appear here.'));
}
async function projects(){
 const {enquiries}=await api('project-inbox');
 return section('Project inbox','New enquiries from the site, newest first.',list(enquiries.map(x=>row(x.business_name||x.contact_name,[x.reference,x.status,date(x.received_at)].join(' · '),mk('p',x.contact_name+' • '+x.contact_email),mk('p',x.project_type),mk('p',x.project_brief,'record')))));
}
function tabs(values,selected,act){return add(mk('div',null,'filters'),...values.map(v=>{const b=button(v.replaceAll('_',' '),()=>act(v),v===selected?'btn primary':'btn');b.setAttribute('aria-pressed',String(v===selected));return b}))}
let printFilter='published',editorFilter='draft',span=7;
async function printers(){
 const path='printers',status=printFilter;
 const options=is('print-reviewer')?['published','pending','approved','queued','rejected']:['published','approved','queued'];
 const selector=tabs(options,status,v=>{printFilter=v;draw(active)});
 if(status==='published'){
  const result=await fetch('/print-network/businesses.json',{cache:'no-store'});
  if(!result.ok)throw Error('The live printer list is unavailable.');
  const {businesses}=await result.json();
  return section('Published printers','Listings from the public Print Network. These are not paid sales.',selector,
   list(businesses.filter(x=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x.slug)).map(x=>{
    const a=mk('a','Open public listing','plain-link');a.href='/print-network/'+x.slug+'/';
    return row(x.name,[x.town,x.region].filter(Boolean).join(' · '),a)
   })));
 }
 const {applications}=await api(path+'?status='+status);
 const rows=applications.map(x=>{
  const d=row(x.businessName||'Printer listing',[x.town,x.status,date(x.receivedAt)].filter(Boolean).join(' · '));
  const area=mk('div',null,'pad');d.append(area);
  d.addEventListener('toggle',async()=>{
   if(!d.open||area.childNodes.length)return;area.append(msg('Loading…'));
   try{
    const detail=await api(path+'/'+encodeURIComponent(x.id)), body=detail.application||detail.profile||detail;
    const profile=body.publicProfile||detail.publicProfile||{};
    const p=mk('div');add(p,mk('p',body.summary||profile?.summary||'', 'record'));
    if(is('print-reviewer')){
     for(const k of ['contactName','contactEmail','phone','whatsapp']){
      const v=body.source?.[k];if(v)p.append(mk('p',k+': '+v,'record'));
     }
     if(status==='pending')p.append(printerForm(path+'/'+encodeURIComponent(x.id),body,profile));
    }
    if(status==='approved'&&is('publisher'))p.append(action('Queue for publishing',()=>api(path+'/'+encodeURIComponent(x.id),{action:'queue',version:Number(body.version??x.version)},'PATCH')));
    if(status==='queued')p.append(msg('Queued for deployment. Not marked as published.'));
    area.replaceChildren(p);
   }catch(e){area.replaceChildren(mk('p',e.message,'error'))}
  });return d
 });
 return section('Print Network submissions','Private applications. Approval and publishing are separate.',
 selector,list(rows));
}
function printerForm(path,body,profile){
 const form=mk('form',null,'entry-form pad'),alert=mk('p',null,'error');alert.setAttribute('role','status');
 const defaults={name:body.businessName,town:body.town,website:body.source?.website,services:body.source?.services};
 for(const [name,title,max] of [['slug','Public profile URL slug',64],['name','Public business name',120],['town','Town',100],['region','Region',100],['summary','Public summary',250],['services','Services (separate with commas)',1080],['website','Public HTTPS website (optional)',500]]){
  const l=field(title,name==='website'?'url':'text',name,name!=='website');
  l.lastChild.maxLength=max;l.lastChild.value=Array.isArray(profile[name]??defaults[name])?(profile[name]??defaults[name]).join(', '):(profile[name]??defaults[name]??'');form.append(l)
 }
 if(body.source?.canPublishWhatsapp&&body.source.whatsapp){
  const l=field('Show their opted-in WhatsApp on the business page','checkbox','share',false);l.lastChild.checked=Boolean(profile.publicWhatsapp);form.append(l)
 }
 const photoFields=[];
 for(const ordinal of (body.photoPositions||[])){
  if(!Number.isInteger(ordinal)||ordinal<1||ordinal>10)continue;
  const image=mk('img');image.src=prefix+path+'/photos/'+ordinal;image.alt='Private submission image '+ordinal;image.width=120;image.loading='lazy';
  const l=field('Public photo '+ordinal+' description (blank excludes it)','text','photo'+ordinal,false);l.lastChild.maxLength=160;
  l.lastChild.value=profile.photos?.find(p=>p.ordinal===ordinal)?.alt||'';
  const f=add(mk('figure'),image,l);form.append(f);photoFields.push([ordinal,l.lastChild])
 }
 const consent=field('I confirmed the business gave separate permission to publish the selected photos','checkbox','photoConsent');form.append(consent);
 const submit=mk('button','Approve listing (does not publish)','btn primary');submit.type='submit';
 add(form,submit,alert);
 form.addEventListener('submit',async e=>{
  e.preventDefault();const q=Object.fromEntries(new FormData(form));
  const photos=photoFields.filter(([,i])=>i.value.trim()).map(([ordinal,i])=>({ordinal,alt:i.value.trim()}));
  if(photos.length<6){alert.textContent='Choose at least six photos by entering their descriptions.';return}
  submit.disabled=true;
  try{
   const publicProfile={slug:q.slug,name:q.name,town:q.town,region:q.region,summary:q.summary,services:q.services.split(',').map(x=>x.trim()).filter(Boolean),photos};
   if(q.website)publicProfile.website=q.website;if(q.share)publicProfile.publicWhatsapp=body.source.whatsapp;
   await api(path,{action:'approve',version:body.version,publicProfile,photoPermissionConfirmed:q.photoConsent==='on'},'PATCH');printFilter='approved';draw(active);
  }catch(e){alert.textContent=e.message;submit.disabled=false}
 });
 return form;
}
function action(title,send){
 const status=mk('p',null,'error');status.setAttribute('role','status');
 return add(mk('div',null,'record-actions'),button(title,async b=>{b.disabled=true;try{await send();await draw(active)}catch(e){status.textContent=e.message;b.disabled=false}},'btn primary'),status);
}
async function editorial(){
 const path='/api/studio/editorial',status=editorFilter,{drafts}=await api(path+'?status='+status);
 return section('Events and articles','Research can submit drafts, but cannot approve or publish.',
 tabs(['draft','approved','queued_for_publish','rejected'],status,v=>{editorFilter=v;draw(active)}),
 list(drafts.map(x=>{
  const a=x.draft||{},body=add(mk('div',null,'pad'),mk('p',a.summary||'','record'),mk('p',a.intro||'','record'));
  for(const s of a.sections||[]) add(body,mk('h3',s.heading||s.title||''),mk('p',s.body||s.text||'','record'));
  if(x.status==='draft'&&is('events-editor'))body.append(action('Approve draft',()=>api(path,{action:'approve',id:x.id,expectedVersion:x.version})));
  if(x.status==='approved'&&is('publisher'))body.append(action('Queue for publishing',()=>api(path,{action:'queue_publish',id:x.id,expectedVersion:x.version})));
    if(x.status==='queued_for_publish'){
   body.append(msg('Queued for deployment. Not marked as published.'));
   if(is('publisher')){
    const download=mk('a','Download approved staging file','btn plain-link');
    download.href=path+'?export='+encodeURIComponent(x.id)+'&version='+encodeURIComponent(x.version);
    body.append(download);
   }
  }
  return row(a.title||'Untitled',[x.status,date(x.updatedAt)].join(' · '),body)
 })));
}
async function finance(){
 const path='/api/studio/finance',{entries,access}=await api(path+(is('bookkeeper')?'?kind=all':'?kind=sale')),parts=[];
 if(access.sales_write||access.expense_write){
  const form=mk('form',null,'entry-form pad'),status=mk('p',null,'error');status.setAttribute('role','status');
  const k=[];if(access.sales_write)k.push(['sale','Sale']);if(access.expense_write)k.push(['expense','Expense']);
  const dateField=field('Entry date','date','entry_date');dateField.lastChild.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Douala'});
  const amount=field('Amount (FCFA)','number','amount_fcfa');amount.lastChild.min='1';amount.lastChild.step='1';
  const submit=mk('button','Record as awaiting confirmation','btn primary');submit.type='submit';
  add(form,select('Type','kind',k),field('Description','text','description'),amount,dateField,submit,status);
  let requestId=crypto.randomUUID();
  form.addEventListener('input',()=>{requestId=crypto.randomUUID()});
  form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;status.textContent='';const data=Object.fromEntries(new FormData(form));try{await api(path,{...data,amount_fcfa:Number(data.amount_fcfa),action:'record',request_id:requestId});draw(active)}catch(e){status.textContent=e.message;submit.disabled=false}});
  parts.push(form);
 }
 return section('Ledger','Actual sales and expenses only. Portfolio estimates are not included.',...parts,
 list(entries.map(x=>{
  const area=add(mk('div',null,'pad'),mk('p',x.reference||'','record'));
  if(access.confirm&&x.status==='awaiting')area.append(ledgerAction(path,x,'confirm','Payment date','date','paid_on'));
  if(access.confirm&&x.status!=='voided')area.append(ledgerAction(path,x,'void','Reason for voiding','text','reason'));
  return row(x.description,[x.kind,fcfa(x.amount_fcfa),x.status,x.entry_date].join(' · '),area)
 })));
}
function ledgerAction(path,x,act,label,type,name){
 const form=mk('form',null,'entry-form'),notice=mk('p',null,'error'),f=field(label,type,name);
 if(type==='date')f.lastChild.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Douala'});
 const b=mk('button',act==='void'?'Void record':'Confirm payment','btn');b.type='submit';
 add(form,f,b,notice);let requestId=crypto.randomUUID();form.addEventListener('input',()=>{requestId=crypto.randomUUID()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();b.disabled=true;
  try{await api(path,{action:act,entry_id:x.id,request_id:requestId,[name]:f.lastChild.value});draw(active)}
  catch(e){notice.textContent=e.message;b.disabled=false}
 });
 return form;
}
async function affiliate(){
 const area=mk('div');
 const {renderAffiliateDesk}=await import('/admin/affiliate-module.js');
 await renderAffiliateDesk(area);
 return area;
}
async function accounts(){
 const {render}=await import('/admin/accounts-module.js');
 return await render();
}
async function analytics(){
 const currentSpan=span;
 const range=tabs(['1','7','30'],String(currentSpan),v=>{span=Number(v);draw(active)});
 const traffic=mk('div',null,'pad'),shop=mk('div',null,'pad');
 const wrap=section('Site and shop activity','Aggregate traffic and checkout interest. Checkout clicks are not sales.',range,traffic,shop);
 const {renderShopMetrics}=await import('/admin/shop-metrics-module.js');
 await Promise.all([
  (async()=>{try{
   const {pageViews,visits,start,end}=await api('analytics?days='+currentSpan);
   add(traffic,mk('h3','Cloudflare Web Analytics'),mk('p','From '+date(start)+' to '+date(end)+'.'),
    add(mk('div',null,'metrics'),...[[visits,'Visits'],[pageViews,'Page views']].map(([v,k])=>add(mk('div',null,'metric'),mk('label',k),mk('b',v)))));
  }catch(e){traffic.append(msg(e.message))}})(),
  (async()=>{try{await renderShopMetrics(shop,{days:currentSpan})}catch{shop.append(msg('Shop counts are not available yet.'))}})()
 ]);
 return wrap;
}
async function investor(){
 const {summary}=await api('/api/studio/finance?kind=all&limit=1');
 const sales=summary?.sales, expenses=summary?.expenses;
 if(!Number.isSafeInteger(sales?.confirmed_fcfa)||!Number.isSafeInteger(expenses?.confirmed_fcfa))throw Error('Verified ledger totals are unavailable.');
 const cards=[[sales.confirmed_fcfa,'Confirmed receipts'],[expenses.confirmed_fcfa,'Confirmed expenses'],[sales.confirmed_fcfa-expenses.confirmed_fcfa,'Net recorded cash flow'],[sales.awaiting_fcfa,'Sales awaiting confirmation']];
 const content=add(mk('div',null,'metrics pad'),...cards.map(([value,title])=>add(mk('div',null,'metric'),mk('label',title),mk('b',fcfa(value)))));
 const note=mk('p','Based on recorded and manually confirmed FCFA entries. Excludes portfolio estimates, checkout clicks, voided entries and payments not entered. This is an internal management summary, not audited financial statements.','pad');
 return section('Investor summary','Studio Desk ledger to date, as of '+date(Date.now())+'.',content,note,add(mk('div',null,'pad print-controls'),button('Print or save as PDF',()=>window.print())));
}
function reviews(){
 const workspace=mk('div',null,'entry-form pad'), instructions=mk('a','Get your official Google review link','plain-link');
 instructions.href='https://support.google.com/business/answer/16816815';instructions.target='_blank';instructions.rel='noopener noreferrer';
 const fieldNode=field('Optional Google review link (from your Business Profile)','url','review_link',false);
 const lang=select('Message language','language',[['en','English'],['fr','Français']]);
 const output=mk('textarea');output.rows=5;output.readOnly=true;output.setAttribute('aria-label','Review request draft');
 const note=mk('p',null,'error');note.setAttribute('role','status');
 function update(){
  const raw=fieldNode.lastChild.value.trim(),u=raw&&URL.parse(raw);
  const ok=Boolean(u?.protocol==='https:'&&!u.username&&!u.password&&
    ((u.hostname==='g.page'&&u.pathname.endsWith('/review'))||(u.hostname==='search.google.com'&&u.pathname==='/local/writereview')||
     u.hostname==='maps.app.goo.gl'||(u.hostname==='www.google.com'&&u.pathname.startsWith('/maps/'))));
  note.textContent=raw&&!ok?'Use the official Google Business Profile review link. Nothing was saved.':'';
  const suffix=ok?' '+u.href:'';
  output.value=lang.lastChild.value==='fr'?'Bonjour, merci d’avoir choisi Eyiyce Studios. Si vous souhaitez partager votre expérience, votre avis honnête nous aidera à nous améliorer.'+suffix:'Hi, thank you for choosing Eyiyce Studios. If you’d like to share your experience, an honest review helps us improve.'+suffix;
 }
 fieldNode.addEventListener('input',update);lang.addEventListener('change',update);
 add(workspace,instructions,fieldNode,lang,output,button('Copy review request',async()=>{try{await navigator.clipboard.writeText(output.value);note.textContent='Copied. Nothing was sent.'}catch{output.select();note.textContent='Select and copy the draft.'}}),note);
 update();
 return section('Review requests','Ask customers after completed work regardless of how happy they were. No rewards or automatic messages.',workspace);
}

const roleChoices=['sales-manager','project-manager','print-reviewer','events-editor','affiliate-reviewer','publisher','analyst','bookkeeper','accounts-viewer'];
async function team(){
 const {staff}=await api('team'),form=mk('form',null,'entry-form pad'),status=mk('p',null,'error');status.setAttribute('role','status');
 const submit=mk('button','Save access','btn primary');submit.type='submit';
 add(form,msg('Invite your colleague in Netlify Identity first. Then copy their user ID here to assign a role.'),field('Invited user ID','text','user_id'),select('Role','role',roleChoices.map(k=>[k,k.replaceAll('-',' ')])),select('Access','access',[['active','Enable access'],['inactive','Remove access']]),submit,status);
 form.addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(form));submit.disabled=true;try{await api('team',{user_id:f.user_id,role:f.role,active:f.access==='active'});draw(active)}catch(e){status.textContent=e.message;submit.disabled=false}});
 return section('Team access','Only the owner can change roles. Staff sign in with their own email and see only the sections they can access.',form,list(staff.map(x=>row(x.email,[x.role,x.active?'Enabled':'Revoked'].join(' · '),mk('p',x.identity_id,'record')))));
}
async function audit(){
 const {staffChanges}=await api('audit');
 return section('Staff audit','Changes to workspace access. This is not a financial audit.',list(staffChanges.map(x=>row(x.active?'Access assigned':'Access revoked',[x.old_role,x.new_role,date(x.created_at)].filter(Boolean).join(' · ')))));
}
try{if(passwordFlow)login();else{actor=(await api('session')).user;desk() } }catch{login()}
