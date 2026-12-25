import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import prisma from "./db.js";
import { start } from "./starter/start.js";
const app = express();
const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(cors({ origin: clientUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

start(app).catch((error) => {
  console.error("Failed to start API:", error.message);
  process.exitCode = 1;
});
