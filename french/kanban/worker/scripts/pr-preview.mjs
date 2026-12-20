import { execFileSync } from "node:child_process";
import { lstat, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const worker = "s-t-miller-pr";
const marker = "<!-- s-t-miller-pr-preview -->";
const wrangler = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));

function required(name, pattern = /./) {
  const value = process.env[name];
  if (!value || !pattern.test(value)) throw new Error(`Set ${name} before running this workflow.`);
  return value;
}

async function request(url, token, options = {}) {
  const { allowMissing, headers, ...init } = options;
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...headers },
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (allowMissing && response.status === 404) return null;
  const body = await response.text();
  if (!response.ok) throw new Error(`${init.method || "GET"} ${url} returned HTTP ${response.status}: ${body}`);
  return body ? JSON.parse(body) : null;
}

function github(endpoint, { method, body } = {}) {
  const repo = required("GITHUB_REPOSITORY", /^[\w.-]+\/[\w.-]+$/);
  return request(`https://api.github.com/repos/${repo}/${endpoint}`, required("GITHUB_TOKEN"), {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
}

async function cloudflare(endpoint, options) {
  const accountId = required("CLOUDFLARE_ACCOUNT_ID", /^[a-f0-9]{32}$/i);
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/workers/${worker}/previews${endpoint}`;
  const payload = await request(url, required("CLOUDFLARE_API_TOKEN"), options);
  if (payload && payload.success !== true) throw new Error(`Cloudflare rejected ${url}: ${JSON.stringify(payload.errors)}`);
  return payload;
}

function prNumber(value) {
  const number = Number(value);
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(number)) {
    throw new Error("Invalid pull request number.");
  }
  return number;
}

async function updateComment(number, content, { updateOnly = false } = {}) {
  for (let page = 1; ; page++) {
    const comments = await github(`issues/${number}/comments?per_page=100&page=${page}`);
    const existing = comments.find((comment) =>
      comment.user?.login === "github-actions[bot]" && comment.body?.startsWith(marker));
    const updatedAt = new Intl.DateTimeFormat("en-NZ", {
      timeZone: "Pacific/Auckland",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "short",
    }).format(new Date());
    const body = `${marker}\n${content}\n\nLast updated: ${updatedAt}`;
    if (existing) {
      await github(`issues/comments/${existing.id}`, { method: "PATCH", body: { body } });
      return;
    }
    if (comments.length < 100) {
      if (!updateOnly) await github(`issues/${number}/comments`, { method: "POST", body: { body } });
      return;
    }
  }
}

async function deletePreview(number) {
  for (let attempt = 1; ; attempt++) {
    try {
      await cloudflare(`/pr-${number}`, { method: "DELETE", allowMissing: true });
      return;
    } catch (error) {
      if (attempt === 4) throw error;
      await delay(1000 * 2 ** (attempt - 1));
    }
  }
}

async function cleanClosed(number) {
  const pr = await github(`pulls/${number}`);
  if (pr.state !== "closed") return;
  await deletePreview(number);
  await updateComment(number, "The preview and its test data were removed when this pull request closed.", { updateOnly: true });
}

async function validateFiles(directory) {
  if (!(await lstat(directory)).isDirectory()) throw new Error("Expected an artifact directory.");
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await validateFiles(file);
    else if (!entry.isFile()) throw new Error(`Unexpected file type in artifact: ${file}`);
  }
}

async function deploy() {
  const bundle = path.resolve(required("PREVIEW_BUNDLE_DIR"));
  const site = path.join(bundle, "site");
  const modules = path.resolve(required("PREVIEW_WORKER_DIR"));
  await Promise.all([validateFiles(bundle), validateFiles(modules)]);
  const moduleFiles = (await readdir(modules)).sort();
  if (moduleFiles.join(",") !== "index.js,index_bg.wasm,preview.mjs") {
    throw new Error("Unexpected modules in the preview Worker artifact.");
  }

  const metadataPath = path.join(bundle, "metadata.json");
  const metadataFile = await lstat(metadataPath);
  if (!metadataFile.isFile() || metadataFile.size > 4096) throw new Error("Invalid preview metadata file.");
  const metadata = JSON.parse(await readFile(metadataPath, "utf8"));
  const number = prNumber(metadata.number);
  const pr = await github(`pulls/${number}`);
  const runSha = required("PREVIEW_RUN_HEAD_SHA", /^[a-f0-9]{40}$/);
  if (
    metadata.head_sha !== runSha ||
    pr.head.repo?.id !== Number(required("PREVIEW_RUN_HEAD_REPO_ID", /^\d+$/)) ||
    pr.head.ref !== required("PREVIEW_RUN_HEAD_BRANCH")
  ) throw new Error("The artifact does not match the triggering workflow and pull request.");
  if (pr.state === "closed") {
    await cleanClosed(number);
    return;
  }
  if (pr.head.sha !== runSha) {
    console.log(`Skipping a superseded preview build for PR #${number}.`);
    return;
  }

  for (const app of ["french", "quiz", "kanban"]) {
    if (!(await lstat(path.join(site, app, "index.html"))).isFile()) {
      throw new Error(`Missing ${app}/index.html in the preview site.`);
    }
  }
  await writeFile(path.join(site, "_headers"), "/*\n  X-Robots-Tag: noindex\n", { flag: "wx" });
  const config = path.join(modules, "wrangler.json");
  await writeFile(config, JSON.stringify({
    name: worker,
    main: "preview.mjs",
    compatibility_date: "2026-12-11",
    workers_dev: false,
    preview_urls: true,
    no_bundle: true,
    rules: [{ type: "ESModule", globs: ["**/*.js"], fallthrough: true }],
    assets: {
      directory: site,
      binding: "ASSETS",
      run_worker_first: ["/kanban/api/*", "/kanban/agent-api/*"],
    },
    migrations: [{ tag: "v1", new_sqlite_classes: ["Board"] }],
    previews: {
      durable_objects: { bindings: [{ name: "BOARD", class_name: "Board" }] },
      vars: {
        KANBAN_PREVIEW: "1",
        PREVIEW_ACCESS_TEAM: required("PREVIEW_ACCESS_TEAM", /^[a-z0-9-]+$/),
        PREVIEW_ACCESS_AUD: required("PREVIEW_ACCESS_AUD", /^[a-f0-9]{64}$/i),
        KANBAN_AGENT_ADMIN_EMAIL: required("PREVIEW_KANBAN_ADMIN_EMAIL", /^[^\s@]+@[^\s@]+$/),
      },
    },
  }), { flag: "wx" });

  // Wrangler can print progress to stdout even with --json. Its output file
  // contains one structured record per event, including the stable preview URL.
  const outputDir = await mkdtemp(path.join(tmpdir(), "pr-preview-"));
  const outputFile = path.join(outputDir, "events.jsonl");
  const previewName = `pr-${number}`;
  let url;
  try {
    execFileSync(process.execPath, [
      wrangler, "preview", "--config", config, "--name", previewName,
      "--ignore-base-config", "--tag", runSha,
    ], {
      cwd: modules,
      env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: outputFile },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const output = await readFile(outputFile, "utf8");
    const previews = output.trim().split("\n").map(line => JSON.parse(line))
      .filter(event => event.type === "preview" && event.worker_name === worker && event.preview_name === previewName);
    if (previews.length !== 1 || !previews[0].preview_urls?.length) {
      throw new Error(`Wrangler did not report a unique URL for ${previewName}.`);
    }
    url = new URL(previews[0].preview_urls[0]);
  } finally {
    await rm(outputDir, { recursive: true, force: true });
  }
  if (url.protocol !== "https:" || !/^pr-\d+-s-t-miller-pr\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname) ||
      !url.hostname.startsWith(`pr-${number}-`)) {
    throw new Error("Cloudflare did not return a workers.dev URL for this PR preview.");
  }

  const current = await github(`pulls/${number}`);
  if (current.state !== "open") {
    await cleanClosed(number);
    return;
  }
  if (current.head.sha !== runSha) return;
  await updateComment(number, [
    "Cloudflare preview",
    "",
    `- [French app](${new URL("/french/", url)})`,
    `- [Quiz](${new URL("/quiz/", url)})`,
    `- [Kanban board](${new URL("/kanban/", url)})`,
    "",
    `Built from \`${runSha.slice(0, 12)}\`. The Kanban database belongs to this PR and is deleted on close.`,
  ].join("\n"));
}

async function sweep() {
  const previews = [];
  for (let page = 1; ; page++) {
    const result = await cloudflare(`?page=${page}&per_page=100`, { allowMissing: true });
    if (!result) return;
    previews.push(...result.result);
    if (result.result.length < 100) break;
  }

  const failures = [];
  for (const preview of previews) {
    const match = /^pr-([1-9]\d*)$/.exec(preview.name);
    if (!match) continue;
    try {
      await cleanClosed(prNumber(match[1]));
    } catch (error) {
      failures.push(error);
      console.error(error.message);
    }
  }
  if (failures.length) throw new AggregateError(failures, "Some previews could not be cleaned up.");
}

switch (process.argv[2]) {
  case "deploy": await deploy(); break;
  case "close": await cleanClosed(prNumber(required("PR_NUMBER"))); break;
  case "sweep": await sweep(); break;
  default: throw new Error("Use deploy, close, or sweep.");
}
