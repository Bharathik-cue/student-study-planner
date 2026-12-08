# Student Study Planner

A responsive student productivity dashboard built with HTML, CSS, Bootstrap 5, vanilla JavaScript, Express, and MongoDB/Mongoose.

## Requirements

- Node.js 18 or later
- MongoDB Community Server running locally, or a MongoDB Atlas connection string
- MongoDB Compass (optional, for browsing the database)

## Run locally

1. Open this folder in VS Code.
2. Start MongoDB Community Server. For a local MongoDB installation, the default connection in `.env` is `mongodb://127.0.0.1:27017/student-study-planner`.
3. In the VS Code terminal, run:

   ```powershell
   npm install
   npm run dev
   ```

4. Visit [http://localhost:3000](http://localhost:3000).
5. Sign in with **student** / **123**. The app creates this single demo account in MongoDB when the server starts for the first time.

To run without automatic restarts, use `npm start`.

## MongoDB Compass

Open Compass and connect to `mongodb://127.0.0.1:27017`. After the first successful app launch, select the `student-study-planner` database. Its collections (`users`, `tasks`, `timetables`, `exams`, `subjects`, and `studysessions`) are created as records are added.

For Atlas, replace `MONGODB_URI` in `.env` with the connection string for your cluster. Keep `.env` private and set a strong, unique `JWT_SECRET` before deployment. The included JWT secret is only a local development placeholder.

## Features

- Single fixed student login with password visibility toggle and logout.
- Dashboard stats, weekly study bars, upcoming exams, and the next planned study blocks.
- Task, timetable, exam, and subject create/edit/delete workflows.
- Task completion tracking and automatically calculated overall and subject progress.
- Study-session logging for daily and total study-hour summaries.
- Exam, due-task, and upcoming study-session in-app reminders; optional browser notifications.
- Responsive sidebar navigation and a light/dark theme toggle.
- Authenticated JSON API under `/api`; user-owned records are isolated by the logged-in account.

The login token and display preference use `sessionStorage` only; all planner records are stored in MongoDB.

## API outline

- `POST /api/auth/login`
- `GET /api/summary`
- `GET|POST /api/tasks`, `PUT|DELETE /api/tasks/:id`
- `GET|POST /api/timetable`, `PUT|DELETE /api/timetable/:id`
- `GET|POST /api/exams`, `PUT|DELETE /api/exams/:id`
- `GET|POST /api/subjects`, `PUT|DELETE /api/subjects/:id`
- `GET|POST /api/sessions`, `PUT|DELETE /api/sessions/:id`

All routes other than login require a bearer token. Browser notifications require a supported browser and permission; for localhost they work in secure-context browsers.
