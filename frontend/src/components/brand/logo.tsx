import { Scale } from "lucide-react";
import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  size?: "sm" | "lg";
};

/** "Mizan AI" wordmark with the scale icon (ميزان = the scale). */
export function Logo({ className, size = "sm" }: LogoProps) {
  const large = size === "lg";
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span
        className={cn(
          "flex items-center justify-center rounded-lg bg-accent text-primary",
          large ? "size-11" : "size-8",
        )}
      >
        <Scale className={large ? "size-6" : "size-4"} aria-hidden="true" />
      </span>
      <span
        className={cn(
          "font-semibold tracking-tight",
          large ? "text-2xl" : "text-lg",
        )}
      >
        Mizan <span className="font-medium text-muted-foreground">AI</span>
      </span>
    </div>
  );
}
