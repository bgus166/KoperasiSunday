/**
 * Palet khusus generator PDF server-side (@react-pdf/renderer)
 * yang tidak membaca CSS custom properties DOM.
 * Selaraskan dengan nilai Layer 1 di src/styles/tokens.css.
 */
export const PDF_PALETTE = {
  ink: '#0A0D0C',
  muted: '#505A57',
  white: '#FFFFFF',
  border: '#DDE1DA',
  tint: '#F1F7E1',
} as const;
