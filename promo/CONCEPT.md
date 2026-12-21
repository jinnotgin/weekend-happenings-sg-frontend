# Promo video: "Your weekend, one feed" (v2)

1920×1080, 60 fps, 54.8 s (v6). All UI footage is captured from the live app (local dev server and real feed data). It is recorded in half-speed slow motion, then retimed to 60 fps.

## Brainstorm (ranked)

| # | Idea | Why it could work | Score |
|---|------|-------------------|-------|
| 1 | ~~**Next stop: your weekend.** An MRT line where each station is a feature.~~ | Dropped after review: the "WK line" stations felt forced. | — |
| 2 | **The group chat.** "so what we doing this weekend?" / "anything lor". | Every Singaporean has had this chat. A relatable hook in the first 3 s. | 8 |
| 3 | **The live count.** "160 things to do" counting, and 160 → 21 as you search. | The count is the app's signature headline. | 7 |
| 4 | **Postcards from this weekend.** Real event photos dealt as tilted postcards. | Mirrors the desktop hero stack. Lots of colour. | 7 |
| 5 | **One phone, gliding.** A single phone on a yellow checker tile slides side to side as captions change. | Calm and product-first. The phone becomes the anchor. | 7 |
| 6 | **Doodles.** The app's own illustrations pop in beside each caption. | Charming and own-brand. | 6 |
| 7 | Standard device tour. | Clear but generic. | 4 |

## The cut

Feedback applied: the logo draws once and the dot no longer rides back and forth, there's no MRT-line metaphor, features are ordered by importance, desktop is an aside, and the highlighter appears only in the finale headline.

1. **Cold open (0–7 s): the group chat.** Three indecisive messages, then you send "ok try this lah 👉 nowinsg.com" with its link preview, a sent stamp (✓✓), and reactions that arrive one at a time (🔥 1 → 🔥👀 2 → 🔥👀 3).
2. **Logo reveal (7–12 s).** The card's roundel zooms to centre with an overshoot, and the line draws once. The dot drops onto its default top position with a single bounce, setting off one soft coral ring. The wordmark springs in letter by letter, then six app doodles ease into two arcs, above and below the lockup and never beside it, and the lockup holds. A cream sheet then rises, already carrying the first scene and the pill nav.
3. **Features (12–44 s), about 6.5 s each.** One phone glides between sides, with a bottom pill nav tracking the current feature. Phone clips are recorded at 390×790 and sit under a drawn iOS status bar (9:41, signal, Wi‑Fi, battery) in the header's plum colour, so nothing collides with the notch:
   - **Browse:** scrolling the feed.
   - **Details:** opening a single-venue event (Snoopy Pop-Up Library) and swiping its photos.
   - **Save:** stars on rows 1, 3 and 4, each with confetti, then the Saved shortlist.
   - **Search:** typing "Bayfront", with a sticker rolling the result count from 157 to 21, paced with the typing.
   - **Desktop:** "Also on your big screen", a vertically centred browser frame: one scroll, a short hold, then on (about 4.3 s).
4. **Finale (42–49 s).** The yellow checker band drops in. A word reel under a "Happening in Singapore" line (no dates, so the promo stays timeless) cycles through event types (Gigs, Markets, Exhibitions, Festivals, Pop-ups…), speeding up like a slot machine. Each tick deals another real event postcard onto a pile near the centre, which slides right to make room once the headline lands. It stops on "All of it, *this weekend*", with the only highlighter wipe in the video. No number is shown.
5. **End card (49–54.8 s).** The chat pays off ("see you at Bayfront 🙌"). The logo draws once and the dot drops onto the top, then the nowinsg.com pill appears. The card holds to the end with no fade.

The audio is an original synthesized track (104 bpm, D major) with generic SFX: chat pops, whooshes, soft bells, typing ticks and save sparkles.

## Rebuilding

Sources are in `promo/source/`:

- `capture-slower-clips.mjs` records all five 60 fps app clips into `clips60/` (pass a clip name to record just one), and logs the search result counts to `search_counts.json`. `capture.mjs` is the earlier version. Both need `npx vite --port 5199`.
- `audio.mjs` writes `music3.wav` (104 bpm).
- `FPS=60 node render.mjs full 54.8` renders `comp.html` frame by frame.

The `img/` folder needs the `src/assets/weekend-*.svg` doodles and a few event thumbnails. Clips and images are regenerated, not committed. The capture script drops events without a thumbnail from the demo data.
