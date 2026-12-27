/// <reference types="vite/client" />
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getOverview } from "@/app/api/dashboard/overview/route";
import { GET as getComparison } from "@/app/api/dashboard/factory-comparison/route";
import { GET as getFactory } from "@/app/api/factories/[id]/route";
import { GET as getFactories } from "@/app/api/factories/route";
import { GET as getAlert } from "@/app/api/alerts/[id]/route";
import { GET as getAudit } from "@/app/api/audit-logs/route";
import { GET as getRecords, POST as postProduction } from "@/app/api/production/records/route";
import { POST as postQuality } from "@/app/api/quality/records/route";
import { PUT as putTarget } from "@/app/api/targets/route";
import { PATCH as patchResolve } from "@/app/api/alerts/[id]/resolve/route";
import { PUT as putThresholds } from "@/app/api/settings/thresholds/route";
import { GET as getUsers, POST as postUser } from "@/app/api/users/route";
import { PATCH as patchUser } from "@/app/api/users/[id]/route";
import { POST as postLogin } from "@/app/api/auth/login/route";
import { POST as postLogout } from "@/app/api/auth/logout/route";
import { GET as getMe } from "@/app/api/auth/me/route";
import { prisma } from "@/lib/prisma";
import type { DashboardOverview } from "@/types/dashboard";
import type { UserItem } from "@/types/user";
import { call, request, signInAs, type Actor } from "./helpers";

let head: Actor;
let admin: Actor;
let manager: Actor;
let supervisor: Actor;
let regional: Actor;

beforeAll(async () => {
  [head, admin, manager, supervisor, regional] = await Promise.all(
    ["ops.head", "admin", "manager.fac01", "production.fac01", "regional.north"].map(signInAs),
  );
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("every endpoint", () => {
  const modules = import.meta.glob<Record<string, never>>("../../src/app/api/**/route.ts");
  const routes = Object.keys(modules).map((file) => /api\/(.+)\/route\.ts$/.exec(file)![1]);
  const isPublic = (route: string) => ["auth/login", "auth/logout"].includes(route);

  it("is covered", () => expect(routes.length).toBeGreaterThan(35));
  it.each(routes.filter((route) => !isPublic(route)))(
    "/api/%s refuses visitors without a session",
    async (route) => {
      const handlers = await modules[`../../src/app/api/${route}/route.ts`]();
      const methods = Object.keys(handlers).filter((name) => /^[A-Z]+$/.test(name));
      expect(methods.length).toBeGreaterThan(0);
      for (const method of methods) {
        const path = route.replace("[id]", "x");
        const { status } = await call(
          handlers[method],
          path,
          undefined,
          method,
          method === "GET" ? undefined : {},
        );
        expect(`${method} ${status}`).toBe(`${method} 401`);
      }
    },
  );
});

describe("sessions", () => {
  it("sign in, and end for good on sign-out", async () => {
    const response = await postLogin(
      request("auth/login", undefined, "POST", {
        email: "quality.fac05@nexora.example",
        password: process.env.SEED_PASSWORD ?? "Nexora@2026",
      }),
      undefined,
    );
    expect(await response.json()).toMatchObject({ success: true, data: { home: "/factory/dashboard" } });
    const header = response.headers.get("set-cookie")!;
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=lax/i);
    const actor = { id: "", cookie: header.split(";")[0] };
    expect((await call(getMe, "auth/me", actor)).status).toBe(200);
    await postLogout(request("auth/logout", actor, "POST"), undefined);
    expect((await call(getMe, "auth/me", actor)).status).toBe(401);
  });
  it("answer the same for a wrong password and an unknown email, then lock", async () => {
    const attempt = (email: string) =>
      call(postLogin, "auth/login", undefined, "POST", { email, password: "wrong-password" });
    const [wrong, unknown] = [
      await attempt("quality.fac06@nexora.example"),
      await attempt("nobody@nexora.example"),
    ];
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.error?.message).toBe(unknown.error?.message);
    for (let i = 0; i < 4; i++) await attempt("quality.fac06@nexora.example");
    expect((await attempt("quality.fac06@nexora.example")).status).toBe(429);
  });
  it("cannot be used from another site", async () => {
    const { status } = await call(
      postProduction,
      "production/records",
      supervisor,
      "POST",
      {},
      {
        origin: "http://localhost:3000",
      },
    );
    expect(status).toBe(403);
  });
});

describe("factory scope", () => {
  it("limits reports to the user's factory, whatever the browser asks for", async () => {
    const own = await call<DashboardOverview>(getOverview, "dashboard/overview", manager);
    expect(own.data.factories.map(({ code }) => code)).toEqual(["FAC-01"]);
    expect((await call(getOverview, "dashboard/overview?factoryId=FAC-02", manager)).status).toBe(403);
    expect((await call(getRecords, "production/records?factoryId=FAC-02", manager)).status).toBe(403);
    expect((await call(getFactory, "factories/FAC-02", manager)).status).toBe(403);
    expect((await call(getComparison, "dashboard/factory-comparison", manager)).status).toBe(403);
    expect((await call<unknown[]>(getFactories, "factories", manager)).data).toHaveLength(1);
    expect((await call<unknown[]>(getFactories, "factories", regional)).data).toHaveLength(2);
    expect((await call<unknown[]>(getFactories, "factories", head)).data).toHaveLength(11);
  });
  it("hides alerts and history of other factories", async () => {
    const foreign = await prisma.alert.findFirstOrThrow({ where: { factory: { code: "FAC-02" } } });
    expect((await call(getAlert, `alerts/${foreign.id}`, manager)).status).toBe(404);
    expect((await call(getAlert, `alerts/${foreign.id}`, head)).status).toBe(200);
    const audit = await call<{ total: number }>(getAudit, "audit-logs?factoryId=FAC-02", manager);
    expect(audit.data.total).toBe(0);
  });
  it("refuses submissions for another factory", async () => {
    const body = {
      factoryId: "FAC-02",
      date: "2026-12-24",
      productId: "x",
      shift: "MORNING",
      actualQuantity: 1,
      defectiveQuantity: 0,
    };
    expect((await call(postProduction, "production/records", supervisor, "POST", body)).status).toBe(403);
  });
});

describe("roles", () => {
  it("keep management functions away from factory users", async () => {
    const statuses = await Promise.all([
      call(putTarget, "targets", supervisor, "PUT", {}),
      call(putTarget, "targets", manager, "PUT", {}),
      call(getUsers, "users", manager),
      call(putThresholds, "settings/thresholds", manager, "PUT", {}),
      call(patchResolve, "alerts/x/resolve", manager, "PATCH"),
      call(postQuality, "quality/records", supervisor, "POST", {}),
      call(postProduction, "production/records", head, "POST", {}),
    ]);
    expect(statuses.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
  });
  it("let management administer factory users only", async () => {
    const user = {
      name: "Test Person",
      title: "Tester",
      email: "tmp.test@nexora.example",
      password: "long-enough-1",
    };
    const create = (actor: Actor, extra: object) =>
      call<UserItem>(postUser, "users", actor, "POST", { ...user, ...extra });
    expect((await create(head, { role: "MANAGEMENT" })).status).toBe(403);
    expect((await create(head, { role: "QUALITY_MANAGER" })).error?.details?.[0].field).toBe("factoryIds");

    const created = await create(head, { role: "QUALITY_MANAGER", factoryIds: ["factory-03"] });
    expect(created.data.factories.map(({ code }) => code)).toEqual(["FAC-03"]);
    try {
      expect((await create(head, { role: "QUALITY_MANAGER", factoryIds: ["factory-03"] })).status).toBe(409);
      const person = await signInAs("tmp.test");
      expect((await call<unknown[]>(getFactories, "factories", person)).data).toHaveLength(1);
      const update = {
        name: "Test Person",
        title: "Tester",
        role: "QUALITY_MANAGER",
        factoryIds: ["factory-03"],
        isActive: false,
      };
      expect(
        (await call(patchUser, `users/${person.id}`, head, "PATCH", { ...update, role: "MANAGEMENT" }))
          .status,
      ).toBe(403);
      expect((await call(patchUser, `users/${person.id}`, head, "PATCH", update)).status).toBe(200);
      expect((await call(getFactories, "factories", person)).status).toBe(401);
      expect((await call(patchUser, `users/${admin.id}`, admin, "PATCH", update)).status).toBe(403);
    } finally {
      await prisma.user.delete({ where: { id: created.data.id } });
    }
  });
});
