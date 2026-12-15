import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings/settings-form";

export const metadata: Metadata = {
  description:
    "Settings: appearance, your own Anthropic key for the AI read, Solana RPC access and scanning preferences, all stored in this browser only.",
};

export default function SettingsPage() {
  return <SettingsForm />;
}
