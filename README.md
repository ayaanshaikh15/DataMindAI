# DataMindAI starter

A JavaScript starter with a React/Vite frontend and an Express API backed by Neon PostgreSQL through Prisma. The example Notes feature demonstrates listing, creating, and deleting notes.

## Requirements

- Node.js 20.19 or newer
- npm
- A Neon PostgreSQL database connection string

## Setup

1. Install the root development tool:

   ```sh
   npm install
   ```

2. Install API and frontend dependencies:

   ```sh
   npm --prefix server install
   npm --prefix client install
   ```

3. Copy `server/.env.example` to `server/.env`. Configure `DATABASE_URL` with the Neon connection string and set `JWT_SECRET`. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET` if you want to enable Google sign-in; local username/password auth works without them. Configure the `SMTP_*` settings to enable password reset emails.

4. Generate the Prisma client and apply the PostgreSQL schema:

   ```sh
   npm --prefix server run db:generate
   npm --prefix server run db:migrate
   ```

5. In Google Cloud Console, create an OAuth 2.0 Web application client. Add `http://localhost:5173` as an authorized JavaScript origin and `http://localhost:5000/api/auth/google/callback` as an authorized redirect URI. Keep the client secret and signing secrets in `server/.env`; never commit them.

6. Start both apps:

   ```sh
   npm run dev
   ```

The frontend runs at <http://localhost:5173> and the API at <http://localhost:5000>. Check API connectivity at `/api/health`. To point the frontend at a different API URL, set `VITE_API_URL` in `client/.env`.

## Authentication

- `POST /api/auth/register` creates an account with `{ "username": "...", "email": "...", "password": "..." }`.
- `POST /api/auth/login` accepts `{ "identifier": "username-or-email", "password": "..." }`.
- `POST /api/auth/forgot-password` accepts `{ "email": "..." }` and emails an expiring reset link for local accounts. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`; `SMTP_SECURE=true` enables TLS (port 465 enables it automatically).
- `POST /api/auth/reset-password` accepts `{ "token": "...", "password": "..." }`; reset links expire after one hour and can only be used once.
- `GET /api/auth/google` starts Google OAuth; after a successful callback, the API sets a seven-day JWT in an HttpOnly cookie and redirects to the frontend.
- `GET /api/auth/me` returns the signed-in user.
- `POST /api/auth/logout` clears the JWT cookie.

When Google sign-in is enabled, OAuth state is stored in short-lived PostgreSQL sessions. Generate random values of at least 32 characters for `JWT_SECRET` and `SESSION_SECRET`. The notes API intentionally remains public; sign-in does not restrict note access. In production, use HTTPS, keep the frontend and API on the same site for the `SameSite=Lax` cookies, and configure the frontend/API origins and Google callback URL to match your deployment.

The Prisma migration creates the PostgreSQL schema; existing MongoDB data is not copied automatically.

Local passwords are hashed with bcrypt; passwords must be at least 12 characters and no more than 72 UTF-8 bytes. Local and Google accounts are not automatically linked by matching email.

## API

- `GET /api/health` — API and database status
- `POST /api/auth/register` — create a local account
- `POST /api/auth/login` — sign in with username/email and password
- `POST /api/auth/forgot-password` — request password reset instructions
- `POST /api/auth/reset-password` — set a new password with a reset token
- `GET /api/auth/google` — start Google sign-in
- `GET /api/auth/me` — current signed-in user
- `POST /api/auth/logout` — clear the authentication cookie
- `GET /api/notes` — list notes, newest first
- `POST /api/notes` — create a note with `{ "title": "...", "body": "..." }`
- `DELETE /api/notes/:id` — delete a note

For production, build the frontend with `npm run build` and start the API with `npm start`.
