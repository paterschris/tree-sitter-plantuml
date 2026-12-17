; Capture names follow Lathe's (and Zed's) themes.

[
  (comment)
  (block_comment)
] @comment

(keyword) @keyword

(inline_keyword) @keyword

(diagram_start
  name: (rest_of_line) @title)

(directive_name) @preproc

(include
  path: (path) @string.special)

(text_line
  text: (text) @title)

(message
  text: (text) @string)

(message
  ":" @punctuation.delimiter)

(action) @string

(string) @string

(bracketed) @string.special

(stereotype) @attribute

(color) @constant

(number) @number

(arrow) @operator

; The name a declaration introduces: `class Foo`, `actor User`.
(statement
  keyword: (keyword)
  .
  (identifier) @type)

; `participant "Auth Server" as Auth`: the alias.
(statement
  (inline_keyword) @_as
  .
  (identifier) @type
  (#eq? @_as "as"))

; Fields in class bodies: `key: Type`, `+count: u32`.
(statement
  .
  (identifier) @property
  .
  ":")

(statement
  .
  (symbol)
  .
  (identifier) @property
  .
  ":")

; A field's type, and the types inside angle brackets: `Vec<PanelRef>`.
(statement
  ":"
  .
  (identifier) @type)

(statement
  (symbol) @_open
  .
  (identifier) @type
  (#eq? @_open "<"))

; Methods in class bodies: `+groups()`.
(statement
  (identifier) @function
  .
  (parenthesized))

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

[
  ","
  ";"
  ":"
] @punctuation.delimiter

"=" @operator
