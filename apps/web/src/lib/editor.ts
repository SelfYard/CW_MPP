import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  snippetCompletion,
  type Completion,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import {
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { EditorState, type Extension } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';

const latexLanguage = StreamLanguage.define({
  ...stex,
  tokenTable: {
    tag: tags.tagName,
    atom: tags.atom,
    builtin: tags.standard(tags.variableName),
    'variableName.special': tags.special(tags.variableName),
    error: tags.invalid,
  },
});

const COMMANDS = [
  'documentclass',
  'usepackage',
  'begin',
  'end',
  'section',
  'subsection',
  'subsubsection',
  'paragraph',
  'chapter',
  'part',
  'title',
  'author',
  'date',
  'maketitle',
  'tableofcontents',
  'label',
  'ref',
  'eqref',
  'pageref',
  'cite',
  'citet',
  'citep',
  'bibliography',
  'bibliographystyle',
  'include',
  'input',
  'includegraphics',
  'caption',
  'centering',
  'item',
  'itemize',
  'enumerate',
  'figure',
  'table',
  'tabular',
  'equation',
  'align',
  'frac',
  'sqrt',
  'sum',
  'int',
  'left',
  'right',
  'textbf',
  'textit',
  'emph',
  'underline',
  'footnote',
  'textwidth',
  'newpage',
  'clearpage',
  'hline',
  'toprule',
  'midrule',
  'bottomrule',
];

const ENVIRONMENTS = [
  'abstract',
  'align',
  'center',
  'description',
  'document',
  'enumerate',
  'equation',
  'figure',
  'itemize',
  'proof',
  'quote',
  'table',
  'tabular',
  'theorem',
  'verbatim',
];

const SNIPPETS: Array<{ name: string; detail: string; template: string }> = [
  {
    name: 'section',
    detail: 'Section with a label',
    template: '\\section{${}}\n\\label{sec:${}}\n\n',
  },
  { name: 'subsection', detail: 'Subsection', template: '\\subsection{${}}\n\n' },
  {
    name: 'itemize',
    detail: 'Bullet list',
    template: '\\begin{itemize}\n  \\item ${}\n  \\item ${}\n\\end{itemize}\n\n',
  },
  {
    name: 'enumerate',
    detail: 'Numbered list',
    template: '\\begin{enumerate}\n  \\item ${}\n  \\item ${}\n\\end{enumerate}\n\n',
  },
  {
    name: 'equation',
    detail: 'Display equation',
    template: '\\begin{equation}\n  ${}\n  \\label{eq:${}}\n\\end{equation}\n\n',
  },
  {
    name: 'figure',
    detail: 'Figure environment',
    template:
      '\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{${}}\n  \\caption{${}}\n  \\label{fig:${}}\n\\end{figure}\n\n',
  },
  {
    name: 'table',
    detail: 'Booktabs table',
    template:
      '\\begin{table}[h]\n  \\centering\n  \\caption{${}}\n  \\label{tab:${}}\n  \\begin{tabular}{lll}\n    \\toprule\n    ${} & ${} \\\\\n    \\midrule\n    ${} & ${} \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n\n',
  },
  { name: 'frac', detail: 'Fraction', template: '\\frac{${}}{${}}' },
  { name: 'cite', detail: 'Citation', template: '\\cite{${}}' },
  { name: 'ref', detail: 'Cross-reference', template: '\\ref{${}}' },
  { name: 'label', detail: 'Label', template: '\\label{${}}' },
  { name: 'textbf', detail: 'Bold text', template: '\\textbf{${}}' },
  {
    name: 'includegraphics',
    detail: 'Insert an image',
    template: '\\includegraphics[width=${}\\textwidth]{${}}',
  },
  {
    name: 'document',
    detail: 'Full document skeleton',
    template:
      '\\documentclass[12pt,a4paper]{article}\n\n\\usepackage[T1]{fontenc}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amsmath,amssymb}\n\n\\title{${}}\n\\author{${}}\n\\date{\\today}\n\n\\begin{document}\n\n\\maketitle\n\n${}\n\n\\end{document}\n',
  },
];

const SNIPPET_NAMES = new Set(SNIPPETS.map((snippet) => snippet.name));

const COMMAND_OPTIONS: Completion[] = COMMANDS.filter((command) => !SNIPPET_NAMES.has(command)).map(
  (command) => ({ label: `\\${command}`, type: 'keyword' }),
);

const SNIPPET_OPTIONS: Completion[] = SNIPPETS.map((snippet) =>
  snippetCompletion(snippet.template, {
    label: `\\${snippet.name}`,
    detail: snippet.detail,
    type: 'text',
  }),
);

const ENVIRONMENT_OPTIONS: Completion[] = ENVIRONMENTS.map((environment) => ({
  label: environment,
  type: 'type',
}));

function collectLabels(source: string): string[] {
  const labels = new Set<string>();
  const pattern = /\\label\{([^}]+)\}/g;
  let match = pattern.exec(source);
  while (match) {
    labels.add(match[1]);
    match = pattern.exec(source);
  }
  return [...labels];
}

const latexCompletions: CompletionSource = (context) => {
  const environment = context.matchBefore(/\\begin\{[^}]*$/);
  if (environment) {
    return {
      from: environment.from + environment.text.indexOf('{') + 1,
      options: ENVIRONMENT_OPTIONS,
    };
  }

  const reference = context.matchBefore(/\\(?:ref|eqref|pageref)\{[^}]*$/);
  if (reference) {
    const labels = collectLabels(context.state.doc.toString());
    if (labels.length === 0) {
      return null;
    }
    return {
      from: reference.from + reference.text.indexOf('{') + 1,
      options: labels.map((label) => ({ label, type: 'variable' })),
      filter: false,
    };
  }

  const command = context.matchBefore(/\\[a-zA-Z]*/);
  if (command) {
    return {
      from: command.from,
      options: [...COMMAND_OPTIONS, ...SNIPPET_OPTIONS],
      validFor: /^\\[a-zA-Z]*$/,
    };
  }

  if (!context.explicit) {
    return null;
  }

  const word = context.matchBefore(/[a-zA-Z]+/);
  if (!word) {
    return null;
  }
  return { from: word.from, options: SNIPPET_OPTIONS };
};

const latexHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.comment, color: '#526179', fontStyle: 'italic' },
    { tag: tags.keyword, color: '#38bdf8' },
    { tag: tags.tagName, color: '#4ade80' },
    { tag: tags.atom, color: '#7dd3fc' },
    { tag: tags.string, color: '#c4b5fd' },
    { tag: tags.special(tags.string), color: '#fcd34d' },
    { tag: tags.number, color: '#f472b6' },
    { tag: tags.bracket, color: '#94a3b8' },
    { tag: tags.variableName, color: '#e2e8f0' },
    { tag: tags.special(tags.variableName), color: '#fcd34d' },
    { tag: tags.invalid, color: '#f87171' },
  ]),
);

const baseTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: '#0b0f17',
      color: '#d5dee9',
    },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      fontSize: '13.5px',
      lineHeight: '1.7',
      overflow: 'auto',
    },
    '.cm-content': { padding: '12px 0 48px', caretColor: '#34d399' },
    '.cm-line': { padding: '0 16px' },
    '.cm-gutters': {
      backgroundColor: '#0b0f17',
      color: '#3d4d63',
      border: 'none',
      paddingLeft: '4px',
    },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 8px', minWidth: '28px' },
    '.cm-activeLine': { backgroundColor: '#121a28' },
    '.cm-activeLineGutter': { backgroundColor: '#121a28', color: '#7c8ea6' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#34d399', borderLeftWidth: '2px' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: '#10b98133',
    },
    '.cm-selectionMatch': { backgroundColor: '#10b9811f' },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
      backgroundColor: '#10b98140',
      outline: 'none',
    },
    '.cm-tooltip': {
      border: '1px solid #243349',
      backgroundColor: '#121a28',
      color: '#d5dee9',
      borderRadius: '8px',
      overflow: 'hidden',
    },
    '.cm-tooltip-autocomplete > ul': {
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: '12.5px',
      maxHeight: '260px',
    },
    '.cm-tooltip-autocomplete > ul > li': { padding: '3px 8px' },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#1b2739',
      color: '#f8fafc',
    },
    '.cm-completionDetail': { color: '#64748b', fontStyle: 'normal', marginLeft: '10px' },
    '.cm-panels': { backgroundColor: '#0f1520', color: '#d5dee9', borderColor: '#243349' },
    '.cm-panels.cm-panels-top': { borderBottom: '1px solid #243349' },
    '.cm-searchMatch': { backgroundColor: '#f59e0b33', outline: '1px solid #f59e0b66' },
    '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: '#f59e0b55' },
    '.cm-placeholder': { color: '#475569' },
  },
  { dark: true },
);

export function editorBaseExtensions(fileName: string): Extension[] {
  const extension = fileExtensionOf(fileName);
  const language =
    extension === 'tex' || extension === 'cls' || extension === 'sty' || extension === 'ltx'
      ? latexLanguage
      : [];

  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    drawSelection(),
    dropCursor(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    search({ top: true }),
    highlightSelectionMatches(),
    autocompletion({ override: [latexCompletions], activateOnTyping: true }),
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      indentWithTab,
    ]),
    EditorView.lineWrapping,
    language,
    latexHighlight,
    baseTheme,
    placeholder('Start writing LaTeX...'),
    EditorState.allowMultipleSelections.of(true),
  ];
}

export function readOnlyExtensions(readOnly: boolean): Extension {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}

function fileExtensionOf(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}
