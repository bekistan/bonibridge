"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import {
  Users,
  Building2,
  Shield,
  UserCog,
} from "lucide-react";
import { useState } from "react";
import type { Profile, Restaurant } from "@/lib/types";

interface AdminClientProps {
  userId: string;
  role: string;
  userName: string;
  initialProfiles: Profile[];
  initialRestaurants: (Restaurant & { owner: { full_name: string; email: string } })[];
}

export function AdminClient({
  userId,
  role,
  userName,
  initialProfiles,
  initialRestaurants,
}: AdminClientProps) {
  const [profiles, setProfiles] = useState<Profile[]>(initialProfiles);
  const [restaurants] = useState(initialRestaurants);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>("sales-man");
  const [saving, setSaving] = useState(false);

  // New user signup form
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [signupRole, setSignupRole] = useState<string>("sales-man");
  const [signupError, setSignupError] = useState("");

  const supabase = createClient();
  const { toast } = useToast();

  const refreshProfiles = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("full_name");
    if (error) {
      toast(`Failed to refresh profiles: ${error.message}`, "error");
      return;
    }
    if (data) setProfiles(data);
  };

  const openRoleModal = (profile: Profile) => {
    setEditingUser(profile);
    setSelectedRole(profile.role);
    setModalOpen(true);
  };

  const handleRoleUpdate = async () => {
    if (!editingUser) return;
    setSaving(true);

    const { error } = await supabase
      .from("profiles")
      .update({ role: selectedRole })
      .eq("id", editingUser.id);

    if (error) {
      toast(`Failed to update role: ${error.message}`, "error");
      setSaving(false);
      return;
    }

    toast(`Role updated for ${editingUser.full_name || editingUser.email}`, "success");
    setSaving(false);
    setModalOpen(false);
    setEditingUser(null);
    await refreshProfiles();
  };

  const handleCreateUser = async () => {
    if (!signupEmail || !signupPassword || !signupName) {
      setSignupError("All fields are required");
      return;
    }
    if (signupPassword.length < 6) {
      setSignupError("Password must be at least 6 characters");
      return;
    }

    setSaving(true);
    setSignupError("");

    const { error } = await supabase.auth.signUp({
      email: signupEmail,
      password: signupPassword,
      options: {
        data: {
          full_name: signupName,
          role: signupRole,
        },
      },
    });

    if (error) {
      setSignupError(error.message);
      toast(`Failed to create user: ${error.message}`, "error");
      setSaving(false);
      return;
    }

    toast(
      `User ${signupName} created successfully. They will receive an email to confirm.`,
      "success"
    );
    setSignupEmail("");
    setSignupPassword("");
    setSignupName("");
    setSignupRole("sales-man");
    setSaving(false);
    await refreshProfiles();
  };

  const admins = profiles.filter((p) => p.role === "admin");
  const salesPeople = profiles.filter((p) => p.role === "sales-man");

  return (
    <AppShell userRole={role} userName={userName}>
      <div className="space-y-8">
        {/* Create User */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCog className="h-5 w-5" />
              Create New User
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                id="new-name"
                label="Full Name"
                placeholder="John Doe"
                value={signupName}
                onChange={(e) => { setSignupName(e.target.value); setSignupError(""); }}
              />
              <Input
                id="new-email"
                label="Email"
                type="email"
                placeholder="john@example.com"
                value={signupEmail}
                onChange={(e) => { setSignupEmail(e.target.value); setSignupError(""); }}
              />
              <Input
                id="new-password"
                label="Password"
                type="password"
                placeholder="Min 6 characters"
                value={signupPassword}
                onChange={(e) => { setSignupPassword(e.target.value); setSignupError(""); }}
              />
              <Select
                id="new-role"
                label="Role"
                options={[
                  { value: "sales-man", label: "Sales Person" },
                  { value: "admin", label: "Admin" },
                ]}
                value={signupRole}
                onChange={(e) => setSignupRole(e.target.value)}
              />
              <div className="flex items-end">
                <Button
                  onClick={handleCreateUser}
                  loading={saving}
                  disabled={!signupEmail || !signupPassword || !signupName}
                  className="w-full"
                >
                  Create User
                </Button>
              </div>
            </div>
            {signupError && (
              <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {signupError}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Admins Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-purple-600" />
              Admins ({admins.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{admins.map((profile) => (
                  <TableRow key={profile.id}>
                    <TableCell className="font-medium text-black">
                      {profile.full_name || "—"}
                    </TableCell>
                    <TableCell className="text-black">
                      {profile.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant="admin">Admin</Badge>
                    </TableCell>
                    <TableCell className="text-black">
                      {formatDate(profile.created_at)}
                    </TableCell>
                    <TableCell className="text-right text-black">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openRoleModal(profile)}
                      >
                        Change Role
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}</TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Sales People Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-cyan-600" />
              Sales Team ({salesPeople.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{salesPeople.map((profile) => (
                  <TableRow key={profile.id}>
                    <TableCell className="font-medium text-black">
                      {profile.full_name || "—"}
                    </TableCell>
                    <TableCell className="text-black">
                      {profile.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant="sales-man">Sales</Badge>
                    </TableCell>
                    <TableCell className="text-black">
                      {formatDate(profile.created_at)}
                    </TableCell>
                    <TableCell className="text-right text-black">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openRoleModal(profile)}
                      >
                        Change Role
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}</TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* All Restaurants (admin view) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-indigo-600" />
              All Restaurants
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{restaurants.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-8 text-center text-black"
                    >
                      No restaurants yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  restaurants.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium text-black">{r.name}</TableCell>
                      <TableCell className="text-black">
                        {r.address || "—"}
                      </TableCell>
                      <TableCell className="text-black">
                        {r.owner?.full_name || "—"}
                      </TableCell>
                      <TableCell className="text-black">
                        {formatDate(r.created_at)}
                      </TableCell>
                    </TableRow>
                  ))
                )}</TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Role Change Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingUser(null);
          }}
          title={`Change Role: ${editingUser?.full_name || editingUser?.email}`}
        >
          <div className="space-y-4">
            <Select
              id="user-role"
              label="Role"
              options={[
                { value: "admin", label: "Admin" },
                { value: "sales-man", label: "Sales Person" },
              ]}
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
            />
            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setModalOpen(false);
                  setEditingUser(null);
                }}
              >
                Cancel
              </Button>
              <Button onClick={handleRoleUpdate} loading={saving}>
                Update Role
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
