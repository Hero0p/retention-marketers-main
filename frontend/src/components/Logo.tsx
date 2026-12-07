import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Logo({
  className,
  collapsed = false,
  inverted = false,
}: {
  className?: string;
  collapsed?: boolean;
  /** For dark brand backgrounds regardless of theme. */
  inverted?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-sm",
          inverted ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground"
        )}
      >
        <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2.25} />
      </span>
      {!collapsed && (
        <span className={cn("text-[15px] font-semibold tracking-tight", inverted && "text-white")}>
          Retention<span className={inverted ? "text-emerald-400" : "text-primary"}>Marketers</span>
        </span>
      )}
    </div>
  );
}
