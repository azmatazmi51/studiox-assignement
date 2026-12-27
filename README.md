# Nexora Factory Management

A role-based manufacturing management system for a fictional company, Nexora Electronics, and its 11 factories. Factory employees enter production, equipment, delivery, quality and inventory records. Management assigns targets and follows all plants on a dashboard that updates as records arrive.

It grew out of the static dashboard *Nexora Manufacturing Intelligence*, which remains a separate project. The two have their own folder, port and database and can run side by side. All data is generated; no real company is represented.

| | Static dashboard | This project |
| --- | --- | --- |
| App | http://localhost:3000 | http://localhost:3001 |
| PostgreSQL port | 5433 | 5434 |
| Data | Seeded, read-only | Entered by the factories |
| Sign-in | None | Required |

## Getting started

You need Node.js 22 or later and Docker (or your own PostgreSQL 15+).

```bash
npm install            # also generates the Prisma client
cp .env.example .env
npm run db:up          # starts PostgreSQL in Docker on port 5434
npm run db:deploy      # applies the migrations
npm run db:seed        # 24 months of data and all demo users, about a minute
npm run dev            # http://localhost:3001
```

For a production build, run `npm run build` and then `npm start`.

### Demo accounts

All seeded users share the password in `SEED_PASSWORD` (`Nexora@2026`). The sign-in page lists the main ones while `DEMO_ACCOUNTS=true`.

| Email | Role |
| --- | --- |
| `admin@nexora.example` | Super admin |
| `ops.head@nexora.example` | Management |
| `manager.fac01@nexora.example` | Factory manager, Delhi |
| `production.fac01@nexora.example` | Production supervisor, Delhi |
| `quality.fac01@nexora.example` | Quality manager, Delhi |
| `inventory.fac01@nexora.example` | Inventory manager, Delhi |
| `regional.north@nexora.example` | Factory manager of Delhi and Noida |

Replace `fac01` with `fac02` to `fac11` for the other plants.

### Showing it to someone

1. Run `npm run db:seed` on the day. The seed ends yesterday, so older data shows missing days.
2. Open `/management/overview` as `ops.head` in one browser and sign in as `production.fac01` in another, or in a private window.
3. Submit a shift under **Production**. The overview updates within a few seconds, without a reload.
4. Correct the record and open its history, or the **Audit Log** in the management portal.
5. Sign in as `manager.fac11`: yesterday's equipment and quality records are missing on purpose, with an alert that closes once they are submitted.

## Roles

| | Super admin | Management | Factory manager | Production supervisor | Quality manager | Inventory manager |
| --- | :-: | :-: | :-: | :-: | :-: | :-: |
| See all factories | ✓ | ✓ | | | | |
| See assigned factories | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Assign targets, alert limits | ✓ | ✓ | | | | |
| Manage factory users | ✓ | ✓ | | | | |
| Manage management users | ✓ | | | | | |
| Acknowledge alerts | ✓ | ✓ | ✓ | | | |
| Resolve alerts | ✓ | ✓ | | | | |
| Submit production, equipment | | | ✓ | ✓ | | |
| Submit quality | | | ✓ | | ✓ | |
| Submit deliveries, inventory | | | ✓ | | | ✓ |
| Void a record | | | ✓ | | | |

Management does not enter operational data; factories do not change targets. The rules live in `src/lib/permissions.ts`.

## Submitting and correcting

- A product is reported per day, either once for the **full day** or per **shift**, never both. The database enforces this, so simultaneous submissions cannot create duplicates either.
- The planned quantity comes from the target management assigned. Without a target there is nothing to report.
- An existing record is never overwritten by a submission. It is **corrected**, with a reason. The old and new values go to the audit log.
- Records can be entered and corrected for 31 days. After 3 days only the factory manager can correct them.
- If two people change the same record, the second one is told to reload.
- Equipment units and ideal run time follow the production records. Closing stock and its value are calculated.

Each change is one transaction: the record, its audit entry and the live notification are saved together or not at all. Alerts are evaluated right after.

## Security

- **Sessions** are random tokens in an `HttpOnly`, `SameSite=Lax` cookie, valid for 12 hours. The database stores only a hash. Role and factories are read from the database on every request, so removing access works at once.
- **Every API route** must state who may call it, because `apiHandler` takes that as its first argument. A test calls every route without a session and expects 401.
- **`factoryId` is never trusted.** It can only pick from the factories assigned to the signed-in user.
- Passwords are hashed with scrypt. Five failed attempts lock an email for 15 minutes.
- Requests that change data are refused when they come from another site.
- The audit log is append-only; a database trigger rejects updates and deletes.

## Live updates

Open screens receive changes over server-sent events, fed by PostgreSQL `LISTEN/NOTIFY`, so several server processes work too. They also poll a small version token every 30 seconds as a fallback. Only when the token changes do they reload their data, without reloading the page. Set `LIVE_UPDATES=polling` to turn events off, for example on hosting that does not allow long connections.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | see `.env.example` | PostgreSQL connection string |
| `TEST_DATABASE_URL` | see `.env.example` | Separate database for the integration tests |
| `BUSINESS_TIMEZONE` | `Asia/Kolkata` | Defines when "today" starts and ends |
| `ALERT_INTERVAL_MINUTES` | `15` | How often alerts are re-evaluated; `0` turns the scheduler off |
| `LIVE_UPDATES` | `sse` | `sse` or `polling` |
| `SEED_PASSWORD` | `Nexora@2026` | Password of the seeded users |
| `DEMO_ACCOUNTS` | `true` | Lists demo accounts, with one-click sign-in, on the sign-in page. Never enable it outside a demo. |
| `SEED_VALUE`, `SEED_END_DATE` | `20260101`, yesterday | Random seed and last day of the demo data |

| Command | What it does |
| --- | --- |
| `npm run db:seed` | **Deletes all data** and generates the demo data again |
| `npm run db:migrate`, `db:deploy` | Creates, or applies, migrations |
| `npm run db:studio` | Opens Prisma Studio |
| `npm run alerts:evaluate` | Runs the alert engine once, for an external scheduler |
| `npm test` | Unit tests; no database needed |
| `npm run db:test:prepare` | Creates and seeds the test database; run it on the day you run the tests |
| `npm run test:integration` | Tests against the test database |
| `npm run lint`, `npm run typecheck` | Static checks |

## Architecture

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Recharts, TanStack Query, Prisma 7, PostgreSQL 15, Zod.

```
src/
  app/login/          sign-in
  app/management/     management portal: overview, factories, analytics, alerts, targets, users, audit
  app/factory/        factory portal: dashboard, five entry pages, reports
  app/api/            REST endpoints
  components/         shared UI; entries/ holds the forms, admin/ the management tools
  lib/                permissions, planning rules, validation, dates, formatting
  services/           business logic and database access
  proxy.ts            early redirect to sign-in; pages and API do the real check
prisma/               schema, migrations, seed
tests/                unit and integration tests
```

Pages and API routes call the same services, so both return the same numbers. `kpi.service.ts` is the only place with formulas, `entry.service.ts` the only one that writes operational records.

## How the numbers work

| KPI | Formula |
| --- | --- |
| Production achievement | actual ÷ target × 100 |
| Equipment utilization | operating minutes ÷ available minutes × 100 |
| OEE | availability × performance × quality |
| Performance | ideal cycle time × units ÷ operating minutes |
| On-time delivery | orders delivered on time ÷ orders delivered × 100 |
| First-pass yield | units passing first inspection ÷ units inspected × 100 |
| Inventory days | average inventory value ÷ cost of goods sold × days |

- **Company figures are weighted.** Quantities are summed across factories first, then divided once. Factory percentages are never averaged.
- **Missing data stays missing.** A zero denominator gives `null`, shown as "—", not 0%.
- **Targets cover what was reported.** A monthly target is spread evenly over days, and a day over its three shifts. Achievement compares output with the target of the shifts that were actually reported. Shifts nobody reported lower the "Reported" percentage, not the achievement.
- **Today counts, but is not compared.** Figures include today's submissions. The change against the previous period uses finished days only.
- **Comparisons are like for like.** 1–15 December is compared with 1–15 November. A finished month is compared with the whole month before. If the earlier period predates the data, no comparison is shown.
- **Dates are calendar days.** Facts use PostgreSQL `DATE` columns and "today" is taken once in the business timezone, so server and browser timezones cannot shift a boundary. Weeks run Monday to Sunday.
- **"To date" means the last day with data.** If the demo is opened weeks after seeding, periods are measured up to the last recorded day, not against days with no records.

| Period | Default breakdown |
| --- | --- |
| Weekly | by day |
| Monthly | by week, clipped to the month |
| Quarterly | by month |
| Yearly | by month |
| Custom | by day up to 31 days, by week up to 182, then by month |

## Alert engine

Default limits, editable in Settings:

| Metric | Healthy | Warning | Critical |
| --- | --- | --- | --- |
| Production achievement | ≥ 95% | 80% to < 95% | < 80% |
| Equipment utilization | ≥ 75% | 65% to < 75% | < 65% |
| On-time delivery | ≥ 90% | 80% to < 90% | < 80% |
| First-pass yield | ≥ 95% | 92% to < 95% | < 92% |
| Inventory days | ≤ 30 | > 30 to 45 | > 45 |

**Missing submissions** are a separate alert type. A finished day of the last seven that lacks production, equipment, quality or inventory records raises one alert for that factory and day. It closes by itself when the records arrive. Today never counts as missing.

A submission, correction or target change evaluates that factory at once.

The engine checks the current week and month when the server starts and then on the configured interval. **Check now** on the Alerts page evaluates the selected period, including custom ranges. Each run:

1. creates an alert for a new breach;
2. refreshes the figures of an alert that is already open, and marks it unread again if it became critical;
3. resolves an open alert when the metric recovers;
4. leaves an alert that a person resolved closed, unless it later becomes critical.

Duplicates are prevented by a partial unique index on factory, metric and period for unresolved alerts, so concurrent runs are safe too. No alert is raised on a single day of data, and on-time delivery needs at least 15 delivered orders.

Quarterly and yearly views list the monthly alerts inside that period. A custom view lists its own alerts plus overlapping weekly alerts (up to 31 days) or monthly alerts (longer).

## API

All endpoints except `POST /api/auth/login` and `/logout` need a session. Every response uses one envelope:

```json
{ "success": true, "data": {} }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "endDate", "message": "…" }] } }
```

Error codes are `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429) and `INTERNAL_ERROR` (500).

### Common query parameters

| Parameter | Values |
| --- | --- |
| `period` | `weekly`, `monthly` (default), `quarterly`, `yearly`, `custom` |
| `startDate` | `yyyy-MM-dd`. Any day inside the week, month, quarter or year; the first day of a custom range. Defaults to the latest period. |
| `endDate` | `yyyy-MM-dd`. Required for `custom`; a range can cover up to 1,100 days. |
| `factoryId` | Factory code (`FAC-02`) or database id |
| `productId` | Product SKU (`NX-PCB-100`) or database id. Ignored for equipment and deliveries, which are recorded per factory. |

### Endpoints

`{area}` is `production`, `equipment`, `deliveries`, `quality` or `inventory`.

| Method and path | Purpose |
| --- | --- |
| `POST /api/auth/login`, `/logout`; `GET /me`; `PATCH /password` | Session and own password |
| `POST /api/{area}/records` | Submits a record |
| `PATCH`, `DELETE /api/{area}/records/:id` | Corrects or voids a record; needs its `version` and a `reason` |
| `GET /api/{area}/records` | Source records, paginated |
| `GET /api/{area}` | Summary, trend and breakdowns |
| `GET /api/production/shifts` | Output per shift |
| `GET /api/factory/dashboard`, `/plan`, `/entries` | Factory portal: today's status, plan of a day, records that can be corrected |
| `GET /api/dashboard/overview`, `/production-trends` | KPI cards, totals and trends |
| `GET /api/dashboard/factory-comparison`, `GET /api/submissions` | Management: all factories, and what they submitted for a day |
| `GET /api/factories`, `/:id`, `/:id/performance` | Factory data and KPIs |
| `GET`, `PUT`, `DELETE /api/targets`; `POST /api/targets/copy` | Monthly and daily targets |
| `GET`, `POST /api/users`; `PATCH /api/users/:id` | Users, roles and factory access |
| `GET /api/alerts`, `/:id`; `PATCH /:id/acknowledge`, `/resolve`, `/read`, `/read-all`; `POST /evaluate` | Alerts |
| `GET`, `PUT /api/settings/thresholds` | Targets and limits of the metrics |
| `GET /api/audit-logs` | Change history |
| `GET /api/updates`, `/updates/stream` | Version token and event stream |
| `GET /api/export` | Excel workbook |

## Demo data

The seed creates 11 factories, 12 products and about 190,000 records. Values are linked: machine time follows units built, inspections follow output, and stock follows good units received minus units shipped.

| Profile | Factories |
| --- | --- |
| Generally on target | Delhi, Bangalore, Pune, Chennai, Hyderabad, Mumbai, Ahmedabad |
| Moderate issues | Jaipur, Kolkata |
| Significant challenges | Noida, Lucknow |

The same `SEED_VALUE` and `SEED_END_DATE` produce the same factories and operational figures on any day. The dates default to "up to yesterday" so the current week and month always have data.

## Known limits

- Passwords are set by an administrator. There is no email, so no self-service reset or invitation.
- Failed sign-ins are counted per server process. Behind several processes, add a limit at the proxy as well.
- The alert scheduler runs inside the server process. On serverless hosting, set `ALERT_INTERVAL_MINUTES=0` and run `npm run alerts:evaluate` from a scheduler.
- Changing limits re-evaluates the current week and month only. Older alerts keep the limits they were raised with.
