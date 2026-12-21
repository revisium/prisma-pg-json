import type { JsonPathInput } from '../types';
import { describeJsonPathSegments, type JsonPathSegment } from '../paths/json-path';

const PLAIN_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function quoteJsonPathKey(key: string): string {
  return JSON.stringify(key);
}

function isPlainKey(key: string): boolean {
  return PLAIN_KEY.test(key) && key !== 'last';
}

function renderSegment(segment: JsonPathSegment): string {
  switch (segment.kind) {
    case 'wildcard':
      return '[*]';
    case 'last':
      return '[last]';
    case 'index':
      return `[${segment.index}]`;
    case 'key':
      return `.${isPlainKey(segment.key) ? segment.key : quoteJsonPathKey(segment.key)}`;
  }
}

export function renderJsonPath(segments: JsonPathSegment[]): string {
  return `$${segments.map(renderSegment).join('')}`;
}

/**
 * Convert path to PostgreSQL JSON Path format
 *
 * @param path - JSON path as string or array
 * @returns PostgreSQL JSON Path string ($.path.format)
 *
 * @example
 * convertToJsonPath('user.profile.email') // '$.user.profile.email'
 * convertToJsonPath('items[0].name') // '$.items[0].name'
 * convertToJsonPath('products[*].tags') // '$.products[*].tags'
 * convertToJsonPath(['user', 'email']) // '$.user.email'
 * convertToJsonPath(['items', '0', 'name']) // '$.items[0].name'
 * convertToJsonPath(['user', 'first name']) // '$.user."first name"'
 */
export function convertToJsonPath(path: JsonPathInput): string {
  return renderJsonPath(describeJsonPathSegments(path));
}

export function toTextSegments(segments: JsonPathSegment[]): string[] {
  return segments.map((segment) => {
    switch (segment.kind) {
      case 'wildcard':
        return '*';
      case 'last':
        return '-1';
      case 'index':
        return segment.index;
      case 'key':
        return segment.key;
    }
  });
}
