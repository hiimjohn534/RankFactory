export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateAuthEnvironment } =
      await import("../../packages/repository/auth.ts");
    validateAuthEnvironment();
  }
}
