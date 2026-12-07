import { Channels } from './channels';
import { handle, validId } from './ipc-utils';
import { transferService } from '../services/transfer.service';

export function registerTransferHandlers(): void {
  handle(
    Channels.TRANSFER_CREATE,
    (
      _event,
      arg: {
        fromEnvelopeId: number;
        toEnvelopeId: number;
        quantityCents: number;
        date: Date;
        notes: string | null;
      },
    ) =>
      // Manual transfers are always user-created (isAuto = false); auto only comes from the redirect.
      transferService.create(
        arg.fromEnvelopeId,
        arg.toEnvelopeId,
        arg.quantityCents,
        arg.date,
        false,
        arg.notes,
      ),
  );

  handle(Channels.TRANSFER_GET_ALL, (_event) => transferService.getAll());

  handle(Channels.TRANSFER_GET_FOR_ENVELOPE, (_event, envelopeId: number) =>
    transferService.getForEnvelope(validId(envelopeId, 'Envelope')),
  );

  handle(Channels.TRANSFER_DELETE, (_event, id: number) =>
    transferService.delete(validId(id, 'Transfer')),
  );
}
