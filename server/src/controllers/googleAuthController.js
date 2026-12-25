import { setAuthCookie } from "../auth/jwt.js";

const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/"
};

export function googleCallback(req, res, next) {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("oauth.sid", sessionCookieOptions);
    setAuthCookie(res, req.user);
    res.redirect(clientUrl);
  });
}
