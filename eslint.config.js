import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// The security rules of SECURITY.md that a linter can hold: no network, no code from strings,
// no raw HTML, no tokens.
const forbidden = [
  { selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]", message: 'Render through Lit; never set raw HTML.' },
  { selector: "MemberExpression[property.name='auth']", message: 'The cards never touch hass.auth.' },
  { selector: "CallExpression[callee.property.name='sendBeacon']", message: 'No network access.' },
  { selector: 'ImportExpression', message: 'No dynamic imports: everything is bundled.' },
];

export default [
  { ignores: ['dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'private/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      '@typescript-eslint/no-explicit-any': 'off', // Home Assistant's attributes are untyped
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['src/**'],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': ['error', ...forbidden],
      'no-restricted-globals': ['error', 'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'localStorage', 'sessionStorage'],
      'no-restricted-imports': ['error', { patterns: ['lit/directives/unsafe-*', 'lit-html/directives/unsafe-*'] }],
    },
  },
  {
    files: ['scripts/**', 'tests/**', 'demo/**', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
