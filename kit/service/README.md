# The baseline issuer as a web service

**A draft**, like the issuer it runs (`../issuer`).

This folder runs the baseline issuer behind a web address, for an issuer that serves other people's tools. It calls the issuer's code unchanged, so an Atlas made here and an Atlas made with the command-line tool are the same thing.

## The flow

1. The caller sends a script with its key: `POST /v1/jobs`. The answer is `202` with a job id. Nobody waits for the reading.
2. The service reads the script and issues the Atlas.
3. The service sends a **notice** to the caller's address: the Atlas, the writer's key file and the report, signed.
4. If the notice cannot be delivered after five tries, the result is held for the caller to fetch once with `GET /v1/jobs/<id>`, for at most an hour.

### The request

```json
{
  "script": { "format": "fountain", "text": "INT. AMBULANCE BAY - NIGHT\n\n...", "title": "Night Shift", "kind": "short", "language": "en" },
  "parent": { "...": "the last Atlas, for a later draft" },
  "key": "the text of the key file that came with the last Atlas",
  "readings": 2,
  "join": "union",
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
  The answer to the job, and its notice, carry `converted`: `{ "from": "pdf", "notes": [...] }`, what the converter
  noticed about the layout. A scan with no text layer, a file in another alphabet, or a file that is not the format it
  was sent as is refused with `422` and a plain sentence. A service without the add-on installed answers `501` to a PDF
  or Word job. A PDF's page labels, revision marks and measured lengths go into the Atlas from its layout, as the
  issuer's read-me says; a Word file brings none.
- `parent` and `key` are for a later draft. With both, each element, scene and variant that is still in the script keeps its identifier, and only the scenes that changed are read (ARCLIVE 0.2.0 draft, 3.6).
- `readings` is 2 unless the caller asks for 1. Two readings are joined: `union` keeps what either found, `agreed` only what both found. With one, every condition comes back marked for the writer to confirm.
- `people` (optional) is the writer's own list of characters. `rejections` (optional) lists records of the parent the writer has rejected.
- `quotes` (optional) is `false` for an Atlas without quotes (5.3 of the 0.2.0 draft): each citation carries the first and last word of its span instead, and the Atlas says `citations: "by-block"`. Off by default. A writer who wants to show the Atlas around before the script is out asks for it. A later job given such an Atlas as its parent, with its key, gets the quotes back from the pages and the salt.

### The notice

`POST` to `notify.url`, with a header `arclive-signature: t=<unix seconds>,v1=<hex>`. The hex is HMAC-SHA-256, keyed with the caller's notice secret, over `<t>.<body>`. A caller should check it, and refuse a `t` more than five minutes old.

```json
{ "job": "job_...", "status": "done", "test": false, "atlas": { "...": "..." }, "key": "...", "report": { "...": "..." } }
```

The report says what was read, counts elements by kind and records by part, lists what is unsure (readings to confirm; conditions and variants to confirm, which with two readings are those only one found; conditions the attribute list has no word for; lines of the reading that were left out and why), and gives the cost the host reported. `status: "failed"` carries `error` instead.

**The key file is private.** It holds the salt. Whoever has it and the Atlas can test a guess at a line of the script. It goes to the writer and to the next issuer the writer gives the pages to, and nowhere else.

## What is kept

Nothing is written to disk. A job's pages, parent and key file are held in memory while it runs and dropped when it ends. A job's record (status, scene count, cost; never the pages) answers a status request for 24 hours.

## Test mode

A key marked as a test key runs the job with no reading: the Atlas holds only what code reads off the pages (the people who speak, the places the headings name, who is in each scene). It costs nothing. Its issuer id is the test issuer's, and its notices say `test: true`.

## What a host supplies

| | |
|---|---|
| `authorize(key)` | Who the caller is, whether the key is a test key, and the secret that signs the caller's notices. |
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
