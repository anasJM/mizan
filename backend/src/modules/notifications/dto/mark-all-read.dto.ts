import { IsInstant } from '../../calendar/dto/is-instant.js';

/** "Tout marquer comme lu": only what was on screen, not a reminder that arrived meanwhile. */
export class MarkAllReadDto {
  /** `createdAt` of the newest notification shown. */
  @IsInstant()
  until: string;
}
