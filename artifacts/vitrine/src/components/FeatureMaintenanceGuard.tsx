import { useGetAppSettings } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import MaintenancePage from "@/pages/maintenance";

export function FeatureMaintenanceGuard({ children }: { children: React.ReactNode }) {
  const { user } = useAuth() as { user?: { isAdmin?: boolean } | null };
  const { data: settings } = useGetAppSettings({
    query: { refetchInterval: 15_000, refetchOnWindowFocus: true },
  });

  if (settings?.liveScoresMaintenance && !user?.isAdmin) {
    return <MaintenancePage message={settings.liveScoresMaintenanceMessage} />;
  }

  return <>{children}</>;
}
