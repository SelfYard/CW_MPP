# LaTeX Studio

A collaborative web application for writing, compiling and sharing LaTeX documents.

Course project on the topic **“Web application for working with LaTeX”**.
Belarusian State University of Informatics and Radioelectronics (BSUIR), group 351002.
Author: Denis Yarakhovich. Supervisor: V. V. Petrovskaya. Deadline: 21 December 2026.

![Editor with source code and compiled PDF](docs/screenshots/editor.png)

## Contents

- [What the application does](#what-the-application-does)
- [Technology stack](#technology-stack)
- [Quick start](#quick-start)
- [Demo accounts](#demo-accounts)
- [Project structure](#project-structure)
- [Coursework requirements coverage](#coursework-requirements-coverage)
- [Feature overview](#feature-overview)
- [API overview](#api-overview)
- [Realtime protocol](#realtime-protocol)
- [Data model](#data-model)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Verification](#verification)
- [Git and submission](#git-and-submission)

## What the application does

LaTeX Studio is a self-hosted alternative to Overleaf. A user creates a project from a template, edits
`.tex` and `.bib` files in the browser, compiles the document with a real TeX Live distribution on the
server and sees the resulting PDF next to the source code. Several people can edit the same file at the
same time: changes are merged with Yjs CRDTs, remote selections are highlighted and presence is shown
in the header.

The application covers the full document lifecycle:

- project and file management with folders, uploads and ZIP export;
- a LaTeX-aware code editor with syntax highlighting, snippets and label completion;
- server-side compilation (`pdflatex`, `xelatex`, `lualatex`) with an error log and click-to-error navigation;
- PDF preview rendered with PDF.js;
- real-time collaborative editing with named cursors and undo that is safe for concurrent edits;
- version history with snapshots and restore;
- sharing with roles (`OWNER`, `EDITOR`, `VIEWER`), invitations and public read-only links;
- literature search through Crossref and automatic BibTeX insertion;
- export of a project to a new GitHub repository;
- email flows (verification, password reset, invitations) through SMTP;
- in-app notifications delivered over WebSockets.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, CodeMirror 6, PDF.js, Socket.IO client, Yjs |
| Backend | Node.js 20, NestJS 10, TypeScript, Socket.IO, Swagger, class-validator, JWT guards |
| Database | PostgreSQL 15/16 with Prisma ORM (schema, migrations, seed) |
| Cache and sessions | Redis 7 (refresh-token sessions, rate limits, OAuth state) |
| Document processing | TeX Live and `latexmk` on the server, PDF.js in the browser |
| Integrations | Crossref REST API, GitHub REST API + OAuth, SMTP (MailHog for local development) |
| Infrastructure | Docker, Docker Compose, npm workspaces, Git |

## Quick start

### Docker (recommended)

Requirements: Docker with the Compose plugin.

```bash
docker compose up --build
```

- Application: <http://localhost:4000>
- Swagger UI: <http://localhost:4000/api/docs>
- MailHog inbox: <http://localhost:8025>

The image contains TeX Live, `latexmk`, PostgreSQL and Redis clients, so no local LaTeX installation is
needed. On container start the API applies migrations with `prisma migrate deploy` and seeds the demo
accounts. The first build takes several minutes because TeX Live is installed.

### Local development

Requirements:

- Node.js 20 or newer and npm 10;
- PostgreSQL 15+ and Redis 7+ running locally;
- TeX Live with `latexmk` and the packages used by the templates (`lmodern`, `amsmath`, `booktabs`,
  `geometry`, `hyperref`, `natbib`, `microtype`, `xcolor`).

```bash
cp .env.example .env
npm run setup
npm run dev
```

`npm run setup` installs dependencies, generates the Prisma client, creates the schema and seeds the
demo data. `npm run dev` starts the API on port `4000` and the Vite dev server on port `5173`.
Open <http://localhost:5173>.

### Production build without Docker

```bash
npm run build
npm start
```

The API serves the built frontend from the same origin on <http://localhost:4000>. The static directory
is detected automatically (`apps/web/dist`) or can be set explicitly with `PUBLIC_DIR`.

### Docker troubleshooting

If the `app` container exits with `Prisma Client could not locate the Query Engine for runtime
"debian-openssl-3.0.x"`, the image was built from an older cached layer. Rebuild the application image
without cache and start it again:

```bash
docker compose build --no-cache app
docker compose up
```

The current `Dockerfile` installs OpenSSL in the build stage and generates Prisma engines for
`debian-openssl-3.0.x`, so a normal rebuild also fixes this.

## Demo accounts

| Email | Password | Role |
| --- | --- | --- |
| `demo@latex.studio` | `Demo1234!` | Owner of the seeded “Wave Optics Report” project |
| `alice@latex.studio` | `Demo1234!` | Editor of the same project |

The login page has a **Use demo credentials** button. The seed creates one project with `main.tex`,
`references.bib` and two members so that collaboration can be demonstrated immediately.

## Project structure

```text
latex-studio/
├── apps/
│   ├── api/                     NestJS REST API and WebSocket gateway
│   │   ├── prisma/
│   │   │   ├── schema.prisma    Database schema
│   │   │   └── migrations/      SQL migrations
│   │   └── src/
│   │       ├── auth/            Registration, login, JWT, password reset, GitHub OAuth
│   │       ├── users/           Profile and user search
│   │       ├── projects/        Project CRUD, members, sharing, sorting and search
│   │       ├── files/           File tree, upload, download, archive
│   │       ├── versions/        Snapshots and restore
│   │       ├── compile/         latexmk runner, log parser, PDF storage
│   │       ├── collab/          Socket.IO gateway, Yjs documents, presence, autosave
│   │       ├── notifications/   Persistent notifications and socket delivery
│   │       ├── integrations/    Crossref and GitHub
│   │       ├── mail/            SMTP transport and templates
│   │       ├── redis/           Redis client and rate limiter
│   │       ├── templates/       Blank, article, thesis and beamer templates
│   │       ├── common/          Guards, decorators, crypto and helpers
│   │       └── seed.ts          Demo users, project and files
│   └── web/                     React single-page application
│       └── src/
│           ├── pages/           Landing, auth, dashboard, editor, share, 404
│           ├── editor/          File tree, CodeMirror pane, PDF/log pane, modals
│           ├── components/      Design system and shared UI
│           ├── lib/             API client, types, Yjs session, editor setup
│           └── store/           Authentication context
├── scripts/smoke.mjs            End-to-end smoke test of the running API
├── docs/screenshots/            Screenshots used in this README
├── docker-compose.yml
├── Dockerfile
└── package.json                 npm workspaces and root scripts
```

## Coursework requirements coverage

The assignment defines nine minimum requirements. The table below maps each requirement to the code
that implements it.

| # | Requirement | How it is implemented | Where |
| --- | --- | --- | --- |
| 1 | REST API or GraphQL | NestJS REST API under `/api`, DTO validation and Swagger documentation. All frontend data access goes through a single typed client. | `apps/api/src/**/*.controller.ts`, `apps/web/src/lib/api.ts`, Swagger at `/api/docs` |
| 2 | Relational database | PostgreSQL with Prisma. Entities: users, projects, project members, files, file versions and notifications. Migrations and seed are included. Redis stores refresh sessions, rate-limit counters and OAuth state. | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations`, `apps/api/src/redis` |
| 3 | Registration and login | Email/username + password registration and login, bcrypt hashing, short-lived JWT access tokens, rotating refresh tokens, email verification, password reset, GitHub OAuth login. | `apps/api/src/auth`, `apps/web/src/pages/LoginPage.tsx`, `RegisterPage.tsx`, `PasswordPages.tsx`, `AuthCallbackPage.tsx` |
| 4 | CRUD, search and sorting | Full project CRUD plus duplicate/favorite, file CRUD, version snapshots. `GET /api/projects` supports `q`, `sort`, `order`, `tag`, `favorite`, `scope`, `page` and `limit`. The dashboard exposes search, filters and sorting controls. | `apps/api/src/projects`, `apps/api/src/files`, `apps/web/src/pages/DashboardPage.tsx` |
| 5 | Validation and password hashing | Global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted` and transformation; DTO constraints for every write endpoint; password policy; bcrypt with 12 rounds; rate limiting of authentication endpoints. | `apps/api/src/main.ts`, `apps/api/src/**/dto`, `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/auth.controller.ts` |
| 6 | Responsive layout | Mobile-first Tailwind layout for the landing page, authentication, dashboard and editor. On phones the editor switches between file tree, code and PDF tabs. | `apps/web/src/**/*.tsx`, `apps/web/src/index.css`, `docs/screenshots/editor-mobile.png` |
| 7 | Third-party service integration | Three integrations: Crossref (literature search and DOI → BibTeX), GitHub (OAuth login and project export to a new repository), SMTP (verification and reset emails, MailHog in development). | `apps/api/src/integrations/crossref`, `apps/api/src/integrations/github`, `apps/api/src/mail`, `apps/web/src/editor/modals.tsx` |
| 8 | Notifications | Socket.IO gateway delivers project events, presence, document saves and personal notifications. Notifications are persisted in PostgreSQL and shown in the header menu with unread counters. | `apps/api/src/collab/collab.gateway.ts`, `apps/api/src/notifications`, `apps/web/src/components/NotificationsMenu.tsx` |
| 9 | Git version control | A Git repository with incremental commits, a `.gitignore` for secrets and build output. The README documents how to attach a GitHub or GitLab remote. | repository root, `.gitignore`, this README |

## Feature overview

### Editor

The editor uses CodeMirror 6 with a custom dark theme. It provides LaTeX syntax highlighting, bracket
matching, auto-closing pairs, search and replace, snippet completion (`\section`,
`\begin{itemize}`, `\begin{figure}`, `\begin{table}` and others) and completion of `\ref{...}` labels
collected from the current document. The same pane edits `.bib` files as plain text.

The file tree supports creating files and folders, renaming, deleting, uploading binaries (up to 25 MB)
and downloading individual files. A project can be exported as a ZIP archive.

### Compilation and PDF preview

`POST /api/projects/:id/compile` copies the project into a temporary directory and runs
`latexmk` with the selected engine. The log is parsed into structured errors and warnings with file
names and line numbers; clicking an error opens the corresponding file and line. The PDF is stored under
`storage/builds` and served by `GET /api/projects/:id/pdf`. The preview pane renders pages with PDF.js,
supports page navigation, zoom and fit-to-width, and shows compiler output in a second tab.

Auto-compile can be enabled in the editor header. It waits 2.2 seconds after the last save and then
recompiles the document.

### Real-time collaboration

Every open file has a Yjs document shared through Socket.IO. The client applies remote updates to the
local `Y.Text` and sends local updates back; the server keeps the authoritative document in memory,
broadcasts updates and autosaves the text to PostgreSQL 1.2 seconds after the last change. Snapshots are
created every 10 minutes and before a version restore.

Awareness states carry the user id, name and color. Remote selections and named carets are rendered by
`y-codemirror.next`. Undo is handled by `Y.UndoManager`, so it only reverts local edits and never deletes
content received from collaborators.

### Sharing and roles

The owner can invite a user by username or email, change a member role between `EDITOR` and `VIEWER`, or
remove a member. Public share links can be created with either viewer or editor access and revoked at any
time. A visitor opening `/share/:token` sees the project card and can join after signing in.

### Version history

`FileVersion` stores a snapshot of the file content with an optional label, author and timestamp. The
history modal lists snapshots, previews them and restores a selected version (a new snapshot of the
current content is created before restoring).

### Citations

The citation modal searches Crossref by title, author or DOI, shows the matching works and inserts the
selected entry as BibTeX into `references.bib` (or into an existing `.bib` file). The generated key can be
used with `\cite{...}` immediately.

### GitHub export

After connecting a GitHub account through OAuth, the user can export a project to a new repository. The
API creates the repository, uploads every project file as a blob, builds a tree, creates a commit and
points the default branch to it. The result modal links to the repository and to the commit.

### Notifications

Personal notifications are stored in the database and delivered instantly to all sockets of the user.
They are created for project invitations, new members, role changes, restored versions and GitHub export results.
Project events such as `doc:saved`, `project:compiled` and `file:deleted` are broadcast to everyone who
has the project open.

## API overview

All routes are prefixed with `/api`. The complete, interactive specification is available at
`/api/docs` (Swagger UI) and `/api/docs-json`.

| Group | Main endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`, `GET /auth/github`, `GET /auth/github/callback` |
| Users | `GET /users/search?q=`, `PATCH /users/me` |
| Projects | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id`, `POST /projects/:id/duplicate`, `POST /projects/:id/favorite` |
| Members | `POST /projects/:id/members`, `PATCH /projects/:id/members/:memberId`, `DELETE /projects/:id/members/:memberId` |
| Share links | `POST /projects/:id/share-link`, `DELETE /projects/:id/share-link`, `GET /share/:token`, `POST /share/:token/join` |
| Files | `GET /projects/:projectId/files`, `POST /projects/:projectId/files`, `POST /projects/:projectId/files/upload`, `GET /projects/:projectId/archive`, `GET /files/:id`, `PATCH /files/:id`, `DELETE /files/:id`, `GET /files/:id/download` |
| Versions | `GET /files/:id/versions`, `POST /files/:id/versions`, `GET /files/:id/versions/:versionId`, `POST /files/:id/versions/:versionId/restore` |
| Compilation | `GET /compile/capabilities`, `POST /projects/:projectId/compile`, `GET /projects/:projectId/pdf` |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all`, `POST /notifications/:id/read` |
| Crossref | `GET /integrations/crossref/search?q=&limit=`, `GET /integrations/crossref/bibtex?doi=` |
| GitHub | `GET /integrations/github/status`, `DELETE /integrations/github/connection`, `POST /integrations/github/export` |

Errors use standard HTTP status codes and a JSON body with `message`, `error` and `statusCode`.
Authentication uses the `Authorization: Bearer <access token>` header. The SPA refreshes an expired
access token transparently and retries the original request once.

## Realtime protocol

Socket.IO connects to the same origin as the API and authenticates with `auth.token`.

Client → server:

| Event | Payload |
| --- | --- |
| `project:join` | `{ projectId }` |
| `project:leave` | `{ projectId }` |
| `doc:open` | `{ fileId }` |
| `doc:update` | `{ fileId, update: Uint8Array }` |
| `doc:awareness` | `{ fileId, update: Uint8Array }` |
| `doc:close` | `{ fileId }` |

Server → client:

| Event | Payload |
| --- | --- |
| `doc:state` | `{ fileId, update }` — initial Yjs state |
| `doc:update` | `{ fileId, update }` |
| `doc:awareness` | `{ fileId, update }` |
| `doc:saved` | `{ fileId, savedAt }` |
| `presence:update` | `{ projectId, users }` |
| `project:event` | `{ type, projectId, actorId, payload }` |
| `project:deleted` | `{ projectId }` |
| `notification` | persisted notification object |
| `collab:error` | `{ message }` |

## Data model

```text
User 1 ── * ProjectMember * ── 1 Project
Project 1 ── * File 1 ── * FileVersion
Project 1 ── * Notification
User 1 ── * Notification
```

| Model | Purpose | Important fields |
| --- | --- | --- |
| `User` | Accounts | `email`, `username`, `passwordHash`, `emailVerified`, GitHub token fields |
| `Project` | Document project | `name`, `description`, `compiler`, `mainFilePath`, `shareToken`, `shareRole`, `tags` |
| `ProjectMember` | Access control | `role` (`OWNER`/`EDITOR`/`VIEWER`), `favorite` |
| `File` | File tree node | `name`, `type` (`FILE`/`FOLDER`), `content`, `storagePath`, `parentId` |
| `FileVersion` | Snapshot | `content`, `label`, `createdById`, `createdAt` |
| `Notification` | Inbox | `type`, `title`, `body`, `link`, `readAt` |

The initial migration is `apps/api/prisma/migrations/20261221211203_init`. For schema changes during
development use:

```bash
npm run db:migrate:dev -w @latex-studio/api -- --name change_description
```

## Configuration

Copy `.env.example` to `.env` and adjust the values.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `postgresql://latexlabs:latexlabs@localhost:5432/latexlabs` | PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `JWT_ACCESS_SECRET` | development value | Secret for signing access tokens; change in production |
| `ACCESS_TOKEN_TTL` | `900` | Access token lifetime in seconds |
| `REFRESH_TOKEN_TTL` | `604800` | Refresh token lifetime in seconds |
| `ENCRYPTION_KEY` | development value | 32-byte hex key used to encrypt GitHub tokens (AES-256-GCM) |
| `APP_URL` | `http://localhost:5173` | Public URL of the frontend, used in emails and OAuth redirects |
| `API_URL` | `http://localhost:4000` | Public URL of the API |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:4000` | Comma-separated allowed origins |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | MailHog defaults | SMTP transport |
| `MAIL_FROM` | `LaTeX Studio <no-reply@latex.studio>` | Sender address |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | empty | GitHub OAuth application credentials |
| `GITHUB_CALLBACK_URL` | `http://localhost:4000/api/auth/github/callback` | OAuth callback; must match the GitHub application settings |
| `CROSSREF_MAILTO` | empty | Contact email sent to Crossref in the `User-Agent` header |
| `STORAGE_DIR` | `./storage` | Directory for builds, uploads and avatars |
| `COMPILE_TIMEOUT_MS` | `60000` | Maximum compilation time |

### GitHub OAuth

1. Create an OAuth application in GitHub: **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Set the homepage URL to `APP_URL` and the callback URL to `GITHUB_CALLBACK_URL`.
3. Put the client id and secret into `.env` (or into the Compose environment).
4. Restart the API.

Without credentials the **Continue with GitHub** button redirects to the login page with a readable
“GitHub sign-in is not configured on this server” message; the rest of the application keeps working.

### Email

For local development, `docker compose up` starts MailHog. All messages (verification, password reset,
project invitations) appear at <http://localhost:8025>. In local non-Docker mode, point `SMTP_HOST` and
`SMTP_PORT` to any SMTP server. If no SMTP server is available, the API logs a warning and continues; the
rest of the flow is unaffected.

### TeX Live

Compilation requires `latexmk` and a TeX Live installation on the machine that runs the API. The Docker
image installs `texlive-latex-base`, `texlive-latex-recommended`, `texlive-fonts-recommended`,
`texlive-latex-extra` and `lmodern`. For a local installation on Debian/Ubuntu:

```bash
sudo apt-get install texlive-latex-base texlive-latex-recommended texlive-fonts-recommended texlive-latex-extra lmodern latexmk
```

The endpoint `GET /api/compile/capabilities` reports the detected engine versions and is used by the UI
to disable compilation when TeX Live is missing.

## Scripts

| Command | Description |
| --- | --- |
| `npm run setup` | Install dependencies, generate the Prisma client, create the schema and seed demo data |
| `npm run dev` | Run the API and Vite dev server together |
| `npm run build` | Build the frontend and the API for production |
| `npm start` | Start the compiled API, which also serves the built frontend |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:push` | Push the Prisma schema to the database without migrations |
| `npm run db:migrate` | Apply existing migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Create demo users, project, files and members |
| `npm test` | Run the HTTP smoke test against a running API |

## Verification

The repository includes `scripts/smoke.mjs`, a dependency-free end-to-end check of the running API.
Start the application, then run:

```bash
npm test
```

The script logs in with the demo account and verifies:

- `GET /api/health` reports PostgreSQL and Redis as available;
- login returns JWT tokens;
- project listing, search (`q=`) and sorting (`sort=name&order=asc`) work;
- `POST /api/projects/:id/compile` returns `ok: true` and a duration;
- `GET /api/projects/:id/pdf` returns a non-empty `application/pdf` response;
- invalid registration data is rejected with HTTP 400;
- Crossref search returns works (unless `SKIP_EXTERNAL=1` is set).

Additional manual checks used during development:

- registration with a weak password returns `400` with a field-level message;
- two browser sessions open the same file, see each other's edits and names, and receive the
  `doc:saved` event after autosave;
- undo after a reload does not delete remotely loaded content;
- inviting a user creates a persisted notification and delivers it over the socket in real time;
- the same project compiles in about 1.5–3.5 seconds and produces a two-page PDF (≈190 KB for the seed
  template);
- the editor, dashboard and landing page render correctly at 390 px and 1440 px widths.

## Git and submission

The repository is initialized and contains the application history. To publish it to GitHub or GitLab:

```bash
git remote add origin https://github.com/<username>/latex-studio.git
git branch -M main
git push -u origin main
```

Secrets are excluded by `.gitignore`: `.env`, `node_modules`, `dist`, `storage` and uploaded files are
not committed. Use `.env.example` as the template for a new environment.

## Author

Denis Yarakhovich, group 351002, BSUIR.
Supervisor: V. V. Petrovskaya.
