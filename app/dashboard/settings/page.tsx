"use client";

import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { CircleCheckBig, LoaderCircle, Upload, UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type UserProfile = {
  name: string;
  avatarUrl: string | null;
  status: "online" | "offline" | "away";
};

export default function SettingsPage() {
  const profile = useQuery("users:getCurrent" as unknown as FunctionReference<"query">) as
    | UserProfile
    | undefined;
  const updateProfile = useMutation("users:updateProfile" as unknown as FunctionReference<"mutation">);
  const getUploadUrl = useMutation("attachments:getUploadUrl" as unknown as FunctionReference<"mutation">);
  const setAvatarFromStorage = useMutation(
    "users:setAvatarFromStorage" as unknown as FunctionReference<"mutation">,
  );

  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [status, setStatus] = useState<"online" | "offline" | "away">("online");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) {
      return;
    }
    setName(profile.name);
    setAvatarUrl(profile.avatarUrl ?? "");
    setStatus(profile.status);
  }, [profile]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await updateProfile({
        name,
        avatarUrl,
        status,
      });
      setFeedback("Profile updated.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadAvatar(file: File | null) {
    if (!file) {
      return;
    }
    setFeedback(null);
    setUploadingAvatar(true);
    try {
      const { uploadUrl } = await getUploadUrl({});
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
      });
      if (!uploadResponse.ok) {
        throw new Error("Avatar upload failed.");
      }
      const uploadJson = (await uploadResponse.json()) as { storageId: string };
      const updated = (await setAvatarFromStorage({ storageId: uploadJson.storageId as never })) as {
        avatarUrl: string | null;
      };
      setAvatarUrl(updated.avatarUrl ?? "");
      setFeedback("Profile image updated.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to upload profile image.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl">
      <Card className="py-0">
        <CardHeader className="px-6 pt-6 pb-3">
          <CardTitle className="flex items-center gap-2 text-xl">
            <UserCog className="size-5" />
            Profile Settings
          </CardTitle>
          <CardDescription>Update your display information and presence status.</CardDescription>
        </CardHeader>
        <CardContent className="px-6 pb-6">
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-name">
                Name
              </label>
              <Input id="profile-name" onChange={(event) => setName(event.target.value)} value={name} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-avatar">
                Avatar URL
              </label>
              <Input
                id="profile-avatar"
                onChange={(event) => setAvatarUrl(event.target.value)}
                placeholder="https://example.com/avatar.png"
                value={avatarUrl}
              />
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <Upload className="size-4" />
                {uploadingAvatar ? "Uploading..." : "Upload from device"}
                <input
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingAvatar}
                  onChange={(event) => void handleUploadAvatar(event.target.files?.[0] ?? null)}
                  type="file"
                />
              </label>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-status">
                Status
              </label>
              <Select onValueChange={(value) => setStatus(value as "online" | "offline" | "away")} value={status}>
                <SelectTrigger id="profile-status" className="w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="away">Away</SelectItem>
                  <SelectItem value="offline">Offline</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button disabled={saving} type="submit">
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
              {saving ? "Saving..." : "Save profile"}
            </Button>

            {feedback ? (
              <div className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <CircleCheckBig className="size-4" />
                {feedback}
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
