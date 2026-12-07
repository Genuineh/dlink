export type TextMode = 'auto' | 'paste' | 'type';

/** Non-ASCII text is unreliable as keysyms on some Wayland apps. */
export function preferClipboard(text: string): boolean {
  return /[^\x00-\x7f]/.test(text);
}

/**
 * Splits committed IME text into the chunks that are sent to the remote:
 * line breaks become Enter presses, other text is pasted as one block.
 */
export function inputChunks(text: string): { paste: string[]; enter: number } {
  const normalized = text.replace(/\r\n?/g, '\n');
  const parts = normalized.split('\n');
  const enter = parts.length - 1;
  return { paste: parts.filter((part) => part.length > 0), enter };
}
