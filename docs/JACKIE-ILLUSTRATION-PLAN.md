# An illustrated rehearsal for Jackie

Astra 6.2 plan for Dr Non’s review. Sol 6.2 can implement the approved pilot on `codex/jackie-preview`. Review the pilot at phone size before drawing the remaining scenes.

## Start with the shop doorway

The current drawing shows a woman, an arrow and an open door. The card asks the reader to choose the shop **because people are inside**. Those people are missing from the picture. Draw the scene from the pavement, with a worker visible beyond the threshold. In the next beat, the reader and worker face one another. Let the reader try their own words before revealing the existing sample line.

Make one proof sheet showing that encounter at its actual 390 px phone layout and on printed paper. Try two treatments on the sheet. One uses the existing adult figure with more expressive eyes, brows and hands. The other uses Dr Non’s super-deformed (SD) proportions in the conversational close-up. Keep measured adult proportions in drawings where distance or movement matters. Use the illustrated expressions and costume details in `jackie-figure-test-sheet.jpg` as the starting reference, and the measured rig for body proportions. Carry the house style through ink contours, flat cel shading and stipple. Choose the treatment on the sheet before producing the set. A recognizable portrait of Dr Non is a separate choice and needs an owner-approved reference.

**Pilot test.** Cover the caption and ask a reader who's seeing the scene for the first time, “Where is she going, and why?” The drawing passes when they can point to the people inside. Open the practice flap, ask them to try a line aloud, and watch whether they can find the sample answer unaided.

## Draw twelve moments across four cards

Each row is one three-beat story. Keep the same people and place within a story. Vary who speaks and who helps across the set. Let the worker put down what they are doing and turn toward the reader. That small response makes it clear the request has reached a person.

| Card | First beat | Second beat | Third beat | What the reader rehearses |
| --- | --- | --- | --- | --- |
| Think someone is following you? | The reader looks up from what they are doing. | Their gaze settles on people nearby. | They turn toward the busy place. | Identify the place the card describes and say the departure line. |
| Head toward other people | A worker is visible through the open shop door. | The reader steps inside. | The worker turns to listen. | Pick the destination and practise asking to wait there. |
| Ask someone for help | The reader chooses one worker at the counter. | The reader speaks directly to them. | The worker acknowledges the request. | Practise directing the existing request to one person. |
| Make an emergency call | At a main entrance, the caller finds a landmark they can name. | They give the location in the first sentence. | They pause to hear the call taker. | Practise the first sentence aloud with a fictional place. |

Give each scene an existing card sentence, a visual cue, a localized description and a printable still. Use one shared drawing across English, Thai, Chinese, Japanese and Korean. Set dialogue and captions in HTML so readers can enlarge, translate and print them. Use the column grid already in Jackie. Keep the practical action first, with its optional drawing and rehearsal beneath it. Fit each ink-edged panel to its contents.

## Give the reader control of motion

Reuse the working tree’s SVG figures, poses and shared-frame sequences. Build one pilot with three stills. **Previous** and **Next** let the reader inspect each beat. **Play once** shows the exchange at the reader’s request. Keep people and the doorway in the same position across frames so gaze, gesture and direction carry the change. Use a stable caption area and keep focus on the control the reader pressed.

In `src/app.js`, scope the existing stepper to each sequence. Stop playback on manual input, closing the flap, opening evidence, a task or page change, hiding the tab, or a change to reduced motion. Replaying requires a fresh press. Offer manual stepping with reduced motion, all captioned stills without JavaScript, and an ordered strip in print. Record this rehearsal-only motion rule in `STYLE.md` alongside the existing rule for the reading interface.

## Give each visualization a practical use

- **Train.** In the shop scene, let the reader reveal the relevant cue after making their choice. On the help card, let them switch between the person asking and the person listening. On the call card, pair each still with the part of the conversation it supports. Use existing localized wording.
- **Prepare.** Let the reader preview their existing place, exit, landmark and contact as a printable pocket card. Leave blank fields writable. Reuse the private checklist’s local data and clear action. Illustrations must work with an empty plan and with browser storage unavailable.
- **Use now.** Keep the urgent action and the emergency directory directly reachable. Keep scenes in the practice flap, and keep the simulated call entirely separate from the real dial links.
- **Learn together.** Make the shop exchange printable as a two-person exercise. One reader asks, the other listens, then they swap roles. Use fictional details on the shared sheet. A future community listing can follow once a real group supplies an organizer and an approved way to contact them.

## Handoff to Sol

1. **Establish the candidate.** Start from the current local preview work. The branch tip is `2302cfe`; MiniMax’s later panel rebuild, figures and player are local changes. Inventory them before editing. Use the owner rulings recorded in `STYLE.md` on 27 December. The saved audit contains 55 localized pages at five viewport settings. Record the exact candidate used for each new review.
2. **Build the shop proof.** Extend `src/figures/practice.mjs` and the existing review-sheet tooling. Return the two art treatments, caption-hidden reader result, folded and open phone views, and printed strip. Dr Non chooses the art direction here.
3. **Complete the four stories.** Reuse `src/figures/sequence.mjs`, the existing build templates, practice flaps and private checklist. Localize descriptions and controls in all five languages. Check each beat against its card, especially the distinction between noticing possible following and what to do if the concern continues.
4. **Verify the preview.** Run the build, font checks, figure sheets and full page audit on the candidate. Exercise every sequence at 320, 390, 390 with 200% text, 1024 and 1440. Test keyboard focus, one-pass playback, interruption after replay, reduced motion, print, disabled JavaScript, blocked storage and the private/shared print boundary. Compare urgent-action and directory positions to the baseline. Ask an independent reviewer to check the actual pixels and a first-time reader to explain the shop cue.
5. **Return for review.** Deliver the preview revision, the four localized journeys, and the outstanding fluent-language and reader-review findings. Public launch remains a separate owner decision.
