import { apiHandler } from "@/lib/api-handler";

export const GET = apiHandler("signed-in", async (_request, _ctx: unknown, user) => user);
