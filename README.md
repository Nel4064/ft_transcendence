*This project has been created as part of the 42 curriculum by mgrossi, neandrie, weiyang, rozhang, lhao*

# 🎬 CinéClub

CinéClub is a web platform that brings a local cinema club together around real screenings in nearby cinemas. Organisers import live listings from [datacinesindes.fr](https://datacinesindes.fr) and select the films for the club's official schedule. Members browse screenings, sign up to attend (RSVPs), see which friends are going, chat in real time, receive notifications about the club's selections and their friends' activity, and export their screenings to any calendar app as `.ics` files.


This project aims to use a fully typed TypeScript stack, from the frontend to the database. The application is containerized for easy deployment and reproducible environments.

---

## Stack

| Layer        | Technology                                                        |
|--------------|-------------------------------------------------------------------|
| Frontend     | TypeScript 6, React 19, React Router 7, Tailwind CSS 4, Vite 8    |
| Backend      | TypeScript 6, NestJS 12, Node.js 24                               |
| Database     | PostgreSQL 18                                                     |
| ORM          | Prisma 7                                                          |
| Real-time    | Socket.io 4                                                       |
| Auth         | JWT, 42 OAuth, 2FA (TOTP via otplib), bcrypt                      |
| Mail         | Nodemailer (Mailtrap sandbox)                                     |
| Reverse proxy| nginx 1.30 (HTTPS, self-signed certificate)                       |
| Deployment   | Podman, podman-compose, Make                                      |

---

## Architecture

Containerized monorepo following a 3-tier architecture behind an nginx reverse proxy.

### Repository layout

One Git repository, several independently built projects:

```
backend/    → NestJS app (own package.json, own Dockerfile)
frontend/   → React app  (own package.json, own Dockerfile)
database/   → Postgres image + init script
proxy/      → nginx image + configs
backup/     → backup container
compose*.yaml, Makefile, docs/, README.md
```

### Tiers

The React app is downloaded once, then runs in the user's browser. Every request goes through nginx to the backend; the browser never reaches the database directly.

```
browser (React) ──► nginx ──► NestJS ──► PostgreSQL
    tier 1        (proxy)    tier 2      tier 3
```

### Components

- **Backend**: modular NestJS application organized by functional domain (auth, users, friends, screenings, chat, notifications, admin, mail), with layered separation between controllers, services, and data access (Prisma ORM).
- **Frontend**: React single-page application with a dedicated API access layer that mirrors the backend modules.
- **External services**:
  - [datacinesindes.fr](https://datacinesindes.fr): live showtimes. The frontend reads the feed for browsing; the backend re-fetches a showtime when an admin picks it, so stored screenings come from the source, not from the client.
  - [TMDB](https://www.themoviedb.org): genres and title/synopsis translations (optional). Backend only, so the API key never reaches the browser.
  - [42 Intra](https://api.intra.42.fr): OAuth login.
  - SMTP ([Mailtrap](https://mailtrap.io) sandbox): GDPR confirmation emails.

  Their credentials come from the Podman secret store.

### Containers and external connections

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

---

## Deployment

**Requirements:**

- Tools: Podman, `podman-compose`, `make`, `openssl`
- Required secrets (fill in before the first run): 42 OAuth credentials in `secrets/fortytwo_client_id.txt` and `secrets/fortytwo_client_secret.txt`
- Optional secrets (the app still starts without them):
  - `secrets/tmdb_access_key.txt`: film genres and translations
  - `secrets/smtp_user.txt` and `secrets/smtp_pw.txt`: GDPR confirmation emails via Mailtrap
- Generated automatically: database passwords and the JWT key

The whole application is deployed with **a single command**, which creates the env file, TLS certificate and Podman secrets if missing, then builds and starts every container:

```bash
make prod    # production → https://<DOMAIN>:8443 (DOMAIN=127.0.0.1 by default)
make         # development → https://localhost:8443
```

Both use port 8443: stop one (`make prod-down` / `make down`) before starting the other.

| | Development | Production |
|---|---|---|
| Frontend | Vite dev server, hot reload | static build served by nginx |
| Backend | watch mode, source mounted | compiled code |
| Database | seeded with demo data | starts empty |
| Published ports | 8443, 3000 (API), 5433 (Postgres) | 8443 only |

Production starts without an admin: register on the site, then run `make prod-admin NAME=<username>`. Other targets (logs, Prisma Studio, backup/restore, clean) are listed in the [Makefile](Makefile); backups are described in [docs/disaster-recovery.md](docs/disaster-recovery.md).
