/** Field rules shared by the create and update DTOs. */
export const NAME_MAX = 80;
export const COMPANY_NAME_MIN = 2;
export const COMPANY_NAME_MAX = 150;
export const EMAIL_MAX = 200;
export const ADDRESS_MAX = 200;
export const CITY_MAX = 100;
export const NOTES_MAX = 2000;

/** Moroccan CIN: 1–2 letters then digits, e.g. "BE123456". */
export const CIN_PATTERN = /^[A-Z]{1,2}\d{1,8}$/;
/** Moroccan ICE: exactly 15 digits. */
export const ICE_PATTERN = /^\d{15}$/;
/** Digits with optional +, spaces, dots, dashes and parentheses. */
export const PHONE_PATTERN = /^[+\d][\d\s().-]{5,29}$/;
