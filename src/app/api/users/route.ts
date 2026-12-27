import { apiHandler } from "@/lib/api-handler";
import { createUserSchema } from "@/lib/validations/admin";
import { createUser, listUsers } from "@/services/user.service";

export const GET = apiHandler("users:manage", async (_request, _ctx: unknown, user) => listUsers(user));

export const POST = apiHandler("users:manage", async (request, _ctx: unknown, user) =>
  createUser(user, createUserSchema.parse(await request.json())),
);
