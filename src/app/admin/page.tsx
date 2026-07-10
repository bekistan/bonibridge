import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AdminClient } from "./admin-client";

export default async function AdminPage() {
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

  if (profile?.role !== "admin") redirect("/dashboard");

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .order("full_name");

  const { data: restaurants } = await supabase
    .from("restaurants")
    .select("*, owner:profiles(full_name, email)")
    .order("name");

  return (
    <AdminClient
      userId={user.id}
      role={profile.role}
      userName={profile.full_name || "User"}
      initialProfiles={profiles || []}
      initialRestaurants={restaurants || []}
    />
  );
}
