import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  // Official XDrive action geometry: stadium shape (xdrive-colour-system-v1.json geometry.actionShape).
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // primaryAction: royalBlue / pureWhite
        default: "bg-xd-royal text-white hover:bg-xd-royal/90",
        // commercial (Quote now, Submit quote, invoice actions): xdriveGold / deepNavy
        commercial: "bg-xd-gold text-xd-navy hover:bg-xd-gold/90",
        // positive (Accept, Complete stop, Submit POD): deepGreen / pureWhite
        positive: "bg-xd-deep-green text-white hover:bg-xd-deep-green/90",
        // danger (Decline, Cancel quote): dangerRed / pureWhite
        danger: "bg-xd-danger text-white hover:bg-xd-danger/90",
        // viewMap: royalBlue / pureWhite (same pair as primary, kept explicit for intent)
        map: "bg-xd-royal text-white hover:bg-xd-royal/90",
        outline:
          "border-border bg-background shadow-xs hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        // secondary / viewDetails: pureWhite / deepNavy with a deepNavy border
        secondary:
          "border-xd-navy/25 bg-white text-xd-navy hover:border-xd-navy/50 hover:bg-xd-canvas aria-expanded:bg-xd-canvas",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-xd-action-blue underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-7 gap-1 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 px-3 text-[13px]",
        // quoteNowReferenceHeightPx: 44
        lg: "h-11 gap-1.5 px-5 text-base",
        icon: "size-10",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button type="button"
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
