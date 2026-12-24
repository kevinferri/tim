"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeftIcon } from "@radix-ui/react-icons";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useTableChatPanel, type TableChatProps } from "./table-chat";

export type TableShellProps = {
  backHref: string;
  backLabel: string;
  /** Shown between the chevron and the label, e.g. the circle's avatar. */
  backAvatar?: ReactNode;
  title: ReactNode;
  /** Shown before the title, e.g. the game's icon. */
  titleIcon?: ReactNode;
  /** Shown just after the title, e.g. a mute button. */
  titleAction?: ReactNode;
  headerRight?: ReactNode;
  /** Replaces the felt, e.g. while joining or when the game is off. */
  notice?: ReactNode;
  /** The table's chat, beside the felt (a sheet on phones). */
  chat?: TableChatProps;

  children: ReactNode;
};

/** Wider screens place seats around the felt; phones lay them out in a grid. */
export const isWide = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(min-width: 768px)").matches;

/** The page around any table: the header, the table (or a notice), and the chat. */
export function TableShell(props: TableShellProps) {
  const chat = useTableChatPanel(props.notice ? undefined : props.chat);
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex h-dvh w-full min-w-0">
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b px-2">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="justify-self-start"
            >
              <Link href={props.backHref}>
                <ChevronLeftIcon />
                {props.backAvatar}
                {/* Phones: the circle's avatar alone, so the header fits. */}
                <span className="max-w-32 truncate text-sm max-sm:hidden">
                  {props.backLabel}
                </span>
              </Link>
            </Button>
            <div className="flex items-center gap-1">
              <h1 className="flex items-center gap-1.5 text-sm font-medium">
                {props.titleIcon}
                {props.title}
              </h1>
              {props.titleAction}
            </div>
            <div className="flex items-center gap-2 justify-self-end">
              {props.headerRight}
              {chat.headerToggle}
            </div>
          </header>

          {props.notice ? (
            <div className="flex flex-1 items-center justify-center p-4">
              {props.notice}
            </div>
          ) : (
            props.children
          )}
        </div>
        {/* Full height beside the table column, so the header ends where the chat begins. */}
        {chat.side}
        {chat.sheet}
      </div>
    </TooltipProvider>
  );
}
