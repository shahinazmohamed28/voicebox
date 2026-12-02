// Shared chart theming so every dashboard looks like one product.
export const TIP_STYLE = {
  background: 'rgba(20, 22, 50, .95)',
  border: 'none',
  borderRadius: 10,
  boxShadow: '0 24px 60px -16px rgba(76, 62, 196, .35)',
  color: '#fff',
  fontSize: 13,
  padding: '10px 13px',
};
export const TIP_LABEL_STYLE = { color: '#c7c9e8', fontWeight: 700, marginBottom: 2 };
export const TIP_ITEM_STYLE = { color: '#fff' };
export const CURSOR_STYLE = { fill: 'rgba(124, 58, 237, .07)' };
export const AXIS_TICK = { fill: '#676c8e', fontSize: 12 };
export const GRID_STROKE = '#e9eaf6';

// Inline this JSX directly inside a chart: recharts does not mount custom child components.
export const barGradient = (id, from = '#6d5bf0', to = '#7c3aed') => (
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={from} />
      <stop offset="100%" stopColor={to} />
    </linearGradient>
  </defs>
);
