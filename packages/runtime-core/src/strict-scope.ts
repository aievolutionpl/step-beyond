import type { StrictScopeResult } from './types.js';

const absolutePhrases = [
  'nic więcej',
  'bez dodatków',
  'nothing else',
  'no extras',
  'do not add anything',
] as const;

// `\b` only knows ASCII letters in JavaScript, so it never matches after "zmień".
const START = String.raw`(?<![\p{L}\p{N}_])`;
const END = String.raw`(?![\p{L}\p{N}_])`;

const englishVerbs = [
  'add', 'adjust', 'build', 'change', 'correct', 'create', 'delete', 'edit', 'fix', 'make', 'move',
  'remove', 'rename', 'replace', 'rewrite', 'shorten', 'translate', 'update', 'write',
].join('|');

const polishVerbs = [
  'popraw', 'poprawić', 'napraw', 'naprawić', 'zmień', 'zmienić', 'dodaj', 'dodać', 'usuń', 'usunąć',
  'zrób', 'zrobić', 'napisz', 'napisać', 'daj', 'zaktualizuj', 'przetłumacz', 'skróć', 'wstaw',
  'zamień', 'przygotuj', 'zbuduj', 'wygeneruj',
].join('|');

const politeStart = String.raw`(?:^|[.!?]\s+|${START}(?:please|(?:can|could|would) you)\s+)`;
// "Just launched my shop" reports something; "just embed it" is still a command.
const narrative = String.raw`(?!(?!(?:embed|feed|seed|speed)${END})\p{L}+ed${END}|(?:got|bought|made|built|curious|wondering|so|now|like)${END})`;

const leadingCommands = [
  {
    label: 'tylko',
    patterns: [
      /^\s*tylko(?![\p{L}\p{N}_])/iu,
      // Verb and "tylko" in one clause: a comma usually opens a descriptive clause.
      new RegExp(String.raw`${START}(?:${polishVerbs})${END}[^.,;!?]{0,40}(?<!${START}nie\s)${START}tylko${END}`, 'iu'),
    ],
  },
  {
    label: 'just',
    patterns: [new RegExp(String.raw`${politeStart}\s*just\s+${narrative}\p{L}`, 'iu')],
  },
  {
    label: 'only',
    patterns: [
      /^\s*only(?![\p{L}\p{N}_])/iu,
      new RegExp(String.raw`${START}(?:${englishVerbs})\s+only${END}`, 'iu'),
    ],
  },
] as const;

export function detectStrictScope(message: string): StrictScopeResult {
  const normalized = message.normalize('NFC').toLocaleLowerCase().trim();
  const matched: string[] = [];

  for (const command of leadingCommands) {
    if (command.patterns.some((pattern) => pattern.test(normalized))) matched.push(command.label);
  }
  for (const phrase of absolutePhrases) {
    if (normalized.includes(phrase)) matched.push(phrase);
  }

  return {
    active: matched.length > 0,
    matched,
    mode: matched.length > 0 ? 'strict' : 'standard',
  };
}
