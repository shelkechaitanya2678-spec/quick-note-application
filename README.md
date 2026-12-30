# Quick Note Application

A modern, responsive full-stack **Quick Note Application** built with **Node.js**, **Express.js**, **HTML5**, **CSS3**, **vanilla JavaScript**, and persistent **JSON file storage**.

No React, MongoDB, or Firebase required.

---

## Features

- Create, view, search, and delete notes with instant UI feedback
- Persistent storage in `backend/data/notes.json` with atomic writes and write serialization
- Express server serves both the REST API and the static frontend from a single port
- Client-side and server-side input validation with clear field-level error messages
- Accessible delete confirmation modal, toast notifications, loading skeletons, and empty/error states
- XSS-safe DOM rendering (uses `textContent`, never injects untrusted HTML)
- Ready for GitHub and Render deployment (`render.yaml`, `PORT` env var, `/health` endpoint)

---

## Project Structure

```text
quick-note-application/
├── backend/
│   ├── data/
│   │   └── notes.json        # Persistent JSON note store
│   └── server.js             # Express server, REST API, static frontend serving
├── frontend/
│   ├── css/
│   │   └── styles.css        # Modern responsive styling
│   ├── js/
│   │   └── app.js            # async/await + fetch() API client & UI logic
│   └── index.html            # Semantic HTML5 markup
├── .gitignore
├── package.json
├── README.md
└── render.yaml               # Render Web Service Blueprint
```

---

## REST API Endpoints

| Method | Endpoint | Description | Success Status |
|--------|----------|-------------|----------------|
| `GET` | `/health` | Health check for monitoring and Render | `200 OK` |
| `GET` | `/notes` | Returns all notes sorted newest first | `200 OK` |
| `POST` | `/notes` | Creates a new note (`{ "title", "content" }`) | `201 Created` |
| `DELETE` | `/notes/:id` | Deletes a note by ID | `200 OK` |

### Validation Rules (`POST /notes`)

- `title`: required non-empty string, maximum **120** characters
- `content`: required non-empty string, maximum **2000** characters
- Invalid JSON bodies return `400 Bad Request`
- Deleting a nonexistent ID returns `404 Not Found`

### Example Note Object

```json
{
  "id": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  "title": "Welcome to Quick Note",
  "content": "Capture ideas, meeting notes, and reminders in one place.",
  "createdAt": "2026-12-30T17:30:00.000Z"
}
```

---

## Getting Started in IntelliJ IDEA

### Prerequisites

- **IntelliJ IDEA** (Ultimate has built-in Node.js support; Community Edition can run Node.js directly from the built-in Terminal)
- **Node.js** v18 or higher (`node -v`)
- **npm** (`npm -v`)
- **Git** (`git --version`)

### 1. Open the Project

1. Open **IntelliJ IDEA**.
2. Click **File → Open...** and select the `quick-note-application` folder.
3. Click **Trust Project** if prompted.

### 2. Configure Node.js (IntelliJ IDEA Ultimate)

1. Go to **File → Settings** (Windows/Linux) or **IntelliJ IDEA → Settings** (macOS).
2. Navigate to **Languages & Frameworks → Node.js**.
3. Verify the **Node interpreter** points to your installed Node.js binary.
4. Click **Apply → OK**.

### 3. Install Dependencies (IntelliJ IDEA Terminal)

Open the built-in terminal (**Alt + F12** on Windows/Linux, **Option + F12** on macOS) and run:

```bash
npm install
```

### 4. Run the Application

From the IntelliJ IDEA terminal:

```bash
# Production start
npm start

# Development auto-reload (Node 18.11+)
npm run dev
```

*(Optional — Run Configuration in IntelliJ IDEA Ultimate)*:
1. Click **Run → Edit Configurations... → + → Node.js**.
2. Set **JavaScript file** to `backend/server.js`.
3. Set **Working directory** to the `quick-note-application` project root.
4. Click **Apply → OK**, then click the green **Run** button.

Open your browser at **http://localhost:3000**.

---

## Testing the REST API (IntelliJ IDEA Terminal)

### Windows PowerShell

```powershell
# 1. Health check
Invoke-RestMethod http://localhost:3000/health

# 2. Get all notes
Invoke-RestMethod http://localhost:3000/notes

# 3. Create a note
$created = Invoke-RestMethod -Method Post -Uri http://localhost:3000/notes `
  -ContentType "application/json" `
  -Body '{"title":"Test Note","content":"Testing POST /notes endpoint."}'
$created

# 4. Delete the created note
Invoke-RestMethod -Method Delete -Uri "http://localhost:3000/notes/$($created.id)"

# 5. Test validation (expect 400 Bad Request)
try {
  Invoke-RestMethod -Method Post -Uri http://localhost:3000/notes `
    -ContentType "application/json" `
    -Body '{"title":"","content":""}'
} catch {
  $_.Exception.Response.StatusCode.value__
}

# 6. Test missing ID deletion (expect 404 Not Found)
try {
  Invoke-RestMethod -Method Delete -Uri "http://localhost:3000/notes/non-existent-id"
} catch {
  $_.Exception.Response.StatusCode.value__
}
```

### Bash / curl (Git Bash, macOS, Linux)

```bash
curl -s http://localhost:3000/health
curl -s http://localhost:3000/notes
curl -s -X POST http://localhost:3000/notes \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Note","content":"Testing POST /notes endpoint."}'
curl -s -X DELETE http://localhost:3000/notes/<NOTE_ID>
```

---

## Pushing to GitHub

*(Run only when you are ready to publish.)*

```bash
git init
git add .
git commit -m "Initial commit: Quick Note Application"
git branch -M main
git remote add origin https://github.com/shelkechaitanya2678-spec/quick-note-application.git
git push -u origin main
```

---

## Deploying to Render

This repository includes a `render.yaml` Blueprint for one-click configuration, or you can configure it manually:

1. Sign in to [Render](https://render.com) and click **New → Web Service**.
2. Connect your GitHub repository: `shelkechaitanya2678-spec/quick-note-application`.
3. Use these settings:
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
4. Add environment variable: `NODE_ENV=production`.
5. Click **Create Web Service**.

> **Note on JSON storage on Render**: Render's free tier uses an ephemeral filesystem, so notes created after deployment may reset when the service restarts or redeploys. For persistent production storage on Render, attach a persistent disk (or migrate storage to a managed database later).

---

## License

ISC
