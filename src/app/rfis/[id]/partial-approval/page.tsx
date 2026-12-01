"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PartialApprovalWorkspace } from "@/components/rfi/PartialApprovalWorkspace";
import { Button, Card, CardContent, LoadingState } from "@/components/ui/primitives";

export default function RFIPartialApprovalPage() {
  const params = useParams<{ id: string }>();
  const [rfi, setRfi] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/rfis/${params.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error.message);
        else setRfi(d.rfi);
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  return (
    <AppShell
      title="Partial Approval Workspace"
      subtitle="Split inspected chainage into approved & rejected stretches in one atomic PostgreSQL transaction"
      actions={
        <Link href={`/rfis/${params.id}`}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to RFI
          </Button>
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading RFI for partial approval..." />
      ) : error || !rfi ? (
        <Card>
          <CardContent className="p-6 text-sm text-red-600">{error ?? "RFI not found"}</CardContent>
        </Card>
      ) : rfi.status !== "INSPECTED" ? (
        <Card>
          <CardContent className="p-6 text-sm text-amber-800">
            RFI <strong>{rfi.rfiNumber}</strong> is currently <strong>{rfi.status}</strong>. Partial
            approval is only permitted when status is <strong>INSPECTED</strong>.
          </CardContent>
        </Card>
      ) : (
        <PartialApprovalWorkspace rfi={rfi} />
      )}
    </AppShell>
  );
}
