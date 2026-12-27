// Mistakes this board has made before, stated as rules about the code. What the page does is checked in tests/guards.
import js from '@eslint/js';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import page from './tests/static/page.js';

// The script inside index.html, read in place.
const html = { meta: { name: 'inline-script' }, supportsAutofix: false, preprocess: text => [{ text: page.inline(text), filename: 'page.js' }], postprocess: L => L.flat() };

// Matches d['pick:' + id] and d[`pick:${id}`], except in the three functions that look after them.
const trusted = ':not(VariableDeclarator[id.name="readPick"] *, FunctionDeclaration[id.name=/^(setPick|dropPick)$/] *)';
const savedKey = `MemberExpression[computed=true] > BinaryExpression.property[left.value=/^(pick|more):$/]${trusted}, MemberExpression[computed=true] > TemplateLiteral.property[quasis.0.value.raw=/^(pick|more):$/]${trusted}`;
const rules = [
  // A save can hold anything: another tab, an old version or a person may have written it.
  { selector: savedKey, message: 'Read a saved pick through readPick or myPick, which check it first. Change one through setPick or dropPick.' },
  // A browser can refuse to save, and picks were lost without a word.
  { selector: "TryStatement:has(CallExpression[callee.property.name='setItem']) > CatchClause[body.body.length=0]", message: "The browser may refuse to save. Say so on the page, or note why it doesn't matter with an eslint-disable comment." },
  { selector: "CallExpression[callee.object.name='localStorage'][callee.property.name='clear']", message: "This would erase every week's picks." },
  // Kickoffs are stored as text. Text compares by its letters.
  { selector: "BinaryExpression[operator=/^([<>]=?|-)$/] > MemberExpression.left[property.name='t'][object.name=/^(g|a|b)$/]", message: 'g.t is text. Compare Date.parse(g.t).' },
];

export default defineConfig([
  { ignores: ['tests/shots/', 'tests/practice/shots/', 'node_modules/'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  { files: ['*.html'], processor: html },
  {
    files: ['*.js', '**/*.html/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { sourceType: 'script', ecmaVersion: 'latest', globals: globals.browser },
    rules: {
      'no-restricted-syntax': ['error', ...rules],
      'no-undef': 'off', 'no-unused-vars': 'off', // the files share their names, and the type check follows them across
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-eval': 'error', 'no-implied-eval': 'error', 'no-self-compare': 'error', 'no-cond-assign': ['error', 'except-parens'],
    },
  },
  {
    files: ['relay/**/*.js'], extends: [js.configs.recommended],
    languageOptions: { sourceType: 'module', ecmaVersion: 'latest', globals: globals.node },
    rules: { 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
  {
    files: ['tests/**/*.js'], extends: [js.configs.recommended],
    languageOptions: { sourceType: 'commonjs', ecmaVersion: 'latest', globals: { ...globals.node, ...globals.browser } },
    rules: {
      'no-undef': 'off', 'no-unused-vars': 'off', 'no-empty': 'off', 'no-cond-assign': 'off', 'no-regex-spaces': 'off',
      // A check that is switched off passes for ever.
      'no-restricted-syntax': ['error', { selector: "CallExpression[callee.property.name=/^(skip|only|todo|fixme)$/]", message: 'Fix or delete the test. A skipped one always passes.' }],
    },
  },
]);
