import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Buyers write this text; every place that shows it must print it as text, never as markup.
const files = [
  '../components/website/reviews/ProductFeedback.tsx',
  '../components/website/reviews/ReviewForm.tsx',
  '../components/website/account/AccountReviews.tsx',
  '../components/website-dashboard/ReviewQueue.tsx',
];

test('review and question text is never written as HTML', () => {
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML/, file);
  }
});
