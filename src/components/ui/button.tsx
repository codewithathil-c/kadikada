import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition select-none cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
  {
    variants: {
      variant: {
        default: "bg-brand text-brand-fg shadow-sm hover:bg-brand-hover",
        soft: "bg-brand-50 text-brand hover:bg-brand-100",
        outline: "border border-black/15 bg-white text-ink hover:bg-black/[0.04]",
        ghost: "text-ink hover:bg-black/5",
        danger: "bg-red-700 text-white hover:bg-red-800",
        success: "bg-leaf text-white hover:bg-green-800",
      },
      size: { default: "h-11 px-4", sm: "h-9 px-3 text-[13px]", lg: "h-12 px-5 text-base", icon: "h-10 w-10 rounded-full" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> { asChild?: boolean }
export function Button({ className, variant, size, asChild, ...p }: ButtonProps) {
  const C = asChild ? Slot : "button";
  return <C className={cn(variants({ variant, size }), className)} {...p} />;
}
