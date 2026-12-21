// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// The screens keep the web app's logic line for line, so React-compiler style advice on that logic
// stays a warning. Real mistakes (undefined names, broken imports, hook order) are errors.
const ADVICE = ['set-state-in-effect', 'refs', 'immutability', 'purity', 'static-components', 'preserve-manual-memoization', 'use-memo', 'globals', 'error-boundaries', 'set-state-in-render'];

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'android/*', 'scripts/*'] },
  {
    files: ['src/**/*.js'],
    settings: { 'import/resolver': { typescript: { project: './jsconfig.json' } } },
    rules: {
      'no-undef': 'error',
      'import/named': 'error',
      'react/no-unescaped-entities': 'off',
      'react/display-name': 'off',
      ...Object.fromEntries(ADVICE.map((r) => [`react-hooks/${r}`, 'warn'])),
    },
  },
]);
