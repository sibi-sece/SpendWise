# SpendWise

SpendWise is a React/Vite expense tracker and task manager backed by an Express
API and MongoDB. Transactions and authenticated tasks can be created, edited,
and deleted from the UI; task images are stored in Cloudinary.

## Run locally

1. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI`,
   `JWT_SECRET`, and the Cloudinary values if you use task image uploads.
   Set `GEMINI_API_KEY` in the backend environment to enable Google Gemini AI
   chat. Never put this key in frontend environment variables or source code.
   Replace the placeholders in `MONGODB_URI` with your MongoDB Atlas username,
   password, and cluster host. URL-encode special characters in the username or
   password. Keep this file private; it is ignored by Git. Never put database
   credentials in frontend environment variables.
2. Set `JWT_SECRET` to at least 32 random characters. The backend sets the
   authentication JWT in an HttpOnly cookie; the token is never returned in
   JSON or stored by the frontend. `FRONTEND_URL` must be the exact frontend
   origin for credentialed CORS and same-origin checks.
   `LOG_LEVEL` is optional (`debug` in development and `info` in production by
   default). Audit logs are written under `backend/logs/`.

   Set `VITE_API_BASE_URL` in the frontend only if the API is not at
   `http://localhost:3000`.
3. From the project root, run the API in one terminal:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

4. From the project root, run the React app in a second terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Open the Vite URL, normally `http://localhost:5173`. The API listens on
   `http://localhost:3000` with the supplied environment template. If you change
   the backend port, set `VITE_API_BASE_URL` to match it. Change `FRONTEND_URL`
   if the frontend uses a different origin.

The backend requires `MONGODB_URI` and will not start if it is missing, to avoid
writing data to an unintended local database. In MongoDB Atlas, make sure your
current IP address is allowed under Network Access.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/status` | Check API availability |
| GET | `/api/transactions` | List transactions |
| POST | `/api/transactions` | Create a transaction |
| GET | `/api/transactions/:id` | Read one transaction |
| PUT/PATCH | `/api/transactions/:id` | Update allowed transaction fields |
| DELETE | `/api/transactions/:id` | Delete a transaction |
| POST | `/api/auth/register` | Register and set the HttpOnly auth cookie |
| POST | `/api/auth/login` | Sign in and set the HttpOnly auth cookie |
| POST | `/api/auth/logout` | Clear the auth cookie |
| GET | `/api/auth/me` | Read the signed-in account |
| GET | `/api/admin/summary` | Admin-only user totals |
| GET | `/api/admin/users` | Admin-only registered user list |
| GET | `/api/admin/users/:id` | Admin-only user details |
| PATCH | `/api/admin/users/:id/role` | Admin-only member/admin role update |
| POST | `/api/ai/chat` | Authenticated, rate-limited Google Gemini chat |
| GET/POST | `/api/tasks` | List or create owned tasks |
| GET/PUT/PATCH/DELETE | `/api/tasks/:id` | Read, update, or delete an owned task |
| POST | `/api/tasks/:id/attachments` | Upload image attachments |
| DELETE | `/api/tasks/:id/attachments/:attachmentId` | Remove an image attachment |
| GET/POST | `/api/workspaces` | List joined workspaces or create a workspace |
| POST | `/api/workspaces/join` | Join a workspace using an invite code |
| GET | `/api/workspaces/:id/members` | List workspace member names and roles |
| POST | `/api/workspaces/:id/invite` | Owner-only invite code regeneration |
| DELETE | `/api/workspaces/:id/members/:memberId` | Owner-only member removal |
| DELETE | `/api/workspaces/:id/membership` | Leave a workspace as a non-owner |
| GET | `/api/workspaces/:id/activities` | Read paginated workspace activity |
| GET/POST | `/api/workspaces/:id/messages` | Read or send paginated workspace chat |
| PATCH | `/api/workspaces/:id/messages/read` | Mark the current member's messages read |

`/api/auth/me` and task endpoints use the HttpOnly `spendwise_auth` cookie.
Browsers receive it automatically; Postman keeps it in its cookie jar after
login. State-changing authentication, task, transaction, and workspace requests
must include an `Origin` matching `FRONTEND_URL`. Cookies are `SameSite=Lax` in development and
`SameSite=None; Secure` in production. Task images accept JPG, JPEG, PNG, and
WEBP files up to 5 MB each, with up to 10 attachments per task. Only Cloudinary
HTTPS URLs and public IDs are stored in MongoDB.

## Workspace activity and chat

Each account gets a personal workspace the first time it opens `/api/workspaces`.
Members can create shared workspaces, generate an invite code, and join with
that code. Owners can regenerate codes and remove members; non-owners can leave.
Workspace membership is checked on every workspace API and socket room join.
Workspace chat is shared with members. Transactions remain private and
user-owned; the activity feed shares only generic expense action descriptions
(for example, "Created an expense"), never titles, amounts, categories, or dates.

Socket.IO runs on the same HTTP server and port as the API. It authenticates
the existing HttpOnly `spendwise_auth` cookie and requires the exact configured
`FRONTEND_URL` origin. The browser reconnects automatically and rejoins
authorized workspace rooms.

| Direction | Socket event | Purpose |
| --- | --- | --- |
| Client -> server | `workspace:join` | Verify membership and join a workspace room |
| Client -> server | `workspace:leave` | Leave the current socket's workspace room |
| Client -> server | `chat:send` | Persist and broadcast an idempotent chat message |
| Server -> client | `activity:new` | Broadcast a persisted activity to workspace members |
| Server -> client | `chat:message` | Deliver a persisted message to workspace members |
| Server -> client | `workspace:unread` | Update a member's unread count |
| Server -> client | `workspace:membership_removed` | Refresh a member's workspace list after removal |

Winston writes structured JSON audit records to `backend/logs/combined.log` and
errors to `backend/logs/error.log`. Authentication and chat logs exclude
credentials and message bodies.

The `/api/users` profile routes require this cookie and are scoped to the signed
in user. Admin endpoints additionally verify the account's role from MongoDB;
the role claim is not read from the JWT or frontend. New accounts are members
and registration/profile updates cannot grant administrator access. To bootstrap
the first administrator, promote a trusted account directly in MongoDB, for
example:

```javascript
db.users.updateOne(
  { email: "trusted-admin@example.com" },
  { $set: { role: "admin" } }
)
```

Admins can review registration details and change other users' roles from
`/admin`. The existing account model has no active/deactivated state, so account
activation controls are not provided.

AI chat is available to authenticated members and administrators at `/ai-chat`.
Conversation history is kept in the current page session and sent to the
backend for follow-up replies; it is not saved to MongoDB or browser storage.
Configure `GEMINI_API_KEY` only in the backend environment, optionally set
`GEMINI_MODEL`, and adjust the per-user window with `AI_RATE_LIMIT` (default 10)
and `AI_RATE_WINDOW_MS` (default 3600000). Provider requests time out after
`AI_PROVIDER_TIMEOUT_MS` (default 15000). The backend uses Google's Gemini
`generateContent` API and limits conversation size. The default model is
`gemini-3.8-flash`; set `GEMINI_MODEL` in the backend environment only when
choosing another model supported by your AI Studio project. If that model
returns HTTP 503, the backend makes one fallback attempt using
`gemini-3.5-flash-lite`.

The public landing page is `/`; the authenticated dashboard is `/dashboard`.
Login and registration are available at `/login` and `/register`.

The API only accepts the transaction fields `title`, `amount`, `type`,
`category`, and `date`. It trims text, validates field types/ranges and dates,
and ignores unrecognized properties. MongoDB credentials are never sent to the
browser. Transactions require authentication and are scoped to their creator.
Existing transaction records without an owner are not exposed through the member
API and must be assigned to their rightful owners before use.

## Test with Postman

Import [`postman/SpendWise.postman_collection.json`](./postman/SpendWise.postman_collection.json)
into Postman. Set the collection variable `baseUrl` to
`http://localhost:3000`. To test auth, send `POST /api/auth/register` with
`{"name":"Test User","email":"you@example.com","password":"password123"}`.
Postman should save the returned `spendwise_auth` cookie. Then:

1. Repeat registration with the same email and confirm the API returns `409`.
2. Send `POST /api/auth/login` with the email/password; try a wrong password
   too, and confirm it returns `401`.
3. Send `GET /api/auth/me`; confirm it returns the user without a token.
4. Send `GET /api/tasks` and `GET /api/transactions` with the saved cookie.
   Without the cookie they should return `401`.
5. To test CSRF protection on state-changing auth, task, transaction, and workspace requests, add
   `Origin: http://localhost:5173`. An absent or different origin should return
   `403`.
6. Send `POST /api/auth/logout` with that Origin header, then call `/api/auth/me`
   again and confirm the cookie is no longer valid.
7. Test task creation, editing, deletion, and attachment uploads while signed
   in; tasks remain scoped to their owner.
8. Register or log in as an owner, send `POST /api/workspaces` with
   `{"name":"Team"}`, and save the returned `inviteCode`.
9. Sign in as a second account (use a separate Postman cookie jar), send
   `POST /api/workspaces/join` with `{"inviteCode":"<code>"}`, and verify both
   accounts can read `/api/workspaces/:id/activities` and
   `/api/workspaces/:id/messages`.
10. Send a chat message with a unique `clientMessageId`, repeat the same
    request, and confirm the retry returns the existing message. Mark the
    conversation read with `PATCH /api/workspaces/:id/messages/read`.
11. Sign in as a non-member and verify workspace activity, messages, and message
    creation return `404`. Mutating requests need
    `Origin: http://localhost:5173`.

In the browser, open **Workspace Activity**, create a workspace or join with
the invite code, and confirm the Live indicator is connected. Open the same
workspace in two signed-in browsers to verify chat and activity arrive without
refreshing; add an expense to verify only generic activity is shared. Create
unread messages while the other account is on another page to check the
navigation badge, then open the workspace to clear the unread count. Disable
and restore network access in browser developer tools to exercise reconnects.
Check the Winston files after login, chat, and access-denial events.

Admin routes require an account whose MongoDB `role` is `admin`. AI chat
requests require `GEMINI_API_KEY`; each authenticated request consumes that user's
configured quota before contacting the provider. Start the backend with a valid
MongoDB connection before testing.

## Checks

Run frontend checks from `frontend`:

```powershell
cd frontend
npm test
npm run lint
npm run build
```
