import { describeJsonPathSegments, type JsonPathSegment } from '../../paths/json-path';
import type { JsonPathInput } from '../../types';

const key = (name: string): JsonPathSegment => ({ kind: 'key', key: name });
const index = (position: string): JsonPathSegment => ({ kind: 'index', index: position });
const wildcard: JsonPathSegment = { kind: 'wildcard' };
const last: JsonPathSegment = { kind: 'last' };

describe('describeJsonPathSegments', () => {
  it.each<[JsonPathInput, JsonPathSegment[]]>([
    [['address.city'], [key('address'), key('city')]],
    [['a.b', 'c'], [key('a'), key('b'), key('c')]],
    [['a', 'b.c'], [key('a'), key('b'), key('c')]],
    [['$.a.b'], [key('a'), key('b')]],
    [['a', '$.b'], [key('a'), key('$'), key('b')]],
    [['items[0].name'], [key('items'), index('0'), key('name')]],
    [['items[*]', 'name'], [key('items'), wildcard, key('name')]],
    [['items[-1]', 'name'], [key('items'), last, key('name')]],
    [['items', 0], [key('items'), index('0')]],
    [['items', -1], [key('items'), last]],
    [['[0]'], [index('0')]],
    ['$[0]', [index('0')]],
    [['*', 'last', '-1'], [wildcard, last, last]],
    [['a[b]'], [key('a'), key('b')]],
    [['a.'], [key('a')]],
    [['.a'], [key('a')]],
  ])('reads %j as path fragments', (path, segments) => {
    expect(describeJsonPathSegments(path)).toEqual(segments);
  });

  it.each<[string, string]>([
    ['"a.b"', 'a.b'],
    ['"last"', 'last'],
    ['"0"', '0'],
    ['"a..b"', 'a..b'],
    ['""', ''],
    [String.raw`"a\"b.c"`, 'a"b.c'],
  ])('reads the quoted element %s as one literal key', (element, name) => {
    expect(describeJsonPathSegments([element])).toEqual([key(name)]);
    expect(describeJsonPathSegments(element)).toEqual([key(name)]);
  });

  it.each(['my key', ' padded ', 'a-b', 'a"b', 'a]', '**', '$', 'n ? (@ > 1)', '"unclosed'])(
    'reads the plain element %j as one literal key',
    (element) => {
      expect(describeJsonPathSegments([element])).toEqual([key(element)]);
    },
  );

  it.each<[JsonPathInput, string]>([
    [[], 'JSON path cannot be empty'],
    [[''], 'JSON path cannot be empty'],
    [['a', ''], 'JSON path cannot be empty'],
    [['a', '.'], 'JSON path cannot be empty'],
    [['$.'], 'JSON path cannot be empty'],
    [['items['], 'Unclosed bracket in JSON path'],
    [['items[0', 'name'], 'Unclosed bracket in JSON path'],
    [['items[-2]'], 'Negative index -2 is not supported yet'],
    [[String.raw`"a\qb"`], 'Invalid quoted key in JSON path'],
  ])('rejects %j', (path, message) => {
    expect(() => describeJsonPathSegments(path)).toThrow(message);
  });
});
