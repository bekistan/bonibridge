"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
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
import { Plus, Edit2, Trash2, Building2, MapPin } from "lucide-react";
import { useState } from "react";
import type { Restaurant } from "@/lib/types";

interface RestaurantsClientProps {
  userId: string;
  role: string;
  userName: string;
  initialRestaurants: Restaurant[];
}

export function RestaurantsClient({
  userId,
  role,
  userName,
  initialRestaurants,
}: RestaurantsClientProps) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);
  const [formName, setFormName] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [saving, setSaving] = useState(false);

  const supabase = createClient();
  const { toast } = useToast();
  const isAdmin = role === "admin";

  const resetForm = () => {
    setFormName("");
    setFormAddress("");
    setEditingRestaurant(null);
  };

  const openEditModal = (restaurant: Restaurant) => {
    setEditingRestaurant(restaurant);
    setFormName(restaurant.name);
    setFormAddress(restaurant.address || "");
    setModalOpen(true);
  };

  const refreshRestaurants = async () => {
    const { data, error } = await supabase
      .from("restaurants")
      .select("*")
      .order("name");
    if (error) {
      toast(`Failed to refresh restaurants: ${error.message}`, "error");
      return;
    }
    if (data) setRestaurants(data);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      toast("Restaurant name is required", "error");
      return;
    }

    setSaving(true);
    const data = {
      name: formName.trim(),
      address: formAddress,
      owner_id: userId,
    };

    if (editingRestaurant) {
      const { error } = await supabase
        .from("restaurants")
        .update(data)
        .eq("id", editingRestaurant.id);

      if (error) {
        toast(`Failed to update restaurant: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Restaurant updated successfully", "success");
    } else {
      const { error } = await supabase.from("restaurants").insert(data);

      if (error) {
        toast(`Failed to create restaurant: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Restaurant created successfully", "success");
    }

    setSaving(false);
    setModalOpen(false);
    resetForm();
    await refreshRestaurants();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this restaurant? All orders under it will remain.")) return;

    const { error } = await supabase.from("restaurants").delete().eq("id", id);
    if (error) {
      toast(`Failed to delete restaurant: ${error.message}`, "error");
      return;
    }

    toast("Restaurant deleted successfully", "success");
    setRestaurants((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <AppShell userRole={role} userName={userName}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <p className="text-sm text-black">
            {restaurants.length} restaurant{restaurants.length !== 1 ? "s" : ""}
          </p>
          {isAdmin && (
            <Button onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus className="h-4 w-4" />
              Add Restaurant
            </Button>
          )}
        </div>

        {/* Restaurants Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.length === 0 ? (
            <Card className="col-span-full">
              <CardContent className="py-12 text-center text-black">
                <Building2 className="mx-auto mb-2 h-8 w-8 text-black" />
                <p>No restaurants yet.</p>
              </CardContent>
            </Card>
          ) : (
            restaurants.map((restaurant) => (
              <Card key={restaurant.id}>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50">
                        <Building2 className="h-5 w-5 text-indigo-600" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-black">{restaurant.name}</h3>
                        {restaurant.address && (
                          <p className="mt-1 flex items-center gap-1 text-sm text-black">
                            <MapPin className="h-3.5 w-3.5" />
                            {restaurant.address}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-black">
                          Added {formatDate(restaurant.created_at)}
                        </p>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(restaurant)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(restaurant.id)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Restaurant Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => { setModalOpen(false); resetForm(); }}
          title={editingRestaurant ? "Edit Restaurant" : "Add Restaurant"}
        >
          <div className="space-y-4">
            <Input
              id="restaurant-name"
              label="Restaurant Name"
              placeholder="e.g. Downtown Bistro"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
            <Input
              id="restaurant-address"
              label="Address (optional)"
              placeholder="e.g. 123 Main Street"
              value={formAddress}
              onChange={(e) => setFormAddress(e.target.value)}
            />
            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => { setModalOpen(false); resetForm(); }}
              >
                Cancel
              </Button>
              <Button onClick={handleSave} loading={saving}>
                {editingRestaurant ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
