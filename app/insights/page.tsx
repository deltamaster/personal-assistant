"use client";

import { AuthGuard } from "@/components/auth-guard";
import { InsightsManager } from "@/components/insights-manager";

export default function InsightsPage() {
  return (
    <AuthGuard>
      <InsightsManager />
    </AuthGuard>
  );
}
