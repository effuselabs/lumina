import {
  bookVariablesBlock,
  cssVariablesBlock,
  materialGlassBlock,
  motionVariablesBlock,
  themedVariablesBlock,
  viewTransitionBlock,
} from './tokens';

/** The full contents of app/tokens.css. */
export function tokenStylesheet(): string {
  return [
    '/* Generated from lib/design/tokens.ts by `npm run tokens:css`. Do not edit. */',
    cssVariablesBlock(),
    '',
    themedVariablesBlock('light'),
    '',
    themedVariablesBlock('dark'),
    '',
    bookVariablesBlock(),
    '',
    motionVariablesBlock(),
    '',
    materialGlassBlock(),
    '',
    viewTransitionBlock(),
    '',
  ].join('\n');
}
