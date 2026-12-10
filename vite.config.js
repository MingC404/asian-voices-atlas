import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (key && !key.startsWith("sb_publishable_")) {
    throw new Error(
      "Unsafe frontend key type. Stop: use a Publishable Key only. No key value has been printed.",
    );
  }
  if (env.VITE_DATA_MODE && !["demo", "live"].includes(env.VITE_DATA_MODE)) {
    throw new Error("VITE_DATA_MODE must be demo or live.");
  }
  return {
    base: "/asian-voices-atlas/",
    build: {
      rollupOptions: { input: { main: "index.html", admin: "admin.html" } },
    },
  };
});
