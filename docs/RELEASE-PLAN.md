# Jackie first release

**Planned by Astra 6.2 and approved for preview implementation by Sol 6.2.** Baseline commit `001e0e2`.

The first release should let someone who feels unsafe find an exit, ask a bystander for help, and look up the emergency service for their location. Publish four cards in English, Thai, Chinese, Japanese, and Korean alongside five localized panic pages. Keep the static build, self-hosted fonts, and card-and-notebook format.

## Evidence from MiniMax’s baseline

- The outline has 106 planned topics. Only `spot/pre-attack` has an authored front and back in all five languages. The generated site has 56 index pages. Page count overstates the amount of usable reading material.
- A rendered tab has `href="//en/run/"`, which a browser resolves to host `en`. Its navigation landmark has an empty label. Inline citations use fragments beginning `#sources#`, while source entries have the citation key alone as their ID. The existing filesystem checks accept both defects.
- The generated English sources page has 946 entries and 11 distinct duplicate IDs. The About copy says every panic action already has a corresponding card.
- The emergency directory has 14 service/number entries across seven jurisdiction groups. The supporting table exists, but each number object contains only a label and number.
- Saved phone measurements put the last panic step at 603px in English and 568px in Thai. The full pages were 1,496px and 1,357px tall. The screenshot verdict does not assert visibility of the emergency-directory control. These are historical measurements, not fresh test results.

## Work packages and acceptance checks

1. **Define what ships.** Use the existing slugs `spot/pre-attack`, `run/choose-exit`, `run/crowd-help`, and `after/emergency-call`. Review the first card and author the other three. Use an explicit publication list in the generator. Derive public routes, menus, counts, card stepping, language alternatives, source lists, sitemap, and About copy from it. Preserve drafts, research, and art in source. Verify all 20 published card routes have a front, back, and supporting evidence. Direct visits to unpublished card paths must not serve draft content.

2. **Repair navigation and evidence links.** Start with `tabsNav`, citation rendering, and `check()` in `build.mjs`. Give landmarks localized accessible names. Resolve each rendered internal URL the way a browser does, verify the intended origin and page, and require every referenced fragment to identify exactly one element. Include fixtures for the two broken links above. From a published card, a reader must be able to reach the cited source and return, including on a phone with JavaScript disabled.

3. **Make the emergency directory easy to reach.** Review all five panic pages for nonviolent escape and help-seeking copy. Place a directory link on their first screen and a compact panic entry on published reading pages. Let readers choose the jurisdiction independently of language. Display jurisdiction, service, and number together. Associate each entry in `content/site.json` with its official source and review date, using `research/emergency-numbers.md` as the starting inventory. Verify current official records before publication. Test all 14 entries in every locale by inspecting or intercepting dial links, without placing calls. Include a localized path for an unlisted jurisdiction. Dial links must work without JavaScript or geolocation. Exercise location success, denial, unavailable service, and timeout.

4. **Review wording, evidence, and reader controls.** For each published factual claim, record the supporting passage and relevant limits. Identify suggested wording as such. Have fluent reviewers check urgent instructions, service names, and failure messages in each language. In `src/app.js` and the card templates, make the notebook accessible without JavaScript, manage focus on flip, and prevent swiping in the notes area or language controls from turning the page. Explain where notes persist, keep their existing storage keys, and test denied storage, refresh, and clear.

5. **Verify the preview.** Read the current workspace design canon and `STYLE.md` before visual edits. Retain the column grid and the reading order of action, supporting text, then evidence. Extend `tools/shoot.mjs` to fail if the first action or directory entry point falls below the fold on any 390×844 panic page. Capture 1024×768 and 1440×900, test 320px reflow and 200% text, and check keyboard order, visible focus, reduced motion, and unobstructed controls. A second reviewer walks the finished pages and records findings against the candidate commit. Run the build, link checks, browser journeys, and visual checks against that same revision.

## Handoff

Sol should return the candidate commit, preview location, route and source-check results, visual review, and a list of any outstanding evidence or language reviews. A local preview is sufficient if hosting is unconfirmed. Treat this as approval for the four-card preview only. Public launch is a separate decision after review of that candidate and confirmation of the target and rollback procedure.
