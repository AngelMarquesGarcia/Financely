import { Channels } from './channels';
import { handle } from './ipc-utils';
import { envelopeService } from '../services/envelope.service';
import { EnvelopeT } from '@shared/types';
import { Envelope } from '@shared/domain';

export function registerEnvelopeHandlers(): void {
  handle(
    Channels.ENVELOPE_CREATE,
    (
      _event,
      arg: {
        name: string;
        accountId: number;
        startingBalance?: number;
        budgetCents?: number | null;
        maxSavingsCents?: number | null;
        overflowsTo?: number | null;
      },
    ) =>
      envelopeService.create(
        arg.name,
        arg.accountId,
        arg.startingBalance,
        arg.budgetCents,
        arg.maxSavingsCents,
        arg.overflowsTo,
      ),
  );

  handle(Channels.ENVELOPE_GET_ALL, () => envelopeService.getAll());

  handle(Channels.ENVELOPE_GET_BY_ID, (_event, id: number) => envelopeService.getById(id));

  handle(Channels.ENVELOPE_UPDATE, (_event, envelope: EnvelopeT) =>
    envelopeService.update(Envelope.from(envelope)),
  );

  handle(Channels.ENVELOPE_DELETE, (_event, id: number) => envelopeService.delete(id));

  handle(Channels.ENVELOPE_SET_DEFAULT, (_event, id: number) => envelopeService.setDefault(id));
}
