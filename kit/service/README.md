# The baseline issuer as a web service

**A draft**, like the issuer it runs (`../issuer`).

This folder runs the baseline issuer behind a web address, for an issuer that serves other people's tools. It calls the issuer's code unchanged, so an Atlas made here and an Atlas made with the command-line tool are the same thing.

## The flow

1. The caller sends a script with its key: `POST /v1/jobs`. The answer is `202` with a job id. Nobody waits for the reading.
2. The service reads the script and issues the Atlas.
3. The service sends a small signed **notice** to the caller's address: the job is done, and this is the version it made.
4. The caller fetches the result with its key: `GET /v1/jobs/<id>` gives the Atlas, the writer's key file and the report. The result is held for an hour. `DELETE /v1/jobs/<id>` drops it sooner.

If no notice comes, ask with the same `GET`. It answers whether or not a notice arrived.

### The request

```json
{
  "script": { "format": "fountain", "text": "INT. AMBULANCE BAY - NIGHT\n\n...", "title": "Night Shift", "kind": "short", "language": "en" },
  "parent": { "...": "the last Atlas, for a later draft" },
  "key": "the text of the key file that came with the last Atlas",
  "readings": 2,
  "join": "union",
  "added": [{ "name": "stretcher", "kind": "thing" }],
  "renamed": [{ "element": "el:...", "from": "THE PILOT", "confirmed_by": "writer" }],
  "notify": { "url": "https://caller.example/arclive" }
}
```

- `script.format` is one of:
  - `fountain`, with `text`, the file's contents;
  - `fdx`, a Final Draft file (the XML format of Final Draft 8 and later), with `text`, or with `data`, the file in base64. Its revision sets and marks, scene numbers, lengths and pages go into the Atlas as the issuer's read-me says;
  - `pdf`, a PDF with a text layer, with `data`, the file in base64;
  - `docx`, a Word file (Word 2007 and later, or a Google Doc downloaded as Word), with `data`, the file in base64;
  - `paragraphs`, with `blocks`, a list of `{ kind, text }`.

  A PDF or a Word file is turned into Fountain by the converter add-on (`../convert`), then read like a Fountain script.
  The answer to the job, and its result, carry `converted`: `{ "from": "pdf", "notes": [...] }`, what the converter
  noticed about the layout. A scan with no text layer, a file in another alphabet, or a file that is not the format it
  was sent as is refused with `422` and a plain sentence. A service without the add-on installed answers `501` to a PDF
  or Word job. A PDF's page labels, revision marks and measured lengths go into the Atlas from its layout, as the
  issuer's read-me says; a Word file brings none.
- `parent` and `key` are for a later draft. With both, each element, scene and variant that is still in the script keeps its identifier, and only the scenes that changed are read (ARCLIVE 0.2.0 draft, 3.6).
- `readings` is 2 unless the caller asks for 1. Two readings are joined: `union` keeps what either found, `agreed` only what both found. With one, every condition comes back marked for the writer to confirm.
- `added` (optional) lists names the writer adds: `{ name, kind }`, where `kind` is `character`, `thing`, `clothing` or `group`. Each is found on the pages in every scene, read again or not, and its element says `by: writer` (5.1). A name that is not on the pages is left out, and the report says so.
- `renamed` (optional) lists earlier names that the writer or the production confirmed: `{ element, from, confirmed_by }`, where `confirmed_by` is `writer` or `production`. Give `at: { atlas, atlas_version }` too when the name changed in an earlier version. The report of a job lists what to ask about in `unsure.renamed`.
- `people` (optional) is the writer's own list of characters. `rejections` (optional) lists records of the parent the writer has rejected.
- `quotes` (optional) is `false` for an Atlas without quotes (5.3 of the 0.2.0 draft): each citation carries the first and last word of its span instead, and the Atlas says `citations: "by-block"`. Off by default. A writer who wants to show the Atlas around before the script is out asks for it. A later job given such an Atlas as its parent, with its key, gets the quotes back from the pages and the salt.

### The notice

`POST` to `notify.url`, in the form of [Standard Webhooks 1.0.0](https://www.standardwebhooks.com), so any library for that standard can check it.

```
webhook-id: msg_...            the same for every try of one notice
webhook-timestamp: 1798102801  when this try was sent, in seconds
webhook-signature: v1,...      base64 HMAC-SHA-256 of <id>.<timestamp>.<body>

{ "type": "job.done", "timestamp": "2026-12-24T09:00:00.000Z",
  "data": { "job": "job_...", "test": false, "url": "https://atlas.example/v1/jobs/job_...",
            "atlas": "urn:uuid:...", "version": "2", "fingerprint": "sha256:..." } }
```

- `type` is `job.done` or `job.failed`. `url` is there when the host set the service's address.
- The notice holds no title, no name and no word of the pages, and never the Atlas or the key file.
- The secret is `whsec_` and 24 to 64 random bytes in base64, one for each caller. `newSecret()` in `notice.ts` makes one.
- **Tries:** at once, then after 5 seconds, 5 minutes and 30 minutes. That is as long as the result is held. The standard's example goes on for days; this service keeps nothing on disk, so it cannot. A host that wants more keeps results and notices in its own store.
- Any 2xx answer is a delivery. A redirect is a failure and is not followed. `410` stops the tries. A `retry-after` in seconds is respected. A receiver has 15 seconds to answer.

**A caller** checks the signature, refuses a time more than five minutes off (the kit's number; the standard gives none), and takes a repeated `webhook-id` as the same event. `checkNotice()` in `notice.ts` does the first two.

### The result

```json
{ "id": "job_...", "status": "done", "test": false, "notice": "delivered", "held": "held",
  "result": { "job": "job_...", "status": "done", "test": false, "atlas": { "...": "..." }, "key": "...", "report": { "...": "..." } } }
```

The report says what was read, counts elements by kind and records by part, lists what is unsure (readings to confirm; conditions and variants to confirm, which with two readings are those only one found; conditions the attribute list has no word for; lines of the reading that were left out and why), and gives the cost the host reported. `status: "failed"` carries `error` instead.

**The key file is private.** It holds the salt. Whoever has it and the Atlas can test a guess at a line of the script. It goes to the writer and to the next issuer the writer gives the pages to, and nowhere else.

## What is kept

Nothing is written to disk. A job's pages, parent and key file are held in memory while it runs and dropped when it ends. Its result is held in memory for an hour, or until the caller drops it. A job's record (status, scene count, cost; never the pages) answers a status request for 24 hours.

## Test mode

A key marked as a test key runs the job with no reading: the Atlas holds only what code reads off the pages (the people who speak, the places the headings name, who is in each scene). It costs nothing. Its issuer id is the test issuer's, and its notices and results say `test: true`.

## What a host supplies

| | |
|---|---|
| `authorize(key)` | Who the caller is, whether the key is a test key, and the secret that signs the caller's notices (`whsec_...`). |
| `readWith(prompt)` | The reading command: what turns the prompt into the reading's answer, and what it cost. The kit names no model. |
| `issuer`, `testIssuer` | The issuer's id (an https address under its own domain), name and envoy name. |
| A place to run | A long-running Node.js 22.18 process. The two readings run side by side, but each reads a feature's sections one after another, so a feature can take longer than 15 minutes. A host whose requests or functions stop at 15 minutes will not do; allow a job at least 45 minutes. |

`serve.ts` starts the service from settings, with keys from a file and a reading command (`ARCLIVE_READ_WITH`). A host with its own key store calls `createService` from its own code.

## Tests

```
node --experimental-strip-types --test service/*.test.ts
```

The tests of PDF and Word jobs (`service/formats.test.ts`) need the converter add-on installed (`npm install` in
`kit/convert`), and are skipped without it.
