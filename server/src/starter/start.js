import session from "express-session";
import authRouter from "../routes/auth.js";
import notesRouter from "../routes/notes.js";
import { configurePassport } from "../auth/passport.js";
import prisma from "../db.js";
import PrismaSessionStore from "../auth/PrismaSessionStore.js";

export async function start(app) {
  const requiredEnvironment = [
    "DATABASE_URL",
    "JWT_SECRET"
  ];
const missingEnvironment = requiredEnvironment.filter((name) => !process.env[name]);
  if (missingEnvironment.length) {
    throw new Error(`Missing required environment variables: ${missingEnvironment.join(", ")}`);
  }
  if (process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters long.");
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

  await prisma.$connect();
const passport = configurePassport();
  if (googleAuthConfigured) {
    app.use(
      session({
        name: "oauth.sid",
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        store: new PrismaSessionStore(prisma),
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

  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}
