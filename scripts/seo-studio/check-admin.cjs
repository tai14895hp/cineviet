const express=require('express'),assert=require('node:assert/strict'),fs=require('fs');
const {chromium}=require('playwright');
const app=express();
let role;
app.use((req,res,next)=>{if(role)req.user={role,id:'test',mfa_enabled:true,email_verified:true};next()});
app.use('/api',require('../../src/routes/apiRoutes'));
const html=fs.readFileSync('public/admin.html','utf8');
app.get('/',(req,res)=>res.send(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<link[^>]+>/gi,'')
 +'<script>window.API={request:path=>fetch(path).then(r=>r.json())}</script><script src="/js/admin-seo.js"></script>'));
app.use('/js',express.static('public/js'));
const server=app.listen(0,'127.0.0.1',async()=>{
  let browser;
  try {
    const base='http://127.0.0.1:'+server.address().port;
    for(const [user,code] of [[null,401],['user',403],['admin',200]]){
      role=user;
      const res=await fetch(base+'/api/admin/seo-studio');
      assert.equal(res.status,code);
      await res.text();
    }
    browser=await chromium.launch({channel:'chrome'});
    const p=await browser.newPage();
    p.setDefaultTimeout(6000);
    await p.goto(base,{waitUntil:'domcontentloaded'});
    await p.locator('[data-tab=tab-seo]').click();
    await p.locator('#seo-cards button').nth(2).click();
    await p.locator('#seo-list summary').first().click();
    assert.match(await p.locator('#seo-list details').first().innerText(),/Mô tả gốc/);
    await p.locator('#seo-next').click();
    assert.match(await p.locator('#seo-page').innerText(),/Trang 2/);
    await p.locator('#seo-query').fill('36 ke doat mang');
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#seo-export').click()]);
    assert.match(fs.readFileSync(await download.path(),'utf8'),/36-ke-doat-mang/);
    console.log('PASS admin access, filters, comparison, paging, CSV');
  } catch(e){console.error(e);process.exitCode=1}
  finally{await browser?.close();server.close();process.exit(process.exitCode||0)}
});
