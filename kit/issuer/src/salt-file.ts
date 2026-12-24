// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// THE WRITER'S KEY FILE (ARCLIVE 0.2.0 draft, 3.4 and 3.6).
//
// An Atlas never holds its salt. The salt is the writer's, and travels with the pages in a private file the writer
// keeps beside the Atlas. Whoever holds the file and the Atlas can test a guess at a line of the script, so it goes
// only where the pages go.
//
// The file also holds this issuer's table: which heading each scene id was given to, and the number given to each
// variant. With it, an issuer that keeps nothing between versions gives the next version the same ids it would have
// given had it kept them. Another issuer may ignore the table and use the salt alone.

import type { Atlas, MapState } from './atlas.ts';
import { documentPrint } from './hash.ts';

export interface AtlasKey {
  document: 'atlas-key';
  arclive: '0.2.0';
  atlas: string;
  atlas_version: string;
  /** the document fingerprint of the Atlas this key belongs to */
  atlas_fingerprint: string;
  /** 32 bytes, hex */
  salt: string;
  /** the issuer that made the Atlas and the table */
  issuer?: string;
  table?: { scenes: Record<string, string>; variants: Record<string, Record<string, number>> };
  note: string;
}

const NOTE = 'Keep this file private. Give it to your next writing tool together with your Atlas and your script. Anyone who has it and your Atlas can check a guess at a line of your script.';

/** The key file for an Atlas, as text. */
export function keyFile(atlas: Atlas, state: MapState, issuer: string): string {
  if (atlas.id !== state.atlas) throw new Error('the salt is not the salt of this Atlas');
  const key: AtlasKey = {
    document: 'atlas-key',
    arclive: '0.2.0',
    atlas: atlas.id,
    atlas_version: atlas.version,
    atlas_fingerprint: documentPrint(atlas),
    salt: state.salt,
    issuer,
    table: { scenes: state.scenes, variants: state.variants ?? {} },
    note: NOTE,
  };
  return JSON.stringify(key, null, 1) + '\n';
}

/** The key out of a key file that came with an Atlas, from this issuer or another. Throws in plain words when the two
 *  do not belong together: a wrong salt would make every scene look changed. */
export function readKeyFile(body: string, atlas: Atlas): AtlasKey {
  let key: Partial<AtlasKey>;
  try {
    key = JSON.parse(body) as Partial<AtlasKey>;
  } catch {
    throw new Error("That file can't be read as an Atlas key.");
  }
  if (key.document !== 'atlas-key' || !/^[0-9a-f]{64}$/.test(key.salt ?? '')) throw new Error("That file isn't an Atlas key.");
  if (key.atlas !== atlas.id) throw new Error('That key belongs to a different Atlas.');
  if (key.atlas_version === atlas.version && key.atlas_fingerprint !== documentPrint(atlas)) throw new Error('That Atlas file has been changed since the key was made. A tool that changes an Atlas, such as one where a person tags what is essential, writes its key file again with keyFile().');
  // a table is trusted only for the version it was written with
  const table = key.atlas_version === atlas.version ? key.table : undefined;
  return { ...(key as AtlasKey), ...(table ? { table } : { table: undefined }) };
}
