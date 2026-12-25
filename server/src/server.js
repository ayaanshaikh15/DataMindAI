import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import session from "express-session";
import mongoose from "mongoose";
import MongoStore from "connect-mongo";
import authRouter from "./routes/auth.js";
import notesRouter from "./routes/notes.js";
import { configurePassport } from "./auth/passport.js";
import dns from "dns";
dns.setServers([
  "8.8.8.8",
  "8.8.4.4"
]);
const app = express();
const port = Number(process.env.PORT) || 5000;
const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(cors({ origin: clientUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
});

async function start() {
  const requiredEnvironment = [
    "MONGODB_URI",
    "JWT_SECRET"
  ];
  const missingEnvironment = requiredEnvironment.filter((name) => !process.env[name]);
  if (missingEnvironment.length) {
    throw new Error(`Missing required environment variables: ${missingEnvironment.join(", ")}`);
  }
  if (process.env.JWT_SECRET.length < 32 || process.env.SESSION_SECRET.length < 32) {
    throw new Error("JWT_SECRET and SESSION_SECRET must each be at least 32 characters long.");
  }
  if (Boolean(process.env.GOOGLE_CLIENT_ID) !== Boolean(process.env.GOOGLE_CLIENT_SECRET)) {
    throw new Error("Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.");
  }
  const googleAuthConfigured = Boolean(process.env.GOOGLE_CLIENT_ID);
  if (googleAuthConfigured && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is required when Google sign-in is enabled.");
  }
  if (googleAuthConfigured && process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters long.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const passport = configurePassport();
  if (googleAuthConfigured) {
    app.use(
      session({
        name: "oauth.sid",
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        store: MongoStore.create({
          client: mongoose.connection.getClient(),
          ttl: 10 * 60
        }),
        cookie: {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 10 * 60 * 1000
        }
      })
    );
  }
  app.use(passport.initialize());
  app.use("/api/auth", authRouter);
  app.use("/api/notes", notesRouter);
  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  });

  app.listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start API:", error.message);
  process.exitCode = 1;
});
