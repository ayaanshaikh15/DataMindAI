import assert from "node:assert/strict";
import { test } from "node:test";
import PrismaSessionStore from "../src/auth/PrismaSessionStore.js";

test("Prisma session store saves and reads session data", async () => {
  const records = new Map();
  const prisma = {
    oAuthSession: {
      deleteMany: async () => ({ count: 0 }),
      upsert: async ({ create }) => records.set(create.sid, create),
      findUnique: async ({ where }) => records.get(where.sid) ?? null
    }
  };
  const store = new PrismaSessionStore(prisma);
  const sessionData = { cookie: { expires: new Date(Date.now() + 60_000) }, state: "oauth" };

  await new Promise((resolve, reject) => {
    store.set("session-id", sessionData, (error) => error ? reject(error) : resolve());
  });
  const savedSession = await new Promise((resolve, reject) => {
    store.get("session-id", (error, value) => error ? reject(error) : resolve(value));
  });

  assert.deepEqual(savedSession, JSON.parse(JSON.stringify(sessionData)));
});

test("Prisma session store removes expired sessions", async () => {
  let deletedSessionId;
  const prisma = {
    oAuthSession: {
      findUnique: async () => ({ sid: "expired-id", data: {}, expires: new Date(0) }),
      deleteMany: async ({ where }) => {
        deletedSessionId = where.sid;
      }
    }
  };
  const store = new PrismaSessionStore(prisma);

  const sessionData = await new Promise((resolve, reject) => {
    store.get("expired-id", (error, value) => error ? reject(error) : resolve(value));
  });

  assert.equal(sessionData, null);
  assert.equal(deletedSessionId, "expired-id");
});
