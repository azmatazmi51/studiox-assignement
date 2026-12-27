import { isManagement } from "@/lib/access";
import { apiHandler } from "@/lib/api-handler";
import { listFactories } from "@/services/factory.service";

export const GET = apiHandler("signed-in", async (_request, _ctx: unknown, user) => {
  const factories = await listFactories();
  return isManagement(user)
    ? factories
    : factories.filter(({ id }) => user.factories.some((own) => own.id === id));
});
