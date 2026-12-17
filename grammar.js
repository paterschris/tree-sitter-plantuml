/**
 * @file PlantUML grammar for tree-sitter, written for syntax highlighting.
 *
 * PlantUML is many small languages behind one `@startuml`, so this doesn't
 * try to parse diagrams. It reads one line at a time and picks out what an
 * editor should color: comments, strings, keywords, arrows, messages,
 * stereotypes, colors and preprocessor directives. Anything it doesn't
 * recognize is still a word or a punctuation mark, so unusual syntax never
 * turns the rest of the file into an error.
 *
 * A few PlantUML rules decide most of the shape:
 *
 * - `'` starts a comment only at the start of a line. Elsewhere it's an
 *   ordinary character (`don't`, Rust's `&'static`).
 * - Text after an arrow's `:` is a message, not more syntax.
 * - Notes, legends and titles without text on their line run until their
 *   `end` line, and everything in between is text.
 * - JSON, YAML, ditaa, DOT, math and LaTeX diagrams aren't PlantUML at all,
 *   so their bodies are kept whole for another language to color.
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const DIRECTIONS = ['up', 'down', 'left', 'right', 'u', 'd', 'l', 'r', 'le', 'ri', 'do'];

// Words that start a declaration or a control line.
const KEYWORDS = [
  // Elements.
  'abstract', 'actor', 'agent', 'annotation', 'archimate', 'artifact',
  'boundary', 'card', 'circle', 'class', 'cloud', 'collections', 'component',
  'control', 'database', 'diamond', 'entity', 'enum', 'exception', 'file',
  'folder', 'frame', 'hexagon', 'interface', 'json', 'label', 'map',
  'metaclass', 'namespace', 'node', 'object', 'package', 'participant',
  'person', 'port', 'portin', 'portout', 'protocol', 'queue', 'rectangle',
  'record', 'stack', 'state', 'stereotype', 'storage', 'struct', 'usecase',
  // Sequence diagrams.
  'activate', 'autoactivate', 'autonumber', 'box', 'create', 'deactivate',
  'destroy', 'end', 'newpage', 'ref', 'return',
  // Activity diagrams.
  'again', 'backward', 'case', 'detach', 'elseif', 'endif', 'endswitch',
  'endwhile', 'fork', 'goto', 'if', 'kill', 'merge', 'partition', 'repeat',
  'split', 'start', 'stop', 'switch', 'while',
  // Layout and visibility.
  'allow_mixing', 'allowmixing', 'bottom', 'hide', 'left', 'remove',
  'restore', 'right', 'scale', 'set', 'show', 'skin', 'skinparam', 'sprite',
  'style', 'together', 'top',
  // Gantt charts, which capitalize their first word.
  'project', 'Project', 'saturday', 'sunday',
];

// Lines whose rest is a label: `alt success`, `else (no)`, `loop 10 times`.
const LABEL_KEYWORDS = ['alt', 'else', 'opt', 'loop', 'par', 'break', 'critical', 'group'];

// Words with meaning in the middle of a line.
const INLINE_KEYWORDS = [
  'as', 'direction', 'extends', 'implements', 'is', 'not', 'of', 'on',
  'over', 'then', 'to',
  // Gantt charts.
  'after', 'and', 'at', 'before', 'ends', 'happens', 'lasts', 'requires',
  'starts',
];

// Lines whose text follows them, or fills the lines up to their `end`.
const TEXT_KEYWORDS = ['title', 'header', 'footer'];
const LINE_TEXT_KEYWORDS = ['caption', 'mainframe'];
const NOTE_KEYWORDS = ['note', 'hnote', 'rnote'];

// Diagrams whose bodies aren't PlantUML.
const RAW_DIAGRAMS = ['json', 'yaml', 'ditaa', 'dot', 'math', 'latex'];

// Arrow heads, on either side of the line. `o` and `x` are heads too
// (`o--`, `->x`), which is why arrows are matched before words can claim them.
const LEFT_HEAD = /(<<|<\||<|\*|o|x|#|\+|\^|\}|\{|\|\||\||\\\\|\\|\/\/|\/)/;
const RIGHT_HEAD = /(>>|\|>|>|\*|o|x|#|\+|\^|\}|\{|\|\||\||\\\\|\\|\/\/|\/)/;

function arrowRegex() {
  const line = '[-.=~]';
  const style = `(\\[[^\\]\\n]*\\])`;
  const direction = `(${DIRECTIONS.join('|')})`;
  // A body is one or more line characters, which can carry a style
  // (`-[#red]->`) or a direction (`-up->`) between them.
  const body = `${line}+(${style}|${direction})?${line}*`;
  const left = LEFT_HEAD.source;
  const right = RIGHT_HEAD.source;
  // Up to two heads on the right: `->x`, `->o`, `->>`.
  const rights = `(${right}){1,2}`;
  return new RegExp(
    [
      // Heads on the left: `<-`, `<|--`, `o--`, `*-->`, `o\\--`.
      `(${left}){1,2}${body}(${right}){0,2}`,
      // Heads on the right only: `->`, `..|>`, `--o`, `->x`.
      `${body}${rights}`,
      // No heads: at least two line characters (`--`, `..`), or a styled
      // line (`-[#red]-`), so a lone `-` or `.` stays punctuation.
      `${line}${line}+(${style}|${direction})?${line}*`,
      `${line}+${style}${line}+`,
    ].join('|'),
  );
}

// `end note`, `endnote`, `end legend`, ...
function endOf(...words) {
  return new RegExp(`end ?(${words.join('|')})`);
}

module.exports = grammar({
  name: 'plantuml',

  // Newlines are significant: comments and several statements only exist at
  // the start of a line.
  extras: $ => [/[ \t\f\r]/, $.block_comment, $.line_continuation],

  word: $ => $.identifier,

  rules: {
    source_file: $ => seq(
      repeat(seq(optional($._line), $._newline)),
      optional($._line),
    ),

    _newline: _ => /\n/,

    _line: $ => choice(
      $.comment,
      $.raw_diagram,
      $.tree_diagram,
      $.diagram_start,
      $.diagram_end,
      $.include,
      $.directive,
      $.text_line,
      $.text_block,
      $.legend,
      $.note,
      $.block_label,
      $.swimlane,
      $.separator,
      $.delay,
      $.spacing,
      $.action,
      $.statement,
    ),

    comment: _ => token(seq("'", /[^\n]*/)),

    // `/' ... '/`, on one line or several, anywhere.
    block_comment: _ => token(seq(
      "/'",
      /([^']|'+[^'\/])*/,
      /'+\//,
    )),

    // A trailing backslash joins the next line on.
    line_continuation: _ => token(seq('\\', /\r?\n/)),

    diagram_start: $ => seq(
      field('kind', alias(/@start[a-z]+/, $.keyword)),
      optional(field('name', $.rest_of_line)),
    ),

    diagram_end: $ => alias(/@end[a-z]+/, $.keyword),

    // `@startjson` ... `@endjson`: the body is kept whole.
    raw_diagram: $ => seq(
      field('kind', alias(
        token(prec(2, new RegExp(`@start(${RAW_DIAGRAMS.join('|')})`))),
        $.keyword,
      )),
      optional(field('name', $.rest_of_line)),
      $._newline,
      optional(field('body', $.raw_body)),
      field('end', alias(
        token(prec(2, new RegExp(`@end(${RAW_DIAGRAMS.join('|')})`))),
        $.keyword,
      )),
    ),

    raw_body: $ => repeat1(choice($._raw_line, $._newline)),

    // Mind maps and work breakdowns, whose lines are `*`, `+` and `-` items.
    // Only here, so a class member written `- Object[] data` stays a member.
    tree_diagram: $ => seq(
      field('kind', alias(token(prec(2, /@start(mindmap|wbs)/)), $.keyword)),
      optional(field('name', $.rest_of_line)),
      $._newline,
      repeat(seq(optional($._tree_line), $._newline)),
      field('end', alias(token(prec(2, /@end(mindmap|wbs)/)), $.keyword)),
    ),

    _tree_line: $ => choice(
      $.comment,
      $.include,
      $.directive,
      $.text_line,
      $.text_block,
      $.legend,
      $.list_item,
      $.statement,
    ),

    _raw_line: _ => token(prec(1, /[^\n]+/)),

    include: $ => seq(
      field('directive', alias(
        token(prec(2, /!(include|includeurl|include_many|include_once|includesub|includedef|import)/)),
        $.directive_name,
      )),
      optional(field('path', alias($.rest_of_line, $.path))),
    ),

    // `!define`, `!procedure`, `!if`, and `!$variable = value`.
    directive: $ => seq(
      field('name', alias(/!([a-z_]+|\$[\p{L}_][\p{L}\p{N}_]*)/u, $.directive_name)),
      repeat(choice($._item, $.arrow)),
    ),

    // `title Text`, `caption Text`.
    text_line: $ => seq(
      field('keyword', alias(choice(...TEXT_KEYWORDS, ...LINE_TEXT_KEYWORDS), $.keyword)),
      field('text', $.text),
    ),

    // `title` alone, then lines of text up to `end title`.
    text_block: $ => seq(
      field('keyword', alias(choice(...TEXT_KEYWORDS), $.keyword)),
      $._newline,
      optional(field('body', $.block_body)),
      field('end', alias(token(prec(2, endOf(...TEXT_KEYWORDS))), $.keyword)),
    ),

    legend: $ => seq(
      field('keyword', alias('legend', $.keyword)),
      repeat($._plain_item),
      $._newline,
      optional(field('body', $.block_body)),
      field('end', alias(token(prec(2, endOf('legend'))), $.keyword)),
    ),

    // `note left of A : text`, `note "text" as N`, or a note whose text fills
    // the lines up to `end note`.
    note: $ => seq(
      field('keyword', alias(choice(...NOTE_KEYWORDS), $.keyword)),
      repeat($._note_item),
      choice(
        $.message,
        seq($.string, repeat($._plain_item)),
        seq(
          $._newline,
          optional(field('body', $.block_body)),
          field('end', alias(token(prec(2, endOf(...NOTE_KEYWORDS))), $.keyword)),
        ),
      ),
    ),

    _note_item: $ => choice(
      $.stereotype,
      $.color,
      $.number,
      $.inline_keyword,
      $.identifier,
      $._punctuation,
      $.parenthesized,
    ),

    block_body: $ => repeat1(choice($.text, $._newline)),

    // `|Swimlane|`, `|#pink|Swimlane|`.
    swimlane: _ => token(prec(2, /\|[^|\n]+\|([^|\n]+\|)?/)),

    // `|||` and `||45||` add space in sequence diagrams.
    spacing: _ => token(prec(3, /\|\|(\||\d+\|\|)/)),

    // `== Section ==` in sequence diagrams.
    separator: _ => token(prec(2, /==+[^=\n]+==+/)),

    // `...` or `... 5 minutes later ...`.
    delay: _ => token(prec(2, /\.\.\.[^\n]*/)),

    // Mind map and work breakdown items: `** Item`, `+ Item`, `*_ Item`.
    list_item: $ => seq(
      field('marker', $.list_marker),
      optional(field('text', $.text)),
    ),

    // `**`, `+`, `***_`, `**<`, `**[#Orange]`, followed by a space.
    list_marker: _ => token(prec(2, /[*+#-]+(\[[^\]\n]*\])?[_<>]?[ \t]/)),

    // `alt success`, `loop 1000 times`, `else (no)`.
    block_label: $ => seq(
      field('keyword', alias(choice(...LABEL_KEYWORDS), $.keyword)),
      optional(field('label', $.text)),
    ),

    // An activity: `:Do the thing;` on one line, or several lines up to the
    // `;`. A first line with a second `:` (`:User:`) is an actor instead.
    action: _ => token(prec(1, choice(
      /:[^\n;]*;/,
      // The SDL shapes end in another character: `:send>`, `:receive<`.
      /:[^:\n;|<>\/\]}]*[|<>\/\]}]/,
      /:[^:\n;]*\n[^;]*;/,
    ))),

    statement: $ => choice(
      seq(
        optional(field('keyword', $.keyword)),
        repeat1($._item),
        repeat($._arrow_tail),
      ),
      seq(field('keyword', $.keyword), repeat($._arrow_tail)),
      repeat1($._arrow_tail),
    ),

    // An arrow, what follows it, and its message: `-> Bob : hello`.
    _arrow_tail: $ => prec.right(seq(
      $.arrow,
      repeat($._plain_item),
      optional($.message),
    )),

    message: $ => seq(
      ':',
      optional(field('text', $.text)),
    ),

    // Free text to the end of the line, with `\n` style escapes picked out.
    text: $ => seq(
      choice($._text_chunk, $.escape_sequence),
      repeat(choice(
        token.immediate(/[^\\\n]+/),
        alias($._immediate_escape, $.escape_sequence),
      )),
    ),

    _text_chunk: _ => /[^\\\n]+/,
    escape_sequence: _ => /\\[^\n]/,
    _immediate_escape: _ => token.immediate(/\\[^\n]/),

    keyword: _ => choice(...KEYWORDS),

    inline_keyword: _ => choice(...INLINE_KEYWORDS),

    // Before an arrow, a `:` is just punctuation (`key: Type`, `:User:`).
    _item: $ => choice($._plain_item, ':'),

    // After an arrow, a `:` starts the message.
    _plain_item: $ => choice(
      $.parenthesized,
      $.string,
      $.stereotype,
      $.color,
      $.date,
      $.number,
      $.bracketed,
      $.inline_keyword,
      $.identifier,
      $._punctuation,
    ),

    // `(drop)` after a method name, `(yes)` after `then`, `(Use case)`.
    parenthesized: $ => seq('(', repeat(choice($._item, $.arrow)), ')'),

    arrow: _ => token(prec(1, arrowRegex())),

    string: $ => seq(
      '"',
      repeat(choice(
        token.immediate(prec(1, /[^"\\\n]+/)),
        alias($._immediate_escape, $.escape_sequence),
      )),
      token.immediate('"'),
    ),

    stereotype: _ => token(prec(1, seq('<<', /[^>\n]*/, '>>'))),

    color: _ => token(seq('#', /[0-9A-Za-z_]+/)),

    date: _ => token(prec(1, /\d{4}[-\/]\d{1,2}[-\/]\d{1,2}/)),

    number: _ => /\d+(\.\d+)?%?/,

    // `[*]` in state diagrams, `[Task]` in Gantt charts, `[Component]`.
    bracketed: _ => token(seq('[', /[^\]\n]*/, ']')),

    identifier: _ => /[\p{L}_$][\p{L}\p{N}_$]*/u,

    rest_of_line: _ => /[^\n]+/,

    _punctuation: $ => choice(
      '{', '}', '[', ']', ',', ';', '=',
      alias(/[^\s\p{L}\p{N}_$"(){}\[\],;=:]/u, $.symbol),
    ),
  },
});
