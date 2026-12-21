import { Prisma, PrismaSql } from '../../../prisma-adapter';
import { prepareJsonMembershipOperand } from '../../../where/json/comparison-description';
import { generateJsonMembership } from '../membership';
import { BaseOperator } from './base-operator';

export class InOperator extends BaseOperator<unknown[]> {
  readonly key = 'in';

  validate(value: unknown[]): boolean {
    return Array.isArray(value);
  }

  preprocessValue(value: unknown): unknown[] {
    return prepareJsonMembershipOperand(value, 'in');
  }

  generateCondition(
    fieldRef: PrismaSql,
    jsonPath: string,
    value: unknown[],
    isInsensitive: boolean,
  ): PrismaSql {
    if (value.length === 0) {
      return Prisma.sql`FALSE`;
    }

    return generateJsonMembership(fieldRef, jsonPath, this.key, value, isInsensitive);
  }

  getErrorMessage(context: string): string {
    if (context === 'validation failed') {
      return 'in operator requires an array value';
    }
    return super.getErrorMessage(context);
  }
}
