# Examples

Every example here is about **Night Shift**, a script invented for this repository. They belong together: the consents are about the Atlases beside them, so every check can be run.

| File | What it is |
|---|---|
| `night-shift.atlas.json` | Version 1 of the Atlas, at depth `states`, with its essential elements tagged. The kit's issuer made it from `kit/issuer/test/fixtures/night-shift.fountain` and a reading written by hand. |
| `night-shift.2.atlas.json`, `night-shift.3.atlas.json` | Versions 2 and 3, each made from the one before it. The scripts are in `drafts/`. Version 2 changes a line in scene 1. Version 3 adds an injury in scene 3. |
| `night-shift.atlas-key.json` | The key file of version 1, with its salt. With it and the script you can work out every fingerprint yourself. **A real key file is private.** This one is here because the script is. |
| `night-shift.brief.json`, `night-shift.brief.open-call.json` | A production's brief for Mara in scenes 1 and 3, in each of the two modes (7.4) |
| `night-shift.consent.json`, `.entry-2`, `.entry-3` | One consent and its later entries. At version 2, scene 1 changed and is within the terms. At version 3, scene 3 is outside them (7.5, 7.7). |
| `night-shift.consent.open-call.json`, `.entry-2` | A consent that rests on standing terms, and its later entry. Nothing was signed for this use, so it carries no `instrument` (7.6). |

Every consent here carries `test: true` and the seal `example/unsigned`. It shows the shape of a claim and proves nothing (8.4).

[`../tools/README.md`](../tools/README.md) says how to check them.
