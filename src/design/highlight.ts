import { colors } from "@/design/theme";

/**
 * Lightweight syntax tokenizer owned by Heracles.
 *
 * Why hand written: a general purpose highlighter ships grammars for
 * hundreds of languages, most of which a phone code reader never opens,
 * and renders through web oriented span trees. This module is a single
 * deterministic scanner with small per language tables. It covers the
 * token classes that matter for reading code on a small screen:
 * keywords, strings, comments, numbers, types, function calls,
 * properties, tags and attributes, variables, and punctuation. Output
 * is plain data (lines of tokens), so every renderer stays native text
 * and selection, scrolling, and wrap remain platform behavior.
 *
 * The scanner is heuristic, not a parser. It never throws on malformed
 * input; anything it does not recognize falls back to plain text.
 */

export type TokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "type"
  | "function"
  | "property"
  | "tag"
  | "attribute"
  | "variable"
  | "punctuation"
  | "heading"
  | "link"
  | "added"
  | "removed";

export interface Token {
  text: string;
  kind: TokenKind;
}

export type Language =
  | "typescript"
  | "javascript"
  | "tsx"
  | "jsx"
  | "rust"
  | "go"
  | "python"
  | "java"
  | "c"
  | "cpp"
  | "csharp"
  | "swift"
  | "kotlin"
  | "php"
  | "ruby"
  | "shell"
  | "html"
  | "xml"
  | "css"
  | "scss"
  | "json"
  | "yaml"
  | "toml"
  | "ini"
  | "sql"
  | "markdown"
  | "diff"
  | "plain";

/**
 * Token style for the active mode. Read at render time from the
 * live palette, so code follows light and dark like everything
 * else: acid keywords, quiet strings and types, muted italic
 * comments, semantic added and removed.
 */
export function tokenStyle(kind: TokenKind): { color: string; italic?: boolean } {
  switch (kind) {
    case "keyword":
    case "tag":
      return { color: colors.whisper };
    case "string":
      return { color: colors.codeString };
    case "comment":
      return { color: colors.faint, italic: true };
    case "number":
    case "variable":
      return { color: colors.codeNumber };
    case "type":
    case "link":
      return { color: colors.codeType };
    case "function":
    case "heading":
      return { color: colors.text };
    case "property":
      return { color: colors.codeProperty };
    case "attribute":
      return { color: colors.bronze };
    case "punctuation":
      return { color: colors.muted };
    case "added":
      return { color: colors.added };
    case "removed":
      return { color: colors.removed };
    default:
      return { color: colors.secondary };
  }
}

/** Highlighting budget. Beyond this, renderers fall back to plain text. */
export const MAX_HIGHLIGHT_CHARS = 200_000;
export const MAX_HIGHLIGHT_LINES = 4_000;

export function withinHighlightBudget(code: string): boolean {
  if (code.length > MAX_HIGHLIGHT_CHARS) return false;
  let lines = 1;
  let index = code.indexOf("\n");
  while (index !== -1) {
    if (++lines > MAX_HIGHLIGHT_LINES) return false;
    index = code.indexOf("\n", index + 1);
  }
  return true;
}

const LANGUAGE_LABELS: Record<Language, string> = {
  typescript: "TypeScript",
  javascript: "JavaScript",
  tsx: "TSX",
  jsx: "JSX",
  rust: "Rust",
  go: "Go",
  python: "Python",
  java: "Java",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  swift: "Swift",
  kotlin: "Kotlin",
  php: "PHP",
  ruby: "Ruby",
  shell: "Shell",
  html: "HTML",
  xml: "XML",
  css: "CSS",
  scss: "SCSS",
  json: "JSON",
  yaml: "YAML",
  toml: "TOML",
  ini: "INI",
  sql: "SQL",
  markdown: "Markdown",
  diff: "Diff",
  plain: "Text",
};

export function languageLabel(language: Language): string {
  return LANGUAGE_LABELS[language];
}

const ALIASES: Record<string, Language> = {
  ts: "typescript", typescript: "typescript", mts: "typescript", cts: "typescript",
  js: "javascript", javascript: "javascript", mjs: "javascript", cjs: "javascript",
  tsx: "tsx", jsx: "jsx",
  rs: "rust", rust: "rust",
  go: "go", golang: "go",
  py: "python", python: "python", pyi: "python",
  java: "java",
  c: "c", h: "c",
  cpp: "cpp", "c++": "cpp", cxx: "cpp", cc: "cpp", hpp: "cpp", hh: "cpp", hxx: "cpp",
  cs: "csharp", csharp: "csharp", "c#": "csharp",
  swift: "swift",
  kt: "kotlin", kts: "kotlin", kotlin: "kotlin",
  php: "php",
  rb: "ruby", ruby: "ruby", rake: "ruby", gemspec: "ruby",
  sh: "shell", bash: "shell", zsh: "shell", shell: "shell", fish: "shell",
  html: "html", htm: "html",
  xml: "xml", svg: "xml", plist: "xml",
  css: "css",
  scss: "scss", sass: "scss", less: "scss",
  json: "json", jsonc: "json", json5: "json",
  yaml: "yaml", yml: "yaml",
  toml: "toml",
  ini: "ini", cfg: "ini", conf: "ini", env: "ini", properties: "ini",
  sql: "sql",
  md: "markdown", markdown: "markdown", mdx: "markdown",
  diff: "diff", patch: "diff",
  txt: "plain", text: "plain", plain: "plain",
};

const SPECIAL_FILES: Record<string, Language> = {
  dockerfile: "shell",
  makefile: "shell",
  ".gitignore": "shell",
  ".dockerignore": "shell",
  ".bashrc": "shell",
  ".zshrc": "shell",
  ".profile": "shell",
  gemfile: "ruby",
  rakefile: "ruby",
  podfile: "ruby",
  brewfile: "ruby",
  ".env": "ini",
};

/**
 * Detect a language from a file path ("src/app.tsx"), a bare file name
 * ("Cargo.toml", "Dockerfile"), or a markdown fence info string
 * ("ts", "typescript", "tsx title=app", "{.python}").
 */
export function detectLanguage(pathOrFence: string | null | undefined): Language {
  if (!pathOrFence) return "plain";
  let input = pathOrFence.trim();
  if (!input) return "plain";
  input = input.replace(/^(```+|~~~+)\s*/, "");
  // Fence info strings carry attributes after the language word.
  const firstWord = input.split(/\s+/)[0] ?? "";
  const fenceWord = firstWord.replace(/^\{\.?/, "").replace(/\}$/, "").toLowerCase();
  const alias = ALIASES[fenceWord];
  if (alias && !input.includes("/")) return alias;

  const basename = (input.split(/[\\/]/).pop() ?? "").toLowerCase();
  const special = SPECIAL_FILES[basename];
  if (special) return special;
  if (basename.startsWith("dockerfile.")) return "shell";
  if (basename.startsWith(".env.")) return "ini";

  const dot = basename.lastIndexOf(".");
  if (dot > 0) {
    const byExtension = ALIASES[basename.slice(dot + 1)];
    if (byExtension) return byExtension;
  }
  return alias ?? "plain";
}

function isLanguage(value: string): value is Language {
  return value in LANGUAGE_LABELS;
}

/** Plain tokens for one line of text, used by large file fallbacks. */
export function plainLine(text: string): Token[] {
  return text ? [{ text, kind: "plain" }] : [];
}

/**
 * Tokenize source code into lines of tokens. `language` accepts a
 * Language, a file path, or a fence info string. Line endings are
 * normalized to "\n". A trailing newline yields a final empty line,
 * matching String.split behavior.
 */
export function tokenize(code: string, language?: Language | string | null): Token[][] {
  const normalized = code.includes("\r") ? code.replace(/\r\n?/g, "\n") : code;
  const lang: Language =
    language && isLanguage(language) ? language : detectLanguage(language ?? undefined);
  if (lang === "plain" || normalized.length === 0) {
    return normalized.split("\n").map(plainLine);
  }
  if (lang === "markdown") return tokenizeMarkdown(normalized);
  if (lang === "diff") return tokenizeDiff(normalized);
  if (lang === "yaml" || lang === "toml" || lang === "ini") {
    return normalized.split("\n").map((line) => tokenizeDataLine(line, lang));
  }
  const out: Token[] = [];
  if (lang === "html" || lang === "xml") scanMarkup(normalized, out);
  else if (lang === "css" || lang === "scss") new CssScanner(normalized, out).run();
  else if (lang === "json") scanJson(normalized, out);
  else new Scanner(normalized, SPECS[lang], out).run();
  return splitTokenLines(out);
}

function splitTokenLines(flat: Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const token of flat) {
    // Most tokens sit inside one line; only multi-line tokens
    // (block comments, templates, plain whitespace runs) split.
    if (!token.text.includes("\n")) {
      if (token.text) lines[lines.length - 1]?.push(token);
      continue;
    }
    const parts = token.text.split("\n");
    for (let index = 0; index < parts.length; index++) {
      if (index > 0) lines.push([]);
      const part = parts[index] ?? "";
      if (part) lines[lines.length - 1]?.push({ text: part, kind: token.kind });
    }
  }
  return lines;
}

function pushToken(out: Token[], text: string, kind: TokenKind) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.kind === kind) last.text += text;
  else out.push({ text, kind });
}

function wordSet(words: string): ReadonlySet<string> {
  return new Set(words.split(" "));
}

interface Spec {
  keywords: ReadonlySet<string>;
  types: ReadonlySet<string>;
  lineComments: readonly string[];
  blockComments: readonly (readonly [string, string])[];
  quotes: readonly string[];
  template: boolean;
  rawBacktick: boolean;
  jsx: boolean;
  hashComment: boolean;
  shell: boolean;
  python: boolean;
  ruby: boolean;
  rust: boolean;
  php: boolean;
  dollarVariable: boolean;
  caseInsensitiveKeywords: boolean;
  regexLiteral: boolean;
  preprocessor: boolean;
  tripleQuote: boolean;
}

function spec(partial: Partial<Spec> & Pick<Spec, "keywords">): Spec {
  return {
    types: wordSet(""),
    lineComments: ["//"],
    blockComments: [["/*", "*/"]],
    quotes: ['"', "'"],
    template: false,
    rawBacktick: false,
    jsx: false,
    hashComment: false,
    shell: false,
    python: false,
    ruby: false,
    rust: false,
    php: false,
    dollarVariable: false,
    caseInsensitiveKeywords: false,
    regexLiteral: false,
    preprocessor: false,
    tripleQuote: false,
    ...partial,
  };
}

const JS_KEYWORDS = wordSet(
  "const let var function return if else for while do switch case break continue " +
    "class extends implements interface type enum import from export default new delete " +
    "typeof instanceof in of async await yield try catch finally throw public private " +
    "protected static readonly abstract declare namespace module require as satisfies " +
    "keyof infer is void this super true false null undefined",
);
const JS_TYPES = wordSet(
  "string number boolean any unknown never object symbol bigint Promise Array Record Map Set WeakMap WeakSet Date Error",
);
const C_KEYWORDS = wordSet(
  "if else for while do switch case break continue return struct union enum typedef " +
    "static const volatile extern inline restrict sizeof goto default signed unsigned " +
    "void register auto _Bool _Atomic",
);
const C_TYPES = wordSet(
  "int char float double long short bool size_t ssize_t int8_t int16_t int32_t int64_t " +
    "uint8_t uint16_t uint32_t uint64_t uintptr_t intptr_t FILE va_list",
);

/** Languages the generic scanner handles; the rest have dedicated scanners. */
type ScannerLanguage = Exclude<
  Language,
  "html" | "xml" | "css" | "scss" | "json" | "yaml" | "toml" | "ini" | "markdown" | "diff" | "plain"
>;

const SPECS: Record<ScannerLanguage, Spec> = {
  javascript: spec({ keywords: JS_KEYWORDS, types: JS_TYPES, template: true, regexLiteral: true }),
  typescript: spec({ keywords: JS_KEYWORDS, types: JS_TYPES, template: true, regexLiteral: true }),
  jsx: spec({ keywords: JS_KEYWORDS, types: JS_TYPES, template: true, regexLiteral: true, jsx: true }),
  tsx: spec({ keywords: JS_KEYWORDS, types: JS_TYPES, template: true, regexLiteral: true, jsx: true }),
  rust: spec({
    keywords: wordSet(
      "fn let mut const static struct enum union trait impl type mod pub use crate self Self super " +
        "match if else loop while for in return break continue move ref dyn async await unsafe extern " +
        "where as true false",
    ),
    types: wordSet(
      "bool char str i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 String Vec Option Result Box Some None Ok Err",
    ),
    rust: true,
  }),
  go: spec({
    keywords: wordSet(
      "break case chan const continue default defer else fallthrough for func go goto if import " +
        "interface map package range return select struct switch type var true false nil iota",
    ),
    types: wordSet(
      "bool byte rune string int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 error any",
    ),
    rawBacktick: true,
  }),
  python: spec({
    keywords: wordSet(
      "and as assert async await break class continue def del elif else except finally for from " +
        "global if import in is lambda nonlocal not or pass raise return try while with yield " +
        "True False None match case",
    ),
    types: wordSet("int float complex bool str bytes bytearray list dict set frozenset tuple object type"),
    lineComments: [],
    blockComments: [],
    hashComment: true,
    python: true,
    tripleQuote: true,
  }),
  java: spec({
    keywords: wordSet(
      "abstract assert break case catch class const continue default do else enum extends final " +
        "finally for goto if implements import instanceof interface native new package private " +
        "protected public return static strictfp super switch synchronized this throw throws " +
        "transient try void volatile while var record sealed permits yield true false null",
    ),
    types: wordSet("boolean byte char double float int long short String Object"),
    tripleQuote: true,
  }),
  c: spec({ keywords: C_KEYWORDS, types: C_TYPES, preprocessor: true }),
  cpp: spec({
    keywords: wordSet(
      "alignas alignof asm auto bool break case catch class concept const consteval constexpr " +
        "constinit continue co_await co_return co_yield decltype default delete do else enum " +
        "explicit export extern false final for friend goto if inline mutable namespace new " +
        "noexcept nullptr operator override private protected public requires return sizeof " +
        "static static_assert struct switch template this throw true try typedef typeid typename " +
        "union using virtual void volatile while override",
    ),
    types: C_TYPES,
    preprocessor: true,
  }),
  csharp: spec({
    keywords: wordSet(
      "abstract as base break case catch checked class const continue default delegate do else " +
        "enum event explicit extern false finally fixed for foreach goto if implicit in interface " +
        "internal is lock namespace new null operator out override params private protected public " +
        "readonly record ref return sealed sizeof stackalloc static struct switch this throw true " +
        "try typeof unchecked unsafe using virtual void volatile while async await var dynamic nameof when",
    ),
    types: wordSet("bool byte char decimal double float int long object sbyte short string uint ulong ushort String"),
    preprocessor: true,
  }),
  swift: spec({
    keywords: wordSet(
      "associatedtype class deinit enum extension fileprivate func import init inout internal let " +
        "open operator private precedencegroup protocol public rethrows static struct subscript " +
        "typealias var break case catch continue default defer do else fallthrough for guard if in " +
        "repeat return throw switch where while as Any false is nil self Self super throws true try " +
        "async await actor some",
    ),
    types: wordSet("Bool Int Double Float String Character Array Dictionary Set Optional"),
    tripleQuote: true,
    blockComments: [["/*", "*/"]],
  }),
  kotlin: spec({
    keywords: wordSet(
      "as break class continue do else false for fun if in interface is null object package return " +
        "super this throw true try typealias typeof val var when while data sealed inner open " +
        "private protected public internal final abstract override lateinit companion init constructor " +
        "by lazy suspend inline reified out vararg",
    ),
    types: wordSet("Boolean Byte Char Double Float Int Long Short String Unit Any Nothing List Map Set"),
    tripleQuote: true,
  }),
  php: spec({
    keywords: wordSet(
      "abstract and array as break callable case catch class clone const continue declare default do " +
        "echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final " +
        "finally fn for foreach function global goto if implements include include_once instanceof " +
        "insteadof interface isset list match namespace new or print private protected public require " +
        "require_once return static switch throw trait try unset use var while xor yield true false null",
    ),
    types: wordSet("int float string bool array object mixed void never iterable callable self parent"),
    lineComments: ["//"],
    hashComment: true,
    php: true,
    regexLiteral: true,
    dollarVariable: true,
  }),
  ruby: spec({
    keywords: wordSet(
      "alias and begin BEGIN break case class def defined do else elsif end END ensure false for if " +
        "in module next nil not or redo rescue retry return self super then true undef unless until " +
        "when while yield require require_relative attr_accessor attr_reader attr_writer lambda proc",
    ),
    lineComments: [],
    blockComments: [["=begin", "=end"]],
    hashComment: true,
    ruby: true,
    regexLiteral: true,
  }),
  shell: spec({
    keywords: wordSet(
      "if then else elif fi case esac for while until do done in function select time coproc " +
        "export local readonly declare typeset exit return source true false",
    ),
    lineComments: [],
    blockComments: [],
    hashComment: true,
    shell: true,
    dollarVariable: true,
  }),
  sql: spec({
    keywords: wordSet(
      "SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE DROP ALTER INDEX JOIN " +
        "LEFT RIGHT INNER OUTER FULL ON GROUP BY ORDER HAVING LIMIT OFFSET UNION ALL DISTINCT AS " +
        "AND OR NOT NULL IS IN LIKE BETWEEN EXISTS CASE WHEN THEN ELSE END PRIMARY KEY FOREIGN " +
        "REFERENCES UNIQUE CHECK DEFAULT CONSTRAINT VIEW TRIGGER BEGIN COMMIT ROLLBACK TRANSACTION " +
        "WITH RETURNING CONFLICT DO NOTHING",
    ),
    types: wordSet(
      "INT INTEGER BIGINT SMALLINT VARCHAR CHAR TEXT BOOLEAN BOOL DATE TIMESTAMP TIMESTAMPTZ UUID JSON JSONB SERIAL NUMERIC DECIMAL REAL DOUBLE PRECISION BLOB",
    ),
    lineComments: ["--"],
    caseInsensitiveKeywords: true,
  }),
};

const OPERATORS = [
  "===", "!==", "**=", "<<=", ">>=", "...", "=>", "==", "!=", "<=", ">=", "&&", "||",
  "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "**", "<<", ">>", "->", "::",
  ":=", "..=", "..", "|>", "<-", "??=",
];
const OPERATORS_BY_FIRST: Record<string, string[]> = {};
for (const op of OPERATORS) {
  const first = op[0] as string;
  (OPERATORS_BY_FIRST[first] ??= []).push(op);
}
const JSX_PREV = new Set([
  "", "(", "=", ",", ":", ";", "[", "{", "?", "!", "&", "|", ">", "&&", "||", "??",
  "return", "case", "=>",
]);

// Character classes as char-code checks. The scanner tests these per
// character, and regex tests were the tokenizer hot spot (measured).
function isSpace(ch: string): boolean {
  const code = ch.charCodeAt(0);
  if (code === 32 || (code >= 9 && code <= 13)) return true;
  // The remaining JavaScript \s code points, reached only for
  // non-ASCII input so the common path stays two comparisons.
  return code > 127 && UNICODE_SPACES.has(code);
}
const UNICODE_SPACES: ReadonlySet<number> = new Set([
  160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201,
  8202, 8232, 8233, 8239, 8287, 12288, 65279,
]);
function isAlpha(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}
function isIdStart(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||
    code === 95 || code === 36 || code > 127;
}
function isIdChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) || code === 95 || code === 36 || code > 127;
}
function isWordChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) || code === 95;
}
function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}
function isHexDigit(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 70) ||
    (code >= 97 && code <= 102);
}
function isUpper(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 65 && code <= 90;
}
/** SCREAMING_SNAKE constant names: /^[A-Z][A-Z0-9_]{2,}$/ without regex. */
function isConstantName(word: string): boolean {
  if (word.length < 3 || !isUpper(word)) return false;
  for (let i = 1; i < word.length; i++) {
    const code = word.charCodeAt(i);
    if (!((code >= 65 && code <= 90) || (code >= 48 && code <= 57) || code === 95)) {
      return false;
    }
  }
  return true;
}

/**
 * Scanner for the brace and hash comment language families. One pass,
 * no backtracking beyond fixed lookahead, so cost stays linear in the
 * size of the input.
 */
class Scanner {
  private i = 0;
  private prevSignificant = "";
  private atCommandStart = true;

  constructor(
    private code: string,
    private spec: Spec,
    private out: Token[],
  ) {}

  private at(offset = 0): string {
    return this.code[this.i + offset] ?? "";
  }

  private push(text: string, kind: TokenKind) {
    pushToken(this.out, text, kind);
  }

  run(untilBrace = false) {
    let depth = 0;
    while (this.i < this.code.length) {
      const ch = this.at();
      if (ch === "}" && untilBrace && depth === 0) return;
      if (ch === "{") depth++;
      if (ch === "}") depth = Math.max(0, depth - 1);
      this.step();
    }
  }

  private step() {
    const { spec } = this;
    const ch = this.at();

    if (isSpace(ch)) {
      const start = this.i;
      while (this.i < this.code.length && isSpace(this.at())) this.i++;
      const text = this.code.slice(start, this.i);
      this.push(text, "plain");
      if (spec.shell && text.includes("\n")) this.atCommandStart = true;
      return;
    }

    for (const marker of spec.lineComments) {
      if (this.code.startsWith(marker, this.i)) return this.scanLineComment();
    }
    for (const [open, close] of spec.blockComments) {
      if (this.code.startsWith(open, this.i)) return this.scanBlockComment(open, close);
    }
    if (spec.hashComment && ch === "#") {
      if (spec.rust && (this.at(1) === "[" || this.at(1) === "!")) {
        // Attribute marker, handled as punctuation below.
      } else if (!spec.shell || this.hashStartsComment()) {
        return this.scanLineComment();
      }
    }

    if (spec.jsx && ch === "<" && JSX_PREV.has(this.prevSignificant) && this.jsxTagAhead()) {
      this.scanJsxElement();
      this.prevSignificant = "jsx";
      this.atCommandStart = false;
      return;
    }

    if (spec.php && this.code.startsWith("<?php", this.i)) {
      this.push("<?php", "tag");
      this.i += 5;
      this.prevSignificant = "tag";
      return;
    }

    if (spec.preprocessor && ch === "#" && isAlpha(this.at(1)) && this.atLineStart()) {
      const start = this.i;
      this.i++;
      while (this.i < this.code.length && isWordChar(this.at())) this.i++;
      this.push(this.code.slice(start, this.i), "keyword");
      this.prevSignificant = "word";
      return;
    }

    if (spec.shell && ch === "`") {
      this.scanQuoted("`", true, false);
      this.prevSignificant = "string";
      this.atCommandStart = false;
      return;
    }

    if (
      spec.regexLiteral &&
      ch === "/" &&
      this.at(1) !== "/" &&
      this.at(1) !== "*" &&
      JSX_PREV.has(this.prevSignificant) &&
      this.scanRegexLiteral()
    ) {
      this.prevSignificant = "string";
      this.atCommandStart = false;
      return;
    }

    if (this.scanStringPrefix()) return;

    if (spec.rust && ch === "'") {
      if (this.scanRustQuote()) return;
    }

    if (spec.quotes.includes(ch) || (ch === "`" && (spec.template || spec.rawBacktick))) {
      this.scanString();
      this.prevSignificant = "string";
      this.atCommandStart = false;
      return;
    }

    if (isDigit(ch) || (ch === "." && isDigit(this.at(1)))) {
      this.scanNumber();
      this.prevSignificant = "number";
      this.atCommandStart = false;
      return;
    }

    if (spec.dollarVariable && ch === "$" && /[A-Za-z_{(@*#?$!0-9-]/.test(this.at(1))) {
      this.scanDollarVariable();
      this.prevSignificant = "variable";
      this.atCommandStart = false;
      return;
    }

    if (ch === "@" && isIdStart(this.at(1))) {
      this.push("@", "punctuation");
      this.i++;
      const name = this.readIdentifier();
      this.push(name, isUpper(name) ? "type" : "function");
      this.prevSignificant = "word";
      this.atCommandStart = false;
      return;
    }

    if (spec.ruby && ch === ":" && (isAlpha(this.at(1)) || this.at(1) === "_") && this.prevSignificant !== "word") {
      this.i++;
      const name = this.readIdentifier();
      this.push(`:${name}`, "property");
      this.prevSignificant = "word";
      return;
    }

    if (spec.shell && ch === "-" && (isAlpha(this.at(1)) || this.at(1) === "-") && !this.atCommandStart) {
      const start = this.i;
      while (this.i < this.code.length &&
        (isWordChar(this.at()) || this.at() === "=" || this.at() === "-")) this.i++;
      this.push(this.code.slice(start, this.i), "property");
      this.prevSignificant = "word";
      return;
    }

    if (isIdStart(ch)) {
      this.scanWord();
      return;
    }

    for (const op of OPERATORS_BY_FIRST[ch] ?? []) {
      if (this.code.startsWith(op, this.i)) {
        this.push(op, "punctuation");
        this.i += op.length;
        this.prevSignificant = op;
        if (spec.shell && (op === "&&" || op === "||" || op === "|>")) this.atCommandStart = true;
        return;
      }
    }

    this.push(ch, "punctuation");
    this.i++;
    this.prevSignificant = ch;
    if (spec.shell && (ch === ";" || ch === "|" || ch === "&" || ch === "(")) {
      this.atCommandStart = true;
    } else if (spec.shell) {
      this.atCommandStart = false;
    }
  }

  private atLineStart(): boolean {
    for (let j = this.i - 1; j >= 0; j--) {
      const ch = this.code[j] ?? "";
      if (ch === "\n") return true;
      if (ch !== " " && ch !== "\t" && ch !== "\r") return false;
    }
    return true;
  }

  private scanRegexLiteral(): boolean {
    let j = this.i + 1;
    let inClass = false;
    while (j < this.code.length) {
      const ch = this.code[j] ?? "";
      if (ch === "\n") return false;
      if (ch === "\\") {
        j += 2;
        continue;
      }
      if (ch === "[") inClass = true;
      else if (ch === "]") inClass = false;
      else if (ch === "/" && !inClass) {
        let end = j + 1;
        while (end < this.code.length) {
          const code = (this.code[end] ?? "").charCodeAt(0);
          if (code < 97 || code > 122) break;
          end++;
        }
        const after = this.code[end] ?? "";
        if (after && isIdChar(after)) return false;
        this.push(this.code.slice(this.i, end), "string");
        this.i = end;
        return true;
      }
      j++;
    }
    return false;
  }

  private hashStartsComment(): boolean {
    if (this.i === 0) return true;
    const before = this.code[this.i - 1] ?? "";
    return isSpace(before) || before === ";" || before === "|" || before === "&" || before === "(";
  }

  private scanLineComment() {
    const start = this.i;
    while (this.i < this.code.length && this.at() !== "\n") this.i++;
    this.push(this.code.slice(start, this.i), "comment");
    this.prevSignificant = "comment";
  }

  private scanBlockComment(open: string, close: string) {
    const end = this.code.indexOf(close, this.i + open.length);
    const stop = end === -1 ? this.code.length : end + close.length;
    this.push(this.code.slice(this.i, stop), "comment");
    this.i = stop;
    this.prevSignificant = "comment";
  }

  /** String prefixes: python f/r/b, rust r#/b, csharp @/$, go none. */
  private scanStringPrefix(): boolean {
    // Only prefix letters and the verbatim markers can start a
    // prefixed string; everything else skips the slice and regexes.
    if (!"@$fFrRbBuU".includes(this.at())) return false;
    const rest = this.code.slice(this.i, this.i + 4);
    if (this.spec.python) {
      const match = rest.match(/^[fFrRbBuU]{1,2}(?=["'])/);
      if (match) {
        this.push(match[0], "string");
        this.i += match[0].length;
        this.scanString();
        this.prevSignificant = "string";
        this.atCommandStart = false;
        return true;
      }
    }
    if (this.spec.rust) {
      const raw = this.code.slice(this.i, this.i + 16).match(/^(?:br|r)(#+)"/);
      if (raw && (raw[1] ?? "").length > 0) {
        const hashes = raw[1] ?? "";
        const closer = `"${hashes}`;
        const bodyStart = this.i + raw[0].length;
        const end = this.code.indexOf(closer, bodyStart);
        const stop = end === -1 ? this.code.length : end + closer.length;
        this.push(this.code.slice(this.i, stop), "string");
        this.i = stop;
        this.prevSignificant = "string";
        return true;
      }
      if (/^(?:br|r)"/.test(rest)) {
        const prefix = rest.startsWith("br") ? "br" : "r";
        this.push(prefix, "string");
        this.i += prefix.length;
        this.scanQuoted('"', false, true);
        this.prevSignificant = "string";
        return true;
      }
      if (/^b["']/.test(rest)) {
        this.push("b", "string");
        this.i++;
        this.scanString();
        this.prevSignificant = "string";
        return true;
      }
    }
    const verbatim = rest.match(/^(?:\$@|@\$|@|\$)(?=")/);
    if (verbatim && this.prevSignificant !== "word") {
      this.push(verbatim[0], "string");
      this.i += verbatim[0].length;
      this.scanQuoted('"', false, true);
      this.prevSignificant = "string";
      this.atCommandStart = false;
      return true;
    }
    return false;
  }

  private scanString() {
    const quote = this.at();
    if (quote === "`" && this.spec.template) return this.scanTemplate();
    if (quote === "`" && this.spec.rawBacktick) return this.scanQuoted("`", false, true);
    if (this.spec.tripleQuote && (this.code.startsWith('"""', this.i) || this.code.startsWith("'''", this.i))) {
      const fence = this.code.slice(this.i, this.i + 3);
      const end = this.code.indexOf(fence, this.i + 3);
      const stop = end === -1 ? this.code.length : end + 3;
      this.push(this.code.slice(this.i, stop), "string");
      this.i = stop;
      return;
    }
    this.scanQuoted(quote, true, false);
  }

  private scanQuoted(quote: string, escapes: boolean, multiline: boolean) {
    const start = this.i;
    this.i++;
    while (this.i < this.code.length) {
      const ch = this.at();
      if (escapes && ch === "\\") {
        this.i += 2;
        continue;
      }
      if (ch === quote) {
        this.i++;
        break;
      }
      if (ch === "\n" && !multiline) break;
      this.i++;
    }
    this.push(this.code.slice(start, this.i), "string");
  }

  private scanTemplate() {
    // Opening backtick through the first interpolation or the close.
    let segmentStart = this.i;
    this.i++;
    while (this.i < this.code.length) {
      const ch = this.at();
      if (ch === "\\") {
        this.i += 2;
        continue;
      }
      if (ch === "`") {
        this.i++;
        this.push(this.code.slice(segmentStart, this.i), "string");
        return;
      }
      if (ch === "$" && this.at(1) === "{") {
        this.push(this.code.slice(segmentStart, this.i), "string");
        this.push("${", "punctuation");
        this.i += 2;
        this.prevSignificant = "{";
        this.run(true);
        if (this.at() === "}") {
          this.push("}", "punctuation");
          this.i++;
        }
        segmentStart = this.i;
        continue;
      }
      this.i++;
    }
    this.push(this.code.slice(segmentStart, this.i), "string");
  }

  private scanRustQuote(): boolean {
    const rest = this.code.slice(this.i, this.i + 64);
    const charLiteral = rest.match(/^'(?:\\.|[^'\\])'/);
    if (charLiteral) {
      this.push(charLiteral[0], "string");
      this.i += charLiteral[0].length;
      this.prevSignificant = "string";
      return true;
    }
    const lifetime = rest.match(/^'[A-Za-z_][\w]*/);
    if (lifetime) {
      this.push(lifetime[0], "variable");
      this.i += lifetime[0].length;
      this.prevSignificant = "variable";
      return true;
    }
    return false;
  }

  private scanNumber() {
    const rest = this.code.slice(this.i, this.i + 64);
    const match =
      rest.match(/^0[xX][0-9a-fA-F_]+[a-zA-Z]*/) ??
      rest.match(/^0[bB][01_]+[a-zA-Z]*/) ??
      rest.match(/^0[oO][0-7_]+[a-zA-Z]*/) ??
      rest.match(/^\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[a-zA-Z]*/) ??
      rest.match(/^\.\d[\d_]*(?:[eE][+-]?\d+)?/);
    const text = match?.[0] ?? this.at();
    this.push(text, "number");
    this.i += text.length;
  }

  private scanDollarVariable() {
    if (this.at(1) === "{") {
      const end = this.code.indexOf("}", this.i + 2);
      const stop = end === -1 ? this.code.length : end + 1;
      this.push(this.code.slice(this.i, stop), "variable");
      this.i = stop;
      return;
    }
    if (this.at(1) === "(" && this.spec.shell) {
      this.push("$(", "punctuation");
      this.i += 2;
      this.prevSignificant = "(";
      this.atCommandStart = true;
      this.run(true);
      if (this.at() === ")") {
        this.push(")", "punctuation");
        this.i++;
      }
      return;
    }
    const match = this.code.slice(this.i, this.i + 64).match(/^\$(?:[A-Za-z_][\w]*|[@*#?$!0-9-])/);
    const text = match?.[0] ?? "$";
    this.push(text, "variable");
    this.i += text.length;
  }

  private readIdentifier(): string {
    const start = this.i;
    while (this.i < this.code.length && isIdChar(this.at())) this.i++;
    return this.code.slice(start, this.i);
  }

  private scanWord() {
    const { spec } = this;
    let word = this.readIdentifier();
    if (spec.ruby && (this.at() === "?" || this.at() === "!") && this.at(1) !== "=") {
      word += this.at();
      this.i++;
    }
    let after = 0;
    while (this.i + after < this.code.length && isSpace(this.code[this.i + after] ?? "")) after++;
    const nextChar = this.code[this.i + after] ?? "";
    const lookupKey = spec.caseInsensitiveKeywords ? word.toUpperCase() : word;
    const isKeyword = spec.keywords.has(lookupKey);

    let kind: TokenKind = "plain";
    if (this.prevSignificant === ".") {
      kind = nextChar === "(" ? "function" : "property";
    } else if (isKeyword) {
      kind = "keyword";
    } else if (spec.types.has(lookupKey)) {
      kind = "type";
    } else if (spec.python && (word === "self" || word === "cls")) {
      kind = "variable";
    } else if (spec.shell && this.atCommandStart) {
      kind = "function";
    } else if (isConstantName(word)) {
      kind = "variable";
    } else if (isUpper(word)) {
      kind = "type";
    } else if (nextChar === "(" || (spec.rust && nextChar === "!" && this.code[this.i + after + 1] !== "=")) {
      kind = "function";
    } else if (nextChar === ":" && (this.prevSignificant === "{" || this.prevSignificant === ",")) {
      kind = "property";
    }
    this.push(word, kind);
    this.prevSignificant = isKeyword ? word : "word";
    if (spec.shell) {
      this.atCommandStart = ["then", "do", "else", "elif"].includes(word);
    }
  }

  private jsxTagAhead(): boolean {
    const next = this.at(1);
    if (next === ">") return true;
    if (isAlpha(next)) {
      const rest = this.code.slice(this.i, this.i + 64);
      // Generic parameter lists such as <T,> and <T extends X>.
      if (/^<[A-Za-z][\w.-]*\s*(?:,|extends\b)/.test(rest)) return false;
      return true;
    }
    return next === "/" && (isAlpha(this.at(2)) || this.at(2) === ">");
  }

  private scanJsxElement() {
    const selfClosingOrClosing = this.scanJsxTag();
    if (!selfClosingOrClosing) this.scanJsxChildren();
  }

  /** Returns true for self closing and closing tags. */
  private scanJsxTag(): boolean {
    let closing = false;
    if (this.at(1) === "/") {
      this.push("</", "punctuation");
      this.i += 2;
      closing = true;
    } else {
      this.push("<", "punctuation");
      this.i++;
    }
    if (this.at() === ">") {
      this.push(">", "punctuation");
      this.i++;
      return closing;
    }
    const nameStart = this.i;
    while (this.i < this.code.length && (isWordChar(this.at()) || this.at() === "." || this.at() === "-")) this.i++;
    this.push(this.code.slice(nameStart, this.i), "tag");

    while (this.i < this.code.length) {
      const ch = this.at();
      if (isSpace(ch)) {
        const start = this.i;
        while (this.i < this.code.length && isSpace(this.at())) this.i++;
        this.push(this.code.slice(start, this.i), "plain");
        continue;
      }
      if (ch === "/" && this.at(1) === ">") {
        this.push("/>", "punctuation");
        this.i += 2;
        return true;
      }
      if (ch === ">") {
        this.push(">", "punctuation");
        this.i++;
        return closing;
      }
      if (ch === "{") {
        this.push("{", "punctuation");
        this.i++;
        this.prevSignificant = "{";
        this.run(true);
        if (this.at() === "}") {
          this.push("}", "punctuation");
          this.i++;
        }
        continue;
      }
      const attrStart = this.i;
      while (this.i < this.code.length && !isSpace(this.at()) &&
        this.at() !== "=" && this.at() !== "/" && this.at() !== ">") this.i++;
      if (this.i === attrStart) {
        this.push(ch, "punctuation");
        this.i++;
        continue;
      }
      this.push(this.code.slice(attrStart, this.i), "attribute");
      const gapStart = this.i;
      while (this.i < this.code.length && isSpace(this.at())) this.i++;
      if (this.i > gapStart) this.push(this.code.slice(gapStart, this.i), "plain");
      if (this.at() === "=") {
        this.push("=", "punctuation");
        this.i++;
        const valueGap = this.i;
        while (this.i < this.code.length && isSpace(this.at())) this.i++;
        if (this.i > valueGap) this.push(this.code.slice(valueGap, this.i), "plain");
        const valueChar = this.at();
        if (valueChar === '"' || valueChar === "'") {
          this.scanQuoted(valueChar, false, true);
        } else if (valueChar === "{") {
          this.push("{", "punctuation");
          this.i++;
          this.prevSignificant = "{";
          this.run(true);
          if (this.at() === "}") {
            this.push("}", "punctuation");
            this.i++;
          }
        } else {
          const valueStart = this.i;
          while (this.i < this.code.length && !isSpace(this.at()) && this.at() !== ">") this.i++;
          this.push(this.code.slice(valueStart, this.i), "string");
        }
      }
    }
    return true;
  }

  private scanJsxChildren() {
    while (this.i < this.code.length) {
      const ch = this.at();
      if (ch === "{") {
        this.push("{", "punctuation");
        this.i++;
        this.prevSignificant = "{";
        this.run(true);
        if (this.at() === "}") {
          this.push("}", "punctuation");
          this.i++;
        }
        continue;
      }
      if (ch === "<" && this.jsxTagAhead()) {
        if (this.at(1) === "/") {
          this.scanJsxTag();
          return;
        }
        this.scanJsxElement();
        continue;
      }
      const start = this.i;
      while (this.i < this.code.length) {
        const current = this.at();
        if (current === "{" || (current === "<" && this.jsxTagAhead())) break;
        this.i++;
      }
      this.push(this.code.slice(start, this.i), "plain");
    }
  }
}

/** HTML and XML: tags, attributes, comments, embedded script and style. */
function scanMarkup(code: string, out: Token[]) {
  let i = 0;
  const push = (text: string, kind: TokenKind) => pushToken(out, text, kind);
  while (i < code.length) {
    if (code.startsWith("<!--", i)) {
      const end = code.indexOf("-->", i + 4);
      const stop = end === -1 ? code.length : end + 3;
      push(code.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    const ch = code[i] ?? "";
    if (ch === "<" && (isAlpha(code[i + 1] ?? "") || "/!?".includes(code[i + 1] ?? "x"))) {
      if (code.startsWith("<!", i) || code.startsWith("<?", i)) {
        const end = code.indexOf(">", i);
        const stop = end === -1 ? code.length : end + 1;
        push(code.slice(i, stop), "keyword");
        i = stop;
        continue;
      }
      const closing = code[i + 1] === "/";
      push(closing ? "</" : "<", "punctuation");
      i += closing ? 2 : 1;
      const nameStart = i;
      while (i < code.length && (isWordChar(code[i] ?? "") || code[i] === ":" || code[i] === "." || code[i] === "-")) i++;
      const tagName = code.slice(nameStart, i);
      push(tagName, "tag");
      let selfClosing = false;
      while (i < code.length) {
        const current = code[i] ?? "";
        if (isSpace(current)) {
          const start = i;
          while (i < code.length && isSpace(code[i] ?? "")) i++;
          push(code.slice(start, i), "plain");
          continue;
        }
        if (current === "/" && code[i + 1] === ">") {
          push("/>", "punctuation");
          i += 2;
          selfClosing = true;
          break;
        }
        if (current === ">") {
          push(">", "punctuation");
          i++;
          break;
        }
        const attrStart = i;
        while (i < code.length && !isSpace(code[i] ?? "") &&
          code[i] !== "=" && code[i] !== "/" && code[i] !== ">") i++;
        if (i === attrStart) {
          push(current, "punctuation");
          i++;
          continue;
        }
        push(code.slice(attrStart, i), "attribute");
        const gapStart = i;
        while (i < code.length && isSpace(code[i] ?? "")) i++;
        if (i > gapStart) push(code.slice(gapStart, i), "plain");
        if (code[i] === "=") {
          push("=", "punctuation");
          i++;
          const valueGap = i;
          while (i < code.length && isSpace(code[i] ?? "")) i++;
          if (i > valueGap) push(code.slice(valueGap, i), "plain");
          const quote = code[i] ?? "";
          if (quote === '"' || quote === "'") {
            const end = code.indexOf(quote, i + 1);
            const stop = end === -1 ? code.length : end + 1;
            push(code.slice(i, stop), "string");
            i = stop;
          } else {
            const valueStart = i;
            while (i < code.length && !isSpace(code[i] ?? "") && code[i] !== ">") i++;
            push(code.slice(valueStart, i), "string");
          }
        }
      }
      const lowerTag = tagName.toLowerCase();
      if (!closing && !selfClosing && (lowerTag === "script" || lowerTag === "style")) {
        const closeIndex = code.toLowerCase().indexOf(`</${lowerTag}`, i);
        const innerEnd = closeIndex === -1 ? code.length : closeIndex;
        const inner = code.slice(i, innerEnd);
        if (inner) {
          if (lowerTag === "script") new Scanner(inner, SPECS.javascript, out).run();
          else new CssScanner(inner, out).run();
        }
        i = innerEnd;
      }
      continue;
    }
    if (ch === "&") {
      const entity = code.slice(i, i + 16).match(/^&(?:#\d+|#x[0-9a-fA-F]+|[A-Za-z][\w]*);/);
      if (entity) {
        push(entity[0], "variable");
        i += entity[0].length;
        continue;
      }
    }
    const start = i;
    while (i < code.length && code[i] !== "<" && code[i] !== "&") i++;
    if (i === start) i++;
    push(code.slice(start, i), "plain");
  }
}

/** CSS and SCSS: selectors, properties, values, at-rules, variables. */
class CssScanner {
  private i = 0;
  private depth = 0;
  private prevSignificant = "";

  constructor(
    private code: string,
    private out: Token[],
  ) {}

  private at(offset = 0): string {
    return this.code[this.i + offset] ?? "";
  }

  private push(text: string, kind: TokenKind) {
    pushToken(this.out, text, kind);
  }

  run() {
    while (this.i < this.code.length) {
      const ch = this.at();
      if (isSpace(ch)) {
        const start = this.i;
        while (this.i < this.code.length && isSpace(this.at())) this.i++;
        this.push(this.code.slice(start, this.i), "plain");
        continue;
      }
      if (this.code.startsWith("/*", this.i)) {
        const end = this.code.indexOf("*/", this.i + 2);
        const stop = end === -1 ? this.code.length : end + 2;
        this.push(this.code.slice(this.i, stop), "comment");
        this.i = stop;
        continue;
      }
      if (this.code.startsWith("//", this.i)) {
        const start = this.i;
        while (this.i < this.code.length && this.at() !== "\n") this.i++;
        this.push(this.code.slice(start, this.i), "comment");
        continue;
      }
      if (ch === '"' || ch === "'") {
        const start = this.i;
        this.i++;
        while (this.i < this.code.length && this.at() !== ch && this.at() !== "\n") {
          if (this.at() === "\\") this.i++;
          this.i++;
        }
        if (this.at() === ch) this.i++;
        this.push(this.code.slice(start, this.i), "string");
        this.prevSignificant = "string";
        continue;
      }
      if (ch === "@" && (isAlpha(this.at(1)) || this.at(1) === "-")) {
        const start = this.i;
        this.i++;
        while (this.i < this.code.length && (isWordChar(this.at()) || this.at() === "-")) this.i++;
        this.push(this.code.slice(start, this.i), "keyword");
        this.prevSignificant = "word";
        continue;
      }
      if (ch === "#" && isHexDigit(this.at(1)) && this.depth > 0) {
        const match = this.code.slice(this.i, this.i + 16).match(/^#[0-9a-fA-F]+/);
        const text = match?.[0] ?? "#";
        this.push(text, "number");
        this.i += text.length;
        this.prevSignificant = "number";
        continue;
      }
      if ((ch === "." || ch === "#") && (isAlpha(this.at(1)) || this.at(1) === "_" || this.at(1) === "-")) {
        const start = this.i;
        this.i++;
        while (this.i < this.code.length && (isWordChar(this.at()) || this.at() === "-")) this.i++;
        this.push(this.code.slice(start, this.i), ch === "." ? "type" : "variable");
        this.prevSignificant = "word";
        continue;
      }
      if (this.code.startsWith("--", this.i) &&
        (isAlpha(this.at(2)) || this.at(2) === "_" || this.at(2) === "-")) {
        const start = this.i;
        this.i += 2;
        while (this.i < this.code.length && (isWordChar(this.at()) || this.at() === "-")) this.i++;
        this.push(this.code.slice(start, this.i), "variable");
        this.prevSignificant = "word";
        continue;
      }
      if (ch === "$" && (isAlpha(this.at(1)) || this.at(1) === "_")) {
        const start = this.i;
        this.i++;
        while (this.i < this.code.length && (isWordChar(this.at()) || this.at() === "-")) this.i++;
        this.push(this.code.slice(start, this.i), "variable");
        this.prevSignificant = "word";
        continue;
      }
      if (isDigit(ch) || (ch === "." && isDigit(this.at(1))) || (ch === "-" && isDigit(this.at(1)))) {
        const match = this.code
          .slice(this.i, this.i + 32)
          .match(/^-?(?:\d[\d_]*(?:\.\d+)?|\.\d+)(?:[a-zA-Z%]+)?/);
        const text = match?.[0] ?? ch;
        this.push(text, "number");
        this.i += text.length;
        this.prevSignificant = "number";
        continue;
      }
      if ((isAlpha(ch) || ch === "_" || ch === "-")) {
        const start = this.i;
        while (this.i < this.code.length && (isWordChar(this.at()) || this.at() === "-")) this.i++;
        const word = this.code.slice(start, this.i);
        let gap = 0;
        while (this.i + gap < this.code.length && isSpace(this.code[this.i + gap] ?? "")) gap++;
        const nextChar = this.code[this.i + gap] ?? "";
        let kind: TokenKind = "plain";
        if (word === "important" && this.prevSignificant === "!") kind = "keyword";
        else if (nextChar === "(") kind = "function";
        else if ((this.depth > 0 || this.prevSignificant === "(") && nextChar === ":") kind = "property";
        else if (this.depth === 0 && (this.prevSignificant === "" || this.prevSignificant === "}" || this.prevSignificant === ",")) kind = "tag";
        this.push(word, kind);
        this.prevSignificant = "word";
        continue;
      }
      if (ch === "{") this.depth++;
      if (ch === "}") this.depth = Math.max(0, this.depth - 1);
      this.push(ch, "punctuation");
      this.i++;
      this.prevSignificant = ch;
    }
  }
}

/** JSON with tolerant comment support for config style files. */
function scanJson(code: string, out: Token[]) {
  let i = 0;
  const push = (text: string, kind: TokenKind) => pushToken(out, text, kind);
  while (i < code.length) {
    const ch = code[i] ?? "";
    if (isSpace(ch)) {
      const start = i;
      while (i < code.length && isSpace(code[i] ?? "")) i++;
      push(code.slice(start, i), "plain");
      continue;
    }
    if (code.startsWith("//", i)) {
      const start = i;
      while (i < code.length && code[i] !== "\n") i++;
      push(code.slice(start, i), "comment");
      continue;
    }
    if (code.startsWith("/*", i)) {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? code.length : end + 2;
      push(code.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < code.length && code[j] !== '"' && code[j] !== "\n") {
        if (code[j] === "\\") j++;
        j++;
      }
      if (code[j] === '"') j++;
      let rest = 0;
      while (j + rest < code.length && isSpace(code[j + rest] ?? "")) rest++;
      push(code.slice(i, j), code[j + rest] === ":" ? "property" : "string");
      i = j;
      continue;
    }
    if (isDigit(ch) || (ch === "-" && isDigit(code[i + 1] ?? ""))) {
      const match = code.slice(i, i + 48).match(/^-?\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      const text = match?.[0] ?? ch;
      push(text, "number");
      i += text.length;
      continue;
    }
    const literal = code.slice(i, i + 8).match(/^(?:true|false|null)\b/);
    if (literal) {
      push(literal[0], "keyword");
      i += literal[0].length;
      continue;
    }
    push(ch, "punctuation");
    i++;
  }
}

/** Shared value scanner for YAML, TOML, and INI values. */
function scanDataValue(text: string, out: Token[]) {
  let i = 0;
  const push = (value: string, kind: TokenKind) => pushToken(out, value, kind);
  while (i < text.length) {
    const ch = text[i] ?? "";
    if (isSpace(ch)) {
      const start = i;
      while (i < text.length && isSpace(text[i] ?? "")) i++;
      push(text.slice(start, i), "plain");
      continue;
    }
    if (ch === '"' || ch === "'") {
      const triple = text.startsWith(ch.repeat(3), i);
      if (triple) {
        const end = text.indexOf(ch.repeat(3), i + 3);
        const stop = end === -1 ? text.length : end + 3;
        push(text.slice(i, stop), "string");
        i = stop;
        continue;
      }
      let j = i + 1;
      while (j < text.length && text[j] !== ch) {
        if (ch === '"' && text[j] === "\\") j++;
        j++;
      }
      if (text[j] === ch) j++;
      push(text.slice(i, j), "string");
      i = j;
      continue;
    }
    // Bounded lookahead: values are short, and slicing the rest of
    // the line for every token made long lines quadratic.
    const rest = text.slice(i, i + 64);
    if ("tfTFNn~yo".includes(ch)) {
      const literal = rest.match(/^(?:true|false|null|True|False|Null|TRUE|FALSE|NULL|~|yes|no|on|off)\b/);
      if (literal) {
        push(literal[0], "keyword");
        i += literal[0].length;
        continue;
      }
    }
    if (isDigit(ch) || ch === "+" || ch === "-" || ch === ".") {
      const date = isDigit(ch)
        ? rest.match(/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?/)
        : null;
      if (date) {
        push(date[0], "number");
        i += date[0].length;
        continue;
      }
      const number = rest.match(/^[+-]?(?:0[xX][0-9a-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)(?=[\s,\]}#;]|$)/);
      if (number) {
        push(number[0], "number");
        i += number[0].length;
        continue;
      }
    }
    if ((ch === "&" || ch === "*") &&
      (isWordChar(text[i + 1] ?? "") || text[i + 1] === "-")) {
      const match = rest.match(/^[&*][\w-]+/);
      const value = match?.[0] ?? ch;
      push(value, "variable");
      i += value.length;
      continue;
    }
    if ("[]{},=|>@`".includes(ch)) {
      push(ch, "punctuation");
      i++;
      continue;
    }
    const start = i;
    while (i < text.length && !isSpace(text[i] ?? "") &&
      !"[]{},=".includes(text[i] as string)) i++;
    if (i === start) i++;
    push(text.slice(start, i), "plain");
  }
}

function splitDataComment(line: string, markers: readonly string[]): [string, string] {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] ?? "";
    if (quote) {
      if (ch === quote && line[i - 1] !== "\\") quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    for (const marker of markers) {
      if (line.startsWith(marker, i) && (i === 0 || isSpace(line[i - 1] ?? ""))) {
        return [line.slice(0, i), line.slice(i)];
      }
    }
  }
  return [line, ""];
}

function tokenizeDataLine(line: string, lang: "yaml" | "toml" | "ini"): Token[] {
  const out: Token[] = [];
  const push = (text: string, kind: TokenKind) => pushToken(out, text, kind);
  const markers = lang === "ini" ? ["#", ";"] : ["#"];
  const [body, comment] = splitDataComment(line, markers);
  const trimmed = body.trim();

  if (trimmed) {
    if (lang === "yaml" && (trimmed === "---" || trimmed === "...")) {
      push(body, "punctuation");
    } else if ((lang === "toml" || lang === "ini") && /^\[.*\]$/.test(trimmed)) {
      const lead = body.slice(0, body.indexOf("["));
      push(lead, "plain");
      push(trimmed, "tag");
      push(body.slice(body.indexOf("[") + trimmed.length), "plain");
    } else if (lang === "yaml") {
      const key = body.match(/^(\s*(?:-\s+)?)([^\s:#][^:\n]*?)(\s*):(?=\s|$)/);
      if (key) {
        push(key[1] ?? "", "plain");
        push(key[2] ?? "", "property");
        push(`${key[3] ?? ""}:`, "punctuation");
        scanDataValue(body.slice((key[0] ?? "").length), out);
      } else {
        const dash = body.match(/^(\s*)(-)(\s+)(.*)$/);
        if (dash) {
          push(dash[1] ?? "", "plain");
          push("-", "punctuation");
          push(dash[3] ?? "", "plain");
          scanDataValue(dash[4] ?? "", out);
        } else {
          scanDataValue(body, out);
        }
      }
    } else {
      const pair = body.match(/^(\s*)([A-Za-z0-9_."'-]+(?:\s*\.\s*[A-Za-z0-9_."'-]+)*)(\s*)(=|:)(\s*)(.*)$/);
      if (pair) {
        push(pair[1] ?? "", "plain");
        push(pair[2] ?? "", "property");
        push(pair[3] ?? "", "plain");
        push(pair[4] ?? "=", "punctuation");
        push(pair[5] ?? "", "plain");
        scanDataValue(pair[6] ?? "", out);
      } else {
        scanDataValue(body, out);
      }
    }
  } else if (body) {
    push(body, "plain");
  }
  if (comment) push(comment, "comment");
  return out;
}

const INLINE_MARKDOWN_PATTERN =
  /(`[^`]+`|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|~~[^~]+~~|<[A-Za-z/][^>]*>|https?:\/\/\S+)/g;

function tokenizeInlineMarkdown(text: string, out: Token[]) {
  const pattern = INLINE_MARKDOWN_PATTERN;
  pattern.lastIndex = 0;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    pushToken(out, text.slice(last, match.index), "plain");
    const token = match[0];
    if (token.startsWith("`")) {
      pushToken(out, token, "string");
    } else if (token.includes("](")) {
      const split = token.indexOf("](");
      pushToken(out, token.slice(0, 1), "punctuation");
      pushToken(out, token.slice(1, split), "link");
      pushToken(out, "](", "punctuation");
      pushToken(out, token.slice(split + 2, -1), "link");
      pushToken(out, ")", "punctuation");
    } else if (token.startsWith("<")) {
      pushToken(out, token, "tag");
    } else if (token.startsWith("http")) {
      pushToken(out, token, "link");
    } else {
      const markerLength = token.startsWith("**") || token.startsWith("__") || token.startsWith("~~") ? 2 : 1;
      pushToken(out, token.slice(0, markerLength), "punctuation");
      pushToken(out, token.slice(markerLength, -markerLength), "heading");
      pushToken(out, token.slice(-markerLength), "punctuation");
    }
    last = match.index + token.length;
  }
  pushToken(out, text.slice(last), "plain");
}

function tokenizeMarkdown(code: string): Token[][] {
  const lines = code.split("\n");
  const result: Token[][] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const fence = line.trim().match(/^(```+|~~~+)\s*([^\s`~]*)/);
    if (fence) {
      const marker = fence[1] ?? "```";
      const info = fence[2] ?? "";
      const openTokens: Token[] = [];
      const indent = line.slice(0, line.indexOf(marker));
      pushToken(openTokens, indent, "plain");
      pushToken(openTokens, marker, "punctuation");
      if (info) pushToken(openTokens, info, "property");
      result.push(openTokens);
      const inner: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith(marker.slice(0, 3))) {
        inner.push(lines[i] ?? "");
        i++;
      }
      const innerLanguage = detectLanguage(info);
      if (innerLanguage !== "plain" && innerLanguage !== "markdown") {
        result.push(...tokenize(inner.join("\n"), innerLanguage));
      } else {
        result.push(...inner.map(plainLine));
      }
      if (i < lines.length) {
        result.push([{ text: lines[i] ?? "", kind: "punctuation" }]);
        i++;
      }
      continue;
    }
    const out: Token[] = [];
    const heading = line.match(/^(\s*)(#{1,6})(\s+)(.*)$/);
    const quote = line.match(/^(\s*)(>+)(\s?)(.*)$/);
    const list = line.match(/^(\s*)([-*+]|\d+[.)])(\s+)(\[[ xX]\]\s+)?(.*)$/);
    if (heading) {
      pushToken(out, heading[1] ?? "", "plain");
      pushToken(out, heading[2] ?? "", "punctuation");
      pushToken(out, heading[3] ?? "", "plain");
      pushToken(out, heading[4] ?? "", "heading");
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line) || /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes("-")) {
      pushToken(out, line, "punctuation");
    } else if (quote) {
      pushToken(out, quote[1] ?? "", "plain");
      pushToken(out, quote[2] ?? "", "punctuation");
      pushToken(out, quote[3] ?? "", "plain");
      tokenizeInlineMarkdown(quote[4] ?? "", out);
    } else if (list) {
      pushToken(out, list[1] ?? "", "plain");
      pushToken(out, list[2] ?? "", "punctuation");
      pushToken(out, list[3] ?? "", "plain");
      if (list[4]) pushToken(out, list[4], "keyword");
      tokenizeInlineMarkdown(list[5] ?? "", out);
    } else if (line.trim().startsWith("|")) {
      line.split("|").forEach((cell, index, cells) => {
        if (index > 0) pushToken(out, "|", "punctuation");
        if (cell) tokenizeInlineMarkdown(cell, out);
        void cells;
      });
    } else {
      tokenizeInlineMarkdown(line, out);
    }
    result.push(out);
    i++;
  }
  return result;
}

function tokenizeDiff(code: string): Token[][] {
  return code.split("\n").map((line) => {
    if (!line) return [];
    if (line.startsWith("@@")) return [{ text: line, kind: "property" as const }];
    if (line.startsWith("+") && !line.startsWith("+++")) return [{ text: line, kind: "added" as const }];
    if (line.startsWith("-") && !line.startsWith("---")) return [{ text: line, kind: "removed" as const }];
    if (line.startsWith("diff ") || line.startsWith("index ") || line.startsWith("+++") || line.startsWith("---")) {
      return [{ text: line, kind: "comment" as const }];
    }
    return plainLine(line);
  });
}
