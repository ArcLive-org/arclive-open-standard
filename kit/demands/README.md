# The demands list: an example of another mapping

**This is an example. It is no part of the standard, and nothing in an Atlas depends on it.** An Atlas describes the world
the script tells and never names a department or a technique (`SPEC.md` 1.3). A Reader may map the story again for its own
work, in its own namespace (3.3 and 14). This one maps a script for the people who schedule and budget it, so the words
below are a production's own.

A short, closed list of what the pages demand of a production: a stunt or a fight, a practical effect, an animal, a
child, water, a weapon fired, a vehicle in motion, and something no camera can photograph. It is a reading of its own,
with its own prompt and answer, and it never runs with the Atlas reading. What it finds goes on each scene in the
namespace `x-arclive-demands`, each demand citing its line and marked `to_confirm`, so it changes no record and no
fingerprint of the Atlas (section 14). It is not measured yet, and nothing calls it unless asked.

```
node --experimental-strip-types demands/arclive-demands.ts prepare SCRIPT.fountain > demands-prompt.txt
node --experimental-strip-types demands/arclive-demands.ts finish SCRIPT.fountain --atlas ATLAS.json --answer demands.txt
```

A line of the answer is dropped when its kind is not on the list, its paragraph is a heading or is not in a live scene,
its words are not in that paragraph, or the scene already has that kind. An Atlas without quotes gets a span of words.
Tests: `demands/demands.test.ts`.
