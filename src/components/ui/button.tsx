import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "sticker press bg-yellow text-ink",
        destructive: "sticker press bg-pink text-ink",
        outline: "sticker press bg-card text-ink aria-pressed:bg-ink aria-pressed:text-paper",
        secondary: "sticker press bg-sky text-ink",
        pink: "sticker press bg-pink text-ink",
        mint: "sticker press bg-mint text-ink",
        ghost: "text-ink hover:bg-ink/10",
        link: "text-ink underline underline-offset-4",
      },
      size: {
        default: "min-h-11 min-w-11 px-5 text-base",
        sm: "min-h-11 min-w-11 px-4 text-sm",
        lg: "min-h-13 min-w-11 px-7 text-lg",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
