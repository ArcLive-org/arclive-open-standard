// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Legacy Impact Futures Trust
//
// ELEMENTS -> FOUNTAIN, ESCAPING ANYTHING THAT WOULD BE READ BACK AS THE WRONG THING.
//
// EMISSION IS WHERE A CONVERTER QUIETLY CORRUPTS A SCRIPT. Fountain infers an element's type from its shape and falls
// back rather than failing, so text that merely LOOKS like another element silently becomes one, and nothing reports
// it. Two hard constraints shape all of this:
//
//   * BACKSLASH ESCAPING WORKS ONLY FOR * AND _. There is no escape for the structural sigils. The only way to protect
//     a line is to force its type: '!' action, '@' cue, '.' heading.
//   * '!' CANNOT RESCUE A DIALOGUE LINE, because forcing action would end the speech. Inside dialogue a single leading
//     space defeats the column-zero tests for '.', '!', '@', '~', '>' and '/*' in a reader that does not trim, but not
//     '#' or '=', whose tests left-trim first. Those two have no portable escape, so the offending line is folded onto
//     the previous one instead.
//
// The riskiest case by far is upper-case action: "ON HIS DESK", "ANGLE ON THE DOOR". Any of them followed by a
// non-blank line becomes a cue and swallows the next paragraph as dialogue. So '!' is applied to EVERY action line
// carrying no ASCII lower-case letter, mechanically, rather than trying to judge which ones are risky.
//
// NO TITLE PAGE IS EMITTED. The title travels beside the body (pdf.ts), and a caller that wants one on the Fountain
// text writes it there.

import { whollyInParentheses } from './classify.ts';
import type { Element } from './model.ts';

const SIGILS = new Set(['.', '!', '@', '~', '>', '#', '=']);

/** Exactly what Fountain auto-detects as a scene heading. Narrow on purpose: the reversed forms (EXT./INT., E/I) and
 *  every non-INT/EXT slug are not in the reference prefix set and must be forced with a leading period. */
const AUTO_SCENE = /^(INT|EXT|EST|INT\.?\/EXT|I\/E)[.\-\s]/i;
/** The reference transition test, properly anchored. */
const TRANSITION_SHAPE = /^[^a-z]+TO:$/;
const HAS_LOWER = /[a-z]/;
// a letter of any alphabet: \W knows only the Latin ones, and reads a Thai name as "no letters"
const HAS_LETTER = /\p{L}/u;
const TRAILING_EXT = /\s*\([^()]*\)\s*$/;

/** Backslash-escape a literal * and _. These are the only two characters Fountain's backslash escape covers. It also
 *  neutralizes /* and the closing pair for free, which matters: an unmatched boneyard delimiter silently deletes the
 *  rest of the file. */
const escapeEmphasis = (text: string): string => text.replace(/\*/g, '\\*').replace(/_/g, '\\_');

/** Break up "[[" so it cannot open a Fountain note. There is no escape for it, and an unclosed note behaves
 *  unpredictably. */
const neutralizeNotes = (text: string): string =>
  text.replace(/\[\[/g, '[ [').replace(/\]\]/g, '] ]');

const clean = (text: string): string => neutralizeNotes(escapeEmphasis(text));

/** The reference upper-case test: contains no ASCII lower-case letter. */
const noLowercase = (text: string): boolean => !HAS_LOWER.test(text);

function needsActionForce(text: string): boolean {
  const stripped = text.trim();
  if (!stripped) return false;
  if (SIGILS.has(stripped[0]) || stripped.startsWith('[[') || stripped.startsWith('/*')) return true;
  // Any upper-case action line becomes a cue when followed by text.
  if (noLowercase(stripped)) return true;
  if (AUTO_SCENE.test(stripped) || TRANSITION_SHAPE.test(stripped)) return true;
  return false;
}

const forceAction = (text: string): string => `!${text}`;

/** Emit a cue, forcing with '@' unless it passes the reference cue test. */
function characterLine(raw: string): string {
  const text = raw.trim();
  // An extension must be upper case; the reference allows lower case only in the literal (cont'd).
  const body = text.replace(TRAILING_EXT, '');
  const extMatch = TRAILING_EXT.exec(text);
  const ext = extMatch ? extMatch[0].trim().toUpperCase() : '';
  const rebuilt = ext ? `${body} ${ext}`.trim() : body;

  // No alphabetic character means it is not a valid cue at all under the spec.
  if (!HAS_LETTER.test(body)) return forceAction(rebuilt);
  // A NAME WITH NO LATIN LETTER IS FORCED: a Thai name has no lower-case letter and so passes the test above, but a
  // Fountain reader knows a cue by its Latin capitals, and would read the name back as action. '@' is Fountain's own
  // way of saying "this is a name".
  if (noLowercase(rebuilt) && /[A-Za-z]/.test(body)) return rebuilt;
  // and it is kept exactly as written: a Thai name with its extension in brackets is the writer's own line, with no
  // space to add and no capitals to set
  if (!/[A-Za-z]/.test(body)) return `@${text}`;
  return `@${rebuilt}`;
}

const sceneLine = (raw: string): string => {
  const text = raw.trim();
  return AUTO_SCENE.test(text) ? text : `.${text}`;
};

function transitionLine(raw: string): string {
  const text = raw.trim();
  // FADE OUT. and FADE TO BLACK. are forced too. A reader that knows a transition only by TO: or a leading > would
  // read every bare FADE OUT. as action.
  if (TRANSITION_SHAPE.test(text)) return text;
  return `> ${text}`;
}

/** Protect a speech line whose first character is a structural sigil. */
function dialogueLine(raw: string): string {
  const stripped = raw.trim();
  if (!stripped) return stripped;
  // No portable escape for these two; the caller folds them onto the previous line.
  if (stripped[0] === '#' || stripped[0] === '=') return stripped;
  if (['.', '!', '@', '~', '>'].includes(stripped[0]) || stripped.startsWith('/*')) {
    return ` ${stripped}`;
  }
  return stripped;
}

function pushBlank(out: string[]): void {
  if (out.length && out[out.length - 1] !== '') out.push('');
}

/** Render classified elements as Fountain, body only. */
export function renderFountain(elements: readonly Element[]): string {
  const out: string[] = [];
  let prevKind: Element['kind'] | null = null;

  for (const el of elements) {
    const text = el.text.trim();
    if (!text) continue;
    const body = clean(text);

    if (el.kind === 'scene') {
      pushBlank(out);
      // A numbered scene carries Fountain's #12#. An omitted scene is written as the page prints it, "13 OMITTED 13",
      // forced as a heading: Fountain has no mark for an omitted scene, and a reader that knows one reads it there.
      if (el.number && /^OMITTED$/i.test(body)) out.push(`.${el.number} OMITTED ${el.number}`);
      else out.push(el.number ? `${sceneLine(body)} #${el.number}#` : sceneLine(body));
    } else if (el.kind === 'transition') {
      pushBlank(out);
      out.push(transitionLine(body));
    } else if (el.kind === 'character') {
      pushBlank(out);
      out.push(characterLine(body));
    } else if (el.kind === 'parenthetical') {
      // Only valid with no blank line before it, inside an open block.
      if (prevKind !== 'character' && prevKind !== 'dialogue' && prevKind !== 'parenthetical') {
        pushBlank(out);
        out.push(forceAction(body));
        prevKind = 'action';
        continue;
      }
      // Written as the page has it. The classifier only calls a line wholly in parentheses a parenthetical; anything
      // else is a line of the speech, and a parenthesis is never added to make it one.
      out.push(whollyInParentheses(body) ? body : dialogueLine(body));
    } else if (el.kind === 'dialogue') {
      if (prevKind !== 'character' && prevKind !== 'parenthetical' && prevKind !== 'dialogue') {
        pushBlank(out);
        out.push(needsActionForce(text) ? forceAction(body) : body);
        prevKind = 'action';
        continue;
      }
      const line = dialogueLine(body);
      if (line && (line[0] === '#' || line[0] === '=') && out.length && out[out.length - 1]) {
        out[out.length - 1] = `${out[out.length - 1].replace(/\s+$/, '')} ${line}`;
      } else {
        out.push(line);
      }
    } else {
      pushBlank(out);
      out.push(needsActionForce(text) ? forceAction(body) : body);
    }

    prevKind = el.kind;
  }

  return `${out.join('\n').trim()}\n`.replace(/\n{3,}/g, '\n\n');
}

/** Post-condition: an unmatched "/*" silently deletes the rest of a file. */
export function checkBoneyard(text: string): string | null {
  const opens = (text.match(/(?<!\\)\/\*/g) ?? []).length;
  const closes = (text.match(/(?<!\\)\*\//g) ?? []).length;
  if (opens || closes) {
    return `unbalanced boneyard delimiters: ${opens} open against ${closes} close`;
  }
  return null;
}
