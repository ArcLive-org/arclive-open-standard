# Contributing

Open an issue before a large change, so the idea can be discussed before the work is done.

## Sign off every commit

Every commit needs a Developer Certificate of Origin sign-off. It says that you wrote the change, or have the right to contribute it under this repository's licenses. The full text is at [developercertificate.org](https://developercertificate.org).

```
git commit -s
```

The sign-off is one line at the end of the commit message, with your own name and address:

```
Signed-off-by: Your Name <you@example.org>
```

A test on every pull request looks for it. To add it to commits you already made: `git rebase --signoff main`.

## What belongs in the core

* A field that serves one implementer lives in that implementer's namespace (`x-<name>`, SPEC.md section 14). It needs no approval.
* A field that two or more independent implementers use in the same sense may be proposed for the core. Open an issue and name the uses.
* The core uses the story's own terms (SPEC.md 1.3). A proposal that names a department or a technique belongs in a namespace.

## Run the tests

```
pip install -r tools/requirements.txt
python tools/test_all.py
```

This runs every test in the repository. The kit's tests need Node.js 22.18 or later. The same command runs on GitHub with each change.

## Rules for examples and tests

* Use only scripts invented for this repository. Never add a page, a line or a record of a real script.
* Add no private file, no key and no real person's name.
* If you change what the kit's rules do, give the rules a new version number and change `kit/count/ASSUMPTIONS.md` with them.

## Security

Do not open an issue for a security problem. See [SECURITY.md](SECURITY.md).

## Licenses

The specification text and the profiles are under CC BY 4.0. The schemas, examples and tools are under the Apache License 2.0. Your contribution is under the same license as the file it changes.
