# Arena — Team Task Management System

A production-grade, full-stack team collaboration platform for managing
projects, assigning work, and tracking progress. Built with **NestJS +
MongoDB** on the backend and **React 19 + TypeScript** on the frontend, Arena
provides a clean, modern workspace with role-based access control, real-time
notifications, time tracking, activity audit trails, and rich analytics.

---

## Table of Contents

1. [Highlights](#highlights)
2. [Tech Stack](#tech-stack)
3. [Application Walkthrough](#application-walkthrough)
4. [Roles & Permissions](#roles--permissions)
5. [Architecture](#architecture)
6. [Project Structure](#project-structure)
7. [Getting Started](#getting-started)
8. [Environment Variables](#environment-variables)
9. [Test Credentials](#test-credentials)
10. [API Reference](#api-reference)

---

## Highlights

- **Two-tier RBAC** — system-level (Admin / Employee) and project-level
  (Owner / Manager / Member / Viewer), enforced on every endpoint with
  guards and at the service layer.
- **One-project rule for employees** — server-side constraint ensures an
  employee can only belong to a single project at a time, while admins can
  own and collaborate on many.
- **Jira-style inline status editor** — click a task's status badge to open
  a popover, pick a new state, save, and collapse back to the badge.
- **Strict time tracking** — assignees must log estimated and worked time
  before a task can leave the *To Do* state. The time panel auto-hides
  once the task moves forward.
- **Role-aware dashboards** — admins see a company-wide dashboard with
  charts (line, bar, pie) and aggregate stats; employees see a focused
  personal dashboard with their workload, overdue items, and time logged.
- **Admin team view** — admins can drill into any employee's profile and
  view their personal dashboard, open tasks, and overdue items.
- **Real-time notification center** — bell icon with unread badge, side
  drawer for quick triage, full-page list, mark-all-read, polled every
  60 seconds.
- **Append-only activity log** — every project, member, and task mutation
  is recorded with actor, action, and metadata; surfaced per-project and
  per-user.
- **Rich data model** — schemas with proper indexes (email uniqueness,
  project+user uniqueness, status/assignee/dueDate compound indexes),
  paginated list endpoints, selective `populate()`, and `lean()` queries
  for performance.
- **Polished UI** — Tailwind v4, Lucide icons, Recharts, modal/drawer
  primitives, optimistic updates, toast notifications, responsive layout
  with sidebar + sticky topbar.
- **End-to-end validation** — Zod + react-hook-form on the client,
  class-validator DTOs on the server, with shared error contracts.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, React Router v7, Zustand, React Hook Form, Zod, Tailwind CSS v4, Recharts, Axios, Lucide Icons, react-hot-toast, date-fns |
| **Backend** | NestJS 11, MongoDB, Mongoose, Passport, JWT, bcrypt, class-validator, class-transformer, @nestjs/config |
| **Build & Tooling** | Vite 8, TypeScript 6 (frontend) / 5 (backend), ESLint, Prettier |
| **Auth** | JWT bearer tokens with configurable expiry, password hashing via bcrypt |

---

## Application Walkthrough

### Authentication

| Page | Description |
|---|---|
| **Sign Up** (`/signup`) | Two role cards — *I'm an admin* / *I'm an employee* — plus name, email, and password fields with confirmation. Validates client- and server-side. |
| **Login** (`/login`) | Email + password, plus quick-fill buttons for **admin** and **employee** test accounts. Redirects to the page the user originally tried to reach. |

The session JWT is persisted in `localStorage`. A 401 from any API call
auto-clears the session and bounces the user back to login.

### Dashboard

The dashboard adapts to the viewer's system role.

**Admin dashboard** (`/`)
- Four KPI cards: Projects, Total tasks, Completed, My overdue.
- Line chart: tasks completed vs. created across the last 14 days.
- Pie chart: tasks by status across all projects.
- Bar chart: created vs. completed daily.
- Personal *My open tasks* widget.
- Manual refresh button + auto-refresh on tab focus.

**Employee dashboard** (`/`)
- Personal stats: Assigned to me, Done this week, Overdue, Time logged.
- *My open tasks* list, sorted by due date and priority.
- *By status* pie with legend.
- *Overdue* widget when applicable.

Sub-pages: **My Tasks** (`/tasks/mine`) and **Overdue Tasks**
(`/tasks/overdue`).

### Projects

| Page | Description |
|---|---|
| **List** (`/projects`) | Searchable, filterable, paginated grid of project cards. Each card shows name, description, status badge, owner, and updated date. The *New project* CTA is admin-only. |
| **Detail** (`/projects/:id`) | Header card with name, description, owner, dates, and status, plus four tabs: **Tasks**, **Members**, **Progress**, **Activity**. Owners get *Edit* and *Delete*; managers can edit. |
| **Create / Edit** | Modal form with name, description, status, start/end date. Validation on the client and server. |

**Tasks tab** — list of project tasks with status, priority, assignee, and
due date. Owner/manager get a *New task* button.

**Members tab** — list of members with role badges and inline role-change
selector. Add-member modal pulls from `/projects/:id/members/available`,
which returns:
- Admins not yet on this project, plus
- Employees with no existing project membership.

**Progress tab** — completion percentage, progress bar, status pie, and a
breakdown by assignee with task counts.

**Activity tab** — append-only log of project mutations (member changes,
task creations, status changes, etc.) with actor avatars and relative
timestamps. Supports pagination.

### Tasks

| Page | Description |
|---|---|
| **List** (`/tasks`) | Filterable list across all projects the viewer can see. Filters: project, status, priority, debounced text search. Server-side pagination. |
| **Detail** (`/tasks/:id`) | Two-column layout. Left: title, project link, **inline status editor**, priority + tag badges, description, and (for the assignee in *To Do*) a time-tracking panel with Hours/Minutes inputs for estimated and worked time. Right: status, assignee selector, due date, estimated/worked totals, creator, completion timestamp. |
| **Create / Edit** | Modal with project, assignee, status, priority, due date, and tags. The *Create* button is disabled until a project is selected; if the user has no projects, a banner explains why. |

**Status editor** — click the status pill to open a Jira-style popover.
Pick a new status, see a spinner while it saves, and collapse back to a
badge with no page reload.

**Time tracking** — only the assignee sees the panel, only when the task is
in *To Do*. Once the task transitions out of *To Do*, the panel disappears
and the values become read-only in the Details sidebar. The backend
enforces non-zero estimated and worked time before allowing the
transition.

### Notifications

| Page | Description |
|---|---|
| **Bell drawer** | Side drawer triggered by the topbar bell, with avatar, message, project/task links, and *mark read* action. Unread items have a tinted background. |
| **List** (`/notifications`) | Full page with paginated history, an *Unread only* toggle, *Mark all read* CTA, and quick navigation to the related project/task. |

Notifications are emitted on:
- Task assignment
- Task completion
- Project invite (added to project)
- Significant task updates

### Team (Admin only)

| Page | Description |
|---|---|
| **List** (`/team`) | Searchable directory of all employees, shown as cards with avatar, name, and email. |
| **Member** (`/team/:userId`) | Admin's view of an employee's dashboard — profile header, KPI cards, *Open tasks*, status pie, and *Overdue* widget. |

### Profile (`/profile`)

User can update their display name and avatar URL. Below the form, a
*Recent activity* feed shows the user's own audit trail.

---

## Roles & Permissions

| Capability | Admin | Project Owner | Project Manager | Project Member (Employee) | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| Sign up as either role | ✓ | — | — | — | — |
| Create new project | ✓ | — | — | — | — |
| Edit / delete project | — | ✓ | edit | — | — |
| Belong to multiple projects | ✓ (as admin) | inherent | inherent | — *(only one)* | inherent |
| Add / remove members | — | ✓ | ✓ | — | — |
| Update member roles | — | ✓ | ✓ | — | — |
| Create / edit / delete tasks | — | ✓ | ✓ | — | — |
| Assign tasks | — | ✓ | ✓ | — | — |
| Change own task status | — | ✓ | ✓ | ✓ | — |
| Record time on assigned task | — | — | — | ✓ | — |
| View project tasks & progress | — | ✓ | ✓ | ✓ | ✓ |
| View company dashboard | ✓ | — | — | — | — |
| View team & employee dashboards | ✓ | — | — | — | — |

System roles are decided at signup. Project roles are assigned when an
admin adds members.

---

## Architecture

### Backend — feature-modular NestJS

```
src/
├── auth/              JWT + Passport + signup/login + role-aware payload
├── users/             User schema, profile updates, admin user listing
├── projects/          Project CRUD + ownership
├── project-members/   Membership table, RBAC service (assertAccess), available-users endpoint
├── tasks/             Task CRUD, assign, status, record-time; transition guards
├── dashboard/         Aggregations (overview, stats, completion-by-day, project-progress)
├── notifications/     Recipient-scoped queue with unread count
├── activity/          Append-only audit log per actor / project
├── common/            Guards (JwtAuth, Roles), pipes (ParseObjectId), filters,
│                       decorators (CurrentUser, Roles, Public), enums, DTOs
├── config/            ConfigModule wiring + Joi/class-validator env validation
└── database/          MongooseModule.forRootAsync with config-driven URI
```

Cross-cutting:
- Global `JwtAuthGuard` + `RolesGuard` registered as `APP_GUARD` providers.
- Global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted`, transform.
- Global `AllExceptionsFilter` normalizing HTTP, Mongo duplicate-key, and validation errors.
- `populate()` helper on `TasksService` so every mutation returns a fully populated task — no client-side reload needed.
- Indexes on `User.email`, `(Project, User)` member pair, `Task.status`, `Task.assignee`, `Task.dueDate`, `Activity.actor/project`, `Notification.recipient/read`.

### Frontend — feature-folders + shared primitives

```
src/
├── api/               Axios client + per-feature API modules + global 401 handler
├── app/               App entry that initializes auth + sets unauthorized handler
├── components/        Shared primitives: Button, Input, Select, Textarea, Card,
│                      Badge (StatusBadge, PriorityBadge, RoleBadge), Avatar,
│                      Modal, Drawer, ConfirmDialog, EmptyState, PageHeader, Spinner
├── features/          Feature-scoped composites:
│   ├── auth/
│   ├── projects/      ProjectFormModal, ProjectProgressCard
│   ├── members/       MembersTab + AddMemberModal
│   ├── tasks/         TaskFormModal, TaskRow, StatusEditor (Jira-style)
│   ├── activity/      ActivityFeed (used in projects + profile)
│   └── notifications/ NotificationsPanel (drawer)
├── hooks/             useIsAdmin
├── layouts/           AuthLayout (split-screen) + AppLayout (sidebar + topbar + bell)
├── pages/             auth, dashboard, projects, tasks, team, notifications, profile, NotFound
├── routes/            AppRoutes, ProtectedRoute, PublicOnlyRoute, AdminRoute
├── store/             Zustand: auth.store + notifications.store
├── types/             Shared TS types matching backend contracts
├── utils/             cn (classnames), format (date helpers, initials)
└── constants/         Enums (TaskStatus, TaskPriority, ProjectRole, SystemRole, ...) — kept in sync with the backend
```

Cross-cutting:
- Auth state hydrated on mount; persisted JWT in `localStorage`.
- Axios interceptor injects `Authorization: Bearer <jwt>` and surfaces server messages via toast.
- Notifications store polled every 60s for unread count.
- Tailwind v4 design tokens defined via `@theme`; no separate config file.

---

## Project Structure

```
arena/
├── README.md          ← you are here
├── backend/           NestJS API
│   ├── src/
│   ├── test/
│   ├── package.json
│   └── ...
└── frontend/          React + Vite app
    ├── src/
    ├── public/
    ├── index.html
    ├── vite.config.ts
    └── ...
```

---

## Getting Started

### Prerequisites
- **Node.js 20+** (Vite and several deps require it)
- **MongoDB** — local Mongo on `mongodb://127.0.0.1:27017` or a Mongo
  Atlas connection string

### Backend

```bash
cd backend
npm install
cp .env.example .env   # if present, otherwise create one (see below)
npm run start:dev      # http://localhost:3000/api
```

### Frontend

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

The frontend reads `VITE_API_URL` from `.env`; default points at the
local backend.

### Production build

```bash
cd backend  && npm run build && npm run start:prod
cd frontend && npm run build && npm run preview
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Notes |
|---|:-:|---|---|
| `PORT` | no | `3000` | API listening port |
| `NODE_ENV` | no | `development` | `development` / `production` / `test` |
| `MONGODB_URI` | **yes** | — | Mongo connection string |
| `JWT_SECRET` | **yes** | — | Use `openssl rand -hex 32` for production |
| `JWT_EXPIRES_IN` | no | `7d` | e.g. `15m`, `1h`, `7d` |
| `CORS_ORIGIN` | no | `*` | Comma-separated list of allowed origins |

Environment values are validated at startup with `class-validator`; the
app refuses to boot if `MONGODB_URI` or `JWT_SECRET` is missing.

### Frontend (`frontend/.env`)

| Variable | Required | Default | Notes |
|---|:-:|---|---|
| `VITE_API_URL` | no | `http://localhost:3000/api` | Backend base URL with `/api` prefix |

---

## Test Credentials

The login screen has **Fill admin** and **Fill employee** buttons that
populate these credentials automatically. Sign each one up via `/signup`
the first time you run the app.

| Role | Email | Password |
|---|---|---|
| Admin | `piyadmin@gmail.com` | `abcdefgh` |
| Employee | `piyuser@gmail.com` | `abcdefgh` |

---

## API Reference

All endpoints live under `/api` and (except where marked **Public**)
require a JWT in the `Authorization: Bearer <token>` header.

### Authentication

| Method | Path | Description |
|---|---|---|
| POST | `/auth/signup` | **Public.** Body: `{ name, email, password, role? }`. Returns `{ accessToken, user }`. |
| POST | `/auth/login` | **Public.** Body: `{ email, password }`. Returns `{ accessToken, user }`. |
| GET | `/auth/me` | Current user from token. |

### Users

| Method | Path | Description |
|---|---|---|
| GET | `/users/me` | Current user. |
| PATCH | `/users/me` | Update name / avatarUrl. |
| GET | `/users` | **Admin only.** All users. |
| GET | `/users/:id` | Single user. |
| PATCH | `/users/:id` | **Admin only.** Update user. |
| DELETE | `/users/:id` | **Admin only.** Remove user. |

### Projects

| Method | Path | Description |
|---|---|---|
| POST | `/projects` | **System admin only.** Create project; creator becomes OWNER. |
| GET | `/projects` | Projects the user belongs to. |
| GET | `/projects/:id` | Project detail. |
| PATCH | `/projects/:id` | OWNER / MANAGER. |
| DELETE | `/projects/:id` | OWNER. |

### Project Members

| Method | Path | Description |
|---|---|---|
| GET | `/projects/:projectId/members` | List members. |
| GET | `/projects/:projectId/members/available` | OWNER / MANAGER. Users eligible to be added. |
| POST | `/projects/:projectId/members` | OWNER / MANAGER. Body: `{ userId, role? }`. |
| PATCH | `/projects/:projectId/members/:userId` | Update member's role. |
| DELETE | `/projects/:projectId/members/:userId` | Remove member (cannot remove OWNER). |

### Tasks

| Method | Path | Description |
|---|---|---|
| POST | `/tasks` | OWNER / MANAGER. |
| GET | `/tasks` | Filterable list (project, assignee, status, priority, due window, tags, search, sort, paginate). |
| GET | `/tasks/:id` | Single task (populated). |
| PATCH | `/tasks/:id` | OWNER / MANAGER. |
| PATCH | `/tasks/:id/assign` | OWNER / MANAGER. |
| PATCH | `/tasks/:id/status` | Assignee or OWNER / MANAGER. Enforces time-recording before leaving *To Do*. |
| PATCH | `/tasks/:id/time` | Assignee only. |
| DELETE | `/tasks/:id` | OWNER / MANAGER. |

### Dashboard

| Method | Path | Description |
|---|---|---|
| GET | `/dashboard/overview` | **Admin only.** Company-wide stats. |
| GET | `/dashboard/completion-by-day` | **Admin only.** Last-14-day series. |
| GET | `/dashboard/stats` | Personal byStatus + counts. |
| GET | `/dashboard/my-tasks` | Personal open tasks. |
| GET | `/dashboard/overdue` | Personal overdue tasks. |
| GET | `/dashboard/project/:id/progress` | Per-project breakdown. |
| GET | `/dashboard/team` | **Admin only.** All employees. |
| GET | `/dashboard/user/:id/{stats,my-tasks,overdue}` | **Admin only.** View any user's data. |

### Notifications

| Method | Path | Description |
|---|---|---|
| GET | `/notifications` | Paginated, optional `unreadOnly`. |
| GET | `/notifications/unread-count` | Returns `{ count }`. |
| PATCH | `/notifications/:id/read` | Mark one as read. |
| PATCH | `/notifications/read-all` | Mark all as read. |

### Activity

| Method | Path | Description |
|---|---|---|
| GET | `/activity/me` | Current user's audit trail. |
| GET | `/activity/project/:id` | Project audit trail. |

---

## Why Arena?

- **Modular by design** — every feature lives in its own folder on both
  frontend and backend, with crisp dependencies between modules.
- **Type-safe end to end** — TypeScript everywhere, with Zod on the
  client mirroring class-validator DTOs on the server.
- **Production-style RBAC** — composed from system role *and* project
  role, enforced at controller, service, and UI layers.
- **Thoughtful UX** — modals over full-page forms for fast workflows,
  inline editors over modal-heavy admin panels, optimistic feedback
  everywhere it's safe.
- **Performance-conscious** — paginated lists, indexed queries, `lean()`
  reads, debounced search, polled (not push-spammed) notifications.

Built as a portfolio-grade reference for full-stack engineering with
modern tools.
