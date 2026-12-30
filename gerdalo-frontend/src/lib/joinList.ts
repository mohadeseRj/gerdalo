/** A short list in running text, with the comma of the page language. */
export const joinList = (parts: unknown[], locale: string) => parts.join(locale === "fa" ? "، " : ", ");
