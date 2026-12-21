# Tests

Unit tests for the pure logic: formatting, the syntax tokenizer,
semantic state colors, list pagination, and the GitHub client error
mapping. They run on the Node built-in test runner with no extra
dependencies. `hooks.mjs` resolves the `@/` path alias, transpiles
TypeScript and TSX with the compiler already in devDependencies, and
stubs the native modules the tested code imports but never renders.

Run from the repository root:

```sh
node --import ./tests/register.mjs --test "tests/*.test.mjs"
```

Suggested `package.json` script (coordinator to add):

```json
"test": "node --import ./tests/register.mjs --test \"tests/*.test.mjs\""
```

Test files are plain `.mjs` so `tsc --noEmit` on the app does not
need Node type definitions; they import the TypeScript sources
directly and assert on behavior.
