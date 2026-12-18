import { IsIn } from 'class-validator';
import { SETTABLE_STATUSES, type SettableStatus } from '../cases.types.js';

/** `PATCH /cases/:id/status`. Archiving has its own routes (archive/unarchive). */
export class ChangeStatusDto {
  @IsIn(SETTABLE_STATUSES)
  status: SettableStatus;
}
