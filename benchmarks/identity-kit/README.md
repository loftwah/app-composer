# A project mark from Studio to Launch Kit

Private project-brand pilot for [Composer #602](https://github.com/loftwah/app-composer/issues/602) and [Studio #490](https://github.com/loftwah/composer-media-studio/issues/490).

The important test is whether an older choice still means the same thing after an edit. Pin the project, subject, revision, master digest and PNG digest when selecting a draft. Keep that selection separately from the kit. A later revision must never silently replace it.

1. Through an existing project grant, retrieve the selected Studio product subject and its saved PNG reference. The local trial stored the original drawing, rendering settings and reason for the decision in the existing subject version. Reads and writes still belong to Studio.
2. Check the drawing with `checkedMaster(text)` before rendering it as an isolated image. The accepted input is one tightly constrained 128-unit SVG template with one or two paths. Reject other shapes, resources and attributes. The check only recognises the template. Verify the actual raster output separately.
3. Call `projectMark(pin, subject, masterText, pngBuffer)` to create the private manifest. On reuse, repeat the scoped read and call `forLaunchKit(kit, pin, subject, masterText, pngBuffer)`. The caller supplies independently trusted selection details and checks current access. A digest comparison alone cannot establish rights, prove that a drawing made a PNG or identify the person who selected it.
4. Feed only the resulting local PNG to [Launch Kit](https://composer-launch-kit.loftwah.workers.dev/). Set the project name and description, check the previews and export. Match the source SHA-256 in launch-kit.json to the selected PNG. Decode the icons and check their dimensions and transparency. Launch Kit owns decoding and packaging.

The trial restored all six subject revisions into a fresh isolated Studio store. As expected, the copy had new local IDs. It retained the exact original masters, decisions and reference hashes. Chrome and touch WebKit used the same selected PNG in the live package builder and both returned its exact digest. The two packages contained 16 verified icons in total. Artwork and case records stay private.

Run `node --test benchmarks/identity-kit/project-mark.test.mjs` from the repository root. These four offline tests check the handoff contract. They do not exercise the live app. This small experiment neither registers a new application capability nor changes identity, login or release behaviour. The wider Identity Kit remains open.
