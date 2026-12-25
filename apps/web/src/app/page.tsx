"use client";

import { useEffect, useState } from "react";
import { Activity, Database, Radio, Server } from "lucide-react";
import { motion } from "motion/react";
import { APP_NAME, HealthState, type HealthCheckResponse } from "@fanxi/shared";
import { useSocketStatus } from "@/hooks/useSocketStatus";
import { fetchBackendHealth } from "@/services/health.service";

export default function HomePage() {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { status: socketStatus, socketId } = useSocketStatus();

  useEffect(() => {
    let active = true;

    async function loadHealth() {
      try {
        const data = await fetchBackendHealth();
        if (active) {
          setHealth(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Backend unreachable");
        }
      }
    }

    void loadHealth();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 py-12">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{APP_NAME}</h1>
            <p className="text-sm text-slate-400">Phase 0 — Foundation Status</p>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
            Brain Cricket
          </span>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
            Backend API unreachable: {error}
          </div>
        )}

        <div className="space-y-3 text-sm">
          <StatusRow
            icon={<Server className="h-4 w-4 text-slate-400" />}
            label="Backend API"
            value={health?.services.backend.status ?? (error ? HealthState.DOWN : "checking...")}
          />
          <StatusRow
            icon={<Database className="h-4 w-4 text-slate-400" />}
            label="PostgreSQL"
            value={health?.services.postgres.status ?? (error ? HealthState.DOWN : "checking...")}
          />
          <StatusRow
            icon={<Activity className="h-4 w-4 text-slate-400" />}
            label="Redis"
            value={health?.services.redis.status ?? (error ? HealthState.DOWN : "checking...")}
          />
          <StatusRow
            icon={<Radio className="h-4 w-4 text-slate-400" />}
            label="Socket.IO"
            value={socketId ? `${socketStatus} (${socketId})` : socketStatus}
          />
        </div>
      </motion.div>
    </main>
  );
}

function StatusRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  const isHealthy = value === HealthState.UP || value.startsWith("connected");
  const isDown = value === HealthState.DOWN || value === "error";

  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-4 py-3">
      <div className="flex items-center gap-2.5 text-slate-200">
        {icon}
        <span>{label}</span>
      </div>
      <span
        className={
          isHealthy
            ? "font-medium text-emerald-400"
            : isDown
              ? "font-medium text-rose-400"
              : "font-medium text-amber-400"
        }
      >
        {value}
      </span>
    </div>
  );
}
