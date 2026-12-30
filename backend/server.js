'use strict';

const express = require('express');
const cors = require('cors');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '';

const DATA_DIR = path.join(__dirname, 'data');
const NOTES_FILE = path.join(DATA_DIR, 'notes.json');
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const MAX_TITLE_LENGTH = 120;
const MAX_CONTENT_LENGTH = 2000;

// Serialize writes so concurrent POST/DELETE requests never clobber each other
let writeQueue = Promise.resolve();

function runSerialized(task) {
  const result = writeQueue.then(task, task);
  writeQueue = result.catch(() => {});
  return result;
}

async function ensureNotesFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(NOTES_FILE);
  } catch (err) {
    if (err.code === 'ENOENT') {
      await fs.writeFile(NOTES_FILE, '[]\n', 'utf8');
    } else {
      throw err;
    }
  }
}

async function readNotes() {
  await ensureNotesFile();
  const raw = await fs.readFile(NOTES_FILE, 'utf8');
  if (!raw.trim()) {
    return [];
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const error = new Error('Stored notes file contains invalid JSON.');
    error.statusCode = 500;
    throw error;
  }

  if (!Array.isArray(parsed)) {
    const error = new Error('Stored notes data must be a JSON array.');
    error.statusCode = 500;
    throw error;
  }

  return parsed;
}

async function writeNotes(notes) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFile = path.join(
    DATA_DIR,
    `notes.${process.pid}.${Date.now()}.tmp`
  );
  const serialized = `${JSON.stringify(notes, null, 2)}\n`;
  await fs.writeFile(tempFile, serialized, 'utf8');
  await fs.rename(tempFile, NOTES_FILE);
}

function validateNoteInput(payload) {
  const details = {};

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      error: 'Request body must be a JSON object with title and content.',
      details,
    };
  }

  const rawTitle = typeof payload.title === 'string' ? payload.title.trim() : '';
  const rawContent =
    typeof payload.content === 'string' ? payload.content.trim() : '';

  if (!rawTitle) {
    details.title = 'Title is required.';
  } else if (rawTitle.length > MAX_TITLE_LENGTH) {
    details.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
  }

  if (!rawContent) {
    details.content = 'Content is required.';
  } else if (rawContent.length > MAX_CONTENT_LENGTH) {
    details.content = `Content must be ${MAX_CONTENT_LENGTH} characters or fewer.`;
  }

  if (Object.keys(details).length > 0) {
    return {
      valid: false,
      error: 'Please fix the highlighted validation errors.',
      details,
    };
  }

  return {
    valid: true,
    title: rawTitle,
    content: rawContent,
  };
}

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors());
app.use(express.json({ limit: '100kb' }));

// Handle malformed JSON bodies cleanly
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.' });
  }
  return next(err);
});

// Serve static frontend files
app.use(express.static(FRONTEND_DIR));

// Health check endpoint (useful for Render deployment)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// GET /notes - Return all notes sorted newest first
app.get('/notes', async (req, res, next) => {
  try {
    const notes = await readNotes();
    const sorted = [...notes].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.status(200).json(sorted);
  } catch (err) {
    next(err);
  }
});

// POST /notes - Validate and persist a new note
app.post('/notes', async (req, res, next) => {
  try {
    const validation = validateNoteInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.error,
        details: validation.details,
      });
    }

    const newNote = {
      id: crypto.randomUUID(),
      title: validation.title,
      content: validation.content,
      createdAt: new Date().toISOString(),
    };

    await runSerialized(async () => {
      const notes = await readNotes();
      notes.unshift(newNote);
      await writeNotes(notes);
    });

    res.status(201).json(newNote);
  } catch (err) {
    next(err);
  }
});

// DELETE /notes/:id - Delete a note by ID
app.delete('/notes/:id', async (req, res, next) => {
  try {
    const noteId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!noteId) {
      return res.status(400).json({ error: 'A valid note ID is required.' });
    }

    const deletedNote = await runSerialized(async () => {
      const notes = await readNotes();
      const index = notes.findIndex((note) => note.id === noteId);
      if (index === -1) {
        return null;
      }
      const [removed] = notes.splice(index, 1);
      await writeNotes(notes);
      return removed;
    });

    if (!deletedNote) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    res.status(200).json({
      message: 'Note deleted successfully.',
      deletedNote,
    });
  } catch (err) {
    next(err);
  }
});

// Handle unmatched routes cleanly
app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
  }
  return res.status(404).json({ error: 'Route not found.' });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error(`[${new Date().toISOString()}] Server Error:`, err.message);
  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const message =
    statusCode === 500 ? 'Internal server error. Please try again later.' : err.message;
  res.status(statusCode).json({ error: message });
});

async function startServer() {
  try {
    await ensureNotesFile();
    const onListening = () => {
      const displayHost = !HOST || HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
      console.log(`Quick Note server running at http://${displayHost}:${PORT}`);
      console.log(`Notes storage: ${NOTES_FILE}`);
    };

    if (HOST) {
      app.listen(PORT, HOST, onListening);
    } else {
      app.listen(PORT, onListening);
    }
  } catch (err) {
    console.error('Failed to start Quick Note server:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
