// Beside a 1/3 poker cash game (300 buy-in), luck-driven blackjack moves up/down less than poker, where skill shows.
export const MIN_BET = 10;
export const MAX_BET = 100;
/** Bets come in red 5s, as on a real table; the white 1 only appears as change (an odd 3:2 rounds down). */
export const BET_UNIT = 5;
export const BETTING_WINDOW_MS = 10_000;
export const TURN_MS = 20_000;

export const SHOE_DECKS = 6;
/** Resplits allowed up to this many hands; split aces take one card each, so they never resplit. */
export const MAX_SPLIT_HANDS = 4;
/** Reshuffle before a round when fewer than 25% of the shoe remains. */
export const RESHUFFLE_BELOW = (SHOE_DECKS * 52) / 4;

/** Pause between dealer cards. */
export const DEALER_DRAW_MS = 800;
/** How long round outcomes stay up before the next betting phase. */

// Long enough for the dealer to settle seat by seat and the last seat's win to finish counting up.
export const RESULTS_MS = 4_200;
/** A round nobody won (losses, pushes, busts) moves on sooner: there's no payout to watch. */
export const NO_WIN_RESULTS_MS = 2_500;

/** How long a settled round's results stay up, from its hands' bets and payouts. */
export function resultsMs(hands: { bet: number; payout: number | null }[]) {
  return hands.some((h) => (h.payout ?? 0) > h.bet)
    ? RESULTS_MS
    : NO_WIN_RESULTS_MS;
}

/** The opening deal's pace: the client animates it, and the server waits it out on a dealer blackjack. */
export const DEAL_STAGGER_MS = 130;
export const DEAL_FLIGHT_MS = 600;
/** The dealer peeks this long after the opening deal lands before turning over a blackjack. */
export const DEALER_PEEK_MS = 700;

/** After the flip, the "Blackjack" badge shows this long before the dealer takes the bets. */
export const DEALER_BLACKJACK_BEAT_MS = 600;

/** When a dealer blackjack's hole card turns over, from the deal; the hole card is the deal's last card. */
export function dealerRevealMs(players: number): number {
  return (2 * players + 1) * DEAL_STAGGER_MS + DEAL_FLIGHT_MS + DEALER_PEEK_MS;
}

/** How much longer a dealer blackjack's results stay up: the deal, the peek and flip, and the badge's beat. */
export function dealerBlackjackHoldMs(players: number): number {
  return dealerRevealMs(players) + DEALER_BLACKJACK_BEAT_MS;
}
