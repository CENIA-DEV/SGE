// Text length caps enforced by the backend (app/schemas/evaluation_process.py,
// app/schemas/guideline.py).
// Keep in sync: a mismatch shows up as "El texto es demasiado largo." on save.
export const PROCESS_NAME_MAX_LENGTH = 300;
export const PROCESS_REQUIRED_PROFILE_MAX_LENGTH = 20_000;
export const GUIDELINE_NAME_MAX_LENGTH = 255;
