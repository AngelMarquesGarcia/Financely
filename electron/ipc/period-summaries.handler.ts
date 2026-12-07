import { Channels } from './channels';
import { handle, validId } from './ipc-utils';
import { periodSummaryService } from '../services/period-summary.service';
import { PeriodT, PeriodSummaryT } from '@shared/types';
import { Period, PeriodSummary } from '@shared/domain';

export function registerPeriodSummaryHandlers(): void {
  handle(Channels.PERIOD_SUMMARY_CREATE, (_event, period: PeriodT) => {
    const p = Period.from(period);
    periodSummaryService.checkPeriod(p);
    return periodSummaryService.create(p);
  });

  handle(Channels.PERIOD_SUMMARY_UPSERT, (_event, summary: PeriodSummaryT) =>
    periodSummaryService.upsert(summary),
  );

  handle(Channels.PERIOD_SUMMARY_GET_ALL, () => periodSummaryService.getAll());

  handle(Channels.PERIOD_SUMMARY_GET_LATEST, (_event, envelopeId: number) =>
    periodSummaryService.getLatestPeriodSummary(validId(envelopeId, 'Envelope')),
  );

  // null when the month has no summary: not stale data (a period names an account and an envelope,
  // which are checked), just a month without activity.
  handle(Channels.PERIOD_SUMMARY_GET_BY_PERIOD, (_event, period: PeriodT) => {
    const p = Period.from(period);
    periodSummaryService.checkPeriod(p);
    return periodSummaryService.getByPeriod(p);
  });

  handle(Channels.PERIOD_SUMMARY_UPDATE, (_event, summary: PeriodSummaryT) =>
    periodSummaryService.update(PeriodSummary.from(summary)),
  );

  handle(Channels.PERIOD_SUMMARY_DELETE, (_event, period: PeriodT) =>
    periodSummaryService.delete(Period.from(period)),
  );
}
