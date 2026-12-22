import type { JsonFilter } from '../../types';
import {
  addressesWholeDocument,
  assertJsonPathInput,
  containsEmptySegment,
} from '../../paths/json-path';

export interface JsonPathDescription {
  isValid: boolean;
  isSpecialPath: boolean;
}

export function assertJsonFilter(filter: unknown, fieldName: string): asserts filter is JsonFilter {
  if (typeof filter !== 'object' || filter === null || Array.isArray(filter)) {
    throw new Error(`JSON filter for field ${fieldName} requires an object`);
  }
}

export function describeJsonPath(path: JsonFilter['path']): JsonPathDescription {
  assertJsonPathInput(path);

  if (addressesWholeDocument(path)) {
    return {
      isValid: true,
      isSpecialPath: true,
    };
  }

  if (containsEmptySegment(path)) {
    return {
      isValid: false,
      isSpecialPath: false,
    };
  }

  return {
    isValid: true,
    isSpecialPath: false,
  };
}

export function* describeJsonFilter(
  filter: JsonFilter,
): Generator<[key: string, value: unknown], void, undefined> {
  const entries = Object.entries(filter);

  for (const [key, value] of entries) {
    if (
      key === 'path' ||
      key === 'mode' ||
      key === 'searchLanguage' ||
      key === 'searchType' ||
      key === 'searchIn' ||
      value === undefined
    ) {
      continue;
    }

    yield [key, value];
  }
}

export function* describeSpecialPathFilter(
  filter: JsonFilter,
): Generator<[key: string, value: unknown], void, undefined> {
  const entries = Object.entries(filter);

  for (const [key, value] of entries) {
    if (key === 'path' || key === 'mode' || value === undefined) {
      continue;
    }

    yield [key, value];
  }
}
