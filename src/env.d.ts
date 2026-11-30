/** What the page's own scripts tell each other, and what older browsers call things. */

interface CaretDetail {
  line: number;
  col: number;
}

interface DocumentEventMap {
  /** Where the editor's caret is (Caret.astro), for the status bar */
  caret: CustomEvent<CaretDetail>;
}

interface Window {
  /** Safari before 14.1 */
  webkitAudioContext?: typeof AudioContext;
}

interface Document {
  /** Safari's older way to find the text under a point, kept for the browsers that lack the newer one */
  caretRangeFromPoint(x: number, y: number): Range | null;
}
