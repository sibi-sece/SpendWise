# SpendWise

SpendWise is a React/Vite expense tracker and task manager backed by an Express
API and MongoDB. Transactions and authenticated tasks can be created, edited,
and deleted from the UI; task images are stored in Cloudinary.

## Run locally

1. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI`,
   `JWT_SECRET`, and the Cloudinary values if you use task image uploads.
   Replace the placeholders in `MONGODB_URI` with your MongoDB Atlas username,
   password, and cluster host. URL-encode special characters in the username or
   password. Keep this file private; it is ignored by Git. Never put database
   credentials in frontend environment variables.
2. Set `JWT_SECRET` to at least 32 random characters. The backend sets the
   authentication JWT in an HttpOnly cookie; the token is never returned in
   JSON or stored by the frontend. `FRONTEND_URL` must be the exact frontend
   origin for credentialed CORS and same-origin checks.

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
| GET/POST | `/api/tasks` | List or create owned tasks |
| GET/PUT/PATCH/DELETE | `/api/tasks/:id` | Read, update, or delete an owned task |
| POST | `/api/tasks/:id/attachments` | Upload image attachments |
| DELETE | `/api/tasks/:id/attachments/:attachmentId` | Remove an image attachment |

`/api/auth/me` and task endpoints use the HttpOnly `spendwise_auth` cookie.
Browsers receive it automatically; Postman keeps it in its cookie jar after
login. State-changing authentication and task requests must include an `Origin`
matching `FRONTEND_URL`. Cookies are `SameSite=Lax` in development and
`SameSite=None; Secure` in production. Task images accept JPG, JPEG, PNG, and
WEBP files up to 5 MB each, with up to 10 attachments per task. Only Cloudinary
HTTPS URLs and public IDs are stored in MongoDB.
The legacy `/api/users` profile routes also require this cookie and are scoped
to the signed-in user.

The public landing page is `/`; the authenticated dashboard is `/dashboard`.
Login and registration are available at `/login` and `/register`.

The API only accepts the transaction fields `title`, `amount`, `type`,
`category`, and `date`. It trims text, validates field types/ranges and dates,
and ignores unrecognized properties. MongoDB credentials are never sent to the
browser.

The existing transaction API remains unchanged and does not yet scope
transactions to an authenticated user.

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
4. Send `GET /api/tasks` with the saved cookie. Without the cookie it should
   return `401`.
5. To test CSRF protection on state-changing auth/task requests, add
   `Origin: http://localhost:5173`. An absent or different origin should return
   `403`.
6. Send `POST /api/auth/logout` with that Origin header, then call `/api/auth/me`
   again and confirm the cookie is no longer valid.
7. Test task creation, editing, deletion, and attachment uploads while signed
   in; tasks remain scoped to their owner.

Transactions remain on the existing public API behavior. The transaction
collection can still be run separately for create, list, get, update, and
delete. Start the backend with a valid MongoDB connection before testing.

## Checks

Run frontend checks from `frontend`:

```powershell
cd frontend
npm test
npm run lint
npm run build
```
