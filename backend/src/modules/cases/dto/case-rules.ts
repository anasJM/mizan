/** Field rules shared by the create and update DTOs. */
export const TITLE_MIN = 3;
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;
export const COURT_MAX = 150;
export const OPPOSING_PARTY_MAX = 200;
/** A small firm: more assignees than this is a mistake. */
export const MAX_ASSIGNEES = 20;
export const DEADLINE_TITLE_MIN = 2;
export const DEADLINE_TITLE_MAX = 200;
/** Far more than a real case has: stops a case document growing without bound. */
export const MAX_DEADLINES = 100;
