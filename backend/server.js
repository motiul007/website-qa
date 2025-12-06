require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
const { Queue } = require("bullmq");
const Redis = require("ioredis");

const app = express();
app.use(express.json());
app.use(cors());

// --- DATABASE CONNECTION ---
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// --- REDIS + BULLMQ QUEUE ---
const redis = new Redis(process.env.REDIS_URL);
const queue = new Queue("scrape", { connection: redis });

// --- API: CREATE TASK ---
app.post("/tasks", async (req, res) => {
  const { url, question } = req.body;

  if (!url || !question) {
    return res.status(400).json({ error: "URL and question required" });
  }

  // Insert into DB
  const result = await pool.query(
    `INSERT INTO tasks (url, question, status) VALUES ($1, $2, 'queued') RETURNING *`,
    [url, question]
  );

  const task = result.rows[0];

  // Add job to queue
  await queue.add("scrape-job", {
    taskId: task.id,
    url,
    question,
  });

  res.json({ id: task.id });
});

// --- API: GET TASK STATUS ---
app.get("/tasks/:id", async (req, res) => {
  const result = await pool.query(`SELECT * FROM tasks WHERE id = $1`, [
    req.params.id,
  ]);

  res.json(result.rows[0]);
});

app.listen(4000, () => console.log("Backend running on port 4000"));
