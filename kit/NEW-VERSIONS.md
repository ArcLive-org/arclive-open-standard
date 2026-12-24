# Telling other tools about a new version

**A suggestion.** This page is no part of the standard. SPEC.md does not say how one tool tells another that an Atlas or a consent changed. This is one way that works with tools people already have. Do it another way if that works better for you.

## In one line

Send a small signed notice. The other tool fetches the document with its own key. Once a day it checks for anything it missed.

## The steps

1. **Connect.** The writer or the production connects the other tool, one at a time, and can remove it. Each connection has a secret of its own for signing, and a key of its own for fetching.
2. **Save the version and its notice together.** Write both in one database transaction. Then no version exists without its notice, and no notice without its version.
3. **Send the notice.** It says that there is a new version and where to get it. It holds no title, no name and no word of the pages.
4. **The other tool fetches.** It uses its own key, at the address in the notice. You decide at that moment what the key may see. A tool that was removed gets nothing from an old notice.
5. **The other tool checks.** Once a day, and always before it relies on what it holds, it asks which version is current. A lost notice then costs a day at most.

## The notice

Use [Standard Webhooks 1.0.0](https://www.standardwebhooks.com). It has libraries in most languages.

```
webhook-id: msg_...            the same for every try of one notice
webhook-timestamp: 1798102801  when this try was sent, in seconds
webhook-signature: v1,...      base64 HMAC-SHA-256 of <id>.<timestamp>.<body>

{ "type": "atlas.version_created", "timestamp": "2026-12-24T09:00:00.000Z",
  "data": { "atlas": "urn:uuid:...", "version": "5", "fingerprint": "sha256:...", "url": "https://tool.example/..." } }
```

For a claim, the notice is of the type `consent.entry_added` or `authorship.entry_added`, and `data` is `{ claim, entry, url }`. The address of a claim serves its latest entry (SPEC.md 8.2), so `url` is the claim's own address. The two names are ours. Agree on names with the tools you connect.

**If you send:**

- Try again when there is no 2xx answer. The standard's example is at once, then after 5 seconds, 5 minutes, 30 minutes, 2, 5, 10, 14, 20 and 24 hours.
- Wait 15 to 30 seconds for an answer. Count a redirect as a failure, and do not follow it. Stop on `410`.
- Send only to `https` addresses on the public internet. Refuse an address inside your own network.

**If you receive:**

- Check the signature over the body as it arrived, before you parse it.
- Refuse a time more than a few minutes off. The kit uses five.
- Take a repeated `webhook-id` as the same notice.
- Notices can arrive out of order. Ignore a version older than the one you hold. Better, always fetch the latest.
- Answer first, and do the work after.
- Check what you fetched: its seal or its fingerprint, and that it is the document you asked for.

[`service/notice.ts`](service/notice.ts) signs, sends and checks a notice, with no packages to install. The kit's service uses it.

## Which version is current

An Atlas cannot say that it is the latest (SPEC.md 5.12). Give an address that can, in your own namespace at the top of the Atlas:

```json
"extensions": {
  "x-mytool": {
    "written_against": { "id": "urn:uuid:...", "version": "5" },
    "latest": "https://tool.example/atlases/.../latest",
    "seal": { "...": "..." }
  }
}
```

It answers a connected tool's key with `{ "atlas", "version", "fingerprint" }`. Seal the block. A block that is not sealed by its owner is unverified, and a Reader says so (SPEC.md 14).

## Consent

A notice about a consent is a prompt to look, and never the consent itself. Before anything is made with a person's likeness, fetch the claim's latest entry and check it (SPEC.md 7.7 and 12.1). Do this even when no notice came.

## What stays out

- **The pages.** They go only when somebody asks for them and the writer or the production allows it.
- **The key file.** It holds the salt (SPEC.md 3.4). Never put it in a notice.
- **A person's name**, and the reason a scene is outside somebody's terms.
