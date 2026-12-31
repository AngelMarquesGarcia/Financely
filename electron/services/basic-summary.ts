import { BasicSummary, MovementT } from '@shared/types';
import { AppError, AppErrorCode } from '@shared/error-codes';

/**
 * A movement's contribution to a given scope. When `envelopeIds` is null the movement counts at its
 * full amount (account-level or non-pool filter slices). Otherwise, the sum of its allocations to
 * those envelopes; undefined if it has none.
 */
function amountForEnvelopes(
  m: MovementT,
  envelopeIds: ReadonlySet<number> | null,
): number | undefined {
  if (envelopeIds == null) return m.quantityCents;
  let sum: number | undefined;
  for (const [envelopeId, amount] of m.envelopeIdMap)
    if (envelopeIds.has(envelopeId)) sum = (sum ?? 0) + amount;
  return sum;
}

/**
 * Aggregates a movement list into a BasicSummary. `envelopeIds` selects those envelopes' partial
 * amounts (a split contributes only their slices, as one movement); null uses each movement's full
 * amount, counted once. An empty list of movements yields all-zero aggregates.
 */
export function computeBasicSummary(
  movements: MovementT[],
  envelopeIds: readonly number[] | null = null,
): BasicSummary {
  const scope = envelopeIds && new Set(envelopeIds);
  let totalIncomeCents = 0;
  let incomeCount = 0;
  let totalExpenseCents = 0;
  let expenseCount = 0;
  for (const movement of movements) {
    const amount = amountForEnvelopes(movement, scope);
    // Callers pass only movements attributed to those envelopes (their queries filter by it), so a
    // missing allocation is our bug. Not a full-total fallback: that would over-count a split.
    if (amount == undefined) {
      throw new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
        message: `movement ${movement.id} has no allocation to envelopes ${envelopeIds}`,
      });
    }
    if (movement.isPositive) {
      totalIncomeCents += amount;
      incomeCount++;
    } else {
      totalExpenseCents += amount;
      expenseCount++;
    }
  }
  const movementCount = movements.length;
  const cashFlowCents = totalIncomeCents - totalExpenseCents;
  const avgIncomeCents = incomeCount != 0 ? totalIncomeCents / incomeCount : 0;
  const avgExpenseCents = expenseCount != 0 ? totalExpenseCents / expenseCount : 0;
  const avgMovementAmountCents =
    movementCount != 0 ? (totalIncomeCents + totalExpenseCents) / movementCount : 0;

  return {
    movementCount,
    incomeCount,
    totalIncomeCents,
    totalExpenseCents,
    cashFlowCents,
    avgExpenseCents,
    avgIncomeCents,
    avgMovementAmountCents,
  };
}
