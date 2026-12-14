// Categories can have one level of subcategories (Food > Groceries). These helpers order and label them.

/** Options for a <select>: each parent followed by its subcategories. */
export function categoryOptions(cats, type) {
  const list = (cats || []).filter((c) => !type || c.type === type);
  const byName = (a, b) => a.name.localeCompare(b.name);
  const ids = new Set(list.map((c) => c.id));
  const tops = list.filter((c) => !c.parentId || !ids.has(c.parentId)).sort(byName);
  const out = [];
  for (const p of tops) {
    out.push({ id: p.id, label: p.name, depth: 0, category: p });
    for (const c of list.filter((x) => x.parentId === p.id).sort(byName)) out.push({ id: c.id, label: `${p.name} › ${c.name}`, depth: 1, category: c });
  }
  return out;
}

export function categoryLabel(cats, id) {
  const c = (cats || []).find((x) => String(x.id) === String(id));
  if (!c) return '';
  const p = c.parentId ? (cats || []).find((x) => x.id === c.parentId) : null;
  return p ? `${p.name} › ${c.name}` : c.name;
}

/** Top-level categories of a type with their children, for the Categories page. */
export function categoryTree(cats, type) {
  const list = (cats || []).filter((c) => c.type === type);
  return list.filter((c) => !c.parentId).sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ ...p, children: list.filter((c) => c.parentId === p.id).sort((a, b) => a.name.localeCompare(b.name)) }));
}
