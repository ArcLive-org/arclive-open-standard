# Security

Report a security problem in private. Do not open an issue for it.

Go to the repository's **Security** tab on GitHub and choose **Report a vulnerability**. Only the people who look after the repository can read the report, and they answer you there.

Say what the problem is, how to repeat it, and which version or commit you looked at. Use an invented script in any example. Never send a real script, a key file or a salt.

These are the parts where a problem matters most:

* the fingerprints (SPEC.md 3.4, `tools/fingerprint.py`, `tools/fingerprint.mjs`, `kit/issuer/src/hash.ts`),
* the writer's key file and its salt (`kit/issuer/src/salt-file.ts`),
* the web service (`kit/service/`),
* the readers of files from outside (`kit/convert/`, `kit/issuer/src/fdx.ts`).

The Nexus Seal and its keys belong to Metistry. Report a problem with them to Metistry.
