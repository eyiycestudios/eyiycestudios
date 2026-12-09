# Eyiyce event editorial release

Keep the existing Events page, listing and slider. This tool only adds a reviewed event, its two or three licensed photos, and its Events card. A normal Git build generates the Events sitemap. It never edits the homepage, the slider, printer data, production configuration or the live branch.

## 1. Connect the existing research task

Use the existing **07:30 and 18:30 Africa/Douala** task. Keep its existing research and notification behavior; append the handoff below in the Codex task UI, not its on-disk configuration. Create a private folder outside the Git checkout for the candidate JSON, review bundles, and a separate `trusted-hosts.json` file.

Suggested handoff for that task:

> For each genuine upcoming Cameroon-relevant event, confirm the event's dates, location and details directly on an organizer's event-specific page or the organizer's authorized registration platform. Do not add anything if it is a duplicate, already ended, unsupported or uncertain. Save each candidate separately using the shape of `docs/event-editorial-draft.example.json`, in the private editorial folder. Set `checkedDate` to today's Douala date only if you verified the official page today. Find two or three distinct relevant JPEG or PNG files on Wikimedia Commons. Supply each exact `File:` title, descriptive alt text, and a caption describing only what the image truly depicts. Use context photos, never imply a prior or generic photo is from this event. Do not download from image-search thumbnails, unlicensed sites, or social media. Do not add domains to the trust list yourself. Run the `prepare` command below against the candidate. Report ready previews, missing official evidence or unlicensed images. Do not approve your own draft.

The trust file is a JSON array of exact hostnames, without a URL or wildcard. Register hosts yourself only after confirming organizer authority. Verified-event examples can include `["biztechconf.africa", "mboapass.com"]` when the event actually has an official page there. A trusted hostname is not evidence by itself: select a link specific to that event. Copy a candidate's evidence in your own words; retain quotes only with permission. This private evidence is shown in the review and is not copied into the public article.

## 2. Prepare and review

Run this from the test checkout with Node.js 24. Replace the paths below with names on your computer. For safety, the prepared bundle must be outside the whole checkout, and its parent directory must already exist.

```powershell
node scripts/event-editorial.mjs prepare ..\event-editorial\new-event.json ..\event-editorial\new-event-review ..\event-editorial\trusted-hosts.json
```

The tool fetches exact file metadata and bounded local thumbnails from Wikimedia only, rejects unknown and restrictive license metadata, and writes two or three images plus `review.json` and a private `preview.html`. It keeps the credited name, original file link, exact license link, contextual caption, and image-specific alt text. It has no Wikimedia token or paid API dependency. Relevant guides: [MediaWiki Imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo), [Commons machine-readable metadata](https://commons.wikimedia.org/wiki/Commons:Machine-readable_data), and [Wikimedia User-Agent policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy). If metadata, rights, downloads or event facts fail, choose a different photo/event or recheck sources instead of bypassing the checks.

Open `preview.html` privately. Verify current dates, venue, price and wording against the linked event source. Open every Commons source link. Verify subject, attribution wording, image suitability, alternate text, any personality/privacy requirements and whether anything on the file page limits reuse. The script checks licenses but cannot decide relevance, privacy and organizer authenticity by itself. Copy the review hash printed by `prepare` only after you finish that review; it binds the article and every photo byte. Re-prepare if any content changes or the organizer check is more than three days old.

```powershell
node scripts/event-editorial.mjs approve-test ..\event-editorial\new-event-review <REVIEW_HASH> ..\event-editorial\trusted-hosts.json
```

## 3. Publish to the test site only

From the exact `preview/printer-onboarding-event-seo` branch connected to Netlify project `eyiycestudios27`, choose one:

- Local handoff: `node scripts/event-editorial.mjs apply-test <REVIEW_FOLDER> <TRUSTED_HOSTS_JSON>`. This writes the reviewed article, card and local image files without committing. Run `node --test` and `node scripts/build-seo.mjs`, inspect the diff, and use your normal authorized push process.
- After this code is itself deployed and tested, an operator or scheduled editorial task can run `node scripts/event-editorial.mjs publish-test <REVIEW_FOLDER> <TRUSTED_HOSTS_JSON>` on an already approved bundle. This requires a completely clean checkout, the exact Eyiyce HTTPS remote, `HEAD` matching the current remote test branch, usable Git identity, and existing authorized write credentials for that repository. It runs all tests, rebuilds the Events sitemap, checks that only approved event paths changed, commits, and makes a normal non-force push to the exact preview ref. It verifies the remote commit, but deliberately does not claim the Netlify site is published until a browser confirms it.

If Git credentials do not exist, use the local handoff and the same masked PowerShell authentication flow you already use. Do not store passwords or tokens in this repository, the scheduler prompt, the trust file, or chat. The automated command uses noninteractive Git and does not add a token or update credential settings. After a failure, inspect the local checkout; the command never resets Git history or force-pushes, and a local candidate or a newly created local commit may remain. Review and use the normal confirmed test push instead of blindly retrying.

After the push, open [test deploys](https://app.netlify.com/projects/eyiycestudios27/deploys). If Netlify only built the change, select the exact matching commit and publish it to the test project after verification. Then open [Events](https://eyiycestudios27.netlify.app/events.html), follow the new card, open both photos, and confirm the [Events sitemap](https://eyiycestudios27.netlify.app/sitemap-events.xml) includes the article.

This repository code does not turn on the scheduler or grant access. A setup prompt can automate image preparation immediately on a computer with Internet access. It may publish **already reviewed** bundles on the preview branch after Git write auth is explicitly connected. Unattended public-domain publishing is intentionally not activated: first verify the true live base, credentials, and editorial policy separately.
