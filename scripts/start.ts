import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateAuthEnvironment } from "../packages/repository/auth.ts";
import { configuredOrigin } from "../packages/repository/origin.ts";

process.env.NODE_ENV = "production";
validateAuthEnvironment();
const publicOrigin = configuredOrigin();
if (!publicOrigin)
  throw Error(
    "Set APP_ORIGIN to the public HTTPS dashboard URL. On Render, use a Web Service; Private Services have no public URL.",
  );
process.env.APP_ORIGIN = publicOrigin;
if (
  !process.env.RANKFACTORY_DATA ||
  !path.isAbsolute(process.env.RANKFACTORY_DATA)
)
  throw Error("An absolute persistent RANKFACTORY_DATA path is required");
const root = fileURLToPath(new URL("../", import.meta.url));
const port = process.env.PORT ?? "3000";
if (!/^\d+$/.test(port) || +port < 1 || +port > 65535)
  throw Error("Invalid PORT");
const commands = [
  ["--import", "tsx", "apps/worker/main.ts"],
  [
    "apps/dashboard/node_modules/next/dist/bin/next",
    "start",
    "apps/dashboard",
    "--hostname",
    "0.0.0.0",
    "--port",
    port,
  ],
];
const children = commands.map((args) =>
  spawn(process.execPath, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  }),
);
let stopping = false;
const stop = (code: number) => {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  children.forEach((c) => {
    if (c.exitCode === null) c.kill("SIGTERM");
  });
  const timer = setTimeout(() => {
    children.forEach((c) => {
      if (c.exitCode === null) c.kill("SIGKILL");
    });
  }, 10000);
  timer.unref();
};
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () => stop(0));
children.forEach((c) => {
  c.on("error", (e) => {
    console.error(e.message);
    stop(1);
  });
  c.on("exit", (code) => {
    if (!stopping) stop(code === 0 ? 1 : (code ?? 1));
  });
});
