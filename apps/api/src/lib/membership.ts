/** Member types that never pay a recurring subscription: Life, Patron, Honorary. */
export const LIFETIME_TYPES = ['LM', 'PM', 'HM'] as const;
export const isLifetimeType = (t?: string | null) => !!t && (LIFETIME_TYPES as readonly string[]).includes(t);
