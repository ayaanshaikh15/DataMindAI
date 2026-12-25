import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const authCookieName = "auth_token";
const authTokenMaxAge = 7 * 24 * 60 * 60 * 1000;
export const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/"
};

export function setAuthCookie(res, user) {
  const token = jwt.sign(
    { sub: user.id, ver: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "7d" }
  );
  res.cookie(authCookieName, token, {
    ...authCookieOptions,
    maxAge: authTokenMaxAge
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(authCookieName, authCookieOptions);
}

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[authCookieName];
  if (!token) {
    return res.status(401).json({ message: "Authentication required" });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    clearAuthCookie(res);
    return res.status(401).json({ message: "Invalid or expired authentication token" });
  }

  if (typeof payload === "string" || typeof payload.sub !== "string") {
    clearAuthCookie(res);
    return res.status(401).json({ message: "Invalid authentication token" });
  }

  try {
    const user = await User.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, name: true, email: true, picture: true, tokenVersion: true }
    });
    if (!user) {
      clearAuthCookie(res);
      return res.status(401).json({ message: "User no longer exists" });
    }
    if ((payload.ver || 0) !== (user.tokenVersion || 0)) {
      clearAuthCookie(res);
      return res.status(401).json({ message: "Authentication token has been revoked" });
    }
    req.authUser = user;
    next();
  } catch (error) {
    next(error);
  }
}
