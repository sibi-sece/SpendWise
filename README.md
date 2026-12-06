# SpendWise

SpendWise is a React/Vite expense tracker and task manager backed by an Express
API and MongoDB. Transactions and authenticated tasks can be created, edited,
and deleted from the UI; task images are stored in Cloudinary.

## Run locally

1. Create `backend/.env` with `MONGODB_URI`, `PORT`, and `FRONTEND_URL`.
   Replace the placeholders in `MONGODB_URI` with your MongoDB Atlas username,
   password, and cluster host. URL-encode special characters in the username or
   password. Keep this file private; it is ignored by Git. Never put database
   credentials in frontend environment variables.
2. Add these backend-only values to `backend/.env` to enable task accounts and
   image uploads:

   ```dotenv
   JWT_SECRET=<at-least-32-random-characters>
   CLOUDINARY_CLOUD_NAME=<your-cloud-name>
   CLOUDINARY_API_KEY=<your-api-key>
   CLOUDINARY_API_SECRET=<your-api-secret>
   ```

   Generate a unique `JWT_SECRET`; do not commit real credentials. Cloudinary
   secrets stay on the backend. Set `VITE_API_BASE_URL` in the frontend only if
   the API is not at `http://localhost:3000`.
3. In one terminal, run the API:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

4. In a second terminal, run the React app:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Open the Vite URL, normally `http://localhost:5173`. The API listens on
   `http://localhost:5000` by default. The frontend's API URL defaults to
   `http://localhost:3000`; set `VITE_API_BASE_URL` to match the backend `PORT`.
   Change `FRONTEND_URL` if the frontend uses a different origin.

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
| POST | `/api/auth/register` | Register a task account |
| POST | `/api/auth/login` | Sign in and receive a bearer token |
| GET | `/api/auth/me` | Read the signed-in account |
| GET/POST | `/api/tasks` | List or create owned tasks |
| GET/PUT/PATCH/DELETE | `/api/tasks/:id` | Read, update, or delete an owned task |
| POST | `/api/tasks/:id/attachments` | Upload image attachments |
| DELETE | `/api/tasks/:id/attachments/:attachmentId` | Remove an image attachment |

Task endpoints require `Authorization: Bearer <token>`. Task images accept JPG,
JPEG, PNG, and WEBP files up to 5 MB each, with up to 10 attachments per task.
Only Cloudinary HTTPS URLs and public IDs are stored in MongoDB.

The API only accepts the transaction fields `title`, `amount`, `type`,
`category`, and `date`. It trims text, validates field types/ranges and dates,
and ignores unrecognized properties. MongoDB credentials are never sent to the
browser.

## Test with Postman

Import [`postman/SpendWise.postman_collection.json`](./postman/SpendWise.postman_collection.json)
into Postman. Set the collection variable `baseUrl` to
`http://localhost:5000`, then run the collection in order: create, list, get by
ID, update, and delete. The create request saves the generated transaction ID
for the remaining requests. Start the backend with a valid MongoDB connection
before running the collection.

## Checks

Run frontend checks from `frontend`:

```powershell
cd frontend
npm test
npm run lint
npm run build
```
