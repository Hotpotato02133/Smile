import Image from "next/image";
import { cn } from "cn";

export type SmileLogoVariant = "full" | "wordmark" | "icon";
export type SmileLogoSize = "xs" | "sm" | "md" | "lg" | "xl";

interface SmileLogoProps {
  /**
   * - `"full"` (default / primary): Official Smile tooth mark with "Smile" wordmark below.
   * - `"wordmark"`: Official pure-text "Smile" wordmark for secondary pages and compact bars.
   * - `"icon"`: Standalone Smile tooth emblem.
   */
  variant?: SmileLogoVariant;
  size?: SmileLogoSize;
  className?: string;
  markClassName?: string;
  textClassName?: string;
  inverted?: boolean;
  priority?: boolean;
}

const VARIANT_ASSETS = {
  full: {
    light: "/brand/smile-logo-full.png",
    dark: "/brand/smile-logo-full-dark.png",
    width: 640,
    height: 569,
    alt: "Smile Dental Scheduling System",
    sizes: {
      xs: "h-8 w-auto",
      sm: "h-10 w-auto",
      md: "h-12 w-auto",
      lg: "h-16 w-auto",
      xl: "h-20 w-auto",
    },
  },
  wordmark: {
    light: "/brand/smile-wordmark.png",
    dark: "/brand/smile-wordmark-dark.png",
    width: 640,
    height: 201,
    alt: "Smile",
    sizes: {
      xs: "h-4 w-auto",
      sm: "h-5 w-auto",
      md: "h-6 w-auto",
      lg: "h-8 w-auto",
      xl: "h-10 w-auto",
    },
  },
  icon: {
    light: "/brand/smile-icon.png",
    dark: "/brand/smile-icon.png",
    width: 512,
    height: 512,
    alt: "Smile",
    sizes: {
      xs: "size-6",
      sm: "size-8",
      md: "size-10",
      lg: "size-12",
      xl: "size-16",
    },
  },
} as const;

export function SmileLogo({
  variant = "full",
  size = "md",
  className,
  markClassName,
  inverted = false,
  priority = false,
}: SmileLogoProps) {
  const asset = VARIANT_ASSETS[variant];
  const src = inverted ? asset.dark : asset.light;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center select-none",
        className
      )}
    >
      <Image
        src={src}
        alt={asset.alt}
        width={asset.width}
        height={asset.height}
        priority={priority}
        className={cn(
          "object-contain",
          asset.sizes[size],
          markClassName
        )}
      />
    </span>
  );
}
