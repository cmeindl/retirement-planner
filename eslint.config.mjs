import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Naming rules (docs/NAMING.md). Names we own are checked; names that come from outside (DynamoDB
// attributes, API fields, env vars, headers) arrive as object properties or by destructuring and are
// left alone, because renaming them would break stored data or clients.
// An acronym is written as a word (userId, apiUrl, parseJson), so a run of capitals is refused
// unless the whole name is an UPPER_CASE constant. Names too vague to say what they hold are refused too.
const clearName = {
  regex: '^(?:tmp|temp|foo|obj|val|arr|stuff)$|^(?![A-Z0-9_]+$).*(?:[A-Z]{3}|[a-z0-9][A-Z]{2}$)',
  match: false,
}
// components: the file may declare React components (PascalCase functions and consts).
// typed: the file is linted with type information, so booleans can be checked too.
function namingRule({ components = false, typed = false } = {}) {
  const value = components ? ['camelCase', 'PascalCase'] : ['camelCase']
  const options = [
    { selector: 'default', format: ['camelCase'], leadingUnderscore: 'allow', custom: clearName },
    { selector: 'variable', format: ['camelCase'], leadingUnderscore: 'allow', custom: clearName },
    {
      selector: 'variable',
      modifiers: ['const'],
      format: [...value, 'UPPER_CASE'],
      leadingUnderscore: 'allow',
      custom: clearName,
    },
    { selector: 'function', format: value, custom: clearName },
    { selector: 'parameter', format: ['camelCase'], leadingUnderscore: 'allow', custom: clearName },
    { selector: 'typeLike', format: ['PascalCase'], custom: clearName },
    { selector: 'interface', format: ['PascalCase'], custom: { regex: '^I[A-Z]|[A-Z]{3}', match: false } },
    { selector: 'typeParameter', format: ['PascalCase'] },
    { selector: 'enumMember', format: ['PascalCase', 'UPPER_CASE'] },
    { selector: 'import', format: null },
    { selector: ['variable', 'parameter'], modifiers: ['destructured'], format: null },
    { selector: ['objectLiteralProperty', 'objectLiteralMethod', 'typeProperty', 'typeMethod'], format: null },
  ]
  if (typed) {
    // A boolean reads as a yes/no question: isReady, hasGoal, canEdit.
    options.push({
      selector: ['variable', 'parameter'],
      types: ['boolean'],
      format: ['PascalCase'],
      prefix: ['is', 'has', 'can', 'should', 'did', 'will', 'was'],
      leadingUnderscore: 'allow',
    })
  }
  return ['error', ...options]
}

export default tseslint.config(
  { ignores: ['dist/', 'cdk.out/', 'coverage/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['src/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Naming: JavaScript files are parsed with the TypeScript parser so one rule covers everything.
    files: ['**/*.{js,mjs}'],
    languageOptions: { parser: tseslint.parser },
    rules: { '@typescript-eslint/naming-convention': namingRule() },
  },
  {
    files: ['**/*.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/naming-convention': namingRule({ typed: true }) },
  },
  {
    files: ['**/*.tsx'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/naming-convention': namingRule({ typed: true, components: true }) },
  },
  prettier,
)
