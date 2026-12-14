"use client";

import { useTheme } from "@/components/theme-provider";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      richColors
      closeButton
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          /* Keep title + description readable on tinted success/error surfaces */
          "--success-bg": "var(--success-muted)",
          "--success-border":
            "color-mix(in oklab, var(--success) 35%, transparent)",
          "--success-text": "var(--success-foreground)",
          "--error-bg": "var(--error-muted)",
          "--error-border":
            "color-mix(in oklab, var(--destructive) 35%, transparent)",
          "--error-text": "var(--destructive)",
          "--warning-bg": "var(--warning-muted)",
          "--warning-border":
            "color-mix(in oklab, var(--warning) 35%, transparent)",
          "--warning-text": "var(--warning)",
          "--info-bg": "var(--info-muted)",
          "--info-border": "color-mix(in oklab, var(--info) 35%, transparent)",
          "--info-text": "var(--info)",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: "Cerrar notificación",
        classNames: {
          toast: "cn-toast border shadow-md",
          title:
            "!text-[var(--toast-text,var(--popover-foreground))] font-medium",
          description:
            "!text-[var(--toast-text,var(--popover-foreground))] !opacity-90",
          /* Sonner's own focus ring is a hardcoded black shadow, invisible in dark mode */
          closeButton:
            "!text-[var(--toast-text,var(--popover-foreground))] focus-visible:!ring-3 focus-visible:!ring-ring/50",
          success: "[--toast-text:var(--success-text)]",
          error: "[--toast-text:var(--error-text)]",
          warning: "[--toast-text:var(--warning-text)]",
          info: "[--toast-text:var(--info-text)]",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
