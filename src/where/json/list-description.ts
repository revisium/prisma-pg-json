export const MAX_JSON_LIST_VALUES = 100;

function isExactJsonPrimitive(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    Number.isFinite(value)
  );
}

export function canCompareAsSet(values: unknown[], isInsensitive: boolean): boolean {
  return !isInsensitive && Array.from(values).every(isExactJsonPrimitive);
}

export function assertJsonListSize(values: unknown[], operator: string): void {
  if (values.length > MAX_JSON_LIST_VALUES) {
    throw new Error(
      `${operator} accepts at most ${MAX_JSON_LIST_VALUES} values for this filter, got ${values.length}`,
    );
  }
}
