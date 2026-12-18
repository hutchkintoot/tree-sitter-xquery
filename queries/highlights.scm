; XQuery highlights. Patterns do not overlap: when two could match the same node, predicates
; keep them apart, so the result does not depend on an editor's precedence rules.

; ------------------------------------------------------------------ comments

((comment) @comment
  (#not-match? @comment "^\\(:~"))

((comment) @comment.doc
  (#match? @comment.doc "^\\(:~"))

(pragma) @preproc

; ------------------------------------------------------------------ literals

(string) @string
(template_text) @string
(string_template "`" @string)
(string_constructor ["``[" "]``"] @string)
(interpolation ["`{" "}`"] @punctuation.special)
(number) @number
(escape) @string.escape
(entity_ref) @string.escape

; ------------------------------------------------------------------ prolog

[
  "xquery" "version" "encoding" "module" "namespace" "import" "schema" "at"
  "declare" "variable" "function" "option" "external" "default" "element"
] @keyword

(module_declaration prefix: (name) @namespace)
(module_import prefix: (name) @namespace)
(schema_import prefix: (name) @namespace)
(namespace_declaration prefix: (name) @namespace)

(declaration (name) @keyword)

(annotation "%" @attribute)
(annotation name: (_) @attribute)

(option_declaration name: (_) @property)

; ------------------------------------------------------------------ functions and types

(function_declaration name: (_) @function)

((function_call function: (function_name) @function)
  (#not-any-of? @function
    "if" "switch" "typeswitch" "while" "fn" "function"
    "item" "node" "element" "attribute" "text" "comment" "document-node" "processing-instruction"
    "namespace-node" "empty-sequence" "schema-element" "schema-attribute" "map" "array" "record"
    "enum" "gnode" "jnode"))

((function_call function: (function_name) @keyword)
  (#any-of? @keyword "if" "switch" "typeswitch" "while" "fn" "function"))

((function_call function: (function_name) @type)
  (#any-of? @type
    "item" "node" "element" "attribute" "text" "comment" "document-node" "processing-instruction"
    "namespace-node" "empty-sequence" "schema-element" "schema-attribute" "map" "array" "record"
    "enum" "gnode" "jnode"))

(function_reference function: (function_name) @function)
(function_reference arity: (number) @number)

(type_name) @type
(occurrence) @operator

((name) @type
  (#match? @type "^xs:"))

; ------------------------------------------------------------------ variables

(variable "$" @variable)
(destructuring "$" @variable)
(variable_name) @variable

; ------------------------------------------------------------------ keywords in expressions

[
  "return" "then" "else" "satisfies" "in" "where" "otherwise"
  "and" "or" "div" "idiv" "mod" "union" "intersect" "except" "to"
  "eq" "ne" "lt" "le" "gt" "ge" "is" "instance" "of" "treat" "cast" "castable" "as"
  "catch" "node" "nodes" "into" "with" "before" "after" "modify"
] @keyword

; Keywords that are names to the grammar (they could be element names in a path).
((name) @keyword
  (#any-of? @keyword
    "for" "let" "some" "every" "order" "group" "stable" "by" "ascending" "descending"
    "greatest" "least" "collation" "window" "tumbling" "sliding" "allowing" "when" "only"
    "try" "case" "default" "copy" "insert" "delete" "replace" "rename" "update" "transform"
    "contains" "using" "ftand" "ftor" "ftnot" "occurs" "exactly" "validate" "ordered"
    "unordered" "typeswitch" "switch" "while" "count"))

; Before a variable: `count $n`, `for member $m`, `start $s`, `key $k value $v`.
((name) @keyword
  .
  (variable)
  (#any-of? @keyword "member" "key" "start" "end" "previous" "next" "score"))

; Computed constructors: `element { … } { … }`, `element div { … }`, `map { … }`, `text { … }`.
((name) @keyword
  .
  (enclosed_expr)
  (#any-of? @keyword
    "element" "attribute" "text" "comment" "document" "namespace" "processing-instruction"
    "map" "array" "fn" "function"))

((name) @keyword
  .
  (name)
  .
  (enclosed_expr)
  (#any-of? @keyword "element" "attribute" "namespace" "processing-instruction"))

; ------------------------------------------------------------------ operators and punctuation

(operator) @operator
(wildcard) @operator
(prefix_wildcard) @operator
(context_item) @operator
(parent) @operator
(lookup "?" @operator)
(unary_lookup "?" @operator)

["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";"] @punctuation.delimiter

; ------------------------------------------------------------------ direct constructors

(direct_element name: (tag_name) @tag)
(direct_element end: (tag_name) @tag)
(direct_element ["<" ">" "/>" "</"] @punctuation.bracket)
(attribute name: (attribute_name) @attribute)
(attribute "=" @punctuation.delimiter)
(attribute_value) @string
(direct_comment) @comment
(direct_pi) @preproc
(cdata) @string.special
