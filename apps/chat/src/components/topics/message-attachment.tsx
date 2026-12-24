import type { ReactNode } from "react";
import { CommandName } from "@tim/commands";
import { cn } from "@/lib/utils";
import { OpenAiViewer } from "@/components/topics/open-ai-viewer";
import { RollResult, sidesFromPrompt } from "@/components/topics/roll-result";
import { EightBallResult } from "@/components/topics/eight-ball-result";
import type { TableGame } from "@tim/casino";
import { BlackjackInvite } from "@/games/blackjack";
import { parseCasinoTablePath } from "@/games/casino";
import { TexasHoldemInvite } from "@/games/texas-holdem";

type FrameProps = {
  children: ReactNode;
  caption?: ReactNode;
  action?: ReactNode;
  // Shrink to the content (images) instead of filling the max width (embeds, cards).
  fit?: boolean;
  wide?: boolean;
  className?: string;
};

// One frame for everything attached to a message, so media of every kind lines up.
export function AttachmentFrame(props: FrameProps) {
  return (
    <figure
      className={cn(
        "max-w-full overflow-hidden rounded-lg border bg-secondary/40",
        props.fit ? "w-fit" : "w-full",
        props.wide ? "sm:max-w-[40rem]" : "sm:max-w-md",
        props.className,
      )}
    >
      {props.children}
      {(props.caption || props.action) && (
        <figcaption className="flex min-h-8 items-center gap-1.5 border-t px-2.5 py-1 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            {props.caption}
          </span>
          {props.action && <span className="ml-auto">{props.action}</span>}
        </figcaption>
      )}
    </figure>
  );
}

type ResultProps = {
  prompt: string;
  content: string;
  createdAt?: Date;
};

function TextResult({ content }: { content: string }) {
  return (
    <AttachmentFrame fit>
      <div className="px-3 py-2.5 text-sm whitespace-pre-wrap">{content}</div>
    </AttachmentFrame>
  );
}

const TABLE_INVITES: Record<
  TableGame,
  (props: { circleId: string }) => ReactNode
> = {
  blackjack: BlackjackInvite,
  "texas-holdem": TexasHoldemInvite,
};

// A sit-down message stores its table's path; anything else is the command's text reply.
function CasinoResult({ content }: { content: string }) {
  const table = parseCasinoTablePath(content);
  if (!table) return <TextResult content={content} />;
  const Invite = TABLE_INVITES[table.game];
  return <Invite circleId={table.circleId} />;
}

// For these commands mediaUrl holds the generated result, not a URL.
const RESULT_RENDERERS: Partial<
  Record<CommandName, (props: ResultProps) => ReactNode>
> = {
  [CommandName.Tim]: ({ content }) => <OpenAiViewer content={content} />,
  [CommandName.Roll]: ({ prompt, content, createdAt }) => (
    <RollResult
      content={content}
      sides={sidesFromPrompt(prompt)}
      createdAt={createdAt}
    />
  ),
  [CommandName.EightBall]: ({ content, createdAt }) => (
    <EightBallResult content={content} createdAt={createdAt} />
  ),
  [CommandName.SamePage]: ({ content }) => <TextResult content={content} />,
  [CommandName.Blackjack]: CasinoResult,
  [CommandName.Holdem]: CasinoResult,
};

export function isResultCommand(name?: CommandName) {
  return !!name && name in RESULT_RENDERERS;
}

export function renderCommandResult(
  name: CommandName | undefined,
  props: ResultProps,
) {
  const render = name && RESULT_RENDERERS[name];
  return render ? render(props) : undefined;
}
