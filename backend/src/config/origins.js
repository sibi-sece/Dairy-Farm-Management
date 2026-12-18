const defaultOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://dairy-farm-management-orpin.vercel.app",
];

export const allowedOrigins = new Set([
  ...defaultOrigins,
  ...(process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim())
    : []),
]);

export function isTrustedOrigin(origin) {
  return !origin || allowedOrigins.has(origin);
}
