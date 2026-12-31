"use client";

import type { MouseEventHandler, ReactNode } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** The body of a message a game posts: what happened and one thing to do about it, laid out like a link preview. */
export function EventCard({
  title,
  copy,
  action,
  href,
  newTab,
  onClick,
  art,
}: {
  title: string;
  copy: string;
  /** The button's label; the whole card opens `href`. */
  action: string;
  href: string;
  newTab?: boolean;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  /** Fills the card's right side, about 80px wide. */
  art: ReactNode;
}) {
  return (
    // Matches AttachmentFrame, which can't be imported here without a cycle.
    <figure className="w-full max-w-full overflow-hidden rounded-lg border bg-secondary/40 transition-colors hover:bg-secondary sm:max-w-md">
      <Link
        href={href}
        {...(newTab && { target: "_blank", rel: "noopener noreferrer" })}
        onClick={onClick}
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
        {art}
      </Link>
    </figure>
  );
}
