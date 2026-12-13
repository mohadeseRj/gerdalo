import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";

export const TEXT_DIRECTION_TYPES = ["paragraph", "heading", "blockquote", "listItem", "bulletList", "orderedList"] as const;

function isDirectionBlock(name: string) {
  return (TEXT_DIRECTION_TYPES as readonly string[]).includes(name);
}

function collectDirectionPositions(state: EditorState) {
  const positions = new Set<number>();
  const { from, to, empty, $from } = state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if (isDirectionBlock($from.node(depth).type.name)) {
      positions.add($from.before(depth));
    }
  }

  if (!empty) {
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (isDirectionBlock(node.type.name)) positions.add(pos);
    });
  }

  return [...positions];
}

export function normalizeDir(value: string | null | undefined): "ltr" | "rtl" | null {
  const dir = value?.trim().toLowerCase();
  return dir === "ltr" || dir === "rtl" ? dir : null;
}

export function inferDirFromText(text: string): "ltr" | "rtl" | null {
  const arabic = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  if (latin > arabic && latin > 2) return "ltr";
  if (arabic > latin && arabic > 2) return "rtl";
  return null;
}

export function getActiveTextDirection(editor: Editor): "ltr" | "rtl" | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (!isDirectionBlock(node.type.name)) continue;
    return normalizeDir(node.attrs.dir);
  }
  return null;
}

export function applyDirectionToRoot(root: ParentNode, bodyDir: "ltr" | "rtl" | null = null) {
  root.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,blockquote,ul,ol").forEach((el) => {
    const htmlEl = el as HTMLElement;
    const align = (htmlEl.style.textAlign || el.getAttribute("align") || "").toLowerCase();
    const dir =
      normalizeDir(el.getAttribute("dir")) ||
      normalizeDir(htmlEl.style.direction) ||
      (align === "left" ? "ltr" : align === "right" ? "rtl" : null) ||
      inferDirFromText(el.textContent || "") ||
      bodyDir;

    if (!dir) return;
    el.setAttribute("dir", dir);
    if (!htmlEl.style.textAlign && !/^(UL|OL)$/.test(el.tagName)) {
      htmlEl.style.textAlign = dir === "ltr" ? "left" : "right";
    }
  });
}

export function applyDirectionToPastedHtml(html: string): string {
  if (!html || typeof DOMParser === "undefined") return html;

  const looksLikeDocument = /<(?:html|body)[\s>]/i.test(html);
  const doc = new DOMParser().parseFromString(looksLikeDocument ? html : `<div id="paste-root">${html}</div>`, "text/html");
  const root = looksLikeDocument ? doc.body : doc.getElementById("paste-root");
  if (!root) return html;

  const bodyDir =
    normalizeDir(doc.body.getAttribute("dir")) ||
    normalizeDir(doc.documentElement.getAttribute("dir")) ||
    normalizeDir(doc.body.style.direction);

  applyDirectionToRoot(root, bodyDir);
  return root.innerHTML;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blockTextDirection: {
      setTextDirection: (direction: "ltr" | "rtl" | null) => ReturnType;
    };
  }
}

export const TextDirection = Extension.create({
  name: "blockTextDirection",

  addGlobalAttributes() {
    return [
      {
        types: [...TEXT_DIRECTION_TYPES],
        attributes: {
          dir: {
            default: null,
            keepOnSplit: true,
            parseHTML: (element) => {
              const align = (element.style.textAlign || element.getAttribute("align") || "").toLowerCase();
              return (
                normalizeDir(element.getAttribute("dir")) ||
                normalizeDir(element.style.direction) ||
                (align === "left" ? "ltr" : align === "right" ? "rtl" : null)
              );
            },
            renderHTML: (attributes) => {
              const dir = normalizeDir(attributes.dir);
              if (!dir) return {};
              return {
                dir,
                style: `direction: ${dir}; unicode-bidi: isolate`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextDirection:
        (direction) =>
        ({ tr, state, dispatch }) => {
          const positions = collectDirectionPositions(state);
          if (!positions.length) return false;

          positions.forEach((pos) => {
            const node = tr.doc.nodeAt(pos);
            if (!node || !isDirectionBlock(node.type.name)) return;
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, dir: direction });
          });

          dispatch?.(tr);
          return true;
        },
    };
  },
});
