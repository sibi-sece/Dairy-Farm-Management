import { createHash, timingSafeEqual } from "node:crypto";
import { isTrustedOrigin } from "../config/origins.js";
import Admin from "../models/Admin.js";
import AuthSession from "../models/AuthSession.js";

export const SESSION_COOKIE_NAME = "dairy_farm_session";

export function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function getSessionCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "strict",
    path: "/api",
  };
}

export function readSessionCookie(request) {
  const cookieHeader = request.headers.cookie;

  if (!cookieHeader) {
    return null;
  }

  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0) {
      continue;
    }

    if (cookie.slice(0, separator).trim() === SESSION_COOKIE_NAME) {
      return cookie.slice(separator + 1).trim() || null;
    }
  }

  return null;
}

export async function findAuthenticatedSession(request) {
  const token = readSessionCookie(request);
  if (!token) {
    return null;
  }

  const session = await AuthSession.findOne({
    tokenHash: hashSessionToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!session) {
    return null;
  }

  const admin = await Admin.findById(session.adminId);
  if (!admin) {
    await AuthSession.deleteOne({ _id: session._id });
    return null;
  }

  return { admin, session };
}

export async function requireAdmin(request, response, next) {
  try {
    const authenticatedSession = await findAuthenticatedSession(request);
    if (!authenticatedSession) {
      if (readSessionCookie(request)) {
        response.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
      }
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    request.auth = authenticatedSession;
    next();
  } catch (error) {
    next(error);
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isValidCsrfToken(expectedToken, providedToken) {
  if (typeof expectedToken !== "string" || typeof providedToken !== "string") {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedToken, "utf8");
  const providedBuffer = Buffer.from(providedToken, "utf8");
  if (expectedBuffer.length !== providedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, providedBuffer);
}

export function requireCsrfToken(request, response, next) {
  if (SAFE_METHODS.has(request.method)) {
    next();
    return;
  }

  if (
    !isValidCsrfToken(
      request.auth?.session?.csrfToken,
      request.get("X-CSRF-Token"),
    )
  ) {
    response.status(403).json({ message: "Request verification failed." });
    return;
  }

  next();
}

export function requireTrustedOrigin(request, response, next) {
  if (!isTrustedOrigin(request.get("Origin"))) {
    response.status(403).json({ message: "Request origin is not allowed." });
    return;
  }

  next();
}
