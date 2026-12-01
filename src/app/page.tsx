import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/session";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }
  redirect("/login");
}
