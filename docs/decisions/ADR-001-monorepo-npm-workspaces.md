# ADR-001: Monorepo with npm workspaces
- **Date:** 3 December 2026
- **Status:** Proposed (implemented in scaffold)
- **Context:** QuoteFlow and StockFlow share auth, tenants and billing. The architecture doc prefers a monorepo.
- **Options:** pnpm workspaces, npm workspaces, Turborepo/Nx.
- **Decision:** npm workspaces (`services/*`, `apps/*`, `packages/*`). No extra tooling to install; can move to pnpm later without restructuring.
- **Consequences:** Simple start. Revisit if build times or dependency hoisting become a problem.
