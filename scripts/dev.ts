import { spawn } from "node:child_process";
import path from "node:path";
const env = {
  ...process.env,
  RANKFACTORY_DATA: path.resolve(process.env.RANKFACTORY_DATA ?? "data"),
  AUTH_MODE: process.env.AUTH_MODE ?? "development",
};
const children = [
  spawn(process.execPath, ["--import", "tsx", "apps/worker/main.ts"], {
    stdio: "inherit",
    env,
  }),
  spawn(
    process.execPath,
    [
      "apps/dashboard/node_modules/next/dist/bin/next",
      "dev",
      "apps/dashboard",
      "--webpack",
      "--hostname",
      "127.0.0.1",
      "--port",
      process.env.PORT ?? "3000",
    ],
    { stdio: "inherit", env },
  ),
];
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    children.forEach((c) => c.kill(signal));
  });
children.forEach((c) =>
  c.on("exit", (code) => {
    children.forEach((other) => {
      if (other !== c) other.kill();
    });
    process.exitCode = code ?? 0;
  }),
);
