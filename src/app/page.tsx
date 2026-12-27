import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/page-auth";
import { homeOf } from "@/lib/permissions";

export default async function Home() {
  const user = await getPageUser();
  redirect(user ? homeOf(user.role) : "/login");
}
