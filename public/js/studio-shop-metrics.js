const events=new Set(['cart_add','checkout_intent']);

export function shopPrivacyRequested() {
  const n=globalThis.navigator;
  const dnt=n?.doNotTrack??globalThis.doNotTrack??n?.msDoNotTrack;
  return n?.globalPrivacyControl===true || dnt==='1' || dnt==='yes';
}

export function createShopTracker({
  fetchImpl=(...args)=>globalThis.fetch(...args),now=()=>Date.now(),privacy=shopPrivacyRequested
}={}) {
  const recent=new Map();
  return async event=>{
    if (!events.has(event) || privacy()) return;
    const time=now(), last=recent.get(event);
    if (last!==undefined && time-last<750) return;
    recent.set(event,time);
    try {
      await fetchImpl('/api/studio/shop-metrics',{
        method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'omit',referrerPolicy:'no-referrer',mode:'same-origin',
        cache:'no-store',redirect:'error',keepalive:true,body:JSON.stringify({event})
      });
    }catch{ /* Metrics are never part of the cart or checkout operation. */ }
  };
}

export const trackShopMetric=createShopTracker();
