// Run from apps/nursery after build. No server or external requests.
import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const files = new Map(["forge-home.html","privacy/index.html","terms/index.html","beta/index.html","beta/thanks.html","forge-public.css","forge-favicon.png","_redirects"].map(file=>{
  const bytes=readFileSync("dist/"+file);
  assert.ok(bytes.equals(readFileSync("public/"+file)),file+" differs from source");
  return ["/"+file,bytes];
}));
const rules=files.get("/_redirects").toString().trim().split(/\r?\n/).map(line=>line.trim().split(/\s+/));
const edge="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser=await chromium.launch(existsSync(chromium.executablePath()) ? {} : {executablePath:edge});
try {
  for (const width of [375,1280]) {
    const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block"});
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      const file=rules.find(([path])=>path===url.pathname)?.[1] ?? url.pathname;
      if(url.origin!=="https://fixture.invalid" || !files.has(file))return route.abort();
      return route.fulfill({body:files.get(file),contentType:file.endsWith(".css")?"text/css":file.endsWith(".png")?"image/png":"text/html;charset=utf-8"});
    });
    for(const path of ["/","/beta","/beta/thanks","/privacy","/terms"]) {
      for (const [name,target] of [["Privacy Policy","/privacy"],["Terms of Service","/terms"]]) {
        await page.goto("https://fixture.invalid"+path);
        assert.ok(await page.getByRole("heading",{level:1}).isVisible());
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,path+" overflow");
        const link=page.getByRole("link",{name,exact:true}).first();
        await link.focus();
        await page.keyboard.press("Enter");
        await page.waitForURL("https://fixture.invalid"+target);
        await page.getByRole("heading",{name,level:1}).waitFor();
      }
      console.log(width,path,"passed");
    }
    await page.close();
  }
} finally {await browser.close()}
