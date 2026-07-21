const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const mysql = require("mysql2/promise");
require("dotenv").config();

const app = express();
const uploadsDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(uploadsDir));

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => cb(null, Date.now() + "-" + Math.round(Math.random() * 1e9) + path.extname(file.originalname)),
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });
const uploadFields = upload.fields([{ name: "avatar", maxCount: 1 }, { name: "attachment", maxCount: 1 }]);

const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "taskflow",
});

const SELECT = "SELECT id, title, description, assigned_user AS assignedUser, avatar, due_date AS dueDate, status, attachment FROM tasks";

function validate({ title, assignedUser }) {
  if (!title?.trim()) return "Task title is required.";
  if (!assignedUser?.trim()) return "Assigned user is required.";
}

function removeFile(urlPath) {
  if (!urlPath) return;
  const filePath = path.join(uploadsDir, path.basename(urlPath));
  fs.unlink(filePath, () => {});
}

async function save(req, res, isEdit) {
  const error = validate(req.body);
  if (error) return res.status(422).json({ error });

  const { title, description, assignedUser, dueDate, status, removeAvatar, removeAttachment } = req.body;
  const newAvatar = req.files?.avatar?.[0] ? "/uploads/" + req.files.avatar[0].filename : null;
  const newAttachment = req.files?.attachment?.[0] ? "/uploads/" + req.files.attachment[0].filename : null;

  try {
    let avatar = newAvatar;
    let attachment = newAttachment;

    if (isEdit) {
      const [[existing]] = await db.query("SELECT avatar, attachment FROM tasks WHERE id=?", [req.params.id]);
      if (!existing) return res.status(404).json({ error: "Task not found." });

      if (!newAvatar) avatar = removeAvatar === "true" ? null : existing.avatar;
      if (!newAttachment) attachment = removeAttachment === "true" ? null : existing.attachment;

      if (newAvatar && existing.avatar) removeFile(existing.avatar);
      if (removeAvatar === "true" && !newAvatar) removeFile(existing.avatar);
      if (newAttachment && existing.attachment) removeFile(existing.attachment);
      if (removeAttachment === "true" && !newAttachment) removeFile(existing.attachment);

      const [r] = await db.query(
        "UPDATE tasks SET title=?, description=?, assigned_user=?, avatar=?, due_date=?, status=?, attachment=? WHERE id=?",
        [title.trim(), description || "", assignedUser.trim(), avatar, dueDate || null, status || "Pending", attachment, req.params.id]
      );
      if (!r.affectedRows) return res.status(404).json({ error: "Task not found." });

      const [[task]] = await db.query(`${SELECT} WHERE id=?`, [req.params.id]);
      return res.json(task);
    }

    const [r] = await db.query(
      "INSERT INTO tasks (title, description, assigned_user, avatar, due_date, status, attachment) VALUES (?,?,?,?,?,?,?)",
      [title.trim(), description || "", assignedUser.trim(), avatar, dueDate || null, status || "Pending", attachment]
    );
    const [[task]] = await db.query(`${SELECT} WHERE id=?`, [r.insertId]);
    res.status(201).json(task);
  } catch {
    res.status(500).json({ error: "Something went wrong." });
  }
}

app.get("/api/tasks", async (req, res) => {
  try {
    const [rows] = await db.query(`${SELECT} ORDER BY due_date`);
    res.json(rows);
  } catch {
    res.status(500).json({ error: "Failed to load tasks." });
  }
});

app.post("/api/tasks", uploadFields, (req, res) => save(req, res, false));
app.put("/api/tasks/:id", uploadFields, (req, res) => save(req, res, true));

app.delete("/api/tasks/:id", async (req, res) => {
  try {
    const [[existing]] = await db.query("SELECT avatar, attachment FROM tasks WHERE id=?", [req.params.id]);
    if (!existing) return res.status(404).json({ error: "Task not found." });

    const [r] = await db.query("DELETE FROM tasks WHERE id=?", [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: "Task not found." });

    removeFile(existing.avatar);
    removeFile(existing.attachment);
    res.json({ id: Number(req.params.id) });
  } catch {
    res.status(500).json({ error: "Failed to delete task." });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`TaskFlow running at http://localhost:${PORT}`));
