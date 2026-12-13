import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva("relative w-full rounded-xl border p-4 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-muted/50 text-foreground",
      info: "border-blue-200 bg-blue-50/80 text-blue-900",
      success: "border-emerald-200 bg-emerald-50/80 text-emerald-900",
      destructive: "border-rose-200 bg-rose-50/80 text-rose-900"
    }
  },
  defaultVariants: {
    variant: "default"
  }
});

export type AlertProps = Readonly<
  HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>;

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}
