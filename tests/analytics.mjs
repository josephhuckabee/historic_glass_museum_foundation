// Use the real site files behind an intercepted HTTPS origin. No network pass-through.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const origin = "https://historicalglassmuseum.com";
const script = fs.readFileSync("privacy-controls.js", "utf8");
assert.match(script, /const clarityId = "zzjum40ywa";/);
assert.match(script, /const measurementId = "G-F1DEYR1GXE";/);
const approved = script.replace("gaApproved = false", "gaApproved = true")
  .replace("clarityApproved = false", "clarityApproved = true")
  .replace("strictMaskingConfirmed = false", "strictMaskingConfirmed = true");
const publicPages = fs.readdirSync(".").filter(name=>name.endsWith(".html") && !name.startsWith("google"));
const headers = Object.fromEntries([...fs.readFileSync(".htaccess","utf8")
  .matchAll(/Header always set ([\w-]+) "([^"]+)"/g)].map(([,name,value])=>[name,value]));
assert.equal(headers["X-Content-Type-Options"],"nosniff");
assert.equal(headers["X-Frame-Options"],"SAMEORIGIN");
assert.equal(headers["Referrer-Policy"],"strict-origin-when-cross-origin");
assert.equal(headers["Permissions-Policy"],"camera=(), microphone=(), geolocation=()");
// Exercise the local report-only policy as enforced in an isolated browser only.
const csp = headers["Content-Security-Policy-Report-Only"];
assert.match(csp,/object-src 'none'/);
assert.doesNotMatch(csp,/unsafe-inline|unsafe-eval/);
const browser = await chromium.launch();
const errors = [];
async function fixture(source = approved, width = 390, colorScheme = "dark", enforceCsp = false) {
  const context = await browser.newContext({viewport:{width,height:800}, colorScheme, serviceWorkers:"block"});
  const vendors = [];
  const maps = [];
  context.on("page", p => {
    p.setDefaultTimeout(4000);
    p.on("pageerror", e => errors.push(e.message));
    p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  });
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname === "www.google.com" && url.pathname === "/maps") {
      maps.push(url.href);
      return route.fulfill({contentType:"text/html", body:"<title>Map</title>"});
    }
    if (![origin, "http://localhost:8091", "https://preview.github.io", "https://www.historicalglassmuseum.com"].includes(url.origin)) {
      vendors.push(url.hostname);
      const req = route.request();
      if (req.method() !== "GET" || req.postData() || req.headers().referer)
        errors.push("Unexpected request body, method or referrer on vendor script");
      if (!["https://www.clarity.ms/tag/zzjum40ywa", "https://www.googletagmanager.com/gtag/js?id=G-F1DEYR1GXE"].includes(url.href))
        errors.push("Unexpected external URL: "+url.origin);
      return route.fulfill({contentType:"application/javascript", body:""});
    }
    const file = decodeURIComponent(url.pathname.slice(1)) || "index.html";
    if (file === "privacy-controls.js") return route.fulfill({contentType:"application/javascript",body:source});
    if (file.endsWith(".mp4") || file.endsWith(".pdf")) return route.fulfill({status:204});
    assert.ok(path.resolve(file).startsWith(process.cwd()+path.sep) && fs.existsSync(file), file);
    if (enforceCsp && file.endsWith(".html"))
      return route.fulfill({path:file,headers:{"Content-Security-Policy":csp}});
    return route.fulfill({path:file});
  });
  const page = await context.newPage();
  return {context,page,vendors,maps};
}

const events = p => p.evaluate(() => (window.dataLayer || []).filter(a=>a[0]==="event").map(a=>a[1]));
const click = (p, selector) => p.locator(selector).first().evaluate(el=>el.click());
const noNavigation = p => p.evaluate(()=>document.addEventListener("click", e=>{if(e.target.closest("a"))e.preventDefault()}));
async function audit(page) {
  if (!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:"node_modules/axe-core/axe.min.js"});
  const {violations,overflow} = await page.evaluate(async()=>({
    violations:(await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}}))
      .violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),
    overflow:document.documentElement.scrollWidth - innerWidth
  }));
  assert.deepEqual(violations, []);
  assert.equal(overflow, 0);
}

try {
  for (const [source,enforced] of [[script,true],[approved,false]]) {
    const {context,page,vendors} = await fixture(source,390,"light",enforced);
    for (const file of publicPages) {
      await page.goto(origin+"/"+file);
      assert.equal(await page.locator('script[src^="privacy-controls.js"], script[src^="/privacy-controls.js"]').count(),1);
      assert.equal(await page.locator(".privacy-manage").count(),1);
      assert.equal(await page.evaluate(()=>!!(window.gtag || window.dataLayer || window.clarity)),false);
      assert.deepEqual(vendors,[],file);
    }
    if (!enforced) {
      await page.locator('section [data-choice="reject"]').click();
      for (const file of publicPages) {
        await page.goto(origin+"/"+file);
        assert.equal(await page.locator("section.privacy-box").isVisible(),false);
        assert.deepEqual(vendors,[],file);
      }
    }
    assert.deepEqual(await context.cookies(),[]);
    await context.close();
  }
  console.log(publicPages.length,"pages passed local CSP simulation, pre-consent and rejection checks");
  for (const [url,source] of [[origin,script],["http://localhost:8091",approved],
    ["https://preview.github.io",approved],["https://www.historicalglassmuseum.com",approved]]) {
    const {context,page,vendors} = await fixture(source);
    await page.goto(url);
    await page.locator(".privacy-manage").click();
    assert.equal(await page.locator("#museum-preferences input").count(),0);
    assert.equal(await page.locator(".privacy-box[data-clarity-mask]:not(dialog)").count(),0);
    await audit(page);
    assert.deepEqual(vendors,[]);
    await page.goto(url+"/privacy.html#privacy-choices");
    await page.locator(".privacy-action").click();
    await page.locator("#museum-preferences a").click();
    assert.equal(await page.locator("#museum-preferences").isVisible(),false);
    await context.close();
  }
  console.log("Disabled release and excluded origins passed");

  {
    const {context,page,vendors} = await fixture();
    await page.goto(origin);
    await page.evaluate(()=>{ window.gtag=()=>{}; window.clarity=()=>{}; });
    await page.locator('[data-choice="accept"]').click();
    assert.deepEqual(vendors,[]);
    assert.deepEqual(await events(page),[]);
    await context.close();
  }
  {
    const {context,page,vendors} = await fixture(script);
    await page.goto(origin);
    const toggle = page.locator(".nav-toggle");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    await page.keyboard.press("Escape");
    assert.equal(await toggle.getAttribute("aria-expanded"),"false");
    await page.goto(origin+"/gallery.html");
    const thumb = page.locator("[data-gallery-src]").first();
    await thumb.press("Enter");
    await page.locator("[data-gallery-lightbox][open]").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.activeElement===document.querySelector("[data-gallery-src]"));
    await page.goto(origin+"/support-us.html#membership");
    assert.equal(await page.locator("details#membership").evaluate(el=>el.open),true);
    await page.goto(origin+"/newsletter.html");
    const viewer=page.locator("[data-newsletter-viewer]");
    const issues=page.locator("[data-newsletter-url]");
    const initial=page.locator("[data-newsletter-url][aria-pressed=true]");
    const checkIssue=async button=>{
      const date=(await button.innerText()).trim();
      const archive=page.locator("#chronological-newsletters").getByRole("link",{name:date,exact:true});
      assert.equal(await viewer.getAttribute("src"),await archive.getAttribute("href"),date);
      assert.equal(await viewer.getAttribute("title"),date+" newsletter");
      assert.equal(await page.locator("[data-newsletter-heading]").innerText(),date);
      assert.equal(await button.getAttribute("aria-pressed"),"true");
      assert.equal(page.url(),origin+"/newsletter.html");
    };
    await checkIssue(initial);
    for(const issue of (await issues.all()).reverse()){
      await issue.click();
      await checkIssue(issue);
    }
    await page.goto(origin+"/membership-application.html");
    await page.fill("#member-name","Example Only");
    await page.emulateMedia({media:"print"});
    assert.ok(await page.locator("#member-name").isVisible());
    assert.equal(await page.locator(".privacy-manage").isVisible(),false);
    assert.deepEqual(vendors,[]);
    await context.close();
  }
  console.log("Existing tag guards, menu, lightbox, membership, newsletter and print layout passed");

  for (const source of [
    approved.replace('clarityId = "zzjum40ywa"', 'clarityId = ""'),
    approved.replace("clarityApproved = true", "clarityApproved = false"),
    approved.replace("strictMaskingConfirmed = true", "strictMaskingConfirmed = false")
  ]) {
    const {context,page,vendors} = await fixture(source);
    await page.goto(origin);
    assert.equal(await page.locator("#allow-clarity").count(),0);
    await page.locator('[data-choice="accept"]').click();
    assert.deepEqual(vendors,["www.googletagmanager.com"]);
    await context.close();
  }
  {
    const {context,page,vendors} = await fixture();
    await page.addInitScript(()=>Object.defineProperty(window,"localStorage",{get(){throw new Error("blocked")}}));
    await page.goto(origin);
    await page.locator('[data-choice="accept"]').click();
    assert.deepEqual(vendors,[]);
    assert.deepEqual(await events(page),[]);
    await context.close();
  }
  {
    const {context,page,vendors} = await fixture();
    await page.goto(origin);
    await page.locator("section [data-preferences]").click();
    await page.check("#allow-clarity");
    await page.locator('[data-choice="save"]').click();
    assert.deepEqual(vendors,["www.clarity.ms"]);
    assert.deepEqual(await events(page),[]);
    await page.addScriptTag({content:approved});
    await page.locator(".privacy-manage").click();
    await page.locator('[data-choice="save"]').click();
    assert.equal(await page.locator('script[src*="clarity.ms/"]').count(),1);
    assert.deepEqual(vendors,["www.clarity.ms"]);
    await page.evaluate(()=>{
      document.cookie="_clck=test; Secure; Path=/";
      document.cookie="_clsk=test; Secure; Path=/";
      window.clarity=(command,settings)=>sessionStorage.setItem("revocation",JSON.stringify([command,settings]));
    });
    await page.locator(".privacy-manage").click();
    await page.uncheck("#allow-clarity");
    await Promise.all([page.waitForNavigation(),page.locator('[data-choice="save"]').click()]);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("revocation"))),
      ["consentv2",{ad_Storage:"denied",analytics_Storage:"denied"}]);
    assert.equal((await context.cookies()).some(c=>["_clck","_clsk"].includes(c.name)),false);
    assert.deepEqual(vendors,["www.clarity.ms"]);
    await context.close();
  }
  {
    const {context,page,vendors} = await fixture();
    await page.goto(origin+"/gallery.html");
    await page.evaluate(()=>document.body.append(document.createElement("form")));
    await page.locator('[data-choice="accept"]').click();
    assert.deepEqual(vendors,["www.googletagmanager.com"]);
    await page.goto(origin+"/gallery.html",{referer:origin+"/contact-us.html"});
    assert.deepEqual(vendors,["www.googletagmanager.com","www.googletagmanager.com"]);
    await context.close();
  }
  console.log("Missing ID, masking gate, blocked storage and independent Clarity choice passed");

  for (const [width,scheme] of [[320,"light"],[1280,"dark"]]) {
    const {context,page,vendors,maps} = await fixture(approved,width,scheme);
    await page.goto(origin);
    await audit(page);
    assert.deepEqual(vendors,[]);
    assert.deepEqual(maps,[]);
    await page.locator("[data-load-map]").click();
    await page.waitForSelector(".map-embed");
    assert.equal(maps.length,1);
    const key = k => page.keyboard.press(k);
    const focus = selector => page.locator(selector).evaluate(el=>document.activeElement===el);
    await page.locator('[data-choice="accept"]').focus();
    await key("Tab");
    assert.ok(await focus('section [data-choice="reject"]'));
    await key("Tab");
    await key("Enter");
    assert.ok(await focus("#preferences-title"));
    await audit(page);
    assert.equal(await page.locator("dialog input:checked").count(),0);
    await key("Escape");
    assert.ok(await focus("section [data-preferences]"));
    await key("Shift+Tab");
    await key("Space");
    await page.reload();
    assert.deepEqual(vendors,[]);
    assert.equal(await page.locator("section.privacy-box").isVisible(),false);
    await page.locator(".privacy-manage").focus();
    await key("Enter");
    await key("Tab");
    assert.ok(await focus("#allow-ga"));
    await key("Space");
    await key("Tab");
    await key("Tab");
    await key("Enter");
    await page.waitForLoadState("load");
    assert.deepEqual(await events(page),["page_view"]);
    assert.deepEqual(vendors,["www.googletagmanager.com"]);
    await page.addScriptTag({content:approved});
    assert.equal(await page.locator(".privacy-manage").count(),1);
    assert.equal(await page.locator('script[src*="googletagmanager"]').count(),1);
    await page.locator(".privacy-manage").click();
    await page.locator('dialog [data-choice="save"]').click();
    assert.deepEqual(await events(page),["page_view"]);
    await page.evaluate(()=>{
      document.cookie="_ga=test; Secure; Path=/";
      document.cookie="_ga_F1DEYR1GXE=test; Secure; Path=/";
    });
    await page.locator(".privacy-manage").click();
    assert.ok(await page.isChecked("#allow-ga"));
    const other = await context.newPage();
    await other.goto(origin+"/privacy.html");
    await other.locator(".privacy-manage").click();
    await other.locator('dialog [data-choice="reject"]').click();
    await page.waitForFunction(()=>window["ga-disable-G-F1DEYR1GXE"]===true);
    assert.equal(await page.isChecked("#allow-ga"),false);
    assert.deepEqual(await context.cookies(),[]);
    await page.locator('dialog [data-choice="save"]').click();
    await noNavigation(page);
    await click(page,".hero-directions");
    assert.deepEqual(await events(page),["page_view"]);
    await context.close();
  }
  console.log("Keyboard, focus, axe, map request, reject, opt-in, duplicate script and cross-tab withdrawal passed");

  const {page,context,vendors} = await fixture();
  await page.goto(origin);
  await page.locator('[data-choice="accept"]').press("Enter");
  await page.waitForFunction(()=>!!window.clarity && !!window.gtag);
  assert.deepEqual(vendors.slice().sort(),["www.clarity.ms","www.googletagmanager.com"]);
  assert.ok(await page.evaluate(()=>document.body.dataset.clarityMask==="true" &&
    clarity.q[0][1].ad_Storage==="denied" && dataLayer[0][2].ad_storage==="denied" &&
    !dataLayer[2][1].allow_google_signals && !dataLayer[2][1].allow_ad_personalization_signals &&
    dataLayer[3][2].send_page_view===false && dataLayer[3][2].page_referrer===""));
  const cases = [
    ["index.html",[['a[href="#visit"]',"plan_visit_click"],[".hero-directions","directions_click"],
      ['a[href^="tel:"]',"phone_click"],['a[href*="facebook.com"]',"facebook_click"]]],
    ["contact-us.html",[['a[href^="mailto:"]',"email_click"]]],
    ["support-us.html",[['a[href="membership-application.html"]',"membership_application_open"]]],
    ["membership-application.html",[["#print-membership","membership_print"]]],
    ["donations.html",[['a[href="donations.html"]',null],['a[href^="https://donorbox.org"]',"donation_click"]]],
    ["newsletter.html",[["[data-newsletter-url]",null],['a[href^="newsletter/"]',"newsletter_download"]]],
    ["gallery.html",[["[data-gallery-src] img","gallery_image_open"]]],
    ["unsubscribe.html",[]],["privacy.html",[]],["404.html",[]],["about-us.html",[]],
    ["accessibility.html",[]],["gift-shop.html",[]],["resources.html",[]]
  ];
  for (const [file,actions] of cases) {
    const count = vendors.length;
    await page.goto(origin+"/"+file);
    await noNavigation(page);
    const records = ["index.html","gallery.html","about-us.html","newsletter.html",
      "accessibility.html","gift-shop.html","resources.html"].includes(file);
    assert.deepEqual(vendors.slice(count).sort(),records
      ? ["www.clarity.ms","www.googletagmanager.com"] : ["www.googletagmanager.com"],file);
    assert.equal(await page.evaluate(()=>!!window.clarity),records,file);
    if (file==="membership-application.html") {
      await page.evaluate(()=>window.print=()=>{window.printCount=(window.printCount||0)+1});
      await page.fill("#member-name","Secret Example");
      await page.fill("#member-email","private@example.invalid");
      await page.fill("#donation","934.83");
      await page.check("input[name=membership-status] >> nth=0");
    }
    const expected = ["page_view"];
    for(const [selector,name] of actions) {
      await click(page,selector);
      if(name) expected.push(name);
    }
    if (file==="about-us.html") {
      for (const type of ["playing","pause","playing","ended","ended"]) await page.dispatchEvent("video",type);
      expected.push("museum_video_play","museum_video_complete");
    }
    assert.deepEqual(await events(page),expected,file);
    const payloads = await page.evaluate(()=>dataLayer.filter(a=>a[0]==="event").map(a=>Array.from(a)));
    assert.deepEqual(payloads,expected.map(name=>["event",name,{send_to:"G-F1DEYR1GXE"}]),file);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(window.dataLayer)), /Secret|@|934\.83|mailto:|tel:|donorbox|\.pdf/i);
    if (file==="membership-application.html") assert.equal(await page.evaluate(()=>window.printCount),1);
  }
  console.log("12 fixed action names, single page views, safe payloads, print and replay exclusions passed");
  await page.goto(origin+"/privacy.html?name=Secret#unsafe");
  assert.deepEqual(await events(page),[]);
  assert.equal(await page.evaluate(()=>!!window.clarity),false);
  await page.goto(origin+"/gallery.html");
  const beforeWithdrawal = vendors.length;
  await page.locator(".privacy-manage").click();
  await Promise.all([page.waitForNavigation(),page.locator('dialog [data-choice="reject"]').click()]);
  assert.equal(await page.evaluate(()=>!!window.clarity || !!window.gtag),false);
  assert.equal(vendors.length,beforeWithdrawal);
  for(const invalid of ["{","expired"]) {
    await page.evaluate(v => {
      const key="hgm.preferences";
      localStorage.setItem(key,v==="expired" ? JSON.stringify({...JSON.parse(localStorage.getItem(key)),ga:true,expires:1}) : v);
    },invalid);
    await page.reload();
    assert.deepEqual(await events(page),[]);
    assert.ok(await page.locator("section.privacy-box").isVisible());
    await page.locator('section [data-choice="reject"]').click();
  }
  await context.close();
  assert.deepEqual(errors,[]);
  console.log("Unsafe URLs, recorder removal, invalid and expired storage passed. No browser errors.");
} finally {
  await browser.close();
}
