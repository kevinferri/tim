/** A 1/3 no-limit cash game. */
export const SMALL_BLIND = 1;
export const BIG_BLIND = 3;
/** Every player starts every hand with 100 big blinds; nothing carries over between hands. */
export const STARTING_STACK = 100 * BIG_BLIND;

export const HOLDEM_MIN_PLAYERS = 2;

/** Starting points for the live table's pacing; tuned by ear later. */
export const HOLDEM_TURN_MS = 30_000;
/** A player whose turn runs out this many times in a row is stood up, so an idle tab doesn't keep losing blinds. */
export const HOLDEM_TIMEOUTS_BEFORE_STAND = 2;
/** Before the first hand, once a second player sits down. */
export const HOLDEM_DEAL_MS = 1_500;
/** Between a betting round ending and the next street being dealt: the bets reach the pot (0.9 s, or 1.3 s after a call), then a quick beat. */
export const HOLDEM_STREET_MS = 1_500;
/** Before the flop instead: its faces show only once its stack flips, so it starts sooner, as the bets are still reaching the pot. */
export const HOLDEM_FLOP_MS = 1_100;
/** The same when everyone checked: no chips to gather, just a beat to read the last check. */
export const HOLDEM_CHECKED_STREET_MS = 800;
/** Between streets when every hand is face up and the board runs out. */
export const HOLDEM_RUN_OUT_MS = 1_800;
/** How long a hand's results stay up before the next deal. */
export const HOLDEM_RESULTS_MS = 6_000;
