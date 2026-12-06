# Persona quiz result controls

For the production replay, a new browser answered the first question, pressed Back, changed that answer and completed the quiz. It then used Revise my answers and changed the final answer before preparing and downloading the PNG. The result link reopened the same archetype and carried no answer choices.

| Quiz | Baseline | Regular | Solid |
| --- | --- | --- | --- |
| Developer Type | [390 px](before-developer-type-390.png) | [390 px](after-developer-type-390.png) | [390 px](solid-developer-type-390.png) |
| Language Type | [390 px](before-language-type-390.png) | [390 px](after-language-type-390.png) | [390 px](solid-language-type-390.png) |

Both 1080 × 1350 exports exactly matched their baseline SHA-256. Solid preserved the opaque setting on reload. [Result links, exact build and timings](https://github.com/loftwah/app-composer/issues/1069#issuecomment-7452272107)
