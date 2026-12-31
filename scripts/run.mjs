import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = { ...process.env };
const children = new Set();
const windows = process.platform === "win32";
const python = resolve(root, ".venv", windows ? "Scripts/python.exe" : "bin/python");
let testDirectory;
let interrupted = false;

function run(command, args) {
  const child = spawn(command, args, { cwd: root, env, stdio: "inherit" });
  children.add(child);
  return new Promise((done, fail) => {
    child.once("error", (error) => {
      children.delete(child);
      fail(error);
    });
    child.once("exit", (code) => {
      children.delete(child);
      done(code ?? 1);
    });
  });
}

function nodeScript(path, args = []) {
  const entryPoint = resolve(root, path);
  if (!existsSync(entryPoint)) {
    throw new Error(`Missing ${path}. Run the setup command in docs/STATUS.md.`);
  }
  return run(process.execPath, [entryPoint, ...args]);
}

function stop() {
  for (const child of children) child.kill();
}

function interrupt() {
  interrupted = true;
  stop();
}

function requirePython() {
  if (!existsSync(python)) {
    throw new Error("Missing .venv Python. Run the setup command in docs/STATUS.md.");
  }
}

async function runTests() {
  const suites = [
    ["Backend unit tests (pytest)", () => {
      requirePython();
      return run(python, ["-m", "pytest"]);
    }],
    ["Frontend unit tests (Vitest)", () => nodeScript("node_modules/vitest/vitest.mjs", ["run", "--root", "frontend"])],
    ["End-to-end tests (Playwright)", () => nodeScript("node_modules/@playwright/test/cli.js", ["test"])],
  ];
  let failed = false;
  for (const [name, runSuite] of suites) {
    if (interrupted) break;
    console.log(`\n--- ${name} ---`);
    try {
      const code = await runSuite();
      if (code !== 0) {
        console.error(`${name} exited with code ${code}.`);
        failed = true;
      }
    } catch (error) {
      console.error(error.message);
      failed = true;
    }
  }
  return failed || interrupted ? 1 : 0;
}

process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);
try {
  const command = process.argv[2];
  if (command === "dev" || command === "e2e") {
    requirePython();
    if (command === "e2e") {
      testDirectory = mkdtempSync(resolve(tmpdir(), "accountable-e2e-"));
      env.ACCOUNTABLE_DB = resolve(testDirectory, "browser.sqlite3");
    }
    const frontend = nodeScript("node_modules/vite/bin/vite.js", ["frontend", "--port", env.ACCOUNTABLE_WEB_PORT ?? "5173"]);
    const backend = run(python, ["-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", env.ACCOUNTABLE_API_PORT ?? "8000"]);
    const services = [frontend, backend];
    try { process.exitCode = await Promise.race(services); }
    finally { stop(); await Promise.allSettled(services); }
  } else if (command === "test") {
    process.exitCode = await runTests();
  } else if (command === "seed") {
    requirePython();
    process.exitCode = await run(python, ["-m", "backend.seed"]);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  stop();
  if (testDirectory) {
    for (const suffix of ["", "-wal", "-shm", "-journal"]) {
      rmSync(resolve(testDirectory, "browser.sqlite3" + suffix), { force: true });
    }
    rmdirSync(testDirectory);
  }
}
