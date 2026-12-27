import { apiHandler } from "@/lib/api-handler";
import { updateUserSchema } from "@/lib/validations/admin";
import { updateUser } from "@/services/user.service";

export const PATCH = apiHandler(
  "users:manage",
  async (request, ctx: RouteContext<"/api/users/[id]">, user) => {
    const { id } = await ctx.params;
    return updateUser(user, id, updateUserSchema.parse(await request.json()));
  },
);
