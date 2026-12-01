"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { GitBranch } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PartialApprovalWorkspace } from "@/components/rfi/PartialApprovalWorkspace";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Label,
  LoadingState,
  Select,
} from "@/components/ui/primitives";
import { formatChainageRangeClient } from "@/lib/chainage-client";

export default function PartialApprovalIndexPage() {
  const [inspectedRfis, setInspectedRfis] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/rfis?status=INSPECTED", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list = d.rfis ?? [];
        setInspectedRfis(list);
        if (list.length > 0) setSelectedId(list[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedRfi = inspectedRfis.find((r) => r.id === selectedId);

  return (
    <AppShell
      title="Partial Approval Workspace"
      subtitle="Select an INSPECTED RFI to split into approved and rejected chainage segments"
    >
      {loading ? (
        <LoadingState label="Loading inspected RFIs..." />
      ) : inspectedRfis.length === 0 ? (
        <EmptyState
          icon={<GitBranch className="h-6 w-6" />}
          title="No INSPECTED RFIs pending decision"
          description="Mark a scheduled RFI as Inspected in the Inspection Workspace to split its chainage here."
          action={
            <Link href="/inspections">
              <Button size="sm">Go to Inspections</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="p-4">
              <Label htmlFor="select-rfi">Select Inspected RFI</Label>
              <Select
                id="select-rfi"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                {inspectedRfis.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.rfiNumber} — {r.package.code} / {r.layer.name} (
                    {formatChainageRangeClient(r.startChainage, r.endChainage)})
                  </option>
                ))}
              </Select>
            </CardContent>
          </Card>

          {selectedRfi && <PartialApprovalWorkspace rfi={selectedRfi} />}
        </div>
      )}
    </AppShell>
  );
}
