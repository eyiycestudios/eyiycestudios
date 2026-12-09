// Run from the repository root: node qa/site-layout.browser.cjs [--smoke]
// Requires Playwright plus a Chromium installation (or set EYIYCE_BROWSER_CHANNEL).
const { chromium } = require(process.env.EYIYCE_PLAYWRIGHT_MODULE || 'playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(process.cwd(), 'public');
const nav = ['index','service','pricing','portfolio','business_feed','christmas-bonus','contact','events','event-biztech-conf-online-2026','christmas-calendars'];
const fits = values => values.every(([offset, content]) => content <= offset+1);
const dimensions = locator => locator.evaluateAll(nodes => nodes.filter(e=>e.offsetWidth>0).map(e=>[e.clientWidth,e.scrollWidth]));
const assertContrast = bg => {
  const rgb=bg.match(/\d+/g).slice(0,3).map(n=>+n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  const luminance = .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  assert.ok(1.05/(luminance+.05) >= 4.5, 'White contact button text must meet 4.5:1 contrast');
};
async function check(browser, name, width) {
  const page = await browser.newPage({viewport:{width,height:800}});
  try {
    await page.route(/^https?:/, route => route.abort());
    await page.goto(pathToFileURL(path.join(root,name+'.html')).href,{waitUntil:'domcontentloaded'});
    const [client, documentWidth] = await page.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth]);
    assert.ok(documentWidth<=client+1, name+' at '+width+'px overflowed to '+documentWidth+'px');
    if (width<=390 && name==='index') {
      assert.ok(fits(await dimensions(page.locator('.section-header h2'))),'Home section title should fit');
      assert.ok(fits(await dimensions(page.locator('.carousel-item.active h2'))),'Home hero title should fit');
      assert.ok(fits(await dimensions(page.locator('.counters h2'))),'Home counters should fit their columns');
      await page.locator('.studio-header .navbar-toggler').click();
      assert.ok(await page.locator('#studioMainMenu').isVisible(),'The mobile menu should open');
      assert.ok(await page.locator('#studioMainMenu a[href="events.html"]').isVisible(),'Events remains available from the mobile menu');
    }
    if (width<=390 && name==='business_feed') {
      assert.ok(fits(await dimensions(page.locator('.about-content h2'))),'Business Feed headings should stay in their content cards');
    }
    if (name==='contact') {
      const button=page.locator('.contact .form button[type=submit]');
      const bg=await button.evaluate(e=>getComputedStyle(e).backgroundColor);
      assertContrast(bg);
    }
    if (name==='christmas-bonus') {
      assert.ok(await page.getByText('99,000 FCFA',{exact:true}).first().isVisible(),'Christmas offer retains the package price');
    }
    if (name==='events') {
      assert.ok(await page.getByRole('heading',{name:'Business events in Cameroon'}).isVisible(),'Events intro slider retains its first slide');
    }
  } finally { await page.close(); }
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.EYIYCE_BROWSER_CHANNEL||undefined,headless:true});
 try {
   const matrix=process.argv.includes('--smoke')?[['index',320],['business_feed',320],['contact',390]]: [320,390,768,1280].flatMap(width=>nav.map(name=>[name,width]));
   const failures=[];
   for(let i=0;i<matrix.length;i+=3) {
     const results=await Promise.allSettled(matrix.slice(i,i+3).map(([name,width])=>check(browser,name,width)));
     for(const [k,r] of results.entries()) if(r.status==='rejected') failures.push(matrix[i+k].join('@')+': '+r.reason.message);
   }
   if(failures.length) throw new Error(failures.join('\n'));
   console.log('Site layouts verified: '+matrix.length+' page and viewport combinations.');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e.message); process.exitCode=1;});
