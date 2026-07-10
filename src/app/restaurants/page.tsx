import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { RestaurantsClient } from "./restaurants-client";

export default async function RestaurantsPage() {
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

  const { data: restaurants } = await supabase
    .from("restaurants")
    .select("*")
    .order("name");

  return (
    <RestaurantsClient
      userId={user.id}
      role={profile?.role || "sales-man"}
      userName={profile?.full_name || "User"}
      initialRestaurants={restaurants || []}
    />
  );
}
