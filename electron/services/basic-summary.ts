import { BasicSummary, MovementT } from '@shared/types';
import { AppError, AppErrorCode } from '@shared/error-codes';

/**
 * A movement's contribution to a given scope (like Movement.amountFor). When `envelopeId` is null the
 * movement counts at its full amount (account-level or non-pool filter slices). Otherwise its
 * allocation to that envelope; undefined if it has none.
 */
export function amountForEnvelope(m: MovementT, envelopeId: number | null): number | undefined {
  if (envelopeId == null) return m.quantityCents;
  return m.envelopeIdMap.get(envelopeId);
}

/**
 * Aggregates a movement list into a BasicSummary. `envelopeId` selects per-envelope partial amounts (a
 * split contributes only its slice); null uses each movement's full amount, counted once. An empty
 * list yields all-zero aggregates.
 */
export function computeBasicSummary(
  movements: MovementT[],
  envelopeId: number | null = null,
): BasicSummary {
  let totalIncomeCents = 0;
  let incomeCount = 0;
  let totalExpenseCents = 0;
  let expenseCount = 0;
  for (const movement of movements) {
    const amount = amountForEnvelope(movement, envelopeId);
    // Callers pass only movements attributed to that envelope (their queries filter by it), so a
    // missing allocation is our bug. Not a full-total fallback: that would over-count a split.
    if (amount == undefined) {
      throw new AppError(AppErrorCode.INTEGRITY_CHECK_FAILED, {
        message: `movement ${movement.id} has no allocation to envelope ${envelopeId}`,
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
    totalIncomeCents,
    totalExpenseCents,
    cashFlowCents,
    avgExpenseCents,
    avgIncomeCents,
    avgMovementAmountCents,
  };
}
