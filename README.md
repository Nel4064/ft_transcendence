*This project has been created as part of the 42 curriculum by mgrossi, neandrie, weiyang, rozhang, lhao*

# 🎬 CineClub

CineClub is a real-time web platform for a local cinema club. It brings real screening listings from [datacinesindes.fr](https://datacinesindes.fr/) into one place, where organisers curate the club's schedule and members coordinate what to see together.

Members can browse screenings, RSVP, see which friends are attending, chat, manage their profiles, and export their selected screenings as standard `.ics` calendar files. Organisers can curate the club schedule and manage member accounts. The application is built as a typed TypeScript monorepo and runs in containers behind an HTTPS reverse proxy.

## Table of Contents

- [Team Information](#team-information)
- [Project Management](#project-management)
- [Features](#features)
- [Modules and Points](#modules-and-points)
- [Technical Stack](#technical-stack)
- [Architecture](#architecture)
- [Database Schema](#database-schema)
- [Instructions](#instructions)
- [Resources and AI Usage](#resources-and-ai-usage)
- [Lessons Learned](#lessons-learned)

## Team Information

| 42 login | Team role(s) | Responsibilities and contributions |
|---|---|---|
| neandrie (Nelly) | Co-Product Owner; Project Manager / Scrum Master; Developer | Defined the user story map and took product decisions; coordinated planning and delivery; set up the GitHub CI environment (PR checks with GitHub Actions, issue templates); worked on activity notifications, GDPR feature, and some frontend refactoring tasks. |
| mgrossi (Mateo) | Co-Product Owner; Developer | Defined the user story map and took product decisions; built the frontend foundations (visual identity, styling and reusable UI components) and developed the Screenings, Movies and Sign-in pages. |
| weiyang (Weijiang) | Technical Lead / Architect; Developer | Guided architecture and technical decisions; played a key role in pull request reviews; worked on authentication, permissions, friends and RSVP backend, upload integration, and internationalisation. |
| lhao (Linna) | Developer | Implemented the WebSocket layer (Socket.io) and the real-time direct and event-based chat, full stack (backend and frontend). |
| rozhang (Yan) | Developer | Led DevOps work, including production composition, status/health checks, backups and recovery; also worked on the friends frontend. |

## Project Management

The team used regular meetings, tracked in the Meeting Notes, from the kick-off early September through the final preparation period in early December. Meetings were generally weekly during active implementation, with additional short-interval syncs when decisions or deadlines required them. The team used Discord for one-to-one and group communication, and Notion for meeting notes, decisions, resources, and lessons learned.

A GitHub Project board and ticket workflow were introduced in the final weeks. GitHub Issue Templates standardised `fix`, `feat`, and `PR-review follow-up` tickets with priority levels.

The team integrated work through feature branches and pull requests, with collaborative reviews. `dev` is the integration branch and `main` is reserved for releases; a required check prevents direct feature branches from being merged into `main`.

## Features

| Feature | What it does | Main contributors |
|---|---|---|
| Screening discovery and curation | Browses real cinema listings, presents screening details, and lets organisers mark or unmark club picks. | Mateo (frontend); Weijiang (backend) |
| Screening search | Lets organisers search and refine the source feed with filters, sorting, and pagination. | Mateo |
| RSVP and attendance | Lets members mark whether they are going and see which friends plan to attend. | Mateo (frontend); Weijiang (backend) |
| Accounts and authentication | Provides registration and login, JWT sessions, 42 OAuth, profile editing, and TOTP two-factor authentication. | Mateo (frontend); Weijiang (backend) |
| Roles and administration | Supports organiser/admin permissions and member-account management. | Mateo (frontend); Nelly (backend) |
| Profiles and avatar uploads | Stores profile details and supports uploading a profile image. | Mateo (frontend); Weijiang (backend) |
| Friends and presence | Supports friend requests and friend lists, with online/offline presence. |  Yan (frontend); Weijiang (backend) |
| Real-time chat | Supports direct and screening/event-based conversations with real-time message updates. | Linna |
| Activity and notifications | Notifies users about relevant screening and social activity, including chat updates and read/unread state. | Nelly |
| Internationalisation | Provides English, French, and Chinese UI/content support. Film titles and synopses use TMDB translations when available and fall back to the original feed text. | Weijiang |
| Cross-browser support | Provides compatibility testing in addition to the required Chrome baseline. | Yan |
| GDPR data controls | Lets users request or delete personal data and supports confirmation emails where configured. | Nelly |
| Operations and recovery | Provides production configuration, service status/health checks, automated backups, and recovery procedures. | Yan |

## Modules and Points

The team selected and reports completion of the following modules. Major modules are worth 2 points and Minor modules are worth 1 point. **Total: 20 points** (the required minimum is 14).

| Category | Selected module | Type / points | Implementation | Contributors indicated in the planner and meeting notes |
|---|---|---:|---|---|
| Web | Frameworks for both frontend and backend | Major — 2 | React frontend and NestJS backend, both in TypeScript. | Yan, Weijiang, Mateo |
| Web | Real-time features (WebSockets) | Major — 2 | Socket.io supports real-time chat, presence, and event updates. | Linna |
| Web | User interaction: chat, profiles, and friends | Major — 2 | Profiles, friend requests/lists, and direct or event-based chat. | Linna, Yan, Weijiang |
| Web | ORM | Minor — 1 | Prisma 7 provides typed access to the PostgreSQL data model. | Weijiang, Nelly |
| Web | Complete notification system | Minor — 1 | Activity and social notifications, including read/unread handling. | Nelly, Weijiang |
| Web | Custom-made design system (10+ components) | Minor — 1 | Reusable visual language and reusable components. | Mateo |
| Web | Advanced search | Minor — 1 | Organiser feed search with filters, sorting, and pagination. | Mateo |
| Web | File upload and management | Minor — 1 | Profile-image upload with frontend and backend integration. | Mateo, Weijiang |
| Accessibility & i18n | Multiple languages (3+) | Minor — 1 | English, French, and Chinese support, with translated movie metadata and fallback behaviour. | Weijiang |
| Accessibility & i18n | Additional browser support (2+) | Minor — 1 | Cross-browser compatibility beyond the Chrome baseline. | Yan |
| User Management | Standard user management and authentication | Major — 2 | Account registration, login, profile management, avatar support, and online status. | Weijiang |
| User Management | OAuth 2.0 | Minor — 1 | Remote authentication through 42 OAuth. | Weijiang |
| User Management | Advanced permissions (roles and CRUD) | Major — 2 | Role-aware account management for organisers/admins and members. | Weijiang |
| User Management | Complete 2FA | Minor — 1 | Two-factor authentication: users scan a QR code with an authenticator app, then enter its 6-digit time-based code at login. | Weijiang |
| Data & Analytics | GDPR compliance | Minor — 1 | Personal-data export and deletion flows with confirmation messaging. | Nelly |
|  | **Total** |  | **20 points** |  |

The `.ics` calendar export is a product feature but is **not** counted as a selected custom module in the scope planner.

## Technical Stack

| Layer | Technologies |
|---|---|
| Frontend | TypeScript 6, React 19, React Router 7, Tailwind CSS 4, Vite 8 |
| Backend | TypeScript 6, Node.js 24, NestJS 12 |
| Database and ORM | PostgreSQL 18, Prisma 7 |
| Real-time | Socket.io 4 |
| Authentication | JWT, 42 OAuth, TOTP via otplib, bcrypt |
| Mail | Nodemailer; Mailtrap sandbox for email testing |
| Reverse proxy | nginx 1.30, TLS termination (TLS 1.2/1.3, HTTPS only); self-signed certificate for local use |
| Deployment | Podman, podman-compose, Make; separate development and production Compose files |

PostgreSQL fits the application's relational data—users, screenings, attendance, friendships, messages, and notifications—and supports clear keys and constraints. Prisma generates TypeScript types from a single schema file, so the code and the database tables stay in sync and a wrong column name is caught at compile time. NestJS splits the backend into one module per feature (auth, friends, screenings, chat...). Each module groups its controllers (HTTP requests), services (business logic) and gateways (WebSocket events), and exposes only the services other modules are allowed to use. React and Tailwind support a responsive single-page interface, while Socket.io carries interactive updates without polling. nginx provides one HTTPS entry point for the browser, and Podman Compose makes the development and production environments reproducible.

## Architecture

Containerized monorepo following a 3-tier architecture behind an nginx reverse proxy.

##### Repository layout

One Git repository, several independently built projects:

```
backend/    → NestJS app (own package.json, own Dockerfile)
frontend/   → React app  (own package.json, own Dockerfile)
database/   → Postgres image + init script
proxy/      → nginx image + configs
backup/     → backup container
compose*.yaml, Makefile, docs/, README.md
```

##### Tiers

The React app is downloaded once, then runs in the user's browser. Every request goes through nginx to the backend; the browser never reaches the database directly.

```
browser (React) ──► nginx ──► NestJS ──► PostgreSQL
    tier 1        (proxy)    tier 2      tier 3
```

##### Components

- **Backend**: modular NestJS application organized by functional domain (auth, users, friends, screenings, chat, notifications, admin, mail), with layered separation between controllers, services, and data access (Prisma ORM).
- **Frontend**: React single-page application with a dedicated API access layer that mirrors the backend modules.
- **External services**:
  - [datacinesindes.fr](https://datacinesindes.fr): live showtimes. The frontend reads the feed for browsing; the backend re-fetches a showtime when an admin picks it, so stored screenings come from the source, not from the client.
  - [TMDB](https://www.themoviedb.org): genres and title/synopsis translations (optional). Backend only, so the API key never reaches the browser.
  - [42 Intra](https://api.intra.42.fr): OAuth login.
  - SMTP ([Mailtrap](https://mailtrap.io) sandbox): GDPR confirmation emails.

  Their credentials come from the Podman secret store.

##### Containers and external connections

```
                         ┌─► frontend (React SPA) ──────────────► datacinesindes.fr
browser ──► nginx (HTTPS)┤
                         └─► backend (NestJS REST API ──┬──► PostgreSQL (Prisma)
                                      + WebSockets)     │
                                                        ├──► datacinesindes.fr
                                                        ├──► TMDB
                                                        ├──► 42 Intra (OAuth)
                                                        └──► SMTP (Mailtrap)
```

## Database Schema

The image below is the schema snapshot from the team's Database page. It shows the core tables, key fields, and foreign-key relationships.

![CineClub database schema](docs/database-schema.png)

| Table | Key fields and types | Relationships |
|---|---|---|
| `users` | `id` UUID; `username`, `displayName`, `email`, `passwordHash`, `twoFactorSecret` varchar; `oauth42Id`, `avatarUrl`, `bio` text; `role` (`Role`) and `language` (`Language`) enums; `twoFactorEnabled`, `isBanned` boolean; `createdAt`, `updatedAt` timestamps. | Parent for `rsvps`, `messages`, `friend_requests`, `friendships`, `notifications` and `chat_read_states`. |
| `screenings` | `id` text; `externalCinemaId` int4; `externalShowId` varchar; `filmTitle`, `director`, `cast`, `synopsis`, `country`, `posterUrl`, `originalPosterUrl`, `trailerUrl`, `eventName`, `bookingUrl` text; `genres` text array; `runtimeMinutes` int4; `version` (`ScreeningVersion`) enum; `startsAt`, `endsAt` timestamptz; `cinemaName`, `cinemaAddress`, `cinemaPostalCode`, `cinemaCity` varchar; `cinemaLatitude`, `cinemaLongitude` float8; `attachments`, `titleTranslations`, `synopsisTranslations` JSONB; `createdAt`, `updatedAt` timestamps. | Parent for `rsvps` and screening `messages`; unique on (`externalCinemaId`, `externalShowId`). |
| `rsvps` | `id`, `screeningId` text; `userId` UUID; `createdAt` timestamp. | `userId` → `users`, `screeningId` → `screenings`; unique on (`userId`, `screeningId`). |
| `messages` | `id`, `senderId` UUID; `receiverId` UUID (direct messages only); `screeningId` text (event messages only); `content` text; `type` (`ChatType`) enum; `createdAt` timestamp. | `senderId` and `receiverId` → `users`; `screeningId` → `screenings`. |
| `friendships` | `id`, `userId`, `friendId` UUID; `createdAt` timestamp. | `userId` and `friendId` → `users`; unique on (`userId`, `friendId`). |
| `friend_requests` | `id`, `senderId`, `receiverId` UUID; `status` (`RequestStatus`) enum; `createdAt`, `updatedAt` timestamps. | `senderId` and `receiverId` → `users`; unique on (`senderId`, `receiverId`). |
| `notifications` | `id`, `userId` UUID; `actorId` UUID (null if the actor's account was deleted); `type` (`NotificationType`) enum; `payload` JSONB; `readAt`, `createdAt` timestamps. | `userId` (recipient) and `actorId` (who triggered it) → `users`. |

The database snapshot is included at `docs/database-schema.png`; keep that relative path when copying this README into the repository.

## Instructions

### Prerequisites

- Podman and `podman-compose`
- GNU Make
- OpenSSL (used to create the local TLS certificate)
- A 42 OAuth application and its client ID and secret for the required authentication setup
- Optional: TMDB credentials for translated film metadata; SMTP/Mailtrap credentials for confirmation emails

The application containers include the versions listed in the stack table. A host Node.js installation is not required for the container-based run commands.

### Configure secrets

Before the first run, provide the required 42 OAuth values in the secret files expected by the Make targets:

```text
secrets/fortytwo_client_id.txt
secrets/fortytwo_client_secret.txt
```

Optional secret files are:

```text
secrets/tmdb_access_key.txt
secrets/smtp_user.txt
secrets/smtp_pw.txt
```

Do not commit secret values, generated certificates, or runtime `.env` files. The Make targets create the runtime environment file, TLS certificate, generated database password/JWT key, and Podman secrets when appropriate. Keep `.env` ignored by Git and include a sanitized `.env.example` in the repository as a reference for any manual configuration.

### Run in development

From the repository root:

```bash
make
```

Open [https://localhost:8443](https://localhost:8443). The development environment uses the Vite server with hot reload and a database seeded with demo data. It publishes port `8443` for the HTTPS site, `3000` for the API, and `5433` for PostgreSQL. The local certificate is self-signed, so your browser may ask you to trust it.

### Run production configuration locally

```bash
make prod
```

By default, the site is available at `https://127.0.0.1:8443` (`DOMAIN=127.0.0.1`). Production serves a built frontend and exposes only port `8443`; its database starts empty. Register through the site, then create the initial administrator:

```bash
make prod-admin NAME=<username>
```

Development and production both use port `8443`; stop one before starting the other:

```bash
make down       # stop development
make prod-down  # stop production
```

Other targets for logs, Prisma Studio, backup/restore, and cleanup are documented in the `Makefile` and `docs/disaster-recovery.md`.

## Resources and AI Usage

### References

- [React Learn](https://react.dev/learn)
- [Tailwind CSS documentation](https://tailwindcss.com/docs)
- [NestJS WebSocket gateways](https://docs.nestjs.com/websockets/gateways)
- [NestJS file uploads](https://docs.nestjs.com/http/file-upload)
- [NestJS Passport recipe](https://docs.nestjs.com/recipes/passport)
- [42 API documentation](https://api.intra.42.fr/apidoc)
- [Prisma referential actions](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/referential-actions#cascade)
- [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/#summary)
- [User Story Mapping](https://www.jpattonassociates.com/wp-content/uploads/2015/03/story_mapping.pdf)
- [datacinesindes.fr](https://datacinesindes.fr/) screening feed
- [TMDB](https://www.themoviedb.org/) film metadata and translations
- [NestJS 2FA implementation guide](https://medium.com/palo-it-thailand/secure-your-nestjs-app-with-two-factor-authentication-a-step-by-step-guide-c2593084f0af)

### AI usage

🚨 **TODO — complete this section before submission/evaluation.**

<!-- Intentionally blank until the team documents the AI tools used, the tasks they supported, and the project parts affected. -->

## Lessons Learned

- **External IDs may not be globally unique.** The public screening feed's `showid` is generated by cinema ticketing systems, so different cinemas can reuse it. The team checked source cardinality and chose a composite uniqueness strategy using the cinema and external show identifiers rather than treating `showid` alone as unique.
- **A started container is not necessarily ready.** Compose start order did not guarantee that PostgreSQL, Prisma, seeding, and the backend were ready before the proxy sent requests. Readiness checks should test real dependencies, not only whether a process exists.
- **Make the intended Git flow hard to bypass.** A feature PR once targeted `main` instead of `dev`. The team made `dev` the default integration branch, added a required source-branch check for releases into `main`, and required two approvals on `main`.
- **Check asset rights before committing.** A repository-wide license does not grant rights to third-party images. Record each asset's source and licence before adding it; removing a file later does not erase it from Git history.
- **Explain workspace access and limits early.** Adding another Notion workspace member triggered the free-plan block limit. The team learned to distinguish members from guests and to share the appropriate parent page with collaborators.

