import { useState } from 'react';
import { id, limit, moveOrder, transfer, type Design, type Layer } from '@/lib/editor';

type History = { past: Design[]; present: Design; future: Design[] };
export function useDesign(initial: Design, onLimit: () => void, initialPage = 0) {
  const [history, setHistory] = useState<History>({ past: [], present: initial, future: [] });
  const [page, setPage] = useState(initialPage);
  const [selected, setSelected] = useState<string>();
  const { present: design, past, future } = history;
  const layers = design.pages[page] ?? [];
  const active = layers.find(l => l.id === selected);
  const area = design.model.areas[page];
  function commit(next: Design, start = true) {
    setHistory(h => ({
      past: start ? [...h.past.slice(-79), h.present] : h.past,
      present: { ...next, approved: false }, future: [],
    }));
  }
  function changePage(index: number) {
    setPage(index);
    setSelected(undefined);
  }
  function undo(redo = false) {
    const next = redo ? future[0] : past.at(-1);
    if (!next) return;
    setHistory({ present: next, past: redo ? [...past, design] : past.slice(0, -1),
      future: redo ? future.slice(1) : [design, ...future] });
    if (next.model !== design.model || !next.pages[page]) changePage(0);
    else setSelected(undefined);
  }
  function write(items: Layer[], index = page, start = true) {
    if (items.length > limit) { onLimit(); return false; }
    commit({ ...design, pages: design.pages.map((old, i) => i === index ? items : old) }, start);
    return true;
  }
  function add(items: Layer[], index = page) {
    if (!write([...design.pages[index], ...items], index)) return false;
    if (index === page) setSelected(items.at(-1)?.id);
    return true;
  }
  function update(l: Layer, start = true) {
    write(layers.map(item => item.id === l.id ? l : item), page, start);
  }
  function remove(l: Layer) {
    if (l.locked) return;
    write(layers.filter(item => item.id !== l.id));
    if (selected === l.id) setSelected(undefined);
  }
  function select(next?: string) {
    if (active && active.id !== next && active.kind === 'text' && !active.text?.trim()) remove(active);
    setSelected(next);
  }
  function copy(l: Layer, index = page) {
    const item = index === page ? { ...l, id: id(), x: l.x + .03, y: l.y + .03 } :
      transfer(l, area, design.model.areas[index]);
    add([{ ...item, locked: false }], index);
  }
  function order(from: number, to: number) {
    if (from !== to && to >= 0 && to < layers.length && !layers[from].locked) write(moveOrder(layers, from, to));
  }
  function restore(next: Design, index = 0) {
    setHistory({ past: [], present: next, future: [] });
    changePage(index);
  }
  return { design, area, page, layers, active, selected, select, changePage, update, remove, copy, order, add, commit, undo, restore,
    canUndo: !!past.length, canRedo: !!future.length, changed: design !== initial };
}

export type Workspace = ReturnType<typeof useDesign>;
