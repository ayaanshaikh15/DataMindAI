import { Router } from "express";
import passport from "passport";
import { requireAuth } from "../auth/jwt.js";
import {
  getCurrentUser,
  login,
  logout,
  register,
  requestPasswordReset,
  resetPassword
} from "../controllers/authController.js";
import { googleCallback } from "../controllers/googleAuthController.js";

const router = Router();
const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
const googleAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

function requireGoogleAuth(_req, res, next) {
  if (!googleAuthConfigured) {
    return res.status(503).json({ message: "Google sign-in is not configured" });
  }
  next();
}

router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);

router.get(
  "/google",
  requireGoogleAuth,
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
    state: true
  })
);

router.get(
  "/google/callback",
  requireGoogleAuth,
  passport.authenticate("google", {
    session: false,
    failureRedirect: `${clientUrl}/?auth=failed`
  }),
  googleCallback
);

router.get("/me", requireAuth, getCurrentUser);
router.post("/logout", logout);

export default router;
