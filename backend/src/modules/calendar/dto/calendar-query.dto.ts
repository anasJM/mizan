import { IsInstant } from './is-instant.js';

/** `?from=&to=`: the part of the calendar on screen (`from` included, `to` excluded). */
export class CalendarQueryDto {
  @IsInstant()
  from: string;

  @IsInstant()
  to: string;
}
