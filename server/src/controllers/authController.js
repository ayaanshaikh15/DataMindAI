import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import User from "../models/User.js";
import { clearAuthCookie, setAuthCookie } from "../auth/jwt.js";
import { isEmailConfigured, sendPasswordResetEmail } from "../auth/email.js";

const usernamePattern = /^[a-z0-9_]{3,30}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordMinLength = 12;
const passwordMaxBytes = 72;
const passwordResetTokenLifetimeMs = 60 * 60 * 1000;

function hashResetToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username || null,
    name: user.name,
    email: user.email,
    picture: user.picture
  };
}

function isDuplicateKeyError(error) {
  return error?.code === "P2002";
}

export async function register(req, res, next) {
  const { username, email, password } = req.body ?? {};
  if (
    typeof username !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    return res.status(400).json({ message: "Username, email, and password are required" });
  }

  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();
  if (!usernamePattern.test(normalizedUsername)) {
    return res.status(400).json({
      message: "Username must be 3-30 characters and use only letters, numbers, or underscores"
    });
  }
  if (normalizedEmail.length > 254 || !emailPattern.test(normalizedEmail)) {
    return res.status(400).json({ message: "Enter a valid email address" });
  }
  if (
    Array.from(password).length < passwordMinLength ||
    Buffer.byteLength(password, "utf8") > passwordMaxBytes
  ) {
    return res.status(400).json({
      message: `Password must be at least ${passwordMinLength} characters and no more than ${passwordMaxBytes} UTF-8 bytes`
    });
  }

  try {
    const existingUser = await User.findFirst({
      where: {
        OR: [{ username: normalizedUsername }, { localEmail: normalizedEmail }]
      },
      select: { id: true }
    });
    if (existingUser) {
      return res.status(409).json({ message: "Username or email is already in use" });
    }

    const user = await User.create({
      data: {
        username: normalizedUsername,
        name: normalizedUsername,
        email: normalizedEmail,
        localEmail: normalizedEmail,
        passwordHash: await bcrypt.hash(password, 12)
      }
    });

    setAuthCookie(res, user);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({ message: "Username or email is already in use" });
    }
    next(error);
  }
}

export async function login(req, res, next) {
  const { identifier, password } = req.body ?? {};
  if (typeof identifier !== "string" || typeof password !== "string") {
    return res.status(400).json({ message: "Username/email and password are required" });
  }
  if (Buffer.byteLength(password, "utf8") > passwordMaxBytes) {
    return res.status(401).json({ message: "Invalid username/email or password" });
  }

  try {
    const normalizedIdentifier = identifier.trim().toLowerCase();
    const user = await User.findFirst({
      where: {
        OR: [
          { username: normalizedIdentifier },
          { localEmail: normalizedIdentifier }
        ]
      },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        picture: true,
        tokenVersion: true,
        passwordHash: true
      }
    });

    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid username/email or password" });
    }

    setAuthCookie(res, user);
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
}

export async function requestPasswordReset(req, res, next) {
  const { email } = req.body ?? {};
  if (typeof email !== "string" || email.trim().length > 254 || !emailPattern.test(email.trim())) {
    return res.status(400).json({ message: "Enter a valid email address" });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: "Password reset email is not configured" });
  }

  try {
    const user = await User.findUnique({
      where: { localEmail: email.trim().toLowerCase() },
      select: { id: true, localEmail: true }
    });
    if (user) {
      const token = randomBytes(32).toString("hex");
      await User.update({
        where: { id: user.id },
        data: {
          passwordResetTokenHash: hashResetToken(token),
          passwordResetExpiresAt: new Date(Date.now() + passwordResetTokenLifetimeMs)
        }
      });

      const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
      const resetUrl = new URL("/", clientUrl);
      resetUrl.searchParams.set("resetToken", token);
      try {
        await sendPasswordResetEmail(user.localEmail, resetUrl.toString());
      } catch (error) {
        await User.update({
          where: { id: user.id },
          data: { passwordResetTokenHash: null, passwordResetExpiresAt: null }
        });
        throw error;
      }
    }

    res.json({
      message: "If an account exists for that email, password reset instructions have been sent."
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  const { token, password } = req.body ?? {};
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token) ||
    typeof password !== "string" ||
    Array.from(password).length < passwordMinLength ||
    Buffer.byteLength(password, "utf8") > passwordMaxBytes
  ) {
    return res.status(400).json({
      message: `Enter a valid reset link and a password of at least ${passwordMinLength} characters and no more than ${passwordMaxBytes} UTF-8 bytes`
    });
  }

  try {
    const result = await User.updateMany({
      where: {
        passwordResetTokenHash: hashResetToken(token),
        passwordResetExpiresAt: { gt: new Date() }
      },
      data: {
        passwordHash: await bcrypt.hash(password, 12),
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
        tokenVersion: { increment: 1 }
      }
    });
    if (result.count === 0) {
      return res.status(400).json({ message: "This password reset link is invalid or has expired" });
    }

    clearAuthCookie(res);
    res.json({ message: "Password reset successfully. Sign in with your new password." });
  } catch (error) {
    next(error);
  }
}

export function getCurrentUser(req, res) {
  res.json(publicUser(req.authUser));
}

export function logout(_req, res) {
  clearAuthCookie(res);
  res.status(204).end();
}
