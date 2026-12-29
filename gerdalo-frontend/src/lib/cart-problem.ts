/**
 * The message key of a refused or unanswered cart action. A request without a status never got an answer;
 * only the browser knows whether that is because the internet is gone.
 */
export function cartProblemKey(status: number | undefined, code: string | undefined, online: boolean) {
  if (status === 0) return online ? 'noResponse' : 'offline';
  return code === 'stock' ? 'stockError' : code === 'price' ? 'priceError' : code === 'pack' ? 'pack' : code === 'rush' ? 'rushError'
    : code === 'unavailable' || code === 'design' ? 'unavailableError' : 'saveError';
}
