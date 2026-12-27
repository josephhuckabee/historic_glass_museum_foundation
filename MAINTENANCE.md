# Historical Glass Museum website operations

The production site is https://historicalglassmuseum.com/ on InMotion Hosting. This release leaves GA4 and Clarity **off**. No service accounts, alerts or DNS changes are configured by these files. Have an authorized Museum representative review the notice and approve each service before activation. This checklist does not establish legal compliance.

## Manual cPanel update

1. Confirm the domain's document root is `public_html/` and that the existing site matches the local base version. This is a partial update. Compare any newer server edits before overwriting. In File Manager, save the existing versions of the files listed below in a private backup **outside** the web root. Record which files are new.
2. Use `museum-privacy-update.zip`. To rebuild, run `python3 tools/package_update.py` in the project. It requires both original ownership files, checks their SHA-256 digests, sitemap and page references, then checks the ZIP against its source files. Extract locally inside the project or in a private cPanel staging folder outside the web root. Upload or copy **only the extracted files**, directly into `public_html/`. Copy CSS and JS first, then verification, sitemap and HTML. No enclosing folder.
3. Leave `.htaccess`, `robots.txt`, existing videos, images, documents, scripts and other files in place. Never sync the entire repository. Old archives and the original website are already tracked in Git. Ignore rules do not remove them from history.
4. Clear any hosting cache. From the project run `python3 tools/check_site.py --production` after uploading. Check the home, contact, map, gallery, newsletter, video, membership print preview and privacy pages in a private window. Check the developer console and Network panel. No GA or Clarity requests should occur with this release.
5. For rollback, restore the previous HTML first, then restore the previous CSS, JS and sitemap. Remove only newly added assets that are no longer referenced. Restore any previous ownership files and retain active verification files unless intentionally revoking ownership. Clear caches and repeat the relevant page checks. To suspend future analytics quickly, revert both approval flags, update the script version and purge caches.

All 19 destinations are under `public_html/`.

| Group | Filenames |
| --- | --- |
| Shared | `design-refinement.css`, `privacy-controls.js` |
| Search | `google8c3d6cbed89d18b9.html`, `BingSiteAuth.xml`, `sitemap.xml` |
| Pages | `index.html`, `about-us.html`, `accessibility.html`, `contact-us.html`, `donations.html`, `gallery.html`, `gift-shop.html`, `membership-application.html`, `newsletter.html`, `privacy.html`, `resources.html`, `support-us.html`, `unsubscribe.html`, `404.html` |

## Search verification

Museum dashboard update, December 27, 2026

- [Google Search Console](https://search.google.com/search-console) ownership is verified. Google processed the sitemap and discovered 12 pages. Check the indexing report separately for coverage.
- [Bing Webmaster Tools](https://www.bing.com/webmasters/) ownership is verified. The sitemap was submitted and processing is pending. Check its status and investigate any processing errors. No new verification or DNS changes are needed.
- Keep [Google’s HTML file](https://historicalglassmuseum.com/google8c3d6cbed89d18b9.html) and [Bing’s XML file](https://historicalglassmuseum.com/BingSiteAuth.xml) unchanged at the site root, including during rollback. Both public files returned direct HTTP 200 responses and matched the originals on December 27. The release script rejects missing or changed files. Retain `.gitattributes` to prevent newline conversion. If ownership changes intentionally, confirm the new files and update the expected digests in `tools/package_update.py`.
- Keep [robots.txt](https://historicalglassmuseum.com/robots.txt) pointed at the production [sitemap](https://historicalglassmuseum.com/sitemap.xml). Exclude verification files, 404 and unsubscribe. Update the packager and JS page lists when adding public pages.

## Analytics configuration and approval

Both approval flags in `privacy-controls.js` are **false**. The following settings were reported by the Museum on December 27, 2026. The local tests cannot inspect vendor dashboards or establish production collection.

| Service | Dashboard settings |
| --- | --- |
| GA4 `G-F1DEYR1GXE` | Enhanced Measurement, Google Signals, user-provided data collection and granular location and device collection disabled. Email redaction enabled and 12 sensitive URL parameters redacted. |
| GA4 retention | Event and user data retention set to two months. Reset on new activity disabled. Standard aggregate reports can remain longer. |
| Clarity `zzjum40ywa` | Strict masking selected and 12 sensitive URL parameters masked. `strictMaskingConfirmed` records the selection separately from Museum authorization. |

After opt-in, **GA4 still collects country and region metadata** derived from the visitor’s IP address. Check that granular controls cover every intended region. Email detection is best effort. Verify both sets of 12 parameter names in the dashboards when URLs or forms change. The parameter names were not supplied here. [Location settings](https://support.google.com/analytics/answer/12017362) · [Retention](https://support.google.com/analytics/answer/7667196) · [Redaction](https://support.google.com/analytics/answer/13544947)

Only top-level HTTPS pages on the production origin can load approved tags. Query strings, unknown paths and unrecognized fragments suppress tracking. GA4 uses a fixed title, known page URL, blank referrer and one explicit page view. Only fixed action names and the destination ID are sent as custom event arguments. Ads storage, ad user data, personalization and Signals are disabled in code.

Choices are independent and opt-in. Manage Preferences shows status while both services are off. The `hgm.preferences` choice and GA cookie expiration are each set to 180 days, separate from GA4 dashboard retention. Reject disables both services. Withdrawing permission clears associated first-party cookies and disables GA or unloads Clarity as appropriate. Past data can remain with providers. Maps load separately on request.

### Before activation

1. Reconcile the hosting headers below. Check for host-injected tags, Google Ads links and duplicate integrations. Keep [Enhanced Measurement](https://support.google.com/analytics/answer/9216061) off. In Clarity require cookie consent, check that Strict is effective and remove unmask exceptions. Reset `strictMaskingConfirmed` to false if the selection changes or cannot be confirmed. [Masking](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-masking) · [Consent V2](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2)
2. Obtain explicit Museum authorization for each service. Only then set the corresponding `gaApproved` or `clarityApproved` flag to true. Review the notice, effective date and sitemap. Bump the policy version for material changes. Changing the available tools also invalidates old choices.
3. Bump the JS version on all 14 pages and in the monitor. Run the tests and rebuild the ZIP. Obtain separate deployment approval and follow the manual steps above.
4. After authorized release, use a fresh browser to check Network and cookies before consent, after Reject and after each individual opt-in. Verify single events in GA4 Realtime or DebugView and Strict masking with synthetic interactions in Clarity. Check sensitive pages and cross-tab withdrawal. Never test with actual member data.

### Session recording limits

Clarity requires explicit consent and a reviewed page. Only home, About, Accessibility, gallery, gift shop, newsletter and resources are eligible. Membership, support, donations, contact, privacy, unsubscribe, errors and new pages are excluded. The script also skips unapproved referrers and checks for forms, data-entry fields and unmask attributes before loading. Remove a page from `replayPages` before adding dynamic personal-information features. Advertising storage stays denied. Withdrawal sends a denial and reloads the eligible page because Microsoft's no-consent mode can still record limited activity.

### CSP for a future approved release

The project’s `.htaccess` sets a report-only CSP plus `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`. On December 27, 2026, read-only HTTPS checks on home, privacy and membership application returned none of those headers, no enforced CSP and no HSTS. HSTS is also absent from the local configuration. The ZIP leaves hosting settings untouched.

Before activation, compare the actual cPanel document root and hidden `.htaccess` with the project copy. Check Apache header support and caches with InMotion. Recheck the live responses. Preserve hosting rules, redirects, caching and error handling. Review HSTS separately after checking HTTPS coverage.

The local report-only policy permits current first-party assets. It would flag analytics requests and would block them if enforced unchanged. For an approved service only, test the following additions in report-only mode first. Keep existing directive values and avoid broad script or inline exceptions.

| Service | script-src | connect-src | img-src |
| --- | --- | --- | --- |
| GA4 | https://www.googletagmanager.com | https://www.googletagmanager.com and https://*.google-analytics.com | https://www.googletagmanager.com and https://*.google-analytics.com |
| Clarity | https://www.clarity.ms and https://scripts.clarity.ms | https://*.clarity.ms | https://*.clarity.ms |

Check the approved configuration in the Network panel for regional collection endpoints such as `https://*.analytics.google.com` or `https://c.bing.com`. Review each purpose before allowing additional origins. Do not broaden `default-src` or add `unsafe-inline`. Keep advertising features disabled. [Google guidance](https://developers.google.com/tag-platform/security/guides/csp) · [Microsoft guidance](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-csp)

## Event definitions

| Event | Counted action |
| --- | --- |
| plan_visit_click | Visit navigation or Plan Your Visit |
| directions_click | Get Directions |
| phone_click / email_click | Telephone or email link |
| membership_application_open | Link to the HTML or PDF application |
| membership_print | Print Application button |
| donation_click | Outbound Donorbox link only |
| newsletter_download | Newsletter archive PDF link |
| gallery_image_open | Thumbnail opens the enlarged image |
| facebook_click | Museum Facebook link |
| museum_video_play / museum_video_complete | First playback and end of each video cycle, excluding resumes |

Link and button counts measure intent. They cannot establish completed donations, memberships, calls, downloads or prints. Use donor records for actual contributions.

## Monitoring and reports

- Locally run `npm start`, then `python3 tools/check_site.py` in another terminal. With Playwright, Chromium and axe-core installed, `npm test` enforces a copy of the local CSP in the disabled browser fixture and separately simulates opt-in with vendor traffic intercepted. It verifies queued payloads and loader requests only. Live network delivery and provider-side processing require the authorized checks above. Keep reports and browser profiles out of deployments.
- After deployment, configure an external HTTPS monitor for the home page and contact page every five minutes. Require HTTP 200 and expected Museum text. Check certificate expiry. Alert two designated maintainers after two failures and test recovery alerts. Run the production check daily from a trusted scheduler and alert on nonzero exit. No schedule is active yet.
- Run [PageSpeed Insights](https://pagespeed.web.dev/) monthly and after releases on home, gallery and membership pages. Record mobile and desktop results, layout shifts, responsiveness and loading time. Distinguish lab tests from field data.
- Each month compare search clicks, impressions, top pages, indexing failures, uptime and accessibility issues with the prior month. Once verified, add consented GA visits and event counts with their limitations. Review only masked Clarity sessions if approved. Share aggregated findings and assign one improvement to an owner.
