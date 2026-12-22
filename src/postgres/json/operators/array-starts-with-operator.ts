import { Prisma, PrismaSql } from '../../../prisma-adapter';
import { isJsonOperand } from '../../../where/json/comparison-description';
import { generateJsonbValue, escapeRegex } from '../utils';
import { matchPathArray } from '../selected-values';
import { BaseOperator } from './base-operator';
import {
  generateJsonPathLikeRegex,
  generateJsonPathExistsWithParam,
} from '../../jsonpath-expressions';

export class ArrayStartsWithOperator extends BaseOperator<unknown> {
  readonly key = 'array_starts_with' as const;

  validate(value: unknown): boolean {
    return isJsonOperand(value);
  }

  generateCondition(
    fieldRef: PrismaSql,
    jsonPath: string,
    value: unknown,
    isInsensitive: boolean,
  ): PrismaSql {
    // Compare structured endpoints as JSONB; JSONPath equality unwraps nested arrays.
    if (value !== null && typeof value === 'object') {
      return Prisma.sql`EXISTS (
        SELECT 1 FROM jsonb_path_query(${fieldRef}, ${jsonPath}::jsonpath) AS container(value)
        WHERE jsonb_typeof(container.value) = 'array'
          AND container.value -> 0 = ${generateJsonbValue(value)}
      )`;
    }

    return matchPathArray(fieldRef, jsonPath, (source, sourcePath) =>
      this.matchEndpoint(source, `${sourcePath}[0]`, value, isInsensitive),
    );
  }

  private matchEndpoint(
    source: PrismaSql,
    endpointPath: string,
    value: unknown,
    isInsensitive: boolean,
  ): PrismaSql {
    if (isInsensitive && typeof value === 'string') {
      return generateJsonPathLikeRegex(source, endpointPath, `^${escapeRegex(value)}$`, true);
    }
    return generateJsonPathExistsWithParam(
      source,
      `${endpointPath} ? (@ == $val)`,
      generateJsonbValue(value),
    );
  }
}
