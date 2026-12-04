export default [{
  files: ['**/*.{js,jsx,mjs}'],
  ignores: ['dist/**', 'node_modules/**'],
  languageOptions: {
    ecmaVersion: 'latest',
    parserOptions: {ecmaFeatures: {jsx: true}}
  },
  rules: {
    'no-debugger': 'error',
    'no-dupe-keys': 'error',
    'no-unreachable': 'error',
    'no-unsafe-finally': 'error',
    'no-duplicate-case': 'error',
    'no-constant-binary-expression': 'error'
  }
}];
