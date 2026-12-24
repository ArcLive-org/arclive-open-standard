# Structure profile: StoryFlow Anchor Beats

| | |
|---|---|
| Profile identifier | `storyflow/anchor-beats/1` |
| Steward | StoryFlow Labs, Inc. |
| Methodology | Anchor Beats, by Meehna Goldsmith and DW Ferrell |
| Published source | storyflowlabs.com/articles/the-anchor-beats-of-story |
| Term list | [`storyflow-anchor-beats.json`](storyflow-anchor-beats.json) |
| Status | Draft. The names below are published. Definitions are not yet published as a reference page; the source above is an essay that introduces each one. |

## Spans

Spans run across a stretch of the story (`kind: span`). The published source calls them stretches.

| Term | Name |
|---|---|
| `status-quo` | Status Quo |
| `plot-goal` | Plot Goal |
| `emerging-pursuit` | Emerging Pursuit |

## Anchor Beats

Anchor Beats land at a place in the story (`kind: point`).

| Term | Name | Act |
|---|---|---|
| `inciting-incident` | Inciting Incident | One |
| `commitment` | Commitment | One (into Two) |
| `strategy-change` | Strategy Change | Two (midpoint) |
| `apparent-verdict` | Apparent Verdict | Two (end) |
| `plot-twist` | Plot Twist | Three |
| `reckoning` | Reckoning | Three |
| `resolution` | Resolution | Three |

## Attestation

Any tool may place these terms. A placement carries `attestation.by: "storyflow"` and `method: "analysis"` only when StoryFlow's analysis produced it. An attestation carries `by`, `method`, `analysis_version` and `atlas_version`, a seal when there is one, and nothing more. How the analysis works is not part of this profile (SPEC.md 1.4).

## Series

For a series, terms MAY be placed per episode, per season, and for the whole series. Each mark names its `episode` when it is episode-scoped.

## Not in this profile

The profile holds the three spans and the seven Anchor Beats, and no other terms. A term's identifier is the same in every format. Display names for a term in a given format are not yet defined.
