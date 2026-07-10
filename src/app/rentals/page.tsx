import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { RentalsClient } from "./rentals-client";

export default async function RentalsPage() {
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

  return (
    <RentalsClient
      userId={user.id}
      role={profile?.role || "sales-man"}
      userName={profile?.full_name || "User"}
    />
  );
}
