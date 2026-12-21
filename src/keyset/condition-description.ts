export interface KeysetConditionBranch {
  equalityIndexes: number[];
  comparisonIndex: number;
}

export function assertCursorValueCount(columnCount: number, valueCount: number): void {
  if (valueCount !== columnCount) {
    throw new Error(
      `Keyset cursor requires ${columnCount} values to match the sort columns, got ${valueCount}`,
    );
  }
}

/**
 * Lazily describe the lexicographic branches for a set of sort columns.
 * The SQL expressions and cursor values are resolved by the PostgreSQL layer.
 */
export function* describeKeysetCondition(
  columnCount: number,
): Generator<KeysetConditionBranch> {
  for (let comparisonIndex = 0; comparisonIndex < columnCount; comparisonIndex++) {
    yield {
      equalityIndexes: Array.from({ length: comparisonIndex }, (_, index) => index),
      comparisonIndex,
    };
  }
}
