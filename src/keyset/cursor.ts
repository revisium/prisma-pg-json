import { createHash } from 'node:crypto';
import { JsonOrderByInput, OrderByPart, CursorValue } from '../types';
import { parseJsonPath, stringifyPathSegments } from '../paths/json-path';

interface CursorPayload {
  v: CursorValue[];
  t: string;
  h: string;
}

/**
 * Encode cursor values into an opaque base64url string for keyset pagination.
 *
 * @param values - Sort column values extracted from the last row
 * @param tiebreaker - Unique row identifier (e.g., versionId) for deterministic ordering
 * @param sortHash - Hash from `computeSortHash()` to detect sort order changes
 * @returns Opaque cursor string to pass as `after` parameter
 */
export function encodeCursor(values: CursorValue[], tiebreaker: string, sortHash: string): string {
  const payload: CursorPayload = { v: values, t: tiebreaker, h: sortHash };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

/**
 * Decode an opaque cursor string back into its components.
 *
 * Returns null for invalid or malformed cursors (never throws).
 *
 * @param cursor - Opaque cursor string from `encodeCursor()`
 * @returns Decoded values, tiebreaker, and sortHash, or null if invalid
 */
export function decodeCursor(cursor: string): {
  values: CursorValue[];
  tiebreaker: string;
  sortHash: string;
} | null {
  try {
    const json = Buffer.from(cursor, 'base64url').toString('utf-8');
    const payload = JSON.parse(json) as CursorPayload;

    if (
      !payload ||
      !Array.isArray(payload.v) ||
      typeof payload.t !== 'string' ||
      typeof payload.h !== 'string'
    ) {
      return null;
    }

    if (!payload.v.every(isValidCursorValue)) {
      return null;
    }

    return { values: payload.v, tiebreaker: payload.t, sortHash: payload.h };
  } catch {
    return null;
  }
}

function isValidCursorValue(value: unknown): value is CursorValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

/**
 * Compute a SHA256-based hash of the sort configuration.
 *
 * Used to detect when the sort order changes between pagination pages.
 * If the hash from a decoded cursor doesn't match the current sort,
 * the cursor should be rejected.
 *
 * @param parts - OrderByPart array from `generateOrderByParts()`
 * @returns 16-character hex hash string
 */
export function computeSortHash(parts: OrderByPart[]): string {
  const key = parts
    .map((p) => {
      if (p.isJson && p.jsonConfig) {
        const path = Array.isArray(p.jsonConfig.path)
          ? p.jsonConfig.path.join('.')
          : p.jsonConfig.path;
        return `${p.fieldName}:json:${path}:${p.jsonConfig.type || 'text'}:${p.jsonConfig.aggregation || ''}:${p.direction}`;
      }
      return `${p.fieldName}:${p.direction}`;
    })
    .join('|');
  return createHash('sha256').update(key).digest('hex').substring(0, 16);
}

/**
 * Extract cursor values from a result row based on the sort configuration.
 *
 * For JSON fields, walks the JSON data using the configured path.
 * Wildcard `*` segments return null (aggregation is computed in SQL).
 *
 * @param row - Result row object
 * @param parts - OrderByPart array from `generateOrderByParts()`
 * @returns Array of cursor values matching the sort columns
 */
export function extractCursorValues(
  row: Record<string, unknown>,
  parts: OrderByPart[],
): CursorValue[] {
  return parts.map((part) => {
    if (part.isJson && part.jsonConfig) {
      return extractJsonValue(row[part.fieldName], part.jsonConfig);
    }
    return toCursorValue(row[part.fieldName]);
  });
}

function toCursorValue(value: unknown): CursorValue {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return null;
}

function extractJsonValue(data: unknown, jsonConfig: JsonOrderByInput): CursorValue {
  if (data === null || data === undefined) {
    return null;
  }

  const pathSegments = parseJsonPath(stringifyPathSegments(jsonConfig.path));
  const resolved = resolveJsonPath(data, pathSegments);
  return toCursorValue(resolved);
}

function resolveJsonPath(data: unknown, pathSegments: string[]): unknown {
  let current: unknown = data;

  for (const segment of pathSegments) {
    if (current === null || current === undefined || segment === '*') {
      return null;
    }
    if (typeof current !== 'object') {
      return null;
    }
    if (Array.isArray(current)) {
      current = resolveArraySegment(current, segment);
    } else {
      current = (current as Record<string, unknown>)[segment];
    }
  }

  return current;
}

function resolveArraySegment(array: unknown[], segment: string): unknown {
  if (segment !== 'last' && !/^-?\d+$/.test(segment)) {
    return null;
  }
  const index = segment === 'last' ? -1 : Number(segment);
  return array[index < 0 ? array.length + index : index];
}
