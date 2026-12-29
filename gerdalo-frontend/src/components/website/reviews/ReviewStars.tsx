import { Rating, type RatingProps } from '@mui/material';

/**
 * Rating stars that keep their colour in the dark theme, where other rating icons follow the text colour.
 * MUI styles live in a CSS layer, so only !important outranks that unlayered global rule.
 */
export default function ReviewStars(props: RatingProps) {
  return <Rating {...props} sx={{ '& svg': { color: 'inherit !important' } }} />;
}
