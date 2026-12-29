# LCPS LMS — Project structure

The existing Next.js layout is intentionally retained. Moving route handlers or
shared modules would change import paths and increase the risk of breaking the
currently working portal, so this update documents the separation without
renaming or relocating runtime files.

| Area                | Location          | Responsibility                                                                          |
| ------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| Frontend and pages  | `app/`            | Portal UI, components, styles, layouts and page routes.                                 |
| Backend API         | `app/api/`        | HTTP route handlers for authentication, LMS actions, uploads and branding.              |
| LMS domain logic    | `lib/lms/`        | Business rules, queries, workflows, validation, exports and data shaping.               |
| Database            | `db/`, `drizzle/` | Runtime schema, ordered migrations, PostgreSQL SQL and rollback notes.                  |
| Security            | `security/`       | Authorization, role policy, password handling, request checks, rate limits and headers. |
| Storage adapters    | `lib/`            | Turso/libSQL, Cloudinary and platform configuration.                                    |
| Tests               | `tests/`          | Integration, storage, UI rendering, export and query regression checks.                 |
| Maintenance scripts | `scripts/`        | Database migrations, setup and file-storage migration utilities.                        |

## Change boundaries

- Keep the existing `app/` routes and frontend component paths stable.
- Put new business logic in `lib/lms/` or focused `security/` modules rather
  than embedding it in React components or API handlers.
- Put schema changes in a new additive migration; do not edit an already-applied
  migration to change a live database's history.
- Do not run database migrations against production as part of a source patch.
- Keep database credentials and local data outside source control.
