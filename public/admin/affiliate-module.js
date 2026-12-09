const path='/api/studio/affiliate';
const firstPartyHosts=new Set(['www.shipito.com','www.namecheap.com','help.impact.com','www.hostinger.com']);
const labels={draft:'Draft',shortlist:'Shortlisted for follow-up',hold:'On hold',dismiss:'Dismissed'};
const reviewChoices=[['shortlist','Shortlist'],['hold','Hold'],['dismiss','Dismiss']];

function el(doc,tag,text,className) {
  const node=doc.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (className) node.className=className;
  return node;
}

function untagged(value) {
  try {
    const url=new URL(value);
    if(url.protocol==='https:' && firstPartyHosts.has(url.hostname) && !url.port && !url.username && !url.password && !url.search && !url.hash) return url.href;
  } catch { /* Omit invalid sources. */ }
  return null;
}

export async function renderAffiliateDesk(container,{fetchImpl=globalThis.fetch}={}) {
  const doc=container.ownerDocument;
  const panel=el(doc,'section',undefined,'panel');
  const header=el(doc,'header',undefined,'panel-head');
  header.append(
    el(doc,'h2','Affiliate opportunities'),
    el(doc,'p','Review first-party evidence and shortlist ideas privately. Nothing here enrolls, publishes, or creates an affiliate link.'),
  );
  const body=el(doc,'div',undefined,'pad');
  const status=el(doc,'p','Loading affiliate opportunities.');
  status.setAttribute('role','status');
  body.append(status);
  panel.append(header,body);
  container.replaceChildren(panel);
  const init={credentials:'same-origin',cache:'no-store',redirect:'error'};
  let data;
  try {
    const response=await fetchImpl(path,init);
    if(!response.ok) throw new Error('unavailable');
    data=await response.json();
    if(!data.ok || !Array.isArray(data.opportunities)) throw new Error('invalid');
  } catch {
    status.textContent='Affiliate opportunities are unavailable.';
    return;
  }
  status.textContent=!data.review_available
    ?'Private review storage is unavailable. Listed as drafts; saved decisions cannot be loaded.'
    :data.can_review
    ?'Review decisions stay in Studio Desk. Shortlisting is not approval to publish or enroll.'
    :'Read-only view. Only an authorized reviewer can save a decision.';
  for(const row of data.opportunities) {
    const item=el(doc,'article',undefined,'panel');
    const content=el(doc,'div',undefined,'pad');
    const decision=el(doc,'p',labels[row.status]??labels.draft);
    decision.setAttribute('aria-live','polite');
    content.append(
      el(doc,'h3',row.name),
      el(doc,'p',row.priority+' · Sources checked '+row.checked_on),
      decision,
      el(doc,'p',row.summary),
      el(doc,'p',row.cameroon),
      el(doc,'p','Before use: '+row.review_next),
    );
    const sources=el(doc,'ul');
    if(Array.isArray(row.sources)) for(const source of row.sources) {
      const href=untagged(source.url);
      if(!href) continue;
      const li=el(doc,'li');
      const link=el(doc,'a',source.label);
      link.href=href;
      link.target='_blank';
      link.rel='noopener noreferrer';
      li.append(link);
      sources.append(li);
    }
    content.append(sources);
    if(row.preview) {
      const preview=el(doc,'details');
      preview.append(
        el(doc,'summary','Draft copy (not published)'),
        el(doc,'p',row.preview),
        el(doc,'p','Draft disclosure: '+row.disclosure),
      );
      content.append(preview);
    }
    if(data.can_review) {
      const controls=el(doc,'div',undefined,'actions');
      const feedback=el(doc,'p');
      feedback.setAttribute('role','status');
      const buttons=reviewChoices.map(([value,label])=>{
        const button=el(doc,'button',label);
        button.type='button';
        button.setAttribute('aria-label',label+' '+row.name);
        button.setAttribute('aria-pressed',String(row.status===value));
        button.addEventListener('click',async()=>{
          for(const b of buttons) b.disabled=true;
          feedback.textContent='Saving private review decision…';
          try {
            const response=await fetchImpl(path,{
              ...init,method:'POST',headers:{'content-type':'application/json'},
              body:JSON.stringify({id:row.id,decision:value}),
            });
            if(!response.ok) throw new Error('unavailable');
            const saved=await response.json();
            if(!saved.ok || saved.id!==row.id || saved.status!==value) throw new Error('invalid');
            decision.textContent=labels[value];
            for(const [index,b] of buttons.entries()) b.setAttribute('aria-pressed',String(reviewChoices[index][0]===value));
            feedback.textContent='Saved privately.';
          } catch {
            feedback.textContent='Could not save the review decision. Please try again.';
          } finally {
            for(const b of buttons) b.disabled=false;
          }
        });
        return button;
      });
      controls.append(...buttons);
      content.append(controls,feedback);
    }
    item.append(content);
    body.append(item);
  }
}
