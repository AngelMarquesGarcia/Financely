/** The stripe of the simple and the collapsible stat cards: the theme's brand or info colour, or any CSS colour. */
export type StripeColor = 'brand' | 'info' | (string & {});

export function stripeColor(stripe: StripeColor): string {
  if (stripe === 'brand') return 'var(--brand)';
  if (stripe === 'info') return 'var(--color-info)';
  return stripe;
}
