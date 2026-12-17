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
 * Two PlantUML rules decide most of the shape:
 *
 * - `'` starts a comment only at the start of a line. Elsewhere it's an
 *   ordinary character (`don't`, Rust's `&'static`).
 * - Text after an arrow's `:` is a message, not more syntax.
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
  'person', 'protocol', 'queue', 'rectangle', 'record', 'stack', 'state',
  'stereotype', 'storage', 'struct', 'usecase',
  // Sequence diagrams.
  'activate', 'alt', 'autoactivate', 'autonumber', 'box', 'break',
  'create', 'critical', 'deactivate', 'destroy', 'else', 'end', 'group',
  'loop', 'newpage', 'opt', 'par', 'ref', 'return',
  // Activity diagrams.
  'again', 'case', 'detach', 'elseif', 'endif', 'endswitch', 'endwhile',
  'fork', 'if', 'kill', 'merge', 'partition', 'repeat', 'split', 'start',
  'stop', 'swimlane', 'switch', 'while',
  // Layout and visibility.
  'allow_mixing', 'allowmixing', 'hide', 'left', 'remove', 'restore',
  'right', 'scale', 'set', 'show', 'skinparam', 'skin', 'sprite', 'style',
  'top', 'bottom', 'together',
  // Gantt and others.
  'project', 'saturday', 'sunday',
];

// Words with meaning in the middle of a line.
const INLINE_KEYWORDS = [
  'as', 'extends', 'implements', 'is', 'of', 'on', 'over', 'then',
  'direction',
];

// Lines whose rest is free text.
const TEXT_KEYWORDS = ['title', 'header', 'footer', 'caption', 'legend', 'mainframe'];

const NOTE_KEYWORDS = ['note', 'hnote', 'rnote'];

// Arrow heads, on either side of the line. `o` and `x` are heads too
// (`o--`, `->x`), which is why arrows are matched before words can claim them.
const LEFT_HEAD = /(<<|<\||<|\*|o|x|#|\+|\^|\}|\{|\|\||\|)/;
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
      // A head on the left: `<-`, `<|--`, `o--`, `*-->`.
      `${left}${body}(${right}){0,2}`,
      // Heads on the right only: `->`, `..|>`, `--o`, `->x`.
      `${body}${rights}`,
      // No heads: at least two line characters (`--`, `..`), or a styled
      // line (`-[#red]-`), so a lone `-` or `.` stays punctuation.
      `${line}${line}+(${style}|${direction})?${line}*`,
      `${line}+${style}${line}+`,
    ].join('|'),
  );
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
      $.diagram_start,
      $.diagram_end,
      $.include,
      $.directive,
      $.text_line,
      $.note,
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

    include: $ => seq(
      field('directive', alias(
        token(prec(2, /!(include|includeurl|include_many|include_once|includesub|includedef|import)/)),
        $.directive_name,
      )),
      optional(field('path', alias($.rest_of_line, $.path))),
    ),

    directive: $ => seq(
      field('name', alias(/![a-z_]+/, $.directive_name)),
      repeat($._item),
    ),

    // `title`, `header` and the like: the rest of the line is its text.
    text_line: $ => seq(
      field('keyword', alias(choice(...TEXT_KEYWORDS), $.keyword)),
      optional(field('text', alias($.rest_of_line, $.text))),
    ),

    note: $ => seq(
      field('keyword', alias(choice(...NOTE_KEYWORDS), $.keyword)),
      repeat($._plain_item),
      optional($.message),
    ),

    // An activity, `:Do the thing;`, on one line.
    action: _ => token(prec(1, /:[^\n;]*;/)),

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
      optional(field('text', alias($.rest_of_line, $.text))),
    ),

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
      $.number,
      $.bracketed,
      $.inline_keyword,
      $.identifier,
      $._punctuation,
    ),

    // `(drop)` after a method name, `(yes)` after `then`, `(Use case)`.
    parenthesized: $ => seq('(', repeat(choice($._item, $.arrow)), ')'),

    arrow: _ => token(prec(1, arrowRegex())),

    string: _ => token(seq('"', /[^"\n]*/, '"')),

    stereotype: _ => token(prec(1, seq('<<', /[^>\n]*/, '>>'))),

    color: _ => token(seq('#', /[0-9A-Za-z_]+/)),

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
