"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BIG_BLIND,
  type HoldemHandView,
  type HoldemLegalActions,
  type HoldemTableAction,
} from "@tim/casino";
import { PrintedKey, ignoreKey } from "@/games/casino";
import { PRESS } from "@/lib/press";
import { cn } from "@/lib/utils";
import { betPresets } from "../lib/bet-amounts";
import type { PreAction } from "../lib/pre-action";

const DOUBLE_CLICK_MS = 400;

/** The controls with the bet menu open: the amount, presets and keys, 24 each, as the three keys stack. Not measured: keep in step with the rows below. */
export const PANEL_SIZE = {
  w: 224,
  h: 24 * 3,
  // The three keys stacked, as wide as the widest ("Check/fold" while you wait).
  restW: 136,
};

/** Your controls, printed on the felt beside your cards like blackjack's. */
export function ControlPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full flex-col items-center gap-3 text-white md:items-start">
      {children}
    </div>
  );
}

const ROW = "flex items-center gap-5 whitespace-nowrap";
// Check or Call, Raise, and Fold, one over another; in a row on phones.
// Never under three full rows (PANEL_SIZE.h), so small cards don't squeeze them together.
const FLUSH =
  "md:h-[calc(var(--cards-h)-8px)] md:min-h-[72px] md:justify-between";
// The bet menu's three rows in the keys' place, so opening it moves nothing.
const MENU = `flex w-full flex-col gap-3 md:max-w-56 md:gap-[clamp(0px,calc((var(--cards-h)-80px)/2),8px)] ${FLUSH}`;
// Spread over the cards' height beside them, flush with their edges (inside the hand's 4px padding).
const STACK = `flex items-center gap-5 whitespace-nowrap md:flex-col md:items-start md:gap-0 ${FLUSH}`;
const noop = () => {};

// Bet when no one has yet this street; Raise once you've been bet into (the blinds count).
const raiseKey = (betInto: boolean) =>
  betInto ? { keyLabel: "R", label: "Raise" } : { keyLabel: "B", label: "Bet" };

/** What you can set while you wait: your pre-action and how to change it. */
export type PreActionPicker = {
  pre: PreAction | null;
  call: number;
  callAnyOk: boolean;
  toggle: (pre: PreAction) => void;
};

/** The same keys while there's nothing for you to do: dim, or checkboxes to set your move ahead when you're in the hand. */
export function IdleControls({
  betInto,
  picker,
}: {
  betInto: boolean;
  picker?: PreActionPicker | null;
}) {
  if (!picker)
    return (
      <div className={STACK}>
        <PrintedKey keyLabel="C" label="Check" on={false} onClick={noop} />
        <PrintedKey {...raiseKey(betInto)} on={false} onClick={noop} />
        <PrintedKey keyLabel="F" label="Fold" on={false} onClick={noop} />
      </div>
    );
  const { pre, call, callAnyOk, toggle } = picker;
  return (
    // Click only: on your turn the same letters mean other moves, so a key pressed a beat early would set the wrong one.
    <div className={STACK}>
      <PreActionBox
        label={call ? `Call ${call}` : "Check"}
        ticked={pre?.kind === "call"}
        onClick={() => toggle({ kind: "call", amount: call })}
      />
      <PreActionBox
        label="Call any"
        ticked={pre?.kind === "any"}
        disabled={!callAnyOk}
        onClick={() => toggle({ kind: "any" })}
      />
      <PreActionBox
        label="Check/fold"
        ticked={pre?.kind === "checkFold"}
        onClick={() => toggle({ kind: "checkFold" })}
      />
    </div>
  );
}

/** A pre-action: a box in the key's place, so it reads as something to tick; gold once ticked. */
function PreActionBox({
  label,
  ticked,
  disabled = false,
  onClick,
}: {
  label: string;
  ticked: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={ticked}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "group flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold uppercase tracking-[0.18em] transition-[color,text-shadow] duration-300",
        disabled
          ? "cursor-default text-white/20"
          : cn(
              PRESS,
              ticked
                ? "text-amber-300 [text-shadow:0_0_8px_rgba(252,211,77,0.4)]"
                : "text-white/60 hover:text-white/90",
            ),
      )}
    >
      <span
        className={cn(
          "flex size-6 flex-none items-center justify-center rounded-[4px] border transition-colors duration-200",
          ticked
            ? "border-amber-300 bg-amber-300"
            : "border-current group-hover:border-white/90",
        )}
      >
        {ticked && (
          <svg viewBox="0 0 12 12" aria-hidden className="size-3.5">
            <path
              d="M2 6.5 L5 9 L10 3"
              fill="none"
              stroke="#14321f"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {label}
    </button>
  );
}

/** Your legal moves; betting or raising opens a menu for the amount, upward. Mount afresh for each turn. */
export function BettingControls({
  hand,
  legal,
  act,
}: {
  hand: HoldemHandView;
  legal: HoldemLegalActions;
  act: (action: HoldemTableAction) => void;
}) {
  const range = legal.bet ?? legal.raise;
  const [open, setOpen] = useState(false);
  const openedAt = useRef(0);
  const amountInput = useRef<HTMLInputElement>(null);
  // Starts at the minimum, so there's always an amount to send.
  const [picked, setPicked] = useState(range?.min ?? 0);
  // What's in the box mid-typing, which may not be a legal amount yet; null once a preset takes over.
  const [typed, setTyped] = useState<string | null>(null);
  // With only an all-in left to raise, there's no amount to choose.
  const allInOnly = !!range && range.min === range.max;
  const max = range?.max ?? 0;
  const amount = Math.min(max, typed !== null ? Number(typed || 0) : picked);
  const short = !!range && amount < range.min;
  const shown = typed ?? String(amount);
  const chosen = allInOnly || (!!range && !short);
  const presets = range ? betPresets(hand, legal.call ?? 0, range) : [];
  // Two can come to the same amount in a small pot; only the first lights.
  const selected = presets.find(
    (p) => p.legal && typed === null && p.amount === amount,
  );

  const type = (digits: string) =>
    setTyped(digits.replace(/\D/g, "").replace(/^0+/, "").slice(0, 5));
  const pick = (n: number) => {
    setPicked(n);
    setTyped(null);
  };

  // Only when bet into: folding when you could check for free is always a slip.
  const canFold = legal.fold && !legal.check;
  const fold = () => canFold && act({ type: "fold" });
  const checkOrCall = () => act({ type: legal.check ? "check" : "call" });
  const action = legal.bet ? "bet" : "raise";
  const confirm = () => range && chosen && act({ type: action, amount });
  const close = () => setOpen(false);
  const raise = () => {
    if (allInOnly) confirm();
    else if (range) {
      openedAt.current = performance.now();
      pick(range.min);
      setOpen(true);
    }
  };

  // Opened: straight into the amount, the cursor after it. Not on touch screens, where it would raise the keyboard.
  useEffect(() => {
    const box = amountInput.current;
    if (!open || !box || !matchMedia("(pointer: fine)").matches) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || ignoreKey(e)) return;
      // Typing anywhere starts a new amount, in the box.
      if (open && /^\d$/.test(e.key)) {
        e.preventDefault();
        type(e.key);
        amountInput.current?.focus();
        return;
      }
      const moves: Record<string, () => void> = open
        ? { enter: confirm, escape: close }
        : { f: fold, c: checkOrCall, r: raise, b: raise };
      const move = moves[e.key.toLowerCase()];
      if (!move) return;
      e.preventDefault();
      move();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const allIn = `All-in ${amount}`;
  const key = raiseKey(hand.currentBet > 0);

  if (!open || !range) {
    return (
      // Check or call first, the usual move; fold last, the hardest to hit by habit.
      <div className={STACK}>
        <PrintedKey
          keyLabel="C"
          label={
            legal.check ? (
              "Check"
            ) : (
              <>
                Call{" "}
                {/* What it costs you, the one number to read at a glance. */}
                <span className="text-amber-300 [text-shadow:0_0_10px_rgba(252,211,77,0.45)]">
                  {legal.call}
                </span>
              </>
            )
          }
          on
          onClick={checkOrCall}
        />
        <PrintedKey
          keyLabel={key.keyLabel}
          label={allInOnly ? allIn : key.label}
          on={!!range}
          onClick={raise}
        />
        <PrintedKey keyLabel="F" label="Fold" on={canFold} onClick={fold} />
      </div>
    );
  }

  const fill = range
    ? ((amount - range.min) / (max - range.min || 1)) * 100
    : 0;
  const nudge = (by: number) =>
    range && pick(Math.max(range.min, Math.min(max, amount + by)));
  return (
    // Like the keys: as tall as the cards. One four-column grid, so every row starts and ends on the same edges.
    <div className={MENU}>
      <div className={BOX_ROW}>
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={!preset.legal}
            aria-pressed={preset === selected}
            // Keeps focus off it, so the keys carry on working.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(preset.amount)}
            className={cn(
              BOX,
              "whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.06em] transition-[color,border-color,background-color] duration-300",
              // Out of range: faint and inert, so it never looks pickable.
              !preset.legal
                ? "cursor-default border-white/10 text-white/20"
                : cn(
                    PRESS,
                    preset === selected
                      ? "border-amber-300/80 bg-amber-300/10 text-amber-300"
                      : "text-white/80 hover:border-white/50 hover:text-white",
                  ),
            )}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className={BOX_ROW}>
        <input
          ref={amountInput}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Type an amount"
          aria-invalid={short}
          value={shown}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            // The amount shown, not one typed: the first digit replaces it.
            if (typed === null && /^\d$/.test(e.key)) {
              e.preventDefault();
              type(e.key);
            }
            if (e.key === "Enter") confirm();
            if (e.key === "Escape") close();
          }}
          // Red under the minimum, when it can't be sent. 16px on phones, or iOS zooms in on focus.
          className={cn(
            BOX,
            "w-full min-w-0 text-center text-base font-bold tabular-nums outline-none focus:border-white/70 md:text-[13px]",
            short ? "text-rose-300" : "text-amber-300",
          )}
        />
        <div className={cn(BOX, "col-span-3 gap-1")}>
          <button
            type="button"
            aria-label={`Less by ${BIG_BLIND}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => nudge(-BIG_BLIND)}
            className={cn(STEP, PRESS)}
          >
            −
          </button>
          <input
            type="range"
            aria-label="Amount"
            min={range.min}
            max={max}
            value={Math.max(range.min, amount)}
            onChange={(e) => pick(Number(e.target.value))}
            // Gold up to the amount.
            style={{
              background: `linear-gradient(to right, #fcd34d ${fill}%, rgba(255,255,255,0.22) ${fill}%)`,
            }}
            className="h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full outline-none [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.5)]"
          />
          <button
            type="button"
            aria-label={`More by ${BIG_BLIND}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => nudge(BIG_BLIND)}
            className={cn(STEP, PRESS)}
          >
            +
          </button>
        </div>
      </div>
      {/* Back at the left edge, the confirm at the right: its label changing never moves Back. */}
      <div className="flex h-6 w-full items-center justify-between whitespace-nowrap">
        <PrintedKey keyLabel="Esc" label="Back" on onClick={close} />
        <PrintedKey
          keyLabel="↵"
          label={amount === max ? "All-in" : key.label}
          on={chosen}
          onClick={() => {
            // A double click on Raise mustn't bet.
            if (performance.now() - openedAt.current > DOUBLE_CLICK_MS)
              confirm();
          }}
        />
      </div>
    </div>
  );
}

// The two rows of boxes take the cards' spare height (up to 36px), not the gaps between them; 36px to tap on phones.
const BOX_ROW =
  "grid h-9 w-full grid-cols-4 gap-1.5 md:h-auto md:max-h-9 md:min-h-6 md:flex-1";
// The bet menu's boxes: outlined on the felt, as the keys' caps are.
const BOX =
  "flex h-full items-center justify-center rounded-[3px] border border-white/30 bg-black/15";
// The slider's − and + at its ends.
const STEP =
  "flex h-full w-6 flex-none items-center justify-center text-[15px] font-semibold leading-none text-white/75 hover:text-white";
