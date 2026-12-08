(function(){
  const programs=window.EYIYCE_TRAINING_PROGRAMS||[];
  const grid=document.querySelector('[data-training-grid]');
  if(!grid) return;
  const search=document.querySelector('[data-training-search]');
  const filter=document.querySelector('[data-training-filter]');
  const cats=[...new Set(programs.map(p=>p.category))].sort();
  if(filter){cats.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;filter.appendChild(o);});}
  const wa=(p)=>`https://wa.me/237673455986?text=${encodeURIComponent(`Hello Eyiyce Studios, I want to register/request a quote for ${p.title} (${p.id}). Please send me the next available dates, delivery options and quotation.`)}`;
  function render(){
    const q=(search?.value||'').trim().toLowerCase(); const c=filter?.value||'';
    const rows=programs.filter(p=>(!c||p.category===c)&&(!q||`${p.title} ${p.category} ${p.summary}`.toLowerCase().includes(q)));
    grid.innerHTML=rows.length?rows.map(p=>`<article class="training-card"><div class="training-card-media"><img src="${p.image}" alt="${p.title} training at Eyiyce Studios" loading="lazy"></div><div class="training-card-body"><span class="training-chip">${p.category}</span><h3>${p.title}</h3><p>${p.summary}</p><div class="training-meta"><span>⏱ ${p.duration}</span><span>🎓 Quote on request</span></div><div class="training-card-actions"><a class="training-view" href="training/${p.slug}.html">View programme</a><a class="training-wa" target="_blank" rel="noopener" href="${wa(p)}">WhatsApp</a></div></div></article>`).join(''):'<div class="training-empty"><strong>No programme matches your search.</strong><br>Try another keyword or category.</div>';
  }
  search?.addEventListener('input',render); filter?.addEventListener('change',render); render();
})();
