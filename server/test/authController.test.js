import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../src/models/User.js";
import {
  login,
  register,
  requestPasswordReset,
  resetPassword
} from "../src/controllers/authController.js";
import { requireAuth } from "../src/auth/jwt.js";

process.env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters";

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    cookies: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    cookie(name, value, options) {
      this.cookies[name] = { value, options };
      return this;
    },
    clearCookie(name, options) {
      this.clearedCookie = { name, options };
      return this;
    }
  };
}

test("register creates a bcrypt hash and returns an authentication cookie", async (t) => {
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  let createdUser;
  t.after(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
  });

  User.findOne = () => ({ select: async () => null });
  User.create = async (user) => {
    createdUser = user;
    return { ...user, id: "local-user-id" };
  };
  const response = createResponse();

  await register(
    {
      body: {
        username: "starter_user",
        email: "starter@example.com",
        password: "a-long-test-password"
      }
    },
    response,
    (error) => {
      throw error;
    }
  );

  assert.equal(response.statusCode, 201);
  assert.notEqual(createdUser.passwordHash, "a-long-test-password");
  assert.equal(await bcrypt.compare("a-long-test-password", createdUser.passwordHash), true);
  assert.equal(response.body.user.username, "starter_user");
  assert.equal("passwordHash" in response.body.user, false);
  assert.equal(
    jwt.verify(response.cookies.auth_token.value, process.env.JWT_SECRET).sub,
    "local-user-id"
  );
  assert.equal(response.cookies.auth_token.options.httpOnly, true);
});

test("login normalizes identifiers, rejects wrong passwords, and authenticates a valid password", async (t) => {
  const originalFindOne = User.findOne;
  t.after(() => {
    User.findOne = originalFindOne;
  });

  const user = {
    id: "local-user-id",
    username: "starter_user",
    name: "starter_user",
    email: "starter@example.com",
    passwordHash: await bcrypt.hash("correct-password", 4)
  };
  let query;
  User.findOne = (filter) => {
    query = filter;
    return { select: async () => user };
  };
  const response = createResponse();

  await login(
    { body: { identifier: "STARTER@EXAMPLE.COM", password: "wrong-password" } },
    response,
    (error) => {
      throw error;
    }
  );

  assert.deepEqual(query.$or, [
    { username: "starter@example.com" },
    { localEmail: "starter@example.com" }
  ]);
  assert.equal(response.statusCode, 401);
  assert.equal(response.cookies.auth_token, undefined);

  const successfulResponse = createResponse();
  await login(
    { body: { identifier: "STARTER_USER", password: "correct-password" } },
    successfulResponse,
    (error) => {
      throw error;
    }
  );

  assert.deepEqual(query.$or, [
    { username: "starter_user" },
    { localEmail: "starter_user" }
  ]);
  assert.equal(successfulResponse.statusCode, 200);
  assert.equal(successfulResponse.body.user.username, "starter_user");
  assert.ok(successfulResponse.cookies.auth_token);
});

test("register rejects malformed usernames before querying MongoDB", async (t) => {
  const originalFindOne = User.findOne;
  t.after(() => {
    User.findOne = originalFindOne;
  });
  User.findOne = () => {
    throw new Error("Database should not be queried for invalid input");
  };
  const response = createResponse();

  await register(
    { body: { username: "not valid", email: "person@example.com", password: "a-long-test-password" } },
    response,
    (error) => {
      throw error;
    }
  );

  assert.equal(response.statusCode, 400);
});

test("password reset requests return the same response for unknown local accounts", async (t) => {
  const originalFindOne = User.findOne;
  const smtpEnvironment = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "SMTP_FROM"
  ];
  const originalEnvironment = Object.fromEntries(
    smtpEnvironment.map((name) => [name, process.env[name]])
  );
  t.after(() => {
    User.findOne = originalFindOne;
    for (const name of smtpEnvironment) {
      if (originalEnvironment[name] === undefined) delete process.env[name];
      else process.env[name] = originalEnvironment[name];
    }
  });
  for (const name of smtpEnvironment) process.env[name] = `test-${name}`;
  let filter;
  User.findOne = (query) => {
    filter = query;
    return { select: async () => null };
  };
  const response = createResponse();

  await requestPasswordReset({ body: { email: " Person@Example.com " } }, response, (error) => {
    throw error;
  });

  assert.deepEqual(filter, { localEmail: "person@example.com" });
  assert.equal(response.statusCode, 200);
  assert.match(response.body.message, /If an account exists/);
});

test("password reset consumes a valid token, changes the hash, and revokes existing sessions", async (t) => {
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  t.after(() => {
    User.findOneAndUpdate = originalFindOneAndUpdate;
  });
  const token = "a".repeat(64);
  let filter;
  let update;
  User.findOneAndUpdate = async (query, changes, options) => {
    filter = query;
    update = changes;
    assert.equal(options.returnDocument, "after");
    return { id: "local-user-id" };
  };
  const response = createResponse();

  await resetPassword(
    { body: { token, password: "a-new-long-password" } },
    response,
    (error) => {
      throw error;
    }
  );

  assert.equal(
    filter.passwordResetTokenHash,
    createHash("sha256").update(token).digest("hex")
  );
  assert.ok(filter.passwordResetExpiresAt.$gt instanceof Date);
  assert.equal(
    await bcrypt.compare("a-new-long-password", update.$set.passwordHash),
    true
  );
  assert.deepEqual(update.$unset, {
    passwordResetTokenHash: 1,
    passwordResetExpiresAt: 1
  });
  assert.deepEqual(update.$inc, { tokenVersion: 1 });
  assert.equal(response.clearedCookie.name, "auth_token");
  assert.equal(response.statusCode, 200);
});

test("password reset rejects expired or already-used tokens", async (t) => {
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  t.after(() => {
    User.findOneAndUpdate = originalFindOneAndUpdate;
  });
  User.findOneAndUpdate = async () => null;
  const response = createResponse();

  await resetPassword(
    { body: { token: "b".repeat(64), password: "a-new-long-password" } },
    response,
    (error) => {
      throw error;
    }
  );

  assert.equal(response.statusCode, 400);
  assert.match(response.body.message, /invalid or has expired/);
});

test("password reset revokes previously issued authentication tokens", async (t) => {
  const originalFindById = User.findById;
  t.after(() => {
    User.findById = originalFindById;
  });
  User.findById = () => ({
    select: async () => ({ id: "local-user-id", tokenVersion: 1 })
  });
  const response = createResponse();
  const token = jwt.sign(
    { sub: "local-user-id", ver: 0 },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
  let nextCalled = false;

  await requireAuth(
    { cookies: { auth_token: token } },
    response,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 401);
  assert.equal(response.clearedCookie.name, "auth_token");
});
