import { Channels } from './channels';
import { handle, validId } from './ipc-utils';
import { existing } from '../services/checks';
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
        creationDate: Date;
        startingBalance?: number;
        budgetCents?: number | null;
        maxSavingsCents?: number | null;
        overflowsTo?: number | null;
      },
    ) =>
      envelopeService.create(
        arg.name,
        arg.accountId,
        arg.creationDate,
        arg.startingBalance,
        arg.budgetCents,
        arg.maxSavingsCents,
        arg.overflowsTo,
      ),
  );

  handle(Channels.ENVELOPE_GET_ALL, () => envelopeService.getAll());

  handle(Channels.ENVELOPE_GET_BY_ID, (_event, id: number) =>
    existing(envelopeService.getById(validId(id, 'Envelope')), 'Envelope', id),
  );

  handle(Channels.ENVELOPE_UPDATE, (_event, envelope: EnvelopeT) => {
    validId(envelope?.id, 'Envelope');
    return envelopeService.update(Envelope.from(envelope));
  });

  handle(Channels.ENVELOPE_DELETE, (_event, id: number) =>
    envelopeService.delete(validId(id, 'Envelope')),
  );

  handle(Channels.ENVELOPE_SET_DEFAULT, (_event, id: number) =>
    envelopeService.setDefault(validId(id, 'Envelope')),
  );

  handle(Channels.ENVELOPE_MERGE, (_event, fromId: number, intoId: number) =>
    envelopeService.merge(validId(fromId, 'Envelope'), validId(intoId, 'Envelope')),
  );
}
