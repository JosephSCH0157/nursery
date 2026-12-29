// Test the synchronized Nursery bundle in a disposable origin, with no provider traffic.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const rates = [80,120,160,200,260];
const root = path.resolve(__dirname,"../../nursery/public/anvil");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ serviceWorkers:"block" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.context().route("**/*", route => {
      const url = new URL(route.request().url());
      const file = path.resolve(root, "."+url.pathname);
      return url.host === "fixture.test" && file.startsWith(root + path.sep)
        && /\.(js|css|html|woff2)$/.test(file) && fs.existsSync(file)
        ? route.fulfill({path:file}) : route.abort();
    });
    await page.goto("https://fixture.test/teleprompter_pro.html");
    const boot = async () => {
      await page.waitForFunction(() => !!window.renderScript && !!window.setScrollMode);
      await page.waitForTimeout(900);
      await page.evaluate(() => {
        window.renderScript("one two three four five six seven eight\n\n".repeat(200));
        window.setScrollMode("timed");
      });
      await page.waitForTimeout(600);
    };
    const intent = enabled => page.evaluate(enabled => {
      window.__tpStore.set("session.phase","live");
      window.dispatchEvent(new CustomEvent("tp:auto:intent",{detail:{enabled,reason:"user"}}));
    },enabled);
    const speed = async wpm => {
      await page.locator("#wpmTarget").fill(String(wpm),{timeout:3000});
      await page.locator("#wpmTarget").blur();
    };
    async function measure(label,wpm) {
      await page.waitForTimeout(250);
      const reading = await page.evaluate(async () => {
        const script = document.getElementById("script");
        const viewer = document.getElementById("viewer");
        const height = script.getBoundingClientRect().height;
        const words = script.innerText.trim().split(/\s+/).length;
        const t = performance.now(), y = viewer.scrollTop;
        await new Promise(resolve => setTimeout(resolve,2000));
        const rate = (viewer.scrollTop-y)*1000/(performance.now()-t);
        return { rate, height, words, configured: window.__tpStore.get("wpmTarget") };
      });
      assert.equal(reading.words,1600);
      assert.ok(reading.height>0);
      assert.equal(reading.configured,wpm);
      const seconds = reading.height / reading.rate;
      console.log(label,wpm,reading.rate.toFixed(2),"px/s",seconds.toFixed(1),"s projected");
      assert.ok(Math.abs(seconds*wpm/96000-1)<0.05,"outside 5% tolerance");
    }
    for (const wpm of rates) {
      await boot();
      assert.deepEqual(await page.locator("#scrollMode option").allTextContents(),["Timed","ASR (enable mic to use)","Manual"]);
      await speed(wpm);
      await intent(true);
      await measure("start",wpm);
      if (wpm!==260) await page.reload();
    }
    for (const wpm of rates) {
      await speed(wpm);
      await measure("live",wpm);
    }
    await intent(false);
    await page.waitForTimeout(150);
    const position = () => page.locator("#viewer").evaluate(el=>el.scrollTop);
    const paused = await position();
    await page.waitForTimeout(500);
    assert.equal(await position(),paused);
    await intent(true);
    await measure("resume",260);
    await page.evaluate(()=>window.setScrollMode("step"));
    await page.waitForTimeout(200);
    const manual = await position();
    assert.ok(manual>=paused);
    await page.waitForTimeout(300);
    assert.equal(await position(),manual);
    await page.evaluate(()=>window.setScrollMode("timed"));
    await intent(true);
    await measure("return",260);
    await page.reload();
    await boot();
    assert.equal(await page.locator("#wpmTarget").inputValue(),"260");
    const popup = page.waitForEvent("popup",{timeout:5000});
    await page.evaluate(()=>window.__tpDisplay.openDisplay());
    const display = await popup;
    await display.waitForFunction(()=>typeof window.__tpDisplayHandleRemote === "function");
    await page.evaluate(()=>window.sendToDisplay({type:"tp:script",rawText:"one two three four five six seven eight\n\n".repeat(200)}));
    await display.waitForFunction(()=>document.getElementById("wrap")?.scrollHeight>5000);
    await intent(true);
    for (const wpm of [80,260]) {
      await speed(wpm);
      await page.waitForTimeout(2200);
      await intent(false);
      await display.waitForTimeout(500);
      const ratio = el=>el.scrollTop/(el.scrollHeight-el.clientHeight);
      const main = await page.locator("#viewer").evaluate(ratio);
      const mirror = await display.locator("#wrap").evaluate(ratio);
      console.log("mirror",wpm,main,mirror);
      assert.ok(mirror>0 && Math.abs(main-mirror)<0.001);
      await intent(true);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error);process.exitCode=1; });
