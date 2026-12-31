export function studioPath(path: string): string {
  return path
    .replace(/^\/designer-request\/terms(?=\/|[?#]|$)/, "/designer-guide/terms")
    .replace(/^\/designer-request(?=\/?(?:[?#]|$))/, "/studio/become-designer")
    .replace(/^\/studio\/designs\/(new|\d+)(?=\/|[?#]|$)/, "/studio/designs/selling/$1")
    .replace(/^\/account\/design-requests(?=\/|[?#]|$)/, "/studio/design-requests")
    .replace(/^\/account\/designs\/([^/?#]+)/, "/studio/designs/drafts/$1")
    .replace(/^\/account\/designs(?=\/|[?#]|$)/, "/studio/designs");
}
