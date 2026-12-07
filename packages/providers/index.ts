import { generatePages } from "../research/index.ts";
import type { Site } from "../schemas/index.ts";
export interface Providers {
  ai: {
    generate(
      site: Site,
      replace: string[],
    ): Promise<ReturnType<typeof generatePages>>;
  };
  keywords: {
    research(
      term: string,
    ): Promise<{ term: string; volume: null; status: "fixture" }[]>;
  };
  hosting: {
    simulate(
      hash: string,
    ): Promise<{ simulated: true; hash: string; changes: 0 }>;
  };
  analytics: { read(): Promise<{ simulated: true; visits: 0 }> };
  notifications: {
    notify(message: string): Promise<{ simulated: true; message: string }>;
  };
}
export function providers(
  mode = process.env.PROVIDER_MODE ?? "mock",
): Providers {
  if (mode !== "mock")
    throw Error(
      "Live provider unavailable; explicit mock mode required. No fallback.",
    );
  return {
    ai: {
      async generate(site, replace) {
        if (process.env.MOCK_PROVIDER_FAIL === "1")
          throw Error("Injected mock provider failure");
        return generatePages(site, replace);
      },
    },
    keywords: {
      async research(term) {
        return [{ term, volume: null, status: "fixture" }];
      },
    },
    hosting: {
      async simulate(hash) {
        return { simulated: true, hash, changes: 0 };
      },
    },
    analytics: {
      async read() {
        return { simulated: true, visits: 0 };
      },
    },
    notifications: {
      async notify(message) {
        return { simulated: true, message };
      },
    },
  };
}
