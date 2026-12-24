/** How long chips take to fly, shared so every table moves them alike. */
export const CHIP_MS = {
  /** A bet going onto the felt. */
  place: 400,
  /** Chips taken off the felt: a lost bet to the dealer, or bets into the pot. */
  sweep: 800,
  /** The dealer's payout onto a winning bet. */
  pay: 650,
  /** Chips going to a player. */
  collect: 800,
} as const;
