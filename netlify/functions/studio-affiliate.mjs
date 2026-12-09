import { authorizeStudio, json, studioSql, tinyJson } from '../shared/studio-auth.mjs';

export const config = { path: '/api/studio/affiliate' };

const checked = '2026-12-09';
const opportunities = [
  {
    id:'shipito', name:'Shipito', priority:'Start here', checked_on:checked,
    summary:'Shipito publishes a U.S.-to-Cameroon forwarding route. Its direct affiliate program rewards the first qualifying shipment, not registration on its own.',
    cameroon:'Shipping is documented for Cameroon. Eyiyce’s current dashboard link and available payout method are not confirmed here.',
    review_next:'Confirm the existing link and payout options in the affiliate dashboard. Do not open or generate a tagged link from this desk.',
    preview:'Buying from a U.S. store that does not ship to Cameroon? Check the parcel dimensions, forwarding charges, service fees, and possible duties before you order.',
    disclosure:'If you sign up through our affiliate link and make a qualifying shipment, Eyiyce Studios may earn a commission.',
    sources:[
      {label:'Shipito: Affiliate program',url:'https://www.shipito.com/en/shipito-affiliates'},
      {label:'Shipito: Shipping to Cameroon',url:'https://www.shipito.com/en/buy-from-US-ship-to-Cameroon'},
      {label:'Shipito: Shipping calculator (no referral)',url:'https://www.shipito.com/en/shipping-calculator'},
      {label:'Shipito: Branding and affiliate FAQ',url:'https://www.shipito.com/en/help/faq/affiliate-faq'},
    ],
  },
  {
    id:'namecheap', name:'Namecheap via Impact', priority:'Agency fit', checked_on:checked,
    summary:'The program covers eligible first purchases by new customers through an approved affiliate link. Existing client renewals and purchases by the affiliate or its agents do not qualify.',
    cameroon:'Impact lists Cameroon as a supported bank location for XAF. Merchant acceptance and account-specific payouts are not guaranteed.',
    review_next:'Confirm merchant approval requirements and payout eligibility. Check the official terms before adding any referral to a client-facing guide.',
    preview:'A simple .com and .org renewal checklist for Cameroon businesses: know who owns the domain, who receives expiry notices, and which payment method funds auto-renewal.',
    disclosure:'Eyiyce Studios may earn a commission if you use an affiliate link to make a qualifying purchase.',
    sources:[
      {label:'Namecheap: Affiliate program (no referral)',url:'https://www.namecheap.com/affiliates/'},
      {label:'Namecheap: Terms and commission eligibility',url:'https://www.namecheap.com/legal/affiliate-program/affiliate-agreement/'},
      {label:'Impact: Supported bank locations and currencies',url:'https://help.impact.com/other/reference-documentation/supported-currencies-and-timezones'},
    ],
  },
  {
    id:'hostinger', name:'Hostinger Affiliate', priority:'Lower priority', checked_on:checked,
    summary:'Hostinger documents affiliate commissions on eligible initial purchases. The official agreement has a conversion requirement and payout minimums; this is separate from its Agency Partner program.',
    cameroon:'Acceptance for a Cameroon-based affiliate and an available payout method are not confirmed.',
    review_next:'Confirm affiliate acceptance and payout options for Cameroon. Do not use the separate agency program as evidence of affiliate acceptance.',
    preview:null,
    disclosure:null,
    sources:[
      {label:'Hostinger: Affiliate program (no referral)',url:'https://www.hostinger.com/affiliates'},
      {label:'Hostinger: Affiliate agreement',url:'https://www.hostinger.com/legal/affiliate-program-agreement'},
    ],
  },
];
const ids = new Set(opportunities.map(entry=>entry.id));
const decisions = new Set(['shortlist','hold','dismiss']);
const readPermission = 'affiliate:read';
const writePermission = 'affiliate:approve';
const actor = value => value && typeof value.id === 'string' && /^[A-Za-z0-9@._:-]{1,120}$/.test(value.id);
const problem = (status,error,headers) => json({ok:false,error},status,headers);

export function createAffiliateStore(sql) {
  return {
    async list() {
      return sql.query('SELECT opportunity_id, decision FROM studio_desk.list_affiliate_reviews()',[]);
    },
    async save({id,decision,actor}) {
      return sql.query(
        'SELECT studio_desk.save_affiliate_review($1::text,$2::text,$3::text)',
        [id,decision,actor],
      );
    },
  };
}

const defaultStore=async()=>createAffiliateStore(await studioSql());

export function createAffiliateHandler({authorize=authorizeStudio,store=defaultStore}={}) {
  return async(request,context)=>{
    const url=new URL(request.url);
    const {method}=request;
    if (method!=='GET' && method!=='POST') return problem(405,'Method not allowed.',{Allow:'GET, POST'});
    const origin=request.headers.get('origin');
    const site=request.headers.get('sec-fetch-site');
    if ((origin && origin!==url.origin) || (method==='POST' && (origin!==url.origin || (site && site!=='same-origin')))) {
      return problem(403,'Not authorized.');
    }
    try {
      if (method==='GET') {
        if (!actor(await authorize(request,readPermission,context))) return problem(403,'Not authorized.');
        if (url.search) return problem(400,'Unexpected affiliate query.');
        let review_available=false;
        let saved = new Map();
        try {
          const rows=await (await store()).list();
          saved=new Map(rows.filter(row=>ids.has(row.opportunity_id)&&decisions.has(row.decision)).map(row=>[row.opportunity_id,row.decision]));
          review_available=true;
        } catch {
          // Research remains readable even when private decision storage has not been enabled.
        }
        const can_review=review_available && Boolean(actor(await authorize(request,writePermission,context)));
        return json({ok:true,review_available,can_review,opportunities:opportunities.map(entry=>({...entry,status:saved.get(entry.id)??'draft'}))});
      }
      const user=await authorize(request,writePermission,context);
      if (!actor(user)) return problem(403,'Not authorized.');
      if (url.search) return problem(400,'Unexpected affiliate query.');
      const data=await tinyJson(request,256);
      if (!data || Object.keys(data).length!==2 || !ids.has(data.id) || !decisions.has(data.decision)) {
        return problem(400,'Invalid affiliate review.');
      }
      await (await store()).save({id:data.id,decision:data.decision,actor:user.id});
      return json({ok:true,id:data.id,status:data.decision});
    } catch {
      return problem(503,'Affiliate desk is temporarily unavailable.');
    }
  };
}

export default createAffiliateHandler();
