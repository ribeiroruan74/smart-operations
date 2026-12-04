import "server-only";
import { env } from "@/lib/env";
import { localRepo } from "./local";
import { supabaseRepo } from "./supabase";
import type { Repo } from "./repo";

export function repo(): Repo {
  return env.dataProvider() === "supabase" ? supabaseRepo : localRepo;
}
export * from "./repo";
