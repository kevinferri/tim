// Single source of truth for command names -- both apps read from here instead of keeping their own list that could drift.
export enum CommandName {
  Giphy = "giphy",
  Youtube = "youtube",
  Tim = "tim",
  Roll = "roll",
  EightBall = "8ball",
  SamePage = "samepage",
  GameRoom = "gameroom",
  Wordsmith = "wordsmith",
  Blackjack = "blackjack",
  Holdem = "holdem",
}

// Every token a user can type after "/", mapped to the canonical command it resolves to.
export const COMMAND_ALIASES: Record<string, CommandName> = {
  giphy: CommandName.Giphy,
  gif: CommandName.Giphy,
  youtube: CommandName.Youtube,
  yt: CommandName.Youtube,
  tim: CommandName.Tim,
  roll: CommandName.Roll,
  "8ball": CommandName.EightBall,
  samepage: CommandName.SamePage,
  gameroom: CommandName.GameRoom,
  wordsmith: CommandName.Wordsmith,
  blackjack: CommandName.Blackjack,
  holdem: CommandName.Holdem,
  poker: CommandName.Holdem,
};

export type ParsedCommand = {
  name: CommandName;
  token: string;
  prompt: string;
};

export function parseCommand(text: string): ParsedCommand | undefined {
  const words = text.split(" ");
  const firstWord = words[0] ?? "";
  if (!firstWord.startsWith("/")) return undefined;

  const token = firstWord.slice(1).toLowerCase();
  const name = COMMAND_ALIASES[token];
  if (!name) return undefined;

  return { name, token, prompt: words.slice(1).join(" ") };
}

// Narrows the Message.command column (a plain string in the DB) to a known CommandName.
export function toCommandName(value?: string | null): CommandName | undefined {
  return Object.values(CommandName).find((name) => name === value);
}

export function isCommandMessage(text: string): boolean {
  return parseCommand(text) !== undefined;
}

export type CommandInfo = {
  name: CommandName;
  tokens: string[];
  description: string;
  usage: string;
};

const COMMAND_DESCRIPTIONS: Record<CommandName, string> = {
  [CommandName.Tim]: "Ask Tim, the AI assistant",
  [CommandName.Giphy]: "Send a random gif",
  [CommandName.Youtube]: "Share a YouTube video",
  [CommandName.Roll]: "Roll a die",
  [CommandName.EightBall]: "Ask the magic 8-ball a question",
  [CommandName.SamePage]:
    "Same Page daily game (play, results, standings, sock)",
  [CommandName.GameRoom]: "Open the Game room",
  [CommandName.Wordsmith]: "Wordsmith daily word (play, results, stats)",
  [CommandName.Blackjack]: "Open the blackjack table (play, standings)",
  [CommandName.Holdem]: "Open the Texas hold ’em table (play, standings)",
};

// Kept separate from COMMAND_DESCRIPTIONS so usage examples aren't crammed into descriptive prose.
const COMMAND_USAGE: Record<CommandName, string> = {
  [CommandName.Tim]: "/tim summarize the chat",
  [CommandName.Giphy]: "/giphy rise and grind",
  [CommandName.Youtube]: "/youtube never gonna give you up",
  [CommandName.Roll]: "/roll d20",
  [CommandName.EightBall]: "/8ball will it rain tomorrow?",
  [CommandName.SamePage]: "/samepage play",
  [CommandName.GameRoom]: "/gameroom",
  [CommandName.Wordsmith]: "/wordsmith",
  [CommandName.Blackjack]: "/blackjack",
  [CommandName.Holdem]: "/holdem",
};

export type SamePageSubcommand =
  "play" | "results" | "standings" | "sock" | "default";

export function parseSamePageSubcommand(prompt: string): SamePageSubcommand {
  const token = prompt.trim().split(/\s+/)[0]?.toLowerCase();
  if (token === "play") return "play";
  if (token === "results") return "results";
  if (token === "standings") return "standings";
  if (token === "sock") return "sock";
  return "default";
}

// Computed (alphabetical), not hand-listed, so a newly added CommandName sorts itself in.
const COMMAND_ORDER: CommandName[] = Object.values(CommandName).sort();

export const COMMANDS: CommandInfo[] = COMMAND_ORDER.map((name) => ({
  name,
  tokens: Object.keys(COMMAND_ALIASES).filter(
    (token) => COMMAND_ALIASES[token] === name,
  ),
  description: COMMAND_DESCRIPTIONS[name],
  usage: COMMAND_USAGE[name],
}));
