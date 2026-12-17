# tree-sitter-plantuml (for Lathe)

A PlantUML grammar for tree-sitter, written for syntax highlighting in [Lathe](https://github.com/paterschris/lathe).

PlantUML is many small languages behind one `@startuml`, so this grammar doesn't parse diagrams. It reads a line at a time and picks out what an editor colors:

- Comments: `'` only at the start of a line, and `/' ... '/` anywhere. A `'` mid-line (`don't`, `&'static`) is just a character.
- `@start...` and `@end...`, `!include` and other preprocessor directives.
- Declaration and control keywords (`class`, `actor`, `alt`, `if`, `skinparam`, ...), only where they start a line, plus `as`, `then`, `of` and a few others mid-line.
- Arrows of every shape (`->`, `<|--`, `o--`, `-[#red]->`, `-up->`, `->x`), and the message after an arrow's `:`, which is never read as more syntax.
- Strings, `<<stereotypes>>`, `#colors`, `[bracketed]` names, numbers, and the text of `title`, `header`, `note` and activity `:actions;`.

Anything else is still a word or a symbol, so syntax it doesn't know about can't spill into the rest of the file.

## Developing

```sh
npm install
npx tree-sitter generate
npx tree-sitter test
```

`queries/highlights.scm` uses Lathe's (and Zed's) capture names.
