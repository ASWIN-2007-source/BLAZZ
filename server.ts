import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("chat.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    password TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    title TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT,
    role TEXT,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(chat_id) REFERENCES chats(id)
  );
  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT,
    mime_type TEXT,
    data TEXT,
    size INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

// Migration: Ensure user_id exists in chats table
try {
  const columns = db.prepare("PRAGMA table_info(chats)").all() as any[];
  const hasUserId = columns.some(col => col.name === 'user_id');
  if (!hasUserId) {
    console.log("Migrating database: Adding user_id to chats table");
    db.exec("ALTER TABLE chats ADD COLUMN user_id TEXT REFERENCES users(id)");
  }
} catch (error) {
  console.error("Migration error:", error);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Logging middleware
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
  });

  // Auth Routes (Simplified for demo)
  app.post("/api/auth/login", (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username) return res.status(400).json({ error: "Username required" });
      
      let user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
      if (!user) {
        const id = crypto.randomUUID();
        db.prepare("INSERT INTO users (id, username, password) VALUES (?, ?, ?)").run(id, username, password);
        user = { id, username };
      }
      res.json(user);
    } catch (error: any) {
      console.error("Login error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // API Routes
  app.get("/api/chats", (req, res) => {
    try {
      const userId = req.query.userId;
      if (!userId) return res.json([]);
      const chats = db.prepare("SELECT * FROM chats WHERE user_id = ? ORDER BY created_at DESC").all(userId);
      res.json(chats);
    } catch (error: any) {
      console.error("Fetch chats error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/chats", (req, res) => {
    try {
      const { id, title, userId } = req.body;
      db.prepare("INSERT INTO chats (id, title, user_id) VALUES (?, ?, ?)").run(id, title, userId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Create chat error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // File Routes
  app.get("/api/files", (req, res) => {
    try {
      const userId = req.query.userId;
      if (!userId) return res.json([]);
      const files = db.prepare("SELECT id, name, mime_type, size, created_at FROM files WHERE user_id = ? ORDER BY created_at DESC").all(userId);
      res.json(files);
    } catch (error: any) {
      console.error("Fetch files error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/files", (req, res) => {
    try {
      const { id, name, mimeType, data, size, userId } = req.body;
      db.prepare("INSERT INTO files (id, name, mime_type, data, size, user_id) VALUES (?, ?, ?, ?, ?, ?)").run(id, name, mimeType, data, size, userId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Upload file error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/files/:id", (req, res) => {
    try {
      const file = db.prepare("SELECT * FROM files WHERE id = ?").get(req.params.id);
      if (!file) return res.status(404).json({ error: "File not found" });
      res.json(file);
    } catch (error: any) {
      console.error("Get file error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/files/:id", (req, res) => {
    try {
      db.prepare("DELETE FROM files WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Delete file error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/chats/:id/messages", (req, res) => {
    try {
      const messages = db.prepare("SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC").all(req.params.id);
      res.json(messages);
    } catch (error: any) {
      console.error("Fetch messages error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/chats/:id/messages", (req, res) => {
    try {
      const { role, content } = req.body;
      db.prepare("INSERT INTO messages (chat_id, role, content) VALUES (?, ?, ?)").run(req.params.id, role, content);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Save message error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/chats/:id", (req, res) => {
    try {
      db.prepare("DELETE FROM messages WHERE chat_id = ?").run(req.params.id);
      db.prepare("DELETE FROM chats WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Delete chat error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Catch-all for API routes to prevent falling through to Vite SPA fallback
  app.all("/api/*", (req, res) => {
    res.status(404).json({ error: `API route ${req.method} ${req.url} not found` });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
