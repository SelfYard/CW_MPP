export type TemplateId = 'blank' | 'article' | 'thesis' | 'beamer';

export interface TemplateFile {
  path: string;
  content: string;
}

export interface ProjectTemplate {
  id: TemplateId;
  label: string;
  description: string;
  files: TemplateFile[];
}

const articleMain = String.raw`\documentclass[12pt,a4paper]{article}

\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{lmodern}
\usepackage{microtype}
\usepackage{amsmath,amssymb}
\usepackage{booktabs}
\usepackage{geometry}
\usepackage{xcolor}
\usepackage{natbib}
\usepackage[hidelinks]{hyperref}

\geometry{margin=2.5cm}

\title{Wave Optics: Interference and Diffraction}
\author{Demo Author}
\date{\today}

\begin{document}

\maketitle

\begin{abstract}
This document demonstrates the core features of LaTeX Studio: mathematical
typesetting, structured sections, tables, citations and cross-references.
The report summarizes a laboratory experiment on interference and diffraction
of coherent light.
\end{abstract}

\section{Introduction}
\label{sec:intro}

Wave optics describes phenomena that cannot be explained within the geometric
approximation, such as interference, diffraction and polarization. A classic
example is the diffraction pattern produced by a single slit of width $a$,
which is observed at a distance $L$ from the screen.

The intensity distribution for a single slit is given by
\begin{equation}
  I(\theta) = I_0 \left( \frac{\sin \alpha}{\alpha} \right)^2,
  \qquad \alpha = \frac{\pi a \sin \theta}{\lambda},
  \label{eq:single-slit}
\end{equation}
where $\lambda$ is the wavelength and $\theta$ is the diffraction angle.
Equation~\eqref{eq:single-slit} predicts a central maximum surrounded by
secondary maxima of rapidly decreasing intensity.

\section{Experimental setup}

The measurements were performed with a helium--neon laser
($\lambda = 632.8$~nm), a set of slits and a digital sensor. The key
parameters of the experiment are listed in Table~\ref{tab:parameters}.

\begin{table}[h]
  \centering
  \caption{Parameters of the experimental setup.}
  \label{tab:parameters}
  \begin{tabular}{lll}
    \toprule
    Parameter & Symbol & Value \\
    \midrule
    Wavelength & $\lambda$ & $632.8$~nm \\
    Slit width & $a$ & $0.10$~mm \\
    Slit--screen distance & $L$ & $1.20$~m \\
    Sensor pitch & $p$ & $4.65$~$\mu$m \\
    \bottomrule
  \end{tabular}
\end{table}

\section{Results and discussion}

The recorded intensity profile was fitted with Equation~\eqref{eq:single-slit}
using the least squares method. The following observations were made:
\begin{itemize}
  \item the position of the minima satisfies $a \sin \theta = k\lambda$;
  \item the width of the central maximum is inversely proportional to $a$;
  \item the measured values agree with theory within the sensor resolution.
\end{itemize}

A detailed treatment of diffraction theory is presented in
\citet{born1999principles}, while practical aspects of optical measurements
are discussed in \citet{hecht2017optics}.

\section{Conclusion}

The experiment confirmed the theoretical model of single-slit diffraction.
The proposed processing pipeline can be reused for double-slit and grating
measurements.

\bibliographystyle{plainnat}
\bibliography{references}

\end{document}
`;

const referencesBib = String.raw`@book{born1999principles,
  title     = {Principles of Optics: Electromagnetic Theory of Propagation, Interference and Diffraction of Light},
  author    = {Born, Max and Wolf, Emil},
  year      = {1999},
  edition   = {7},
  publisher = {Cambridge University Press}
}

@book{hecht2017optics,
  title     = {Optics},
  author    = {Hecht, Eugene},
  year      = {2017},
  edition   = {5},
  publisher = {Pearson}
}
`;

const thesisMain = String.raw`\documentclass[14pt,a4paper]{extreport}

\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{lmodern}
\usepackage{amsmath,amssymb}
\usepackage{geometry}
\usepackage{setspace}
\usepackage{natbib}
\usepackage[hidelinks]{hyperref}

\geometry{left=3cm,right=1.5cm,top=2cm,bottom=2cm}
\onehalfspacing

\begin{document}

\begin{titlepage}
  \centering
  {\large Ministry of Education of the Republic of Belarus\par}
  {\large Belarusian State University of Informatics and Radioelectronics\par}
  \vspace{1.5cm}
  {\Large COURSE PROJECT\par}
  \vspace{1cm}
  {\large Topic: Web application for working with LaTeX\par}
  \vspace{2cm}
  \begin{flushright}
    \begin{minipage}{0.45\textwidth}
      Completed by:\\
      student of group 351002\\
      D. A. Yarokhovich\\[1cm]
      Supervisor:\\
      V. V. Petrovskaya
    \end{minipage}
  \end{flushright}
  \vfill
  {\large Minsk 2026\par}
\end{titlepage}

\tableofcontents

\include{chapters/introduction}
\include{chapters/implementation}
\include{chapters/conclusion}

\bibliographystyle{plainnat}
\bibliography{references}

\end{document}
`;

const thesisIntroduction = String.raw`\chapter{Introduction}
\label{ch:introduction}

Modern scientific and engineering documents contain formulas, tables, figures
and bibliographic references. The LaTeX typesetting system has become the de
facto standard for preparing such documents because it separates the logical
structure of a text from its visual representation.

Cloud editors make LaTeX accessible from any browser, but most of them are
proprietary services with tariff limitations. This project develops a
self-hosted web application that provides collaborative editing and server-side
compilation of LaTeX documents.

\section{Goals and objectives}

The goal of the project is to design and implement a web application for
collaborative work with LaTeX documents.

The following objectives were defined:
\begin{enumerate}
  \item analyze existing solutions and justify the requirements;
  \item design the architecture and the data model;
  \item implement authentication, project management and file operations;
  \item implement real-time collaboration and notifications;
  \item integrate external services and provide a deployment guide.
\end{enumerate}

\section{Structure of the document}

Chapter~\ref{ch:implementation} describes the architecture and the main
implementation decisions. Chapter~\ref{ch:conclusion} summarizes the results.
`;

const thesisImplementation = String.raw`\chapter{Implementation}
\label{ch:implementation}

The application consists of a single-page client, a REST API and a
PostgreSQL database. Real-time collaboration is built on the Yjs CRDT
framework, which guarantees conflict-free merging of concurrent edits.

\section{Data model}

The core entities are users, projects, project members, files and file
versions. Access control is based on three roles: owner, editor and viewer.

\section{Compilation pipeline}

When a user requests a build, the server materializes the project files in a
temporary directory and invokes \texttt{latexmk}. The resulting PDF is stored
on the server and streamed to the preview panel of the editor.

\section{Real-time layer}

Each open file is represented by a shared document. Clients exchange binary
updates through WebSocket channels; the server applies the updates, persists
the merged text and broadcasts the result to the remaining participants.
`;

const thesisConclusion = String.raw`\chapter{Conclusion}
\label{ch:conclusion}

A web application for collaborative work with LaTeX documents was designed and
implemented. The application provides registration and authentication, project
and file management, server-side PDF compilation, real-time co-editing with
cursor presence, notifications and integration with external services.

The obtained results can be used as a basis for further development: support of
institutional single sign-on, a plugin system for TeX packages and horizontal
scaling of the collaboration layer.
`;

const beamerMain = String.raw`\documentclass{beamer}

\usetheme{Madrid}
\usecolortheme{default}

\title{Web Application for Working with LaTeX}
\author{Demo Author}
\institute{Belarusian State University of Informatics and Radioelectronics}
\date{\today}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Problem statement}
  \begin{itemize}
    \item LaTeX is the standard for scientific typesetting
    \item Local installations are hard to maintain
    \item Cloud editors have tariff and privacy limitations
  \end{itemize}
\end{frame}

\begin{frame}{Proposed solution}
  \begin{block}{LaTeX Studio}
    A self-hosted collaborative editor with server-side compilation,
    version history and real-time presence.
  \end{block}
  \begin{equation}
    I(\theta) = I_0 \left( \frac{\sin \alpha}{\alpha} \right)^2
  \end{equation}
\end{frame}

\begin{frame}{Summary}
  \begin{itemize}
    \item REST API with strict validation
    \item CRDT-based collaboration over WebSockets
    \item Deployable with a single Docker Compose command
  \end{itemize}
\end{frame}

\end{document}
`;

const blankMain = String.raw`\documentclass[12pt,a4paper]{article}

\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{amsmath,amssymb}
\usepackage{geometry}

\geometry{margin=2.5cm}

\title{Untitled document}
\author{}
\date{\today}

\begin{document}

\maketitle

\section{Introduction}

Start writing your document here.

\end{document}
`;

export const projectTemplates: Record<TemplateId, ProjectTemplate> = {
  blank: {
    id: 'blank',
    label: 'Blank document',
    description: 'Minimal article with a title page.',
    files: [{ path: 'main.tex', content: blankMain }],
  },
  article: {
    id: 'article',
    label: 'Scientific article',
    description: 'Sections, equations, tables and BibTeX references.',
    files: [
      { path: 'main.tex', content: articleMain },
      { path: 'references.bib', content: referencesBib },
    ],
  },
  thesis: {
    id: 'thesis',
    label: 'Course project report',
    description: 'Title page, table of contents and separate chapters.',
    files: [
      { path: 'main.tex', content: thesisMain },
      { path: 'chapters/introduction.tex', content: thesisIntroduction },
      { path: 'chapters/implementation.tex', content: thesisImplementation },
      { path: 'chapters/conclusion.tex', content: thesisConclusion },
      { path: 'references.bib', content: referencesBib },
    ],
  },
  beamer: {
    id: 'beamer',
    label: 'Presentation',
    description: 'Beamer slides with a clean theme.',
    files: [{ path: 'main.tex', content: beamerMain }],
  },
};
