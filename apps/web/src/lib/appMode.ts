/** True only in the bundled Capacitor app build (`vite build --mode app|apptest`). Always false on the website. */
export const APP_MODE = import.meta.env.VITE_APP_MODE === 'true';
