import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import User from "../models/User.js";

export function configurePassport() {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return passport;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL:
          process.env.GOOGLE_CALLBACK_URL ||
          "http://localhost:5000/api/auth/google/callback",
        state: true
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const user = await User.upsert({
            where: { googleId: profile.id },
            create: {
              googleId: profile.id,
              name: profile.displayName || "Google user",
              email: profile.emails?.[0]?.value || "",
              picture: profile.photos?.[0]?.value || ""
            },
            update: {
              name: profile.displayName || "Google user",
              email: profile.emails?.[0]?.value || "",
              picture: profile.photos?.[0]?.value || ""
            }
          });
          done(null, user);
        } catch (error) {
          done(error);
        }
      }
    )
  );

  return passport;
}
