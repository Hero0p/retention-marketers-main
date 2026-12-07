import type { ElementType, ReactNode } from "react";
import { Card } from "./ui/card";
import { Skeleton } from "./ui/feedback";
import { cn } from "@/lib/utils";

export default function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  loading,
  className,
}: {
  label: string;
  value: ReactNode;
  icon?: ElementType;
  hint?: ReactNode;
  loading?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn("p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground/70" />}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-20" />
      ) : (
        <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      )}
      {hint !== undefined && (
        <div className="mt-1 h-4 truncate text-xs text-muted-foreground">{loading ? null : hint}</div>
      )}
    </Card>
  );
}
