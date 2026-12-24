# Reading a script by hand: the design

**A design and a plan.** Only the candidate finder (`candidates.ts`) is built.

A person reads their own script in the browser and builds its Atlas. Code finds candidates; the person decides. No model is involved, and the script never leaves the person's computer. The result is a conforming Atlas, with identifiers, salt and fingerprints, that any issuer can take as a parent.

## One idea underneath

The screen is a **reading command**, in the baseline issuer's sense: it makes the reading that `--read-with` would otherwise get from a program. Each decision the person makes becomes a line of the same reading form the prompt sets out (`../issuer/src/pass.ts`): an E line for each element and its names, a P or X line where a scene's presence is corrected. When the person is done, the screen hands that reading to the baseline issuer's `finish()`, the same code that runs on a server.

So the screen has nothing of its own to get right about identifiers, fingerprints, the parent rule or the checks. A by-hand Atlas and a machine-read Atlas are made by one program and differ only in their reading.

## The first version

- Shorts and micro-dramas: up to about 30 scenes.
- Elements and presence only: who and what is in the story, their names, and which scenes each is in, in person, heard or pictured. Conditions, uses and story order come after.
- One person, one script, saved in the browser.

Features come later. On a feature the candidate finder proposes 300 to 700 names, too many to review by hand.

## The rounds

Each round shows a short list, with the lines that put each candidate there. The person can stop after any round and issue what they have.

| Round | What code proposes | What the person does |
|---|---|---|
| 1. People | Every name that speaks under a cue. Names in capitals in action lines. | Merge two cues that are one person (MARA, MARA OKAFOR). Choose the name to keep. Add someone who never speaks. Reject a cue that is not a person (a sign, a title). |
| 2. Places | The place each heading names. | Merge headings that are one place (KITCHEN, MARA'S KITCHEN). Put a room inside the place it belongs to. |
| 3. Things | Names in capitals that are not people. Short phrases after "the", "a" or a possessive that stand in two or more scenes. | Keep, reject, or rename each. Say whether it is a thing, clothing or a vehicle. Add a thing by selecting its words on the page. Add another name for a thing ("the locket", "her locket"). |
| 4. Scenes | A grid: each element against each scene, marked where its names stand in the action lines. | Tick or untick a mark. Mark a person as heard or pictured. |
| 5. Issue | The Atlas, the key file and the report. | Download them. Keep the key file private. |

**What the person learns.** Each round asks what a careful reader asks: who is this, is this the same room, does this thing matter, is she there or only on the phone. The screen says why each candidate was proposed ("speaks in scenes 2, 4 and 7"; "named in capitals in scene 1"; "stands in scenes 3 and 5"), so the person sees how a reading is made.

## What it keeps, and where

- The script, the person's choices and the salt stay in the browser's own storage on that computer. Nothing is sent anywhere.
- The person downloads the Atlas, the key file and the report. A later draft starts from the Atlas and the key file, by hand or by any issuer.
- The issuer is the person: an `urn:uuid:` identifier the browser makes once and keeps. The readings carry an envoy name of the form `envoy:<that id>/by-hand`.

## How a by-hand reading compares

The screen can be handed another Atlas of the same script, from the baseline issuer or any other, and shows three lists: elements both readings have, those only the person found, and those only the other found. The person can then take any item across. The comparison can be saved as a file, so readings by hand and by machine can be compared over many scripts.

## The plan

1. **The issuer's code in a browser.** It needs two changes, both kept to the kit's own files. The fingerprints use Node's crypto; the browser has the same HMAC-SHA-256 through Web Crypto, which answers asynchronously, so the fingerprint step becomes `async`. Random identifiers use the browser's `crypto.getRandomValues`. The fingerprint test vectors prove the browser gives the same answers.
2. **A page with no build step of its own**: one HTML file and the kit's modules, bundled once for the browser. It runs from a file on the person's computer or from a static web address.
3. **Rounds 1 to 3**, writing E lines.
4. **Round 4**, writing P and X lines.
5. **Round 5**, through `finish()`, with the report shown on the page.
6. **The comparison view.**

## What the candidate finder does today

Measured on six scripts against Atlases the baseline issuer made with one machine reading. A candidate counts as found when its words are one of the element's names, or end in the same word.

- **People and places:** code proposes nearly all of them. They are where a cue or a heading already says so.
- **Things and clothing:** code proposes fewer than half of them. Most are named once in the action and never in capitals. These are what the person adds by reading.
- **Noise:** on a short, about half the candidates are not elements (a word in capitals that is a sound, a phrase like "the button"). On a feature, hundreds.

No person has used the screen yet. These numbers are what code alone offers before anyone reads.
