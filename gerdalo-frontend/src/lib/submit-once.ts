export function submitOnce() {
  let pending = false;
  return async (submit: () => void | Promise<void>) => {
    if (pending) return;
    pending = true;
    try {
      await submit();
    } finally {
      pending = false;
    }
  };
}
