"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  LoadingState,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";

export default function NotificationsPage() {
  const { toast } = useToast();
  const { refreshUnreadCount } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = await res.json();
      setItems(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function markOneRead(id: string) {
    await fetch(`/api/notifications/${id}/read`, { method: "POST" });
    await Promise.all([loadNotifications(), refreshUnreadCount()]);
  }

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH" });
    toast({ title: "All notifications marked as read", variant: "success" });
    await Promise.all([loadNotifications(), refreshUnreadCount()]);
  }

  return (
    <AppShell
      title="Notifications"
      subtitle={`${unreadCount} unread alert(s) for your role`}
      actions={
        unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState label="Loading notifications..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="No notifications yet"
          description="Workflow events like RFI submissions, partial approvals, revocations, and stuck stretch alerts appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card
              key={n.id}
              className={!n.isRead ? "border-blue-300 bg-blue-50/30" : ""}
            >
              <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.isRead && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {n.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">{n.message}</p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                </div>

                <div className="flex items-center gap-2">
                  {n.entityType === "RFI" && n.entityId && (
                    <Link href={`/rfis/${n.entityId}`}>
                      <Button variant="outline" size="sm">
                        View RFI
                      </Button>
                    </Link>
                  )}
                  {!n.isRead && (
                    <Button variant="ghost" size="sm" onClick={() => markOneRead(n.id)}>
                      Mark Read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
