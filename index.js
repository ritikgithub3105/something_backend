// backend/index.js
import express from "express";
import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2"; // ✅ added for DB connection test

import slots from "./routes/slots.js";
import bookings from "./routes/bookings.js";
import sameDayWorkshops from "./routes/samedayWorkshops.js"; // ✅ make sure file exists

dotenv.config();

// __dirname fix for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

/* ------------------- Environment ------------------- */
const PORT = process.env.PORT || 4000;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",");
const TRUST_PROXY = process.env.TRUST_PROXY === "true";
const ALLOW_CREDENTIALS = process.env.ALLOW_CREDENTIALS === "true";

/* ------------------- Trust proxy ------------------- */
if (TRUST_PROXY) app.set("trust proxy", 1);

/* ------------------- Security middlewares ------------------- */
app.use(helmet());

/* ------------------- CORS Configuration ------------------- */
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // allow curl/postman requests
    const trimmedOrigins = ALLOWED_ORIGINS.map((o) => o.trim());
    if (trimmedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("CORS policy: Origin not allowed"));
  },
  credentials: ALLOW_CREDENTIALS,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
  optionsSuccessStatus: 204,
  maxAge: 600,
};
app.use(cors(corsOptions));

/* ------------------- Static Files ------------------- */
app.use(
  "/uploads",
  express.static(path.join(__dirname, "public", "uploads"), { maxAge: "1d" })
);

/* ------------------- Body Parser ------------------- */
app.use(express.json());

/* ------------------- HTTP Logging ------------------- */
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

/* ------------------- Disable HTTP caching ------------------- */
app.set("etag", false);
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  next();
});

/* ------------------- Mount API Routes ------------------- */
app.use("/api/slots", slots);
app.use("/api/bookings", bookings);
app.use("/api/workshops", sameDayWorkshops);

/* ------------------- Health Check ------------------- */
app.get("/health", (_req, res) => res.json({ ok: true }));

/* ------------------- Root endpoint ------------------- */
app.get("/", (_req, res) => res.json({ status: "API online", env: process.env.NODE_ENV }));

/* ------------------- Global Error Handler ------------------- */
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err && /CORS policy: Origin not allowed/.test(err.message)) {
    return res.status(403).json({ error: "Origin not allowed by CORS policy" });
  }

  console.error(err && err.stack ? err.stack : err);
  res.status(err && err.status ? err.status : 500).json({
    error: err && err.message ? err.message : "Internal Server Error",
  });
});

/* ------------------- DB Connection Check ------------------- */
const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
});

db.connect((err) => {
  if (err) {
    console.error("❌ Database connection failed:", err.message);
  } else {
    console.log("✅ Database connection successful!");
  }
});

/* ------------------- Start Server ------------------- */
app.listen(PORT, () => {
  console.log(`✅ API running on http://localhost:${PORT} (ENV=${process.env.NODE_ENV || "development"})`);
});
