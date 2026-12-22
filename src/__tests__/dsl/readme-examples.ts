import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import type { JsonPathInput } from '../../index';

const README = fs.readFileSync(path.resolve(__dirname, '../../../README.md'), 'utf8');
const CODE_BLOCK = /^```typescript\n([\s\S]*?)^```$/gm;
const INLINE_CODE = /`([^`\n]+)`/g;
const PLACEHOLDER_DATE = /^date\d$/;
const PATH_SYNTAX = /[.["]/;
const STRING_PATTERN_OPERATORS = [
  'contains',
  'startsWith',
  'endsWith',
  'string_contains',
  'string_starts_with',
  'string_ends_with',
];
const FILTER_OPTIONS = ['path', 'mode', 'searchLanguage', 'searchType', 'searchIn'];

type LiteralObject = Record<string, unknown>;

export interface ClauseExample {
  clause: 'where' | 'orderBy';
  api: 'query' | 'subSchema';
  name: string;
  value: LiteralObject;
}

export interface CallExample {
  name: string;
  functionName: string;
  args: unknown[];
  expected: unknown;
}

type CodeBlock =
  | { kind: 'program'; source: ts.SourceFile }
  | { kind: 'fields'; literal: ts.ObjectLiteralExpression }
  | { kind: 'filters'; literal: ts.ArrayLiteralExpression };

function parseSource(code: string): ts.SourceFile | null {
  const { diagnostics } = ts.transpileModule(code, { reportDiagnostics: true });
  if (diagnostics?.length) {
    return null;
  }
  return ts.createSourceFile('example.ts', code, ts.ScriptTarget.Latest, true);
}

function parseExpression(code: string): ts.Expression | null {
  const statement = parseSource(`(${code}\n)`)?.statements[0];
  if (!statement || !ts.isExpressionStatement(statement)) {
    return null;
  }
  return ts.isParenthesizedExpression(statement.expression)
    ? statement.expression.expression
    : null;
}

function parseCodeBlock(code: string): CodeBlock {
  const filters = parseExpression(`[${code.replaceAll(/^\}$/gm, '},')}]`);
  if (filters && ts.isArrayLiteralExpression(filters)) {
    return { kind: 'filters', literal: filters };
  }

  const fields = parseExpression(`{${code}}`);
  if (fields && ts.isObjectLiteralExpression(fields)) {
    return { kind: 'fields', literal: fields };
  }

  const source = parseSource(code);
  if (!source) {
    throw new Error(`README code block is not valid TypeScript:\n${code}`);
  }
  return { kind: 'program', source };
}

function readProperties(node: ts.ObjectLiteralExpression): Array<[string, unknown]> {
  return node.properties.map((property) => {
    if (!ts.isPropertyAssignment(property)) {
      throw new Error(`Unsupported property in README example: ${property.getText()}`);
    }
    return [property.name.getText(), readLiteral(property.initializer)];
  });
}

function isDateCall(node: ts.Expression): node is ts.NewExpression {
  return ts.isNewExpression(node) && node.expression.getText() === 'Date';
}

function readLiteral(node: ts.Expression): unknown {
  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries(readProperties(node));
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.map(readLiteral);
  }
  if (isDateCall(node)) {
    return new Date(readLiteral(node.arguments![0]) as string);
  }
  if (PLACEHOLDER_DATE.test(node.getText())) {
    return new Date('2024-06-01');
  }
  if (ts.isStringLiteral(node)) {
    return node.text;
  }
  return JSON.parse(node.getText());
}

function isSubSchemaClause(clause: ts.PropertyAssignment): boolean {
  const call = ts.findAncestor(clause, ts.isCallExpression);
  return call?.expression.getText().startsWith('buildSubSchema') ?? false;
}

function describeClause(
  { clause, api }: Pick<ClauseExample, 'clause' | 'api'>,
  value: LiteralObject,
): ClauseExample {
  return { clause, api, value, name: `${api} ${clause} ${JSON.stringify(value)}` };
}

function splitConditions(clause: ts.PropertyAssignment): LiteralObject[] {
  const { initializer } = clause;
  if (ts.isObjectLiteralExpression(initializer)) {
    return readProperties(initializer).map(([field, value]) => ({ [field]: value }));
  }
  return readLiteral(initializer) as LiteralObject[];
}

function findClauses(source: ts.SourceFile): ts.PropertyAssignment[] {
  const clauses: ts.PropertyAssignment[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node) && /^(where|orderBy)$/.test(node.name.getText())) {
      clauses.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return clauses;
}

function readClause(clause: ts.PropertyAssignment): ClauseExample[] {
  const description = {
    clause: clause.name.getText() as ClauseExample['clause'],
    api: isSubSchemaClause(clause) ? ('subSchema' as const) : ('query' as const),
  };
  return splitConditions(clause).map((value) => describeClause(description, value));
}

function isFilterObject(value: unknown): value is LiteralObject {
  return typeof value === 'object' && value !== null && !(value instanceof Date);
}

function pickDefined(filter: LiteralObject, keys: string[]): LiteralObject {
  return Object.fromEntries(keys.filter((key) => key in filter).map((key) => [key, filter[key]]));
}

function splitOperators(filter: LiteralObject): LiteralObject[] {
  const operators = Object.keys(filter).filter((key) => !FILTER_OPTIONS.includes(key));
  return operators.flatMap((operator) => {
    if (operator === 'search') {
      const options = FILTER_OPTIONS.filter((option) => option !== 'mode');
      return [pickDefined(filter, [...options, operator])];
    }

    const plain = pickDefined(filter, ['path', operator]);
    if ('mode' in filter && STRING_PATTERN_OPERATORS.includes(operator)) {
      return [plain, { ...plain, mode: filter.mode }];
    }
    return [plain];
  });
}

function readFieldReference(literal: ts.ObjectLiteralExpression): ClauseExample[] {
  return readProperties(literal)
    .flatMap(([field, filter]) =>
      isFilterObject(filter)
        ? splitOperators(filter).map((single) => ({ [field]: single }))
        : [{ [field]: filter }],
    )
    .map((value) => describeClause({ clause: 'where', api: 'query' }, value));
}

function readCalls(source: ts.SourceFile): CallExample[] {
  return source.statements.flatMap((statement) => {
    if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) {
      return [];
    }
    const [comment] = ts.getTrailingCommentRanges(source.text, statement.end) ?? [];
    if (!comment) {
      return [];
    }

    const expected = parseExpression(source.text.slice(comment.pos + '//'.length, comment.end));
    if (!expected) {
      throw new Error(`README result is not a literal: ${statement.getText()}`);
    }
    const call = statement.expression;
    return [
      {
        name: call.getText(),
        functionName: call.expression.getText(),
        args: call.arguments.map(readLiteral),
        expected: readLiteral(expected),
      },
    ];
  });
}

function readInlinePath(code: string): JsonPathInput[] {
  const property = parseExpression(`{${code}}`);
  if (property && ts.isObjectLiteralExpression(property)) {
    return findPaths(property);
  }

  const literal = parseExpression(code);
  if (literal && ts.isArrayLiteralExpression(literal)) {
    return [readLiteral(literal) as JsonPathInput];
  }
  if (literal && ts.isStringLiteral(literal) && PATH_SYNTAX.test(literal.text)) {
    return [literal.text];
  }
  return [];
}

function findPaths(literal: ts.ObjectLiteralExpression): JsonPathInput[] {
  return literal.properties.flatMap((property) => {
    if (!ts.isPropertyAssignment(property)) {
      return [];
    }
    if (property.name.getText() === 'path') {
      return [readLiteral(property.initializer) as JsonPathInput];
    }
    return ts.isObjectLiteralExpression(property.initializer)
      ? findPaths(property.initializer)
      : [];
  });
}

function readInlinePaths(markdown: string): JsonPathInput[] {
  const paths = [...markdown.matchAll(INLINE_CODE)].flatMap(([, code]) => readInlinePath(code));
  return [...new Map(paths.map((item) => [JSON.stringify(item), item])).values()];
}

function readSection(heading: string): string {
  const [, body] = README.split(`\n${heading}\n`);
  if (body === undefined) {
    throw new Error(`README section is missing: ${heading}`);
  }
  return body.split(/^#/m)[0];
}

const codeBlocks = [...README.matchAll(CODE_BLOCK)].map(([, code]) => code);
const parsedBlocks = codeBlocks.map(parseCodeBlock);
const programs = parsedBlocks.flatMap((block) => (block.kind === 'program' ? [block.source] : []));
const clauses = programs.flatMap(findClauses);

export const clauseCounts = {
  written: codeBlocks.join('\n').match(/\b(where|orderBy):/g)?.length,
  extracted: clauses.length,
};

export const clauseExamples: ClauseExample[] = [
  ...clauses.flatMap(readClause),
  ...parsedBlocks.flatMap((block) =>
    block.kind === 'filters'
      ? block.literal.elements.map((filter) =>
          describeClause({ clause: 'where', api: 'query' }, readLiteral(filter) as LiteralObject),
        )
      : [],
  ),
];

export const operatorExamples: ClauseExample[] = parsedBlocks.flatMap((block) =>
  block.kind === 'fields' ? readFieldReference(block.literal) : [],
);

export const callExamples: CallExample[] = programs.flatMap(readCalls);

export const documentedPaths: JsonPathInput[] = readInlinePaths(README.replaceAll(CODE_BLOCK, ''));

export const documentedSubSchemaPaths = readSection('#### Path Format')
  .split('\n')
  .flatMap((row) => /^\| `'([^']+)'`/.exec(row)?.[1] ?? []);
