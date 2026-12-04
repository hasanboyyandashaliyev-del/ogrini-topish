import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

function loadEnvFile() {
  const envPath = resolve(root, ".env");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

loadEnvFile();

const { APP_LOGIN, APP_PASSWORD, SESSION_SECRET } = process.env;
if (!APP_LOGIN || !APP_PASSWORD || !SESSION_SECRET) {
  throw new Error("APP_LOGIN, APP_PASSWORD va SESSION_SECRET .env yoki hosting sozlamalarida bo'lishi kerak.");
}
if (APP_PASSWORD.length < 8) {
  throw new Error("APP_PASSWORD kamida 8 belgidan iborat bo'lishi kerak.");
}
if (SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET kamida 32 belgidan iborat bo'lishi kerak.");
}

const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || "0.0.0.0";
const secureCookie = process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true";
const cookieName = "face-check-session";
const sessionLifetimeSeconds = 8 * 60 * 60;
const sessions = new Map();
const distDirectory = resolve(root, "dist");
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function secureEquals(received, expected) {
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return receivedBytes.length === expectedBytes.length && timingSafeEqual(receivedBytes, expectedBytes);
}

function sessionSignature(payload) {
  return createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
}

function createSessionToken() {
  const now = Date.now();
  for (const [id, expiresAt] of sessions) {
    if (expiresAt <= now) sessions.delete(id);
  }
  const session = {
    id: randomUUID(),
    expiresAt: now + sessionLifetimeSeconds * 1000,
  };
  sessions.set(session.id, session.expiresAt);
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sessionSignature(payload)}`;
}

function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map((part) => {
    const separator = part.indexOf("=");
    if (separator < 0) return ["", ""];
    return [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  }));
}

function getSession(request) {
  const token = parseCookies(request.headers.cookie)[cookieName];
  if (!token) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  const expectedSignature = Buffer.from(sessionSignature(payload));
  const receivedSignature = Buffer.from(signature);
  if (expectedSignature.length !== receivedSignature.length ||
      !timingSafeEqual(expectedSignature, receivedSignature)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.id || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) {
      sessions.delete(session.id);
      return null;
    }
    return sessions.get(session.id) === session.expiresAt ? session : null;
  } catch {
    return null;
  }
}

function sendJson(response, status, body, headers = {}) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 4096) throw new Error("So'rov juda katta.");
  }
  return JSON.parse(body);
}

function setSessionCookie(response, token, maxAge = sessionLifetimeSeconds) {
  const secure = secureCookie ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`,
  );
}

async function serveFile(response, filePath, method = "GET") {
  try {
    const contents = await readFile(filePath);
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(method === "HEAD" ? undefined : contents);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendJson(response, 404, { error: "Fayl topilmadi." });
      return;
    }
    throw error;
  }
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const { pathname } = url;
  const session = getSession(request);
  const authenticated = Boolean(session);
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (process.env.NODE_ENV === "production") {
    response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  if (pathname === "/api/session" && request.method === "GET") {
    sendJson(response, 200, { authenticated });
    return;
  }

  if (pathname === "/api/login" && request.method === "POST") {
    let credentials;
    try {
      credentials = await readJsonBody(request);
    } catch {
      sendJson(response, 400, { error: "Login ma'lumotlari noto'g'ri yuborildi." });
      return;
    }
    const validLogin = typeof credentials.login === "string" && secureEquals(credentials.login, APP_LOGIN);
    const validPassword = typeof credentials.password === "string" && secureEquals(credentials.password, APP_PASSWORD);
    if (!validLogin || !validPassword) {
      sendJson(response, 401, { error: "Login yoki parol noto'g'ri." });
      return;
    }
    setSessionCookie(response, createSessionToken());
    sendJson(response, 200, { authenticated: true });
    return;
  }

  if (pathname === "/api/logout" && request.method === "POST") {
    if (session) sessions.delete(session.id);
    setSessionCookie(response, "", 0);
    sendJson(response, 200, { authenticated: false });
    return;
  }

  if (pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "API yo'li topilmadi." });
    return;
  }

  if (!["GET", "HEAD"].includes(request.method)) {
    sendJson(response, 405, { error: "Ushbu so'rov usuli qo'llab-quvvatlanmaydi." });
    return;
  }

  if (pathname === "/") {
    if (authenticated) {
      response.writeHead(302, { Location: "/app", "Cache-Control": "no-store" });
      response.end();
      return;
    }
    await serveFile(response, resolve(root, "login.html"), request.method);
    return;
  }

  if (pathname === "/app" || pathname === "/app/") {
    if (!authenticated) {
      response.writeHead(302, { Location: "/", "Cache-Control": "no-store" });
      response.end();
      return;
    }
    await serveFile(response, resolve(distDirectory, "index.html"), request.method);
    return;
  }

  if (!pathname.startsWith("/assets/")) {
    sendJson(response, 404, { error: "Sahifa topilmadi." });
    return;
  }
  if (!authenticated) {
    sendJson(response, 401, { error: "Tizimga kiring." });
    return;
  }
  const assetPath = resolve(distDirectory, `.${decodeURIComponent(pathname)}`);
  if (!assetPath.startsWith(`${distDirectory}${sep}`)) {
    sendJson(response, 400, { error: "Fayl manzili noto'g'ri." });
    return;
  }
  await serveFile(response, assetPath, request.method);
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error("Server so'rovni bajara olmadi:", error);
    if (!response.headersSent) sendJson(response, 500, { error: "Server xatosi." });
    else response.destroy();
  });
});

server.listen(port, host, () => {
  console.log(`Face Check server ${host}:${port} manzilida ishga tushdi.`);
});
