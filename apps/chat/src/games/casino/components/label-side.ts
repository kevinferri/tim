import { createContext } from "react";

/** Which side of an avatar its labels go. Phones put opponents' below, whatever this says. */
export const LabelSideContext = createContext<{
  side: "below" | "left" | "right";
  /** Along the top of an oval table: labels go above the avatar on wide screens, and bubbles below it. */
  top?: boolean;
  /** The player's right along the table's edge (a unit vector): where their all-in plaque sits. Screen-right by default. */
  right?: { x: number; y: number };
}>({ side: "below" });
