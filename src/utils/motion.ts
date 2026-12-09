/** The style that types an element's text in as the page loads ([data-type], styles/global.css): how
 * many characters there are, and how long after the page opens it starts, in s */
export const typed = (text: string, delay: number): string => `--n:${String(Math.max(1, text.length))};--d:${delay.toFixed(2)}s`;

/** A section's number, as the page shows it: 01, 02… */
export const numbered = (i: number): string => String(i + 1).padStart(2, '0');
