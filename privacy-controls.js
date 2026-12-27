(() => {
  "use strict";
  if (document.getElementById("museum-preferences")) return;

  // Change only after following MAINTENANCE.md. No query, cookie or browser override.
  const gaApproved = false;
  const measurementId = "G-F1DEYR1GXE";
  const clarityApproved = false;
  // Strict masking was selected in the dashboard. This does not authorize recording.
  const strictMaskingConfirmed = true;
  const clarityId = "zzjum40ywa";

  const origin = "https://historicalglassmuseum.com";
  const production = location.origin === origin && window.top === window;
  const offerGA = production && gaApproved;
  const offerClarity = production && clarityApproved && strictMaskingConfirmed &&
    /^[a-z0-9]{6,24}$/i.test(clarityId);
  const enabled = offerGA || offerClarity;
  const key = "hgm.preferences";
  const policy = ["2", offerGA ? measurementId : "-", offerClarity ? clarityId : "-"].join("/");
  const lifetime = 180 * 86400000;

  // Never forward arbitrary error paths, searches, campaign values or fragments.
  const pages = new Set(["/", "/index.html", "/about-us.html", "/accessibility.html",
    "/contact-us.html", "/donations.html", "/gallery.html", "/gift-shop.html",
    "/membership-application.html", "/newsletter.html", "/privacy.html", "/resources.html",
    "/support-us.html", "/unsubscribe.html", "/404.html"]);
  function safeURL(url) {
    return url.origin === origin && pages.has(url.pathname) && !url.search &&
      ["", "#visit", "#membership", "#main-content", "#privacy-choices", "#liberace-estate"].includes(url.hash);
  }
  const pageLocation = origin + (location.pathname === "/index.html" ? "/" : location.pathname);
  // Only reviewed, informational pages may run session replay. New pages default to off.
  const replayPages = new Set(["/", "/index.html", "/about-us.html", "/accessibility.html",
    "/gallery.html", "/gift-shop.html", "/newsletter.html", "/resources.html"]);
  function canReplay() {
    if (!safeURL(location) || !replayPages.has(location.pathname)) return false;
    if (document.referrer) {
      const previous = new URL(document.referrer);
      if (!safeURL(previous) || !replayPages.has(previous.pathname)) return false;
    }
    // Recheck at consent time, excluding only our own two preference controls.
    const fields = document.querySelectorAll(
      "form, input, textarea, select, [contenteditable], .membership-application, [data-clarity-unmask]"
    );
    return Array.from(fields).every(field => field === gaBox || field === clarityBox);
  }

  function loadScript(src) {
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = src;
    document.head.append(script);
  }

  let gaStarted = false;
  let gaActive = false;
  let replayActive = false;
  const disableKey = "ga-disable-" + measurementId;
  function startGA() {
    if (gaStarted) {
      window[disableKey] = false;
      gaActive = true;
      return;
    }
    if (window.gtag || window.google_tag_manager || window[disableKey] ||
        document.querySelector('script[src*="googletagmanager.com/"]')) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    const tag = window.gtag;
    tag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied"
    });
    tag("js", new Date());
    tag("set", {
      allow_google_signals: false, allow_ad_personalization_signals: false,
      ads_data_redaction: true, url_passthrough: false
    });
    tag("config", measurementId, {
      send_page_view: false, page_location: pageLocation, page_referrer: "",
      page_title: "Historical Glass Museum", cookie_expires: lifetime / 1000,
      cookie_update: false, cookie_flags: "SameSite=Lax;Secure"
    });
    gaStarted = gaActive = true;
    track("page_view");
    loadScript("https://www.googletagmanager.com/gtag/js?id=" + measurementId);
  }

  function startClarity() {
    if (replayActive || window.clarity || !canReplay() ||
        document.querySelector('script[src*="clarity.ms/"]')) return;
    document.body.setAttribute("data-clarity-mask", "true");
    window.clarity = function () { window.clarity.q.push(arguments); };
    window.clarity.q = [];
    window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
    replayActive = true;
    loadScript("https://www.clarity.ms/tag/" + clarityId);
  }

  function track(name) {
    if (!gaActive || !safeURL(location) || !current?.ga || current.expires <= Date.now()) return;
    window.gtag("event", name, { send_to: measurementId });
  }

  // Match fixed destinations only. Do not send hrefs, text, field contents or click targets.
  const actions = [
    ['a[href="#visit"], a[href="index.html#visit"]', "plan_visit_click"],
    ['a.hero-directions', "directions_click"],
    ['a[href^="tel:"]', "phone_click"],
    ['a[href^="mailto:"]', "email_click"],
    ['a[href="membership-application.html"], a[href$="/2025HGMMembershipForm.pdf"]', "membership_application_open"],
    ['#print-membership', "membership_print"],
    ['a[href="https://donorbox.org/historical-glass-museum"]', "donation_click"],
    ['a[href^="newsletter/"][href$=".pdf"]', "newsletter_download"],
    ['a[href^="https://www.facebook.com/"]', "facebook_click"]
  ];
  document.addEventListener("click", event => {
    if (!gaActive || !(event.target instanceof Element)) return;
    const control = event.target.closest("a, button");
    if (!control || control.closest("form, fieldset, [contenteditable]")) return;
    const action = actions.find(([selector]) => control.matches(selector));
    if (action) track(action[1]);
  }, true);
  document.addEventListener("click", event => {
    if (gaActive && event.target instanceof Element && event.target.closest("[data-gallery-src]") &&
        document.querySelector("[data-gallery-lightbox][open]")) track("gallery_image_open");
  });
  document.querySelectorAll("video.museum-video").forEach(video => {
    let started = false;
    video.addEventListener("playing", () => {
      if (!started && gaActive) {
        started = true;
        track("museum_video_play");
      }
    });
    video.addEventListener("ended", () => {
      if (started) track("museum_video_complete");
      started = false;
    });
  });

  // A map is a separate, one-time visitor request. Keep a real directions link without JS.
  document.querySelector("[data-load-map]")?.addEventListener("click", event => {
    const map = document.querySelector("template[data-map]")?.content.firstElementChild;
    if (!map || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    event.currentTarget.closest(".map-request").replaceWith(map);
    map.focus();
  });

  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (value?.policy === policy && Number.isSafeInteger(value.expires) &&
          value.expires > Date.now() && value.expires <= Date.now() + lifetime &&
          typeof value.ga === "boolean" && typeof value.clarity === "boolean") return value;
    } catch { /* Missing, corrupt or unavailable storage leaves tracking off. */ }
    return null;
  }

  function forgetCookies(names) {
    for (const name of names) {
      const expired = name + "=; Max-Age=0; Path=/; Secure; SameSite=Lax";
      try {
        document.cookie = expired;
        document.cookie = expired + "; Domain=historicalglassmuseum.com";
      } catch {
        // A browser that denies cookie access must not interrupt withdrawal.
        return;
      }
    }
  }

  const footer = document.querySelector(".site-footer");
  const manage = document.createElement("button");
  manage.type = "button";
  manage.className = "privacy-manage";
  manage.dataset.preferences = "";
  manage.textContent = "Manage Preferences";
  footer.append(manage);

  // Apache serves the error document at the original (possibly nested) URL.
  const noticeLink = document.body.classList.contains("not-found-page")
    ? "/privacy.html#privacy-choices" : "privacy.html#privacy-choices";
  const gaText = "Google Analytics counts visits and actions such as opening a photo or choosing to print.";
  const clarityText = "Microsoft Clarity records clicks and scrolling on selected pages with page content hidden.";
  const offText = "Optional analytics are off. You can use the website without agreeing to tracking.";
  const dialog = document.createElement("dialog");
  dialog.id = "museum-preferences";
  dialog.className = "privacy-box";
  dialog.setAttribute("aria-labelledby", "preferences-title");
  dialog.setAttribute("data-clarity-mask", "true");
  dialog.innerHTML = `
    <h2 id="preferences-title" tabindex="-1" autofocus>Privacy preferences</h2>
    <p>${enabled ? "Check the tools you want to allow. Unchecked tools stay off. You can change your mind at any time." : offText}</p>
    ${offerGA ? `<label><input type="checkbox" id="allow-ga">${gaText}</label>` : ""}
    ${offerClarity ? `<label><input type="checkbox" id="allow-clarity">${clarityText}</label>` : ""}
    <div class="privacy-actions">
      ${enabled ? '<button type="button" data-choice="save">Save choices</button><button type="button" data-choice="reject">Reject</button>' : ""}
      <button type="button" data-close>Close</button>
    </div>
    <p><a href="${noticeLink}">Read our privacy notice</a></p>`;
  document.body.append(dialog);

  const banner = document.createElement("section");
  banner.className = "privacy-box";
  banner.setAttribute("aria-labelledby", "privacy-title");
  banner.setAttribute("data-clarity-mask", "true");
  banner.hidden = true;
  banner.innerHTML = `
    <h2 id="privacy-title">May we use optional cookies?</h2>
    <p>${offerGA ? gaText : ""} ${offerClarity ? clarityText : ""}</p>
    <p>You can use the site either way. <a href="${noticeLink}">Read our privacy notice</a></p>
    <div class="privacy-actions">
      <button type="button" data-choice="accept">Accept</button>
      <button type="button" data-choice="reject">Reject</button>
      <button type="button" data-preferences>Manage Preferences</button>
    </div>`;
  if (enabled) document.querySelector(".site-header").after(banner);
  const gaBox = dialog.querySelector("#allow-ga");
  const clarityBox = dialog.querySelector("#allow-clarity");
  const status = document.querySelector("#privacy-status");
  let current;
  let expiryTimer;

  function apply(choice) {
    // A withdrawal in another tab must not leave stale checked boxes ready to save.
    if (dialog.open) {
      if (gaBox) gaBox.checked = !!choice?.ga;
      if (clarityBox) clarityBox.checked = !!choice?.clarity;
    }
    current = choice;
    banner.hidden = !enabled || !!choice;
    if (status) {
      const tools = [];
      if (offerGA) tools.push("Google Analytics is " + (choice?.ga ? "allowed." : "off."));
      if (offerClarity) tools.push("Microsoft Clarity is " + (choice?.clarity ? "allowed." : "off."));
      status.textContent = enabled ? "Your choices in this browser. " + tools.join(" ") : offText;
    }
    clearTimeout(expiryTimer);
    if (choice) {
      expiryTimer = setTimeout(() => apply(read()), Math.min(86400000, choice.expires - Date.now()));
    }
    if (!enabled) return;
    if (gaActive && (!choice?.ga || !safeURL(location))) {
      gaActive = false;
      window[disableKey] = true;
    }
    if (!choice?.ga && (gaStarted || choice)) forgetCookies(["_ga", "_ga_" + measurementId.slice(2)]);
    if (replayActive && (!choice?.clarity || !canReplay())) {
      replayActive = false;
      try {
        window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
      } finally {
        // Consent denial alone would leave a cookieless recorder running.
        forgetCookies(["_clck", "_clsk"]);
        location.reload();
      }
      return;
    }
    if (choice && !choice.clarity) forgetCookies(["_clck", "_clsk"]);
    if (!safeURL(location)) return;
    if (offerGA && choice?.ga && !gaActive) startGA();
    if (offerClarity && choice?.clarity) startClarity();
  }

  function save(action) {
    const choice = {
      policy, expires: Date.now() + lifetime,
      ga: offerGA && (action === "accept" || (action === "save" && gaBox.checked)),
      clarity: offerClarity && (action === "accept" || (action === "save" && clarityBox.checked))
    };
    try {
      localStorage.setItem(key, JSON.stringify(choice));
    } catch {
      try { localStorage.removeItem(key); } catch { /* Storage is blocked. */ }
      apply(null);
      window.alert("This browser could not save your choice. Optional tools are off on this page.");
      return;
    }
    const fromBanner = banner.contains(document.activeElement);
    dialog.close();
    apply(choice);
    if (fromBanner || banner.contains(document.activeElement)) {
      document.querySelector("#main-content").focus({ preventScroll: true });
    }
  }

  document.querySelectorAll("[data-preferences]").forEach(button => {
    button.hidden = false;
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => {
      if (gaBox) gaBox.checked = !!current?.ga;
      if (clarityBox) clarityBox.checked = !!current?.clarity;
      dialog.showModal();
    });
  });
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.querySelector("a").addEventListener("click", () => dialog.close());
  document.querySelectorAll("[data-choice]").forEach(button => {
    button.addEventListener("click", () => save(button.dataset.choice));
  });
  if (enabled) {
    window.addEventListener("storage", event => {
      if (event.key === key || event.key === null) apply(read());
    });
    window.addEventListener("pageshow", event => { if (event.persisted) apply(read()); });
    window.addEventListener("hashchange", () => apply(read()));
  }
  apply(enabled ? read() : null);
})();
