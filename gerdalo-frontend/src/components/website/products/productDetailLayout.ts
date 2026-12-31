export const detailGrid = {
  display: 'grid',
  alignItems: 'start',
  gap: 2,
  gridTemplateColumns: {
    xs: 'minmax(0,1fr)',
    sm: 'repeat(2,minmax(0,1fr))',
    lg: 'minmax(0,43fr) minmax(0,32fr) minmax(0,25fr)',
  },
} as const;

export const detailPadding = { xs: 2, sm: 1.5, md: 2, xl: 2.5 };

export const designGrid = {
  ...detailGrid,
  alignItems: 'stretch',
  gridTemplateColumns: {
    ...detailGrid.gridTemplateColumns,
    lg: 'minmax(0,38fr) minmax(0,36fr) minmax(0,26fr)',
  },
} as const;
