import { createClient } from "@supabase/supabase-js";
import { createHandler } from "./handler.js";
import { checkReadiness } from "../_shared/readiness.js";
// Only probe while closed, never insert or consume a rate-limit bucket.
if ((Deno.env.get("SUBMISSION_MODE") || "disabled") === "disabled") {
  void checkReadiness((name) => Deno.env.get(name), createClient).then(
    (report) => console.info(JSON.stringify(report)),
  );
}
Deno.serve(
  createHandler({ env: (name: string) => Deno.env.get(name), createClient }),
);
