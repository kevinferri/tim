"use client";

import type { ComponentType } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** The body of a message a game posts: what happened and one thing to do about it, laid out like a link preview. */
export function EventCard({
  title,
  copy,
  action,
  href,
  Icon,
}: {
  title: string;
  copy: string;
  /** The button's label; the whole card opens `href`. */
  action: string;
  href: string;
  Icon: ComponentType<{ className?: string }>;
}) {
  return (
    // Matches AttachmentFrame, which can't be imported here without a cycle.
    <figure className="w-full max-w-full overflow-hidden rounded-lg border bg-secondary/40 transition-colors hover:bg-secondary sm:max-w-md">
      <Link
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-stretch gap-3 p-2.5"
      >
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
          <span className="text-sm font-semibold leading-snug">{title}</span>
          <span className="text-xs text-muted-foreground">{copy}</span>
          {/* A span with button styles: the whole card is the link. */}
          <span
            className={buttonVariants({
              variant: "secondary",
              size: "sm",
              // The card hovers to bg-secondary too; a foreground tint keeps the button visible on it.
              className: "mt-1.5 w-fit group-hover:bg-foreground/[0.12]",
            })}
          >
            {action}
          </span>
        </div>
        {/* Fills the card's height: square beside the usual text. */}
        <div className="flex min-h-20 w-20 shrink-0 items-center justify-center rounded-md bg-emerald-600/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400">
          <Icon className="size-10 transition-transform duration-300 group-hover:-rotate-6 motion-reduce:transition-none" />
        </div>
      </Link>
    </figure>
  );
}
