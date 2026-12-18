/**
 * @file XQuery 4.0 grammar for tree-sitter, with the Update Facility, Full Text and BaseX syntax.
 * @license MIT
 *
 * Made for editors: highlighting, outline, brackets and indentation, on code that is often half
 * typed. The prolog (imports, declarations) is parsed exactly. Expressions are parsed loosely: as
 * a flat run of operands, operators and keywords, with brackets, constructors, strings and calls
 * as nodes. Checking the code is the language server's job (basex-tools), not the grammar's.
 *
 * The one thing expressions must get right is what '<' and '*' are. After an operand they are
 * operators (`$a < 3`, `2 * 3`); elsewhere they start a direct constructor (`return <a/>`) or are
 * a wildcard (`child::*`). So an operand may follow an operand (`for $x`, `count($y)`), but an
 * operand that starts with '<' or '*' only follows an operator, a keyword or an opening bracket.
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const NAME_START = '[\\p{L}_]';
const NAME_CHAR = '[\\p{L}\\p{N}\\p{Mn}\\p{Mc}_.\\-\u00B7]';
const NCNAME = `${NAME_START}${NAME_CHAR}*`;

/**
 * Words that separate operands, so that what follows may start with '<' or '*' (`return <a/>`,
 * `catch *`). Other keywords (for, let, if, …) are ordinary names: they are always followed by
 * '$', '(' or '{', and highlight queries pick them out.
 */
const SEPARATOR_KEYWORDS = [
  'return', 'then', 'else', 'satisfies', 'in', 'where', 'otherwise',
  'and', 'or', 'div', 'idiv', 'mod', 'union', 'intersect', 'except', 'to',
  'eq', 'ne', 'lt', 'le', 'gt', 'ge', 'is', 'instance', 'of', 'treat', 'cast', 'castable', 'as',
  'catch', 'node', 'nodes', 'into', 'with', 'before', 'after', 'modify',
];

const OPERATORS = [
  ':=', '=', '!=', '<=', '>=', '>', '<<', '>>', '||', '|', '!', '!!', '??',
  '+', '-', ':', '=>', '=!>', '=?>', '~',
];

module.exports = grammar({
  name: 'xquery',

  extras: $ => [/\s/, $.comment],

  word: $ => $.name,

  conflicts: $ => [],

  rules: {
    module: $ => seq(
      optional($.version_declaration),
      optional($.module_declaration),
      repeat($._prolog_item),
      optional($.query_body),
    ),

    // ---------------------------------------------------------------- prolog

    version_declaration: $ => seq(
      'xquery',
      choice(
        seq('version', field('version', $.string), optional(seq('encoding', field('encoding', $.string)))),
        seq('encoding', field('encoding', $.string)),
      ),
      ';',
    ),

    module_declaration: $ => seq(
      'module', 'namespace', field('prefix', $.name), '=', field('uri', $.string), ';',
    ),

    _prolog_item: $ => choice(
      $.module_import,
      $.schema_import,
      $.namespace_declaration,
      $.variable_declaration,
      $.function_declaration,
      $.option_declaration,
      $.declaration,
    ),

    module_import: $ => seq(
      'import', 'module',
      optional(seq('namespace', field('prefix', $.name), '=')),
      field('uri', $.string),
      optional(seq('at', commaSep1(field('location', $.string)))),
      ';',
    ),

    schema_import: $ => seq(
      'import', 'schema',
      optional(choice(seq('namespace', field('prefix', $.name), '='), seq('default', 'element', 'namespace'))),
      field('uri', $.string),
      optional(seq('at', commaSep1(field('location', $.string)))),
      ';',
    ),

    namespace_declaration: $ => seq(
      'declare', 'namespace', field('prefix', $.name), '=', field('uri', $.string), ';',
    ),

    variable_declaration: $ => seq(
      'declare', repeat($.annotation), 'variable',
      field('name', $.variable),
      optional($.type_declaration),
      choice(
        seq(':=', field('value', $._expr)),
        seq('external', optional(seq(':=', field('default', $._expr)))),
      ),
      ';',
    ),

    function_declaration: $ => seq(
      'declare', repeat($.annotation), 'function',
      field('name', $._qname),
      field('parameters', $.parameter_list),
      optional(field('return_type', $.type_declaration)),
      choice(field('body', $.enclosed_expr), 'external'),
      ';',
    ),

    parameter_list: $ => seq('(', commaSep($.parameter), ')'),

    parameter: $ => seq(
      field('name', $.variable),
      optional($.type_declaration),
      optional(seq(':=', field('default', $._expr_single))),
    ),

    option_declaration: $ => seq('declare', 'option', field('name', $._qname), field('value', $.string), ';'),

    /** Any other declaration: boundary-space, base-uri, decimal-format, context, type, record, … */
    declaration: $ => seq(
      'declare',
      repeat($.annotation),
      repeat1(choice($.name, $.eqname, $.string, '=', ',', $.argument_list)),
      optional($.type_declaration),
      optional(seq(':=', $._expr)),
      ';',
    ),

    annotation: $ => prec.right(seq(
      '%', field('name', $._qname),
      optional(seq('(', commaSep(choice($.string, $.number, $.name)), ')')),
    )),

    type_declaration: $ => seq('as', $.sequence_type),

    /** A type; function types may have annotations and a return type: `%updating fn(xs:int) as item()*`. */
    sequence_type: $ => prec.right(seq(
      repeat($.annotation),
      choice(
        seq(field('name', alias($._qname, $.type_name)), optional($.argument_list)),
        $.parenthesized_expr,
      ),
      optional($.occurrence),
      optional(seq('as', field('return_type', $.sequence_type))),
    )),

    // One or more: a function type's own occurrence may follow its result's (`as item()??`).
    occurrence: _ => token.immediate(/[?*+]+/),

    query_body: $ => $._expr,

    // ---------------------------------------------------------------- expressions

    _expr: $ => expression($, true),
    _expr_single: $ => expression($, false),

    _operator: $ => choice($.operator, ...SEPARATOR_KEYWORDS),

    operator: _ => choice(...OPERATORS, '<', '*'),

    /**
     * '/', '//', '@' and '::' are followed by a step, never by an operator: so in `//div` and
     * `@to`, the word is a name.
     */
    _path_step: $ => seq(
      repeat1(alias(choice('/', '//', '@', '::'), $.operator)),
      choice($._operand, $._start_operand),
    ),

    /** An operand that can follow another operand. */
    _operand: $ => prec.right(seq($._primary, repeat($._postfix))),

    /** An operand that starts with '<' or '*': only after an operator or at the start. */
    _start_operand: $ => prec.right(seq(
      choice($.direct_element, $.direct_comment, $.direct_pi, $.wildcard),
      repeat($._postfix),
    )),

    _primary: $ => choice(
      $.function_call,
      $.function_reference,
      $.name,
      $.eqname,
      $.prefix_wildcard,
      $.variable,
      $.destructuring,
      $.string,
      $.number,
      $.string_template,
      $.string_constructor,
      $.parenthesized_expr,
      $.array,
      $.enclosed_expr,
      $.context_item,
      $.parent,
      $.unary_lookup,
      $.annotation,
      $.pragma,
    ),

    _postfix: $ => choice($.argument_list, $.predicate, $.lookup),

    function_call: $ => prec(2, seq(
      field('function', alias(choice($.name, $.eqname), $.function_name)),
      field('arguments', $.argument_list),
    )),

    function_reference: $ => seq(
      field('function', alias(choice($.name, $.eqname), $.function_name)),
      token.immediate('#'),
      field('arity', alias(token.immediate(/\d+/), $.number)),
    ),

    argument_list: $ => seq('(', optional($._expr), ')'),
    parenthesized_expr: $ => seq('(', optional($._expr), ')'),
    predicate: $ => seq('[', optional($._expr), ']'),
    array: $ => seq('[', optional($._expr), ']'),
    enclosed_expr: $ => seq('{', optional($._expr), '}'),

    lookup: $ => prec.right(seq('?', optional($._key))),
    unary_lookup: $ => prec.right(seq('?', optional($._key))),
    _key: $ => choice($.name, $.number, $.variable, $.string, $.parenthesized_expr, alias(token.immediate('*'), $.wildcard)),

    context_item: _ => '.',
    parent: _ => '..',

    variable: $ => seq('$', field('name', alias(choice($.name, $.eqname), $.variable_name))),

    /** XQuery 4 destructuring bindings: `let $[$a, $b] := …`, `let $( … )`, `let ${ … }`. */
    destructuring: $ => seq('$', choice($.array, $.parenthesized_expr, $.enclosed_expr)),

    _qname: $ => choice($.name, $.eqname),

    /** An NCName or a prefixed QName. */
    name: _ => /[\p{L}_][\p{L}\p{N}\p{Mn}\p{Mc}_.\-\u00B7]*(:[\p{L}_][\p{L}\p{N}\p{Mn}\p{Mc}_.\-\u00B7]*)?/u,

    eqname: _ => token(seq('Q{', /[^{}]*/, '}', new RustRegex(NCNAME))),

    prefix_wildcard: _ => token(choice(
      new RustRegex(`${NCNAME}:\\*`),
      seq('Q{', /[^{}]*/, '}*'),
    )),

    wildcard: _ => token(prec(1, choice('*', new RustRegex(`\\*:${NCNAME}`)))),

    string: _ => token(choice(
      /"([^"]|"")*"/,
      /'([^']|'')*'/,
    )),

    number: _ => token(choice(
      /0[xX][0-9a-fA-F_]+/,
      /0[bB][01_]+/,
      /\d[\d_]*(\.[\d_]*)?([eE][+-]?\d+)?/,
      /\.\d[\d_]*([eE][+-]?\d+)?/,
    )),

    string_template: $ => seq(
      '`',
      repeat(choice(alias(/([^`{}]|``|\{\{|\}\})+/, $.template_text), $.enclosed_expr)),
      token.immediate('`'),
    ),

    string_constructor: $ => seq(
      '``[',
      repeat(choice(alias(/([^`\]]|`[^{`]|\][^`]|\]`[^`])+/, $.template_text), $.interpolation)),
      ']``',
    ),

    interpolation: $ => seq('`{', optional($._expr), '}`'),

    comment: _ => token(/\(:([^:]|:+[^:)])*:+\)/),

    pragma: _ => token(/\(#([^#]|#+[^#)])*#+\)/),

    // ---------------------------------------------------------------- direct constructors

    direct_element: $ => seq(
      alias(token(prec(2, '<')), '<'),
      field('name', $.tag_name),
      repeat($.attribute),
      choice(
        '/>',
        seq('>', repeat($._content), alias(token(prec(3, '</')), '</'), field('end', $.tag_name), '>'),
      ),
    ),

    tag_name: _ => token.immediate(new RustRegex(`${NCNAME}(:${NCNAME})?`)),

    attribute: $ => seq(
      field('name', alias(new RustRegex(`${NCNAME}(:${NCNAME})?`), $.attribute_name)),
      '=',
      field('value', $.attribute_value),
    ),

    attribute_value: $ => choice(
      seq('"', repeat(choice(alias(/([^"{}<&]|"")+/, $.text), $._escape, $.entity_ref, $.enclosed_expr)), token.immediate('"')),
      seq('\'', repeat(choice(alias(/([^'{}<&]|'')+/, $.text), $._escape, $.entity_ref, $.enclosed_expr)), token.immediate('\'')),
    ),

    _content: $ => choice(
      $.direct_element,
      $.direct_comment,
      $.direct_pi,
      $.cdata,
      $.enclosed_expr,
      $.entity_ref,
      $._escape,
      alias(/[^<&{}]+/, $.text),
    ),

    _escape: $ => alias(choice('{{', '}}'), $.escape),

    entity_ref: _ => token(choice(/&[a-zA-Z]+;/, /&#[0-9]+;/, /&#x[0-9a-fA-F]+;/)),

    direct_comment: _ => token(prec(2, /<!--([^-]|-[^-])*-->/)),

    direct_pi: _ => token(prec(2, /<\?[^?\s]+([^?]|\?[^>])*\?>/)),

    cdata: _ => token(/<!\[CDATA\[([^\]]|\][^\]]|\]\][^>])*\]\]>/),
  },
});

/**
 * An expression: operands, operators and keywords in any order, except that an operand that
 * starts with '<' or '*' cannot directly follow another operand. With commas or without (a
 * parameter's default value ends at a comma).
 */
function expression($, withComma) {
  const op = withComma ? choice($._operator, ',') : $._operator;
  const item = choice($._operand, seq(op, optional($._start_operand)), $._path_step);
  return choice(
    seq($._start_operand, repeat(item)),
    repeat1(item),
  );
}

function commaSep1(rule) {
  return seq(rule, repeat(seq(',', rule)));
}

function commaSep(rule) {
  return optional(commaSep1(rule));
}
