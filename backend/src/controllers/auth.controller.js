import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import Admin, { PRIMARY_ADMIN_ID } from "../models/Admin.js";
import AuthSession from "../models/AuthSession.js";
import {
  findAuthenticatedSession,
  getSessionCookieOptions,
  hashSessionToken,
  readSessionCookie,
  SESSION_COOKIE_NAME,
} from "../middleware/auth.middleware.js";
import {
  normalizeLoginInput,
  validateAdminSetupInput,
} from "../utils/authValidation.js";

const SESSION_DURATION_MS = 60 * 60 * 1000;
const PASSWORD_HASH_ROUNDS = 12;
const INVALID_CREDENTIALS_MESSAGE = "Invalid email/username or password.";
let dummyPasswordHashPromise;

export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: "Too many login attempts. Please try again later." },
});

export const setupRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many setup attempts. Please try again later." },
});

function serializeAdmin(admin) {
  return {
    id: admin._id,
    name: admin.name,
    email: admin.email,
    username: admin.username,
  };
}

async function createSession(admin, response) {
  const token = randomBytes(32).toString("hex");
  const csrfToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await AuthSession.create({
    tokenHash: hashSessionToken(token),
    adminId: admin._id,
    csrfToken,
    expiresAt,
  });

  response.cookie(SESSION_COOKIE_NAME, token, {
    ...getSessionCookieOptions(),
    expires: expiresAt,
  });

  return csrfToken;
}

function clearSessionCookie(response) {
  response.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
}

function getDummyPasswordHash() {
  if (!dummyPasswordHashPromise) {
    dummyPasswordHashPromise = bcrypt.hash(
      randomBytes(32).toString("hex"),
      PASSWORD_HASH_ROUNDS,
    );
  }
  return dummyPasswordHashPromise;
}

export async function getSession(request, response) {
  const authenticatedSession = await findAuthenticatedSession(request);
  if (!authenticatedSession) {
    if (readSessionCookie(request)) {
      response.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
    }
    response.json({
      authenticated: false,
      setupRequired: !(await Admin.exists({ _id: PRIMARY_ADMIN_ID })),
    });
    return;
  }

  response.json({
    authenticated: true,
    user: serializeAdmin(authenticatedSession.admin),
    csrfToken: authenticatedSession.session.csrfToken,
    setupRequired: false,
  });
}

export async function setupAdmin(request, response) {
  if (await Admin.exists({})) {
    response.status(409).json({
      message: "Initial Admin setup is already complete.",
    });
    return;
  }

  const { errors, values } = validateAdminSetupInput(request.body);
  if (!values) {
    response.status(400).json({
      message: "Please correct the highlighted fields.",
      errors,
    });
    return;
  }

  const passwordHash = await bcrypt.hash(values.password, PASSWORD_HASH_ROUNDS);

  try {
    const admin = await Admin.create({
      _id: PRIMARY_ADMIN_ID,
      name: values.name,
      email: values.email,
      username: values.username,
      passwordHash,
    });
    const csrfToken = await createSession(admin, response);

    response.status(201).json({
      user: serializeAdmin(admin),
      csrfToken,
    });
  } catch (error) {
    if (error?.code === 11000) {
      response.status(409).json({
        message: "Initial Admin setup is already complete.",
      });
      return;
    }
    throw error;
  }
}

export async function login(request, response) {
  const credentials = normalizeLoginInput(request.body);
  if (!credentials) {
    response.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
    return;
  }

  const admin = await Admin.findOne({
    $or: [
      { email: credentials.identifier },
      { username: credentials.identifier },
    ],
  }).select("+passwordHash");

  const passwordHash = admin?.passwordHash ?? (await getDummyPasswordHash());
  const passwordMatches = await bcrypt.compare(
    credentials.password,
    passwordHash,
  );
  if (!admin || !passwordMatches) {
    response.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
    return;
  }

  const csrfToken = await createSession(admin, response);
  response.json({
    user: serializeAdmin(admin),
    csrfToken,
  });
}

export async function logout(request, response) {
  const token = readSessionCookie(request);
  if (token) {
    await AuthSession.deleteOne({
      tokenHash: hashSessionToken(token),
    });
  }

  clearSessionCookie(response);
  response.status(204).end();
}
