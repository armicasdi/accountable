import { execFile, spawn } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = { ...process.env };
const children = new Set();
const windows = process.platform === "win32";
const venv = resolve(root, ".venv", windows ? "Scripts" : "bin");
const python = resolve(venv, windows ? "python.exe" : "python");
const prettierPaths = [
  "frontend",
  ".codex/hooks.json",
  ".codex/hooks",
  "eslint.config.mjs",
  "lefthook.yml",
  "scripts/run.mjs",
];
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
    throw new Error(
      `Missing ${path}. Run the setup command in docs/STATUS.md.`,
    );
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
    throw new Error(
      "Missing .venv Python. Run the setup command in docs/STATUS.md.",
    );
  }
}

function pythonTool(name, args) {
  const executable = resolve(venv, windows ? name + ".exe" : name);
  if (!existsSync(executable)) {
    throw new Error(`Missing ${name}. Run uv sync --locked.`);
  }
  return run(executable, args);
}

async function copyWorktree(destination) {
  const { stdout } = await promisify(execFile)(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root },
  );
  // Keep Git's ignore semantics while retaining real filenames for scanner rules.
  for (const path of new Set(stdout.split("\0"))) {
    if (!path) continue;
    const source = resolve(root, path);
    const info = lstatSync(source, { throwIfNoEntry: false });
    if (!info?.isFile()) continue;
    const target = resolve(destination, path);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }
}

async function scanWorktree() {
  const snapshot = await mkdtemp(resolve(tmpdir(), "accountable-gitleaks-"));
  try {
    await copyWorktree(snapshot);
    return await scanSecrets(["dir", snapshot]);
  } finally {
    await rm(snapshot, { recursive: true, force: true });
  }
}

function scanSecrets(args) {
  return run("gitleaks", [
    ...args,
    "--redact",
    "--no-banner",
    "--verbose",
  ]).catch((error) => {
    if (error.code === "ENOENT") {
      throw new Error(
        "Missing Gitleaks. Install it on PATH as described in docs/STATUS.md.",
      );
    }
    throw error;
  });
}

function prettier(mode) {
  return nodeScript("node_modules/prettier/bin/prettier.cjs", [
    mode,
    ...prettierPaths,
  ]);
}

function lintAndTypeChecks() {
  return [
    [
      "Frontend lint (ESLint)",
      () =>
        nodeScript("node_modules/eslint/bin/eslint.js", [
          "frontend",
          "--max-warnings",
          "0",
        ]),
    ],
    ["Backend lint (Ruff)", () => pythonTool("ruff", ["check", "backend"])],
    [
      "Frontend types (tsc)",
      () =>
        nodeScript("node_modules/typescript/bin/tsc", [
          "--project",
          "frontend",
        ]),
    ],
    ["Backend types (ty)", () => pythonTool("ty", ["check", "backend"])],
  ];
}

const stagedSecrets = [
  "Secrets in the Git index (Gitleaks)",
  () => scanSecrets(["git", "--staged", "."]),
];

async function runChecks(quick) {
  return runSteps([
    ["Frontend formatting (Prettier)", () => prettier("--check")],
    [
      "Backend formatting (Ruff)",
      () => pythonTool("ruff", ["format", "--check", "backend"]),
    ],
    ...lintAndTypeChecks(),
    [
      "Secrets in Git history (Gitleaks)",
      () => scanSecrets(["git", "--log-opts=--all HEAD", "."]),
    ],
    stagedSecrets,
    ["Secrets in the working tree (Gitleaks)", scanWorktree],
    [
      "Tests",
      () =>
        run(process.execPath, [
          process.env.npm_execpath,
          "test",
          ...(quick ? ["--", "--quick"] : []),
        ]),
    ],
  ]);
}

async function runTests(quick) {
  const suites = [
    [
      "Backend unit tests (pytest)",
      () => {
        requirePython();
        return run(python, [
          "-m",
          "pytest",
          "--cov",
          "--cov-report=term-missing",
        ]);
      },
    ],
    [
      "Frontend unit tests (Vitest)",
      () =>
        nodeScript("node_modules/vitest/vitest.mjs", [
          "run",
          "--root",
          "frontend",
          "--coverage",
        ]),
    ],
  ];
  if (!quick) {
    suites.push([
      "End-to-end tests (Playwright)",
      () => nodeScript("node_modules/@playwright/test/cli.js", ["test"]),
    ]);
  }
  return runSteps(suites);
}

async function runSteps(steps) {
  let failed = false;
  for (const [name, step] of steps) {
    if (interrupted) break;
    console.log(`\n--- ${name} ---`);
    try {
      const code = await step();
      if (code !== 0) {
        console.error(`${name} exited with code ${code}.`);
        failed = true;
      } else {
        console.log(`${name} passed.`);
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
  const quick = process.argv.includes("--quick");
  if (command === "check") {
    process.exitCode = await runChecks(quick);
  } else if (command === "pre-commit") {
    process.exitCode = await runSteps([...lintAndTypeChecks(), stagedSecrets]);
  } else if (command === "format:python") {
    const files = process.argv.slice(3);
    if (files.length) {
      process.exitCode = await pythonTool("ruff", ["format", "--", ...files]);
    }
  } else if (command === "format") {
    process.exitCode = await runSteps([
      ["Frontend formatting (Prettier)", () => prettier("--write")],
      [
        "Backend formatting (Ruff)",
        () => pythonTool("ruff", ["format", "backend"]),
      ],
    ]);
  } else if (command === "dev" || command === "e2e") {
    requirePython();
    if (command === "e2e") {
      testDirectory = mkdtempSync(resolve(tmpdir(), "accountable-e2e-"));
      env.ACCOUNTABLE_DB = resolve(testDirectory, "browser.sqlite3");
    }
    const frontend = nodeScript("node_modules/vite/bin/vite.js", [
      "frontend",
      "--port",
      env.ACCOUNTABLE_WEB_PORT ?? "5173",
    ]);
    const backend = run(python, [
      "-m",
      "uvicorn",
      "backend.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      env.ACCOUNTABLE_API_PORT ?? "8000",
    ]);
    const services = [frontend, backend];
    try {
      process.exitCode = await Promise.race(services);
    } finally {
      stop();
      await Promise.allSettled(services);
    }
  } else if (command === "test") {
    process.exitCode = await runTests(quick);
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
      rmSync(resolve(testDirectory, "browser.sqlite3" + suffix), {
        force: true,
      });
    }
    rmdirSync(testDirectory);
  }
}
