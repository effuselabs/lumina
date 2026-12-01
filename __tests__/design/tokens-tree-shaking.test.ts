import { readFileSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import {
  brand,
  gradients,
  material,
  prohibitedPairs,
  shadows,
  statusOnDark,
  statusTheme,
} from '@/lib/design/tokens';

/**
 * lib/design/tokens.ts does no work at load (#184).
 *
 * Client components import one or two values from tokens.ts, and the bundler
 * drops the rest only if declaring them does nothing. A single computed
 * constant (a `.map`, an `Object.fromEntries`, a spread) is a side effect as
 * far as the minifier knows, so it stays, and so does every token it reads:
 * that is how the whole file reached /book. This test reads the file's own
 * syntax and allows a top-level declaration to be only a literal, a reference,
 * or a function. Anything derived belongs inside a function.
 */

const FILE = join(process.cwd(), 'lib/design/tokens.ts');

/** Nodes the minifier cannot prove free of side effects. */
const IMPURE = new Set([
  ts.SyntaxKind.CallExpression,
  ts.SyntaxKind.NewExpression,
  ts.SyntaxKind.TaggedTemplateExpression,
  ts.SyntaxKind.SpreadElement,
  ts.SyntaxKind.SpreadAssignment,
  ts.SyntaxKind.AwaitExpression,
  ts.SyntaxKind.BinaryExpression,
  ts.SyntaxKind.PrefixUnaryExpression,
  ts.SyntaxKind.PostfixUnaryExpression,
  // A property read could be a getter, so the minifier keeps every one it
  // cannot prove is unused: `themed` once kept 80 of them (#155).
  ts.SyntaxKind.PropertyAccessExpression,
  ts.SyntaxKind.ElementAccessExpression,
]);

function impurities(node: ts.Node, source: ts.SourceFile): string[] {
  // A function body runs when it is called, not when the file loads.
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return [];
  const here = IMPURE.has(node.kind)
    ? [
        `${ts.SyntaxKind[node.kind]} at line ${
          source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
        }: ${node.getText(source).slice(0, 60)}`,
      ]
    : [];
  return [
    ...here,
    ...node.getChildren(source).flatMap(child => impurities(child, source)),
  ];
}

describe('lib/design/tokens.ts', () => {
  const source = ts.createSourceFile(
    FILE,
    readFileSync(FILE, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );

  it('declares only literals, references and functions at the top level', () => {
    const found = source.statements.flatMap(statement => {
      if (
        ts.isFunctionDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement)
      ) {
        return [];
      }
      if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.flatMap(declaration =>
          declaration.initializer
            ? impurities(declaration.initializer, source)
            : []
        );
      }
      return [`a top-level ${ts.SyntaxKind[statement.kind]}`];
    });

    if (found.length) {
      throw new Error(
        'tokens.ts computes values at load, which keeps the whole file in ' +
          'every browser bundle that imports any token from it. Move each ' +
          'into a function:\n  ' +
          found.join('\n  ')
      );
    }
  });
});

/**
 * Values written out instead of read from another token, because a top-level
 * read would stay in every bundle. Each still has to match its source.
 */
describe('values written out in tokens.ts', () => {
  it('match the tokens they copy', () => {
    expect(gradients.radiant).toBe(
      `linear-gradient(135deg, ${brand.gold} 0%, ${brand.coral} 100%)`
    );
    expect(gradients.radiantReverse).toBe(
      `linear-gradient(135deg, ${brand.coral} 0%, ${brand.gold} 100%)`
    );
    expect(prohibitedPairs[0].background).toBe(brand.coral);
    expect(material.lit.shadow.light).toBe(shadows.xl);
    for (const name of Object.keys(statusOnDark) as Array<
      keyof typeof statusOnDark
    >) {
      expect(statusTheme.dark[name].ink).toBe(statusOnDark[name]);
    }
  });
});
