/** Most chips a bet's stack shows. */
export const MAX_SHOWN = 8;
/** How far each chip in a stack sits from the one below it, in px: a thin slice, so stacks read as tall. */
export const STACK_STEP = 3;
/** How far a full bet stack's top chip rises above its bottom one, in px. */
export const MAX_STACK_RISE_PX = (MAX_SHOWN - 1) * STACK_STEP;
