import { Prisma, PrismaSql } from '../../prisma-adapter';
import {
  addressesSingleValue,
  canSelectSeveralValues,
  describeJsonPathSegments,
  type JsonPathSegment,
} from '../../paths/json-path';
import { toTextSegments } from '../json-path';
import { treatMissingValueAsNoMatch } from '../jsonpath-expressions';

type ValuePredicate = (value: PrismaSql) => PrismaSql;

export function generateAddressedValue(
  fieldRef: PrismaSql,
  segments: JsonPathSegment[],
): PrismaSql {
  return Prisma.sql`${fieldRef}#>${toTextSegments(segments)}::text[]`;
}

export function matchAnySelectedValue(
  fieldRef: PrismaSql,
  jsonPath: string,
  predicate: ValuePredicate,
): PrismaSql {
  const anySelected = Prisma.sql`EXISTS (
    SELECT 1 FROM jsonb_path_query(${fieldRef}, ${jsonPath}::jsonpath) AS selected(value)
    WHERE ${predicate(Prisma.sql`selected.value`)}
  )`;
  return treatMissingValueAsNoMatch(fieldRef, anySelected);
}

export function matchPathValue(
  fieldRef: PrismaSql,
  jsonPath: string,
  predicate: ValuePredicate,
): PrismaSql {
  const segments = describeJsonPathSegments(jsonPath);
  if (addressesSingleValue(segments)) {
    return predicate(generateAddressedValue(fieldRef, segments));
  }
  return matchAnySelectedValue(fieldRef, jsonPath, predicate);
}

export function matchPathArray(
  fieldRef: PrismaSql,
  jsonPath: string,
  buildCondition: (source: PrismaSql, sourcePath: string) => PrismaSql,
): PrismaSql {
  const segments = describeJsonPathSegments(jsonPath);
  if (canSelectSeveralValues(segments)) {
    return matchAnySelectedValue(
      fieldRef,
      jsonPath,
      (selected) =>
        Prisma.sql`jsonb_typeof(${selected}) = 'array' AND ${buildCondition(selected, '$')}`,
    );
  }

  const isArray = Prisma.sql`jsonb_typeof(${generateAddressedValue(fieldRef, segments)}) = 'array'`;
  return Prisma.sql`(${isArray} AND ${buildCondition(fieldRef, jsonPath)})`;
}
