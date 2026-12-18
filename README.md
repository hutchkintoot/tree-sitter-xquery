# tree-sitter-xquery

An XQuery 4.0 grammar for [tree-sitter](https://tree-sitter.github.io), covering:

- XQuery 4.0 and 3.1;
- the Update Facility (`insert node … into`, `copy … modify … return`, `update { }`);
- Full Text (`contains text …`);
- the syntax BaseX adds.

It was written for editors, for highlighting, outlines, brackets and indentation, and it is used by [zed-xquery](https://github.com/hutchkintoot/zed-xquery). Checking the code is a language server's job, for example [basex-tools](https://github.com/hutchkintoot/basex-tools).

## How it parses

Code in an editor is usually half typed, so the grammar is strict where structure matters and loose elsewhere.

- **The prolog is parsed exactly**: the version and module declarations, module and schema imports, and namespace, variable, function and option declarations, with annotations, parameters (default values included) and types. Other declarations, such as `declare record` and `declare decimal-format`, become a generic `declaration`.
- **Expressions are a flat run of operands, operators and keywords.** Brackets, calls, constructors, strings, string templates and lookups are nodes; FLWOR clauses and `if` are not. A clause that is half written therefore stays highlighted.

The one thing expressions get right is what `<` and `*` are. After an operand, `<` is a comparison and `*` a multiplication (`$a < 3`, `2 * 3`). After an operator, a keyword such as `return` or `then`, or an opening bracket, `<` starts a direct constructor and `*` is a wildcard (`return <a/>`, `catch *`, `child::*`). After `/`, `//`, `@` and `::` comes a step, so in `//div` the word is a name and not the `div` operator.

Keywords that are not operators (`for`, `let`, `if`, `switch`, `map`, …) are names in the tree: they could also be element names in a path. `queries/highlights.scm` picks them out by their text and their neighbours (a name before a variable, a name before `{ }`).

## Limits

- Nested comments `(: (: :) :)` end at the first `:)`.
- A root path `/` on its own, with no step after it, is a parse error.
- Words that are also operator keywords (`to`, `is`, `in`, `as`, `div`, `node`, …) are names after `/`, `//`, `@` and `::`, but keywords anywhere an operator could follow: a bare `div` at the start of a relative path is read as the operator.

## Development

```sh
tree-sitter generate   # after changing grammar.js; src/ is committed
tree-sitter test       # the corpus in test/corpus
```

## Licence

MIT.
