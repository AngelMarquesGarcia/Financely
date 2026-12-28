/**
 * A text without case or accents, to compare texts by their letters: "Café" and "CAFE" both give
 * "cafe", and "ñ" gives "n".
 */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
