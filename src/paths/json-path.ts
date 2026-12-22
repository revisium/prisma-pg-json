import type { JsonPathInput } from '../types';

function validatePathInput(path: string): string {
  if (!path || typeof path !== 'string') {
    throw new Error('JSON path cannot be empty');
  }

  const trimmedPath = path.trim();
  if (!trimmedPath) {
    throw new Error('JSON path cannot be empty');
  }

  if (trimmedPath === '$') {
    throw new Error('Root path $ is not supported');
  }

  return trimmedPath;
}

const ARRAY_ACCESSOR = /^(?:\*|last|-?\d+)$/;
const NEGATIVE_INDEX = /^-\d+$/;
const NON_NEGATIVE_INDEX = /^(?:0|[1-9]\d*)$/;
const MAX_ARRAY_INDEX = 2 ** 31 - 1;
const QUOTED_KEY = /"[^"\\]*(?:\\.[^"\\]*)*"(?=[.[]|$)/sy;
const QUOTED_SEGMENTS = /(?<=^|[.\]])"[^"\\]*(?:\\.[^"\\]*)*"(?=[.[]|$)/gs;
const ROOT_PREFIX = /^\$(?:\.|(?=\[))/;
const PATH_SYNTAX = /[.[]|^\s*"/;

export type JsonPathSegment =
  | { kind: 'key'; key: string }
  | { kind: 'index'; index: string }
  | { kind: 'wildcard' }
  | { kind: 'last' };

function resolveNegativeIndex(text: string): 'last' {
  const index = Number.parseInt(text, 10);
  if (index === -1) {
    return 'last';
  }
  throw new Error(
    `Negative index ${index} is not supported yet. Only -1 (converted to 'last') is supported.`,
  );
}

function resolveBracketContent(bracketContent: string): string {
  const accessor = bracketContent.trim();
  if (!ARRAY_ACCESSOR.test(accessor)) {
    return bracketContent;
  }
  return NEGATIVE_INDEX.test(accessor) ? resolveNegativeIndex(accessor) : accessor;
}

interface PathToken {
  text: string;
  isQuoted: boolean;
}

interface PathParserState {
  tokens: PathToken[];
  currentPart: string;
  inBrackets: boolean;
  bracketContent: string;
}

function completeCurrentPart(state: PathParserState): void {
  if (state.currentPart) {
    state.tokens.push({ text: state.currentPart, isQuoted: false });
    state.currentPart = '';
  }
}

function processPathChar(state: PathParserState, char: string): void {
  if (char === '[') {
    completeCurrentPart(state);
    state.inBrackets = true;
    state.bracketContent = '';
  } else if (char === ']' && state.inBrackets) {
    state.tokens.push({ text: resolveBracketContent(state.bracketContent), isQuoted: false });
    state.inBrackets = false;
    state.bracketContent = '';
  } else if (char === '.' && !state.inBrackets) {
    completeCurrentPart(state);
  } else if (state.inBrackets) {
    state.bracketContent += char;
  } else {
    state.currentPart += char;
  }
}

function readQuotedKey(path: string, position: number): string | null {
  QUOTED_KEY.lastIndex = position;
  return QUOTED_KEY.exec(path)?.[0] ?? null;
}

function decodeQuotedKey(quotedKey: string): string {
  try {
    return JSON.parse(quotedKey) as string;
  } catch {
    throw new Error(`Invalid quoted key in JSON path: ${quotedKey}`);
  }
}

function isAtSegmentStart(state: PathParserState): boolean {
  return !state.inBrackets && state.currentPart === '';
}

function tokenizeStringPath(path: string): PathToken[] {
  const pathFromRoot = validatePathInput(path).replace(ROOT_PREFIX, '');
  if (!pathFromRoot) {
    throw new Error('JSON path cannot be empty');
  }
  return tokenizeFragment(pathFromRoot);
}

function tokenizeFragment(fragment: string): PathToken[] {
  const state: PathParserState = {
    tokens: [],
    currentPart: '',
    inBrackets: false,
    bracketContent: '',
  };

  let position = 0;
  while (position < fragment.length) {
    const quotedKey = isAtSegmentStart(state) ? readQuotedKey(fragment, position) : null;
    if (quotedKey) {
      state.tokens.push({ text: decodeQuotedKey(quotedKey), isQuoted: true });
      position += quotedKey.length;
    } else {
      processPathChar(state, fragment[position]);
      position += 1;
    }
  }

  if (state.inBrackets) {
    throw new Error('Unclosed bracket in JSON path');
  }

  completeCurrentPart(state);
  return state.tokens;
}

function tokenizeArrayElement(element: string, position: number): PathToken[] {
  const isPlainKey = element !== '' && !PATH_SYNTAX.test(element);
  if (isPlainKey) {
    return [{ text: element, isQuoted: false }];
  }

  const isFirst = position === 0;
  const tokens = isFirst ? tokenizeStringPath(element) : tokenizeFragment(element.trim());
  if (tokens.length === 0) {
    throw new Error('JSON path cannot be empty');
  }
  return tokens;
}

function tokenizePath(path: JsonPathInput): PathToken[] {
  if (Array.isArray(path)) {
    return path.map(String).flatMap(tokenizeArrayElement);
  }
  return tokenizeStringPath(path);
}

function isArrayIndex(text: string): boolean {
  return NON_NEGATIVE_INDEX.test(text) && Number(text) <= MAX_ARRAY_INDEX;
}

function describeToken({ text, isQuoted }: PathToken): JsonPathSegment {
  if (isQuoted) {
    return { kind: 'key', key: text };
  }
  if (text === '*') {
    return { kind: 'wildcard' };
  }
  const position = NEGATIVE_INDEX.test(text) ? resolveNegativeIndex(text) : text;
  if (position === 'last') {
    return { kind: 'last' };
  }
  if (isArrayIndex(position)) {
    return { kind: 'index', index: position };
  }
  return { kind: 'key', key: text };
}

function isPathSegment(segment: unknown): segment is string | number {
  return typeof segment === 'string' || Number.isSafeInteger(segment);
}

export function assertJsonPathInput(path: unknown): asserts path is JsonPathInput {
  const isPath =
    typeof path === 'string' || (Array.isArray(path) && Array.from(path).every(isPathSegment));
  if (!isPath) {
    throw new Error('JSON path requires a string or an array of strings and integers');
  }
}

/**
 * GraphQL coerces an empty string into a list with one empty string,
 * so `['']` addresses the same value as `''`.
 */
export function addressesWholeDocument(path: JsonPathInput): boolean {
  const isSingleEmptyElement = Array.isArray(path) && path.length === 1 && path[0] === '';
  return path.length === 0 || isSingleEmptyElement;
}

export function containsEmptySegment(path: JsonPathInput): boolean {
  const fragments = Array.isArray(path) ? path.map(String) : [path];
  return fragments.some((fragment) =>
    fragment.trim().replaceAll(QUOTED_SEGMENTS, '""').includes('..'),
  );
}

export function readPathSegmentTexts(path: JsonPathInput): string[] {
  return tokenizePath(path).map(({ text }) => text);
}

/**
 * Describe each path segment as an array position or a literal object key.
 * Every element of an array path is read by the rules of a string path.
 * Quoted keys (`'a."last"'`) are always literal.
 */
export function describeJsonPathSegments(path: JsonPathInput): JsonPathSegment[] {
  assertJsonPathInput(path);
  const tokens = tokenizePath(path);
  if (tokens.length === 0) {
    throw new Error('JSON path cannot be empty');
  }
  return tokens.map(describeToken);
}

export function addressesSingleValue(segments: JsonPathSegment[]): boolean {
  return segments.every(({ kind }) => kind !== 'wildcard');
}

export function addressesFixedPosition(segments: JsonPathSegment[]): boolean {
  return segments.every(({ kind }) => kind === 'key' || kind === 'index');
}

/**
 * In lax mode a key applied to an array is looked up in each of its elements,
 * so a key after the first segment can select several values, like a wildcard.
 */
export function canSelectSeveralValues(segments: JsonPathSegment[]): boolean {
  return segments.some(({ kind }, index) => kind === 'wildcard' || (kind === 'key' && index > 0));
}

export function addressesObjectKeys(segments: JsonPathSegment[]): boolean {
  return segments.every(({ kind }) => kind === 'key');
}

/**
 * Parse a JSON path string into an array of segments.
 *
 * If the input is already an array, returns it as-is. A segment in double quotes
 * is decoded as one literal key.
 *
 * @param path - JSON path as string (`'user.name'`, `'items[0].price'`) or array
 * @returns Array of path segments
 *
 * @example
 * ```typescript
 * parseJsonPath('user.profile.name')    // ['user', 'profile', 'name']
 * parseJsonPath('items[0].price')       // ['items', '0', 'price']
 * parseJsonPath('tags[*].name')         // ['tags', '*', 'name']
 * parseJsonPath('items[-1]')            // ['items', 'last']
 * parseJsonPath('"a.b".name')            // ['a.b', 'name']
 * parseJsonPath(['already', 'parsed'])  // ['already', 'parsed']
 * ```
 */
export function parseJsonPath(path: string | string[]): string[] {
  if (Array.isArray(path)) {
    return path;
  }
  return tokenizeStringPath(path).map(({ text }) => text);
}

/**
 * Convert an array of path segments back to a JSON path string.
 *
 * Inverse of `parseJsonPath()`. Numeric segments become bracket notation,
 * `*` becomes `[*]`, `last` becomes `[last]`.
 *
 * @param pathArray - Array of path segments
 * @returns JSON path string
 *
 * @example
 * ```typescript
 * arrayToJsonPath(['user', 'name'])        // 'user.name'
 * arrayToJsonPath(['items', '0', 'price']) // 'items[0].price'
 * arrayToJsonPath(['tags', '*', 'name'])   // 'tags[*].name'
 * ```
 */
export function arrayToJsonPath(pathArray: string[]): string {
  return pathArray
    .map((segment) => {
      if (segment === '*') return '[*]';
      if (segment === 'last') return '[last]';
      if (/^-?\d+$/.test(segment)) return `[${segment}]`;
      if (
        segment.includes('.') ||
        segment.includes('[') ||
        segment.includes(']') ||
        segment.includes('"')
      ) {
        const escaped = segment.replaceAll('"', String.raw`\"`);
        return `["${escaped}"]`;
      }
      return segment;
    })
    .join('.')
    .replaceAll('.[', '[');
}

/**
 * Validate JSON Path string syntax
 *
 * @param path - JSON path string to validate
 * @returns Validation result with error message if invalid
 *
 * @example
 * validateJsonPath('user.email') // { isValid: true }
 * validateJsonPath('items[0].name') // { isValid: true }
 * validateJsonPath('items[') // { isValid: false, error: 'Unclosed bracket in JSON path' }
 * validateJsonPath('') // { isValid: false, error: 'JSON path cannot be empty' }
 */
export function validateJsonPath(path: string): {
  isValid: boolean;
  error?: string;
} {
  try {
    const unquotedTokens = tokenizeStringPath(path).filter(({ isQuoted }) => !isQuoted);

    if (unquotedTokens.some(({ text }) => text.includes('[') || text.includes(']'))) {
      return {
        isValid: false,
        error: 'Invalid bracket notation in parsed segments',
      };
    }

    return { isValid: true };
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : 'Unknown parsing error',
    };
  }
}
