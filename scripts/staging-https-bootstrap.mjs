#!/usr/bin/env node
/**
 * Repeatable Ephemeral HTTPS Dev/Staging Bootstrap
 *
 * Spins up an isolated single-node HTTPS staging stack on https://localhost:<port>:
 *   - Ephemeral 2048-bit self-signed TLS cert+key in --work-dir/tls (never touches OS trust store)
 *   - Isolated SQLite database in --work-dir/staging.sqlite3 (never touches repo DB)
 *   - Ephemeral runtime DJANGO_SECRET_KEY in memory/env only
 *   - Django ASGI via uvicorn (DJANGO_SETTINGS_MODULE=config.settings.staging, DEBUG=False)
 *   - Vite web dev server (@vidyafloww/web)
 *   - Node.js HTTPS reverse proxy (/api, /admin, /ws -> uvicorn; everything else -> Vite)
 */

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const BACKEND_DIR = path.join(REPO_ROOT, "apps", "backend");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");

function printUsage() {
  console.log(
    [
      "Usage: node scripts/staging-https-bootstrap.mjs [options]",
      "",
      "Options:",
      "  --port=<port>            HTTPS proxy port (default: 3443)",
      "  --work-dir=<path>        Isolated working directory outside git repo",
      `                           (default: ${path.join(os.tmpdir(), "vidyafloww-ephemeral-staging")})`,
      "  --dev-password=<pass>    Password for acceptance seed accounts (or VF_STAGING_DEV_PASSWORD env)",
      "  --restricted-plan        Pass --restricted-plan to seed_browser_acceptance",
      "  --self-test              Run automated HTTPS health/auth/UI verification and exit",
      "  --help, -h               Show this help text",
    ].join("\n"),
  );
}

function parseCliArgs(argv) {
  const options = {
    port: 3443,
    workDir: path.join(os.tmpdir(), "vidyafloww-ephemeral-staging"),
    devPassword: process.env.VF_STAGING_DEV_PASSWORD || "",
    restrictedPlan: false,
    selfTest: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--restricted-plan") {
      options.restrictedPlan = true;
    } else if (arg === "--self-test") {
      options.selfTest = true;
    } else if (arg.startsWith("--port=")) {
      options.port = Number.parseInt(arg.slice("--port=".length), 10);
    } else if (arg === "--port" && i + 1 < argv.length) {
      options.port = Number.parseInt(argv[++i], 10);
    } else if (arg.startsWith("--work-dir=")) {
      options.workDir = arg.slice("--work-dir=".length);
    } else if (arg === "--work-dir" && i + 1 < argv.length) {
      options.workDir = argv[++i];
    } else if (arg.startsWith("--dev-password=")) {
      options.devPassword = arg.slice("--dev-password=".length);
    } else if (arg === "--dev-password" && i + 1 < argv.length) {
      options.devPassword = argv[++i];
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return options;
}

function isPathInsideDir(candidatePath, parentDir) {
  const resolvedCandidate = path.resolve(candidatePath);
  const resolvedParent = path.resolve(parentDir);
  const normalize = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
  const c = normalize(resolvedCandidate);
  const p = normalize(resolvedParent);
  return c === p || c.startsWith(p + path.sep);
}

function resolvePythonExecutable() {
  const candidates =
    process.platform === "win32"
      ? [
          path.join(BACKEND_DIR, ".venv", "Scripts", "python.exe"),
          "python",
        ]
      : [
          path.join(BACKEND_DIR, ".venv", "bin", "python"),
          "python3",
          "python",
        ];

  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) && !fs.existsSync(candidate)) {
      continue;
    }
    const check = spawnSync(candidate, ["--version"], { encoding: "utf8" });
    if (check.status === 0) {
      return candidate;
    }
  }
  throw new Error("Could not locate Python executable in apps/backend/.venv or PATH.");
}

function resolveOpensslExecutable() {
  const candidates = ["openssl"];
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
      "C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe",
    );
  }

  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) && !fs.existsSync(candidate)) {
      continue;
    }
    const check = spawnSync(candidate, ["version"], { encoding: "utf8" });
    if (check.status === 0) {
      return candidate;
    }
  }
  throw new Error(
    "Could not locate openssl in PATH or C:\\Program Files\\Git\\usr\\bin\\openssl.exe.",
  );
}

function generateEphemeralTlsCert(opensslExe, tlsDir) {
  fs.mkdirSync(tlsDir, { recursive: true });
  const configPath = path.join(tlsDir, "openssl.cnf");
  const keyPath = path.join(tlsDir, "localhost.key");
  const certPath = path.join(tlsDir, "localhost.crt");

  const opensslConfig = [
    "[req]",
    "default_bits = 2048",
    "prompt = no",
    "default_md = sha256",
    "x509_extensions = v3_req",
    "distinguished_name = dn",
    "",
    "[dn]",
    "CN = localhost",
    "",
    "[v3_req]",
    "subjectAltName = @alt_names",
    "basicConstraints = CA:FALSE",
    "keyUsage = digitalSignature, keyEncipherment",
    "extendedKeyUsage = serverAuth",
    "",
    "[alt_names]",
    "DNS.1 = localhost",
    "IP.1 = 127.0.0.1",
    "IP.2 = ::1",
    "",
  ].join("\n");

  fs.writeFileSync(configPath, opensslConfig, "utf8");

  const result = spawnSync(
    opensslExe,
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "1",
      "-config",
      configPath,
      "-extensions",
      "v3_req",
    ],
    { encoding: "utf8" },
  );

  if (result.status !== 0) {
    throw new Error(`OpenSSL cert generation failed: ${result.stderr || result.stdout}`);
  }

  return {
    keyPath,
    certPath,
    key: fs.readFileSync(keyPath, "utf8"),
    cert: fs.readFileSync(certPath, "utf8"),
  };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("Failed to allocate ephemeral port.")));
        return;
      }
      const { port } = address;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

function runCommandSync(command, args, { cwd, env, label }) {
  console.log(`[bootstrap] Running ${label}...`);
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? "unknown"}.`);
  }
}

function isBackendPath(urlPath) {
  const pathname = (urlPath || "/").split("?")[0];
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/ws" ||
    pathname.startsWith("/ws/")
  );
}

function createHttpsProxyServer({ key, cert, port, apiPort, vitePort }) {
  const handleHttp = (clientReq, clientRes) => {
    const toBackend = isBackendPath(clientReq.url);
    const targetPort = toBackend ? apiPort : vitePort;

    const headers = { ...clientReq.headers };
    if (toBackend) {
      headers["x-forwarded-proto"] = "https";
      headers["x-forwarded-host"] = clientReq.headers.host || `localhost:${port}`;
      headers["x-forwarded-for"] = clientReq.socket.remoteAddress || "127.0.0.1";
    }

    const proxyReq = http.request(
      {
        hostname: "127.0.0.1",
        port: targetPort,
        path: clientReq.url,
        method: clientReq.method,
        headers,
      },
      (proxyRes) => {
        clientRes.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(clientRes);
      },
    );

    proxyReq.on("error", (err) => {
      if (!clientRes.headersSent) {
        clientRes.writeHead(502, { "content-type": "application/json" });
      }
      clientRes.end(JSON.stringify({ error: "Upstream proxy error", detail: err.message }));
    });

    clientReq.pipe(proxyReq);
  };

  const handleUpgrade = (req, socket, head) => {
    const toBackend = isBackendPath(req.url);
    const targetPort = toBackend ? apiPort : vitePort;

    const upstreamSocket = net.connect(targetPort, "127.0.0.1", () => {
      const reqHeaders = [];
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) reqHeaders.push(`${k}: ${item}`);
        } else {
          reqHeaders.push(`${k}: ${v}`);
        }
      }
      if (toBackend) {
        reqHeaders.push("x-forwarded-proto: https");
        reqHeaders.push(`x-forwarded-host: ${req.headers.host || `localhost:${port}`}`);
      }
      upstreamSocket.write(
        `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${reqHeaders.join("\r\n")}\r\n\r\n`,
      );
      if (head && head.length > 0) {
        upstreamSocket.write(head);
      }
      upstreamSocket.pipe(socket);
      socket.pipe(upstreamSocket);
    });

    upstreamSocket.on("error", () => socket.destroy());
    socket.on("error", () => upstreamSocket.destroy());
  };

  const serverV4 = https.createServer({ key, cert }, handleHttp);
  serverV4.on("upgrade", handleUpgrade);

  const serverV6 = https.createServer({ key, cert }, handleHttp);
  serverV6.on("upgrade", handleUpgrade);

  return { serverV4, serverV6 };
}

function listenServer(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

async function waitForHttpReady(url, child, name, timeoutMs = 45000) {
  const startedAt = Date.now();
  let lastError = "Not started";

  while (Date.now() - startedAt < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`${name} exited prematurely with code ${child.exitCode}.`);
    }

    try {
      const status = await new Promise((resolve, reject) => {
        const req = http.get(url, (res) => {
          res.resume();
          resolve(res.statusCode || 0);
        });
        req.setTimeout(2000, () => req.destroy(new Error("Request timeout")));
        req.on("error", reject);
      });

      if (status >= 200 && status < 400) {
        return;
      }
      lastError = `HTTP ${status}`;
    } catch (err) {
      lastError = err.message;
    }

    await new Promise((r) => setTimeout(r, 400));
  }

  throw new Error(`Timed out waiting for ${name} at ${url} (${lastError}).`);
}

function httpsRequestJsonOrText({ port, method = "GET", reqPath, headers = {}, body = null, ca }) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "localhost",
        port,
        path: reqPath,
        method,
        headers,
        ca,
        rejectUnauthorized: true,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (body !== null) {
      req.write(body);
    }
    req.end();
  });
}

async function runSelfTest({ port, cert, devPassword }) {
  console.log(`[self-test] Verifying GET https://localhost:${port}/api/v1/health/ ...`);
  const healthRes = await httpsRequestJsonOrText({
    port,
    method: "GET",
    reqPath: "/api/v1/health/",
    ca: cert,
  });
  if (healthRes.statusCode !== 200) {
    throw new Error(`Health check failed: expected 200, got ${healthRes.statusCode}: ${healthRes.body}`);
  }
  const healthJson = JSON.parse(healthRes.body);
  if (healthJson.status !== "ok" || healthJson.database !== "ok" || healthJson.cache !== "ok") {
    throw new Error(`Unexpected health payload: ${healthRes.body}`);
  }
  console.log(`[self-test] PASS /api/v1/health/ -> ${healthRes.statusCode} ${healthRes.body}`);

  console.log(`[self-test] Verifying POST https://localhost:${port}/api/v1/auth/login/ ...`);
  const loginPayload = JSON.stringify({
    identifier: "acc.principal@acceptance.vidyafloww.local",
    password: devPassword,
  });
  const loginRes = await httpsRequestJsonOrText({
    port,
    method: "POST",
    reqPath: "/api/v1/auth/login/",
    headers: {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(loginPayload),
    },
    body: loginPayload,
    ca: cert,
  });
  if (loginRes.statusCode !== 200) {
    throw new Error(`Login failed: expected 200, got ${loginRes.statusCode}: ${loginRes.body}`);
  }
  const loginJson = JSON.parse(loginRes.body);
  if (!loginJson.success || !loginJson.access_token) {
    throw new Error("Login response missing access_token or success=true.");
  }
  const setCookies = loginRes.headers["set-cookie"] || [];
  const refreshCookie = setCookies.find((c) => c.startsWith("vidyafloww_refresh="));
  if (!refreshCookie) {
    throw new Error(`Missing vidyafloww_refresh Set-Cookie header. Got: ${JSON.stringify(setCookies)}`);
  }
  if (!/;\s*Secure\b/i.test(refreshCookie)) {
    throw new Error(`Expected Secure attribute on vidyafloww_refresh cookie, got: ${refreshCookie}`);
  }
  if (!/;\s*HttpOnly\b/i.test(refreshCookie)) {
    throw new Error(`Expected HttpOnly attribute on vidyafloww_refresh cookie, got: ${refreshCookie}`);
  }
  console.log("[self-test] PASS /api/v1/auth/login/ -> 200 with Secure + HttpOnly vidyafloww_refresh cookie");

  console.log(`[self-test] Verifying GET https://localhost:${port}/login ...`);
  const uiRes = await httpsRequestJsonOrText({
    port,
    method: "GET",
    reqPath: "/login",
    headers: { accept: "text/html" },
    ca: cert,
  });
  if (uiRes.statusCode !== 200) {
    throw new Error(`Frontend /login failed: expected 200, got ${uiRes.statusCode}`);
  }
  const contentType = String(uiRes.headers["content-type"] || "");
  if (!contentType.includes("text/html") || !/<html/i.test(uiRes.body)) {
    throw new Error(`Expected HTML response from /login, got content-type=${contentType}`);
  }
  console.log(`[self-test] PASS /login -> ${uiRes.statusCode} (${contentType})`);
}

function terminateChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      if (child.exitCode === null) {
        if (process.platform === "win32" && child.pid) {
          spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        } else {
          child.kill("SIGKILL");
        }
      }
      resolve();
    }, 2500);

    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });

    child.kill("SIGTERM");
  });
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    process.exit(0);
  }

  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    console.error(`Invalid --port value: ${options.port}`);
    process.exit(1);
  }

  const devPassword = (options.devPassword || "").trim();
  if (!devPassword) {
    console.error(
      "Error: --dev-password=<password> or VF_STAGING_DEV_PASSWORD env var is required.",
    );
    process.exit(1);
  }

  const workDir = path.resolve(options.workDir);
  if (isPathInsideDir(workDir, REPO_ROOT)) {
    console.error(
      `Error: --work-dir (${workDir}) must be strictly outside the git repository (${REPO_ROOT}).`,
    );
    process.exit(1);
  }

  fs.mkdirSync(workDir, { recursive: true });
  const tlsDir = path.join(workDir, "tls");
  const sqlitePath = path.join(workDir, "staging.sqlite3");

  const pythonExe = resolvePythonExecutable();
  const opensslExe = resolveOpensslExecutable();
  console.log(`[bootstrap] Work directory: ${workDir}`);
  console.log(`[bootstrap] Generating ephemeral 2048-bit TLS certificate in ${tlsDir}...`);
  const tls = generateEphemeralTlsCert(opensslExe, tlsDir);

  const djangoSecretKey = crypto.randomBytes(32).toString("hex");
  const originLocalhost = `https://localhost:${options.port}`;
  const originLoopback = `https://127.0.0.1:${options.port}`;

  const stagingEnv = {
    ...process.env,
    DJANGO_SETTINGS_MODULE: "config.settings.staging",
    DJANGO_SECRET_KEY: djangoSecretKey,
    DJANGO_ALLOWED_HOSTS: "localhost,127.0.0.1",
    CORS_ALLOWED_ORIGINS: `${originLocalhost},${originLoopback}`,
    CSRF_TRUSTED_ORIGINS: `${originLocalhost},${originLoopback}`,
    USE_SQLITE: "true",
    USE_LOCMEM_CACHE: "true",
    VIDYAFLOWW_DEV_SQLITE_PATH: sqlitePath,
    SECURE_SSL_REDIRECT: "true",
    SESSION_COOKIE_SECURE: "true",
    CSRF_COOKIE_SECURE: "true",
    PYTHONUNBUFFERED: "1",
  };

  const managePy = path.join(BACKEND_DIR, "manage.py");
  runCommandSync(pythonExe, [managePy, "migrate", "--noinput"], {
    cwd: BACKEND_DIR,
    env: stagingEnv,
    label: "Django migrate (config.settings.staging)",
  });

  const seedArgs = [managePy, "seed_browser_acceptance", "--dev-password", devPassword];
  if (options.restrictedPlan) {
    seedArgs.push("--restricted-plan");
  }
  runCommandSync(pythonExe, seedArgs, {
    cwd: BACKEND_DIR,
    env: {
      ...stagingEnv,
      DJANGO_SETTINGS_MODULE: "config.settings.development",
    },
    label: "seed_browser_acceptance",
  });

  const apiPort = await getFreePort();
  const vitePort = await getFreePort();

  const children = [];
  let proxyServers = null;
  let shuttingDown = false;

  const cleanup = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (proxyServers) {
      await Promise.all([
        new Promise((r) => proxyServers.serverV4.close(() => r())),
        new Promise((r) => proxyServers.serverV6.close(() => r())),
      ]);
    }
    await Promise.all(children.map((c) => terminateChild(c)));
  };

  const handleSignal = async (signal) => {
    console.log(`\n[bootstrap] Received ${signal}; shutting down ephemeral staging stack...`);
    await cleanup();
    process.exit(0);
  };

  process.on("SIGINT", () => void handleSignal("SIGINT"));
  process.on("SIGTERM", () => void handleSignal("SIGTERM"));

  try {
    console.log(`[bootstrap] Starting Django ASGI (uvicorn) on 127.0.0.1:${apiPort}...`);
    const apiProc = spawn(
      pythonExe,
      [
        "-m",
        "uvicorn",
        "config.asgi:application",
        "--host",
        "127.0.0.1",
        "--port",
        String(apiPort),
        "--proxy-headers",
        "--forwarded-allow-ips",
        "127.0.0.1",
      ],
      {
        cwd: BACKEND_DIR,
        env: stagingEnv,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    children.push(apiProc);
    apiProc.stdout.on("data", (chunk) => process.stdout.write(`[api] ${chunk}`));
    apiProc.stderr.on("data", (chunk) => process.stderr.write(`[api] ${chunk}`));

    console.log(`[bootstrap] Starting Vite dev server on 127.0.0.1:${vitePort}...`);
    const viteBin = path.join(WEB_DIR, "node_modules", "vite", "bin", "vite.js");
    const viteProc = fs.existsSync(viteBin)
      ? spawn(
          process.execPath,
          [viteBin, "--host", "127.0.0.1", "--port", String(vitePort), "--strictPort"],
          {
            cwd: WEB_DIR,
            env: { ...process.env, FORCE_COLOR: "0" },
            stdio: ["ignore", "pipe", "pipe"],
          },
        )
      : spawn(
          "pnpm",
          ["--filter", "@vidyafloww/web", "dev", "--port", String(vitePort), "--host", "127.0.0.1"],
          {
            cwd: REPO_ROOT,
            shell: process.platform === "win32",
            env: { ...process.env, FORCE_COLOR: "0" },
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
    children.push(viteProc);
    viteProc.stdout.on("data", (chunk) => process.stdout.write(`[web] ${chunk}`));
    viteProc.stderr.on("data", (chunk) => process.stderr.write(`[web] ${chunk}`));

    await Promise.all([
      waitForHttpReady(`http://127.0.0.1:${apiPort}/api/v1/health/`, apiProc, "uvicorn"),
      waitForHttpReady(`http://127.0.0.1:${vitePort}/`, viteProc, "vite"),
    ]);

    proxyServers = createHttpsProxyServer({
      key: tls.key,
      cert: tls.cert,
      port: options.port,
      apiPort,
      vitePort,
    });

    await listenServer(proxyServers.serverV4, options.port, "127.0.0.1");
    try {
      await listenServer(proxyServers.serverV6, options.port, "::1");
    } catch {
      // IPv6 loopback optional if disabled on host
    }

    console.log(`[bootstrap] Ephemeral HTTPS staging proxy listening on ${originLocalhost}`);
    console.log(`[bootstrap] SQLite DB: ${sqlitePath}`);
    console.log(`[bootstrap] TLS Cert:  ${tls.certPath}`);

    if (options.selfTest) {
      await runSelfTest({
        port: options.port,
        cert: tls.cert,
        devPassword,
      });
      await cleanup();
      console.log("[bootstrap] Self-test completed successfully.");
      process.exit(0);
    }

    // Keep alive while child processes run
    await new Promise((_, reject) => {
      for (const child of children) {
        child.once("exit", (code) => {
          if (!shuttingDown) {
            reject(new Error(`Child process exited unexpectedly with code ${code ?? "unknown"}.`));
          }
        });
      }
    });
  } catch (err) {
    console.error(`[bootstrap] Error: ${err.message}`);
    await cleanup();
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[bootstrap] Fatal error: ${err.message}`);
  process.exit(1);
});
