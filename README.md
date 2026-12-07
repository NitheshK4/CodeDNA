# CodeDNA — Temporal Architecture Intelligence

**CodeDNA** is a software architecture memory platform built with Next.js (App Router), TypeScript, Tailwind CSS, React Flow, and Recharts. It helps engineering teams understand a repository's present-day structure, trace how its architecture evolved through Git history, query grounded evidence, and simulate the blast radius of proposed code changes.

> **Demo Boundary Notice:** This MVP runs completely locally against a deterministic seeded snapshot of **`acme/commerce-api`** (`Demo repository`). It does **not** connect to a live GitHub repository, LLM API, Qdrant vector store, Neo4j graph database, PostgreSQL instance, or AST parser. All retrieval traces, re-index runs, and impact traversals are simulated deterministically in client-side services.

---

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Verification Commands

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

---

## Project Structure

```text
src/
├── app/
│   ├── layout.tsx              # Root layout, dark technical theme, AppProvider & AppShell
│   ├── globals.css             # Dark graphite palette, grid backdrop, React Flow & dialog rules
│   ├── page.tsx                # Overview command center (/)
│   ├── architecture/page.tsx   # Interactive dependency explorer (/architecture)
│   ├── ask/page.tsx            # Grounded AI assistant workspace (/ask)
│   ├── timeline/page.tsx       # Temporal commit timeline & diff mode (/timeline)
│   ├── impact/page.tsx         # Change impact simulator (/impact)
│   ├── decisions/page.tsx      # ADRs & inferred undocumented decisions (/decisions)
│   ├── onboarding/page.tsx     # 5-step guided onboarding path (/onboarding)
│   └── api/                    # Local demo Route Handlers (/api/health, /api/graph, /api/ask, /api/impact-analysis)
├── components/
│   ├── providers/app-context.tsx
│   ├── shell/                  # AppShell, CommandPalette (Cmd/Ctrl + K), SettingsDialog
│   ├── ui/                     # SurfaceCard, Badges, and accessible CopyButton
│   ├── overview/               # OverviewView
│   ├── architecture/           # ArchitectureExplorer + custom ModuleNode
│   ├── timeline/               # TimelineView + auth milestone & version diff mode
│   ├── ask/                    # AskView + retrieval trace + evidence cards
│   ├── impact/                 # ImpactView + layered graph + trace paths
│   ├── decisions/              # DecisionsView + undocumented decisions section
│   └── onboarding/             # OnboardingView + module map
└── lib/
    ├── types/codedna.ts        # Shared TypeScript domain contracts
    ├── data/                   # Seeded fixtures (repository, 31 modules, commits, ADRs, impact graph, onboarding)
    └── services/               # Async service boundary, Tarjan SCC cycle detection, coupling metrics, & report exporters
```

---

## Demo Repository & Implemented Workflows

The seeded dataset models **`acme/commerce-api`** (`184 files`, `31 modules`, `1,842 functions`, `12 APIs`, `30 database tables`; TypeScript 72%, Python 21%, SQL 7%):

1. **Overview (`/`)** — Executive health score (`84/100`) with 4 transparent factors, explainable architecture confidence (`89%`), Recharts language distribution, checkout request flow visual, most connected modules, recent commits, and risk Watchlist.
2. **Architecture Explorer (`/architecture`)** — Interactive React Flow dependency graph with typed edges (`imports`, `calls`, `api`, `database`), layout switching (`Hierarchical` / `Clustered`), depth slider, minimap, Tarjan SCC cycle detection, Martin instability metrics, checkout flow tracer, shortest-path finder, and rich right node inspector.
3. **Ask Codebase (`/ask`)** — Grounded assistant with 4 full-evidence workflows (`What happens if I delete validateUser()?`, `Why did we switch to JWT authentication?`, `Explain the checkout request flow.`, `Which modules changed most in the last six months?`), explicit provenance labels (`Documented evidence`, `Inferred from code/history`, `Not found in repository history`), provenance filter pills, copyable Markdown briefings, and simulated hybrid retrieval traces.
4. **Temporal Timeline (`/timeline`)** — Searchable & URL-synced commit history highlighting the 3-stage authentication evolution (`v1.6.0-sessions` → `v2.0.0` JWT → `v2.4.0` rotating refresh tokens), churn summary strip, copyable SHAs, plus side-by-side **Comparison Mode** diffing modules and edges between any two commits/tags.
5. **Impact Analysis (`/impact`)** — Deterministic symbol/module blast-radius simulator preloaded with `validateUser()` in `modules/auth/validation.ts`, responding dynamically to target and change-type changes (`Delete`, `Rename`, `Change signature`, `Modify behavior`) with Markdown/JSON report export.
6. **Architecture Decisions (`/decisions`)** — Searchable ADRs (`ADR-001` Redis checkout-session caching, `ADR-002` Server sessions to JWT, `ADR-003` Refresh tokens, etc.) with Markdown export separated visually and semantically from **Potential Undocumented Decisions** (which include an interactive ADR draft generator).
7. **Onboarding (`/onboarding`)** — 5-step developer learning path with localStorage-persisted progress, deep links into CodeDNA artifacts, and a complete module map.
8. **Global Shell** — Collapsible sidebar (persisted), responsive mobile drawer, branch selector, simulated `Re-index repository`, and `Cmd/Ctrl + K` command palette.

---

## Proposed Production Architecture

`src/lib/services/codedna-service.ts` exposes clean async adapter boundaries (`TODO(api)` markers for `POST /repositories`, `POST /repositories/:id/index`, `GET /graph`, `POST /ask`, and `POST /impact-analysis`) ready to connect to a full production stack:

- **Frontend:** Next.js App Router + TypeScript + React Flow + Recharts
- **API & Orchestration:** **FastAPI** serving graph queries, impact traversal, and grounded RAG endpoints
- **Metadata Store:** **PostgreSQL** for repositories, commits, ADRs, symbol metadata, and indexing job state
- **Vector Retrieval:** **Qdrant** for semantic embeddings across ADRs, PR descriptions, commit messages, and docstrings
- **Code Relationship Graph:** **Neo4j** storing module, file, symbol, API route, and database table edges
- **Ingestion & Git History:** **GitHub API + GitPython** for repository cloning, diff extraction, and commit timelines
- **Static Code Parsing:** **Tree-sitter / Python AST** for multi-language symbol & call-graph extraction
- **Background Indexing:** **Redis + Celery** workers executing incremental indexing and graph updates

### Next Steps to Productionize
1. Stand up FastAPI + PostgreSQL + Neo4j + Qdrant + Redis via Docker Compose.
2. Implement the Celery ingestion pipeline using GitPython + Tree-sitter to populate Neo4j and Qdrant on webhook/re-index events.
3. Replace the mock methods in `src/lib/services/codedna-service.ts` with `fetch()` calls to the FastAPI endpoints.
