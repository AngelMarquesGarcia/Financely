import { Channels } from './channels';
import { handle } from './ipc-utils';
import { periodSummaryService } from '../services/period-summary.service';
import { PeriodT, PeriodSummaryT } from '@shared/types';
import { Period, PeriodSummary } from '@shared/domain';

export function registerPeriodSummaryHandlers(): void {
  handle(Channels.PERIOD_SUMMARY_CREATE, (_event, period: PeriodT) =>
    periodSummaryService.create(Period.from(period)),
  );

  handle(Channels.PERIOD_SUMMARY_UPSERT, (_event, summary: PeriodSummaryT) =>
    periodSummaryService.upsert(summary),
  );

  handle(Channels.PERIOD_SUMMARY_GET_ALL, () => periodSummaryService.getAll());

  handle(Channels.PERIOD_SUMMARY_GET_LATEST, (_event, envelopeId: number) =>
    periodSummaryService.getLatestPeriodSummary(envelopeId),
  );

  handle(Channels.PERIOD_SUMMARY_GET_BY_PERIOD, (_event, period: PeriodT) =>
    periodSummaryService.getByPeriod(Period.from(period)),
  );

  handle(Channels.PERIOD_SUMMARY_UPDATE, (_event, summary: PeriodSummaryT) =>
    periodSummaryService.update(PeriodSummary.from(summary)),
  );

  handle(Channels.PERIOD_SUMMARY_DELETE, (_event, period: PeriodT) =>
    periodSummaryService.delete(Period.from(period)),
  );
}
