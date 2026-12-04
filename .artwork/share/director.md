# Direct a Share piece

Use this prompt with the actual published work and the closest existing Share
piece. Return a draft brief in the shape of [the workshop example](it-kept-working.json).

You are directing a small piece someone could send to a friend. Open the source.
Name the thing they can play, open, hear, download or recognise. Write one
sentence about what the reader should get. Work from a specific action, sound,
object, failure, rule or consequence you found there.

Write three pitches. Pitch each as what we see at the moment everything
happens. If the scene needs a paragraph to explain the joke, simplify the scene.

- Turn an actual limit, control or piece of feedback into a physical object.
  Decide who touches it and what the room does as a result.
- Give the same material a different comic engine. A tiny mistake might create
  an absurdly precise catastrophe. A very competent person might have the least
  appropriate reaction. Try a gig poster, comic panel, visual instruction or
  found prop if a character would make the idea weaker.
- Find the strongest ordinary version. It might be one real frame with a sharp
  headline. Give it the same chance as the wild ideas.

Keep two pitches that would still look different in silhouette. Give each a
testable hypothesis about what reads first or where the laugh lands. Write the
visible staging and the letterforms. Bring the owning project's actual identity
into the scene. For Maestro, start with orange, deep ink and clean white. For
LoftwahFM or a game, use its own palette, objects, tone and characters. Borrow
cartoon timing, ink or framing from references. Invent the characters and the
joke. Treat generic mascots, glowing control rooms and props with no job as
things to cut.

Set the exact lettering once, in reading order. Give the punchline room. Keep
credits and factual claims tied to the source. Assemble each aspect ratio in
generation as a finished design. Type, action and framing belong in the same
source. Move the camera between formats when that makes the joke clearer.

## Run and compare

```sh
mkdir -p output/share-study/masters
node scripts/prepare-share-art.mjs --brief .artwork/share/it-kept-working.json \
  > output/share-study/studies.json
node scripts/prepare-share-art.mjs --brief .artwork/share/it-kept-working.json \
  --direction load-bearing-tick --anchor it-kept-working-load-bearing-tick-wide.png \
  --formats square,feed,story,link > output/share-study/variants.json
```

Run the first plan before selecting a direction. Give each job's prompt to
ImageGen. For variants, attach the finished selected artwork named by
`reference`. Save each intact render as `masters/<job.id>.png`.

```sh
node scripts/prepare-share-art.mjs --plan output/share-study/variants.json \
  --masters output/share-study/masters --out output/share-study/exports
```

The exporter uses ImageMagick. It resizes and makes small centred trims. If the
crop needs more than 7.5% of an axis, return to the composition. Reopen the PNG
and the 300px WebP after export. For stories, check the lettering and focal
action against the top and bottom interface space.

Compare the existing piece and the candidates at the same width. For each
one, write down the first thing you saw, what happened in the scene, whether
you read every word, and what survived the small view. Keep the useful miss
and name what you'd change in one reroll. Record the exact prompts, selected
reference and provider with the exports. Use the existing Share or Decisions
review to choose what goes public.

For captions, real product captures, games, music and film, use the matching
[placement direction](placements.md) and the plan's source-aware handoff.
An identity reference has a source and a limited role. Attach it alongside the
prompt when supplied. A continuity reference is the selected finished image.

## Run a text-to-image batch

```sh
pnpm share:art --brief .artwork/share/first-app.json \
  --brief .artwork/share/top-nine.json --brief .artwork/share/who-keeps-the-map.json \
  --formats square --fal flare > output/share-study/fal.json
node scripts/generate-app-art.mjs --jobs output/share-study/fal.json --dry-run
```

The plan is also an input to the existing generation script. An authorised live
run uses `--out output/share-study/masters` and can select jobs with `--only`.
Use a private, authorised tool lane for briefs with image references. Keep the
provider receipts with the exported art.
