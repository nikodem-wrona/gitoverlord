/** The rules of a language that the tokenizer needs. */
export interface Language {
  keywords: ReadonlySet<string>;
  /** Words such as `true` and `null`. They get the color of a number. */
  constants: ReadonlySet<string>;
  lineComments: readonly string[];
  blockComment?: readonly [open: string, close: string];
  /** Quotes of strings that end on their line. */
  quotes: readonly string[];
  /** Quotes of strings that can go on over more lines. */
  longQuotes: readonly string[];
  /** `true` when `<name` starts a tag, as in HTML and JSX. */
  tags: boolean;
  /** `true` when `'name` is a lifetime, as in Rust, and not a string. */
  lifetimes: boolean;
}

const words = (text: string): ReadonlySet<string> => new Set(text.split(" "));

const C_CONSTANTS = words("true false null NULL nullptr");

const BASE: Language = {
  keywords: new Set(),
  constants: C_CONSTANTS,
  lineComments: ["//"],
  blockComment: ["/*", "*/"],
  quotes: ['"', "'"],
  longQuotes: [],
  tags: false,
  lifetimes: false,
};

const SCRIPT = {
  ...BASE,
  constants: words("true false null undefined NaN Infinity this super"),
  longQuotes: ["`"],
  keywords: words(
    "abstract as async await break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface is keyof let namespace new of override private protected public readonly return satisfies set static switch throw try type typeof var void while with yield",
  ),
};

const HASH = { ...BASE, lineComments: ["#"], blockComment: undefined };

const LANGUAGES: Record<string, Language> = {
  script: SCRIPT,
  markup: { ...SCRIPT, tags: true },
  rust: {
    ...BASE,
    quotes: ['"'],
    lifetimes: true,
    constants: words("true false None Some Ok Err self Self"),
    keywords: words(
      "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return static struct super trait type unsafe use where while",
    ),
  },
  go: {
    ...BASE,
    longQuotes: ["`"],
    constants: words("true false nil iota"),
    keywords: words(
      "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var",
    ),
  },
  python: {
    ...HASH,
    longQuotes: ['"""', "'''"],
    constants: words("True False None self cls"),
    keywords: words(
      "and as assert async await break class continue def del elif else except finally for from global if import in is lambda match case nonlocal not or pass raise return try while with yield",
    ),
  },
  ruby: {
    ...HASH,
    constants: words("true false nil self"),
    keywords: words(
      "alias and begin break case class def do else elsif end ensure for if in module next not or redo rescue retry return super then undef unless until when while yield require",
    ),
  },
  shell: {
    ...HASH,
    constants: words("true false"),
    keywords: words(
      "if then else elif fi case esac for while until do done in function return local export readonly set unset shift exit",
    ),
  },
  c: {
    ...BASE,
    keywords: words(
      "auto break case catch char class const constexpr continue default delete do double else enum explicit extern final float for friend goto if inline int long namespace new noexcept operator override private protected public register return short signed sizeof static struct switch template this throw try typedef typename union unsigned using virtual void volatile while #include #define #ifdef #ifndef #endif #if #else #pragma",
    ),
  },
  jvm: {
    ...BASE,
    longQuotes: ['"""'],
    constants: words("true false null this super it"),
    keywords: words(
      "abstract boolean break byte case catch char class const continue data default do double else enum extends final finally float for fun if implements import in instanceof int interface is long native new object override package private protected public return sealed short static switch synchronized throw throws transient try val var void volatile when while",
    ),
  },
  swift: {
    ...BASE,
    longQuotes: ['"""'],
    quotes: ['"'],
    constants: words("true false nil self Self super"),
    keywords: words(
      "as associatedtype async await break case catch class continue default defer do else enum extension fallthrough fileprivate for func guard if import in init inout internal is let mutating open operator private protocol public repeat return static struct subscript switch throw throws try typealias var where while",
    ),
  },
  css: { ...BASE, lineComments: [] },
  data: { ...HASH, constants: words("true false null yes no on off") },
  json: { ...BASE, lineComments: [], blockComment: undefined },
  sql: {
    ...BASE,
    lineComments: ["--"],
    constants: words("NULL TRUE FALSE null true false"),
    keywords: words(
      "SELECT FROM WHERE AND OR NOT INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE INDEX DROP ALTER ADD JOIN LEFT RIGHT INNER OUTER ON AS GROUP BY ORDER HAVING LIMIT OFFSET UNION DISTINCT PRIMARY KEY REFERENCES DEFAULT IS IN select from where and or not insert into values update set delete create table index drop alter add join left right inner outer on as group by order having limit offset union distinct primary key references default is in",
    ),
  },
};

const EXTENSIONS: Record<string, string> = {
  ...Object.fromEntries(
    ["ts", "mts", "cts", "js", "mjs", "cjs"].map((ext) => [ext, "script"]),
  ),
  ...Object.fromEntries(
    ["tsx", "jsx", "html", "htm", "xml", "svg", "vue", "svelte"].map((ext) => [
      ext,
      "markup",
    ]),
  ),
  ...Object.fromEntries(
    ["c", "h", "cc", "cpp", "cxx", "hpp", "hh", "m", "mm", "cs"].map((ext) => [
      ext,
      "c",
    ]),
  ),
  ...Object.fromEntries(
    ["java", "kt", "kts", "scala", "groovy", "gradle", "dart"].map((ext) => [
      ext,
      "jvm",
    ]),
  ),
  ...Object.fromEntries(
    ["sh", "bash", "zsh", "fish"].map((ext) => [ext, "shell"]),
  ),
  ...Object.fromEntries(["css", "scss", "less"].map((ext) => [ext, "css"])),
  ...Object.fromEntries(
    ["yaml", "yml", "toml", "ini", "conf", "properties"].map((ext) => [
      ext,
      "data",
    ]),
  ),
  rs: "rust",
  go: "go",
  py: "python",
  rb: "ruby",
  swift: "swift",
  json: "json",
  jsonc: "json",
  sql: "sql",
};

const NAMES: Record<string, string> = {
  Dockerfile: "shell",
  Makefile: "shell",
  Gemfile: "ruby",
  Rakefile: "ruby",
};

/** Finds the language of a file from its name. `undefined` when it is not known. */
export function languageOf(path: string): Language | undefined {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  const id = NAMES[name] ?? EXTENSIONS[ext];
  return id === undefined ? undefined : LANGUAGES[id];
}
