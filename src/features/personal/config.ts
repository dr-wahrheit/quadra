import { z } from "zod";
const configSchema = z.object({
  auth: z.object({ user_pool_id: z.string(), user_pool_client_id: z.string() }),
  data: z.object({ url: z.string().url() }),
});
const generated = import.meta.glob("/amplify_outputs.json", { eager: true, import: "default" });

export function personalConfig() {
  const result = configSchema.safeParse(generated["/amplify_outputs.json"]);
  return result.success ? result.data : null;
}
