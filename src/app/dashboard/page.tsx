import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { DashboardClient } from "./dashboard-client";
import type { Restaurant } from "@/lib/types";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  // Fetch restaurants owned by this user (for owner-filtered view)
  const { data: ownedRestaurants } = await supabase
    .from("restaurants")
    .select("*")
    .eq("owner_id", user.id);

  return (
    <DashboardClient
      userId={user.id}
      role={profile?.role || "sales-man"}
      userName={profile?.full_name || "User"}
      ownedRestaurants={ownedRestaurants as Restaurant[] || []}
    />
  );
}
