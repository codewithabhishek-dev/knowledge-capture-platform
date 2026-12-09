import { useId, useMemo, useState } from "react";
import { assignTagColors, type Tag } from "@knowledge-capture/shared";
import { XIcon } from "./icons";

interface TagSelectProps {
  tags: Tag[];
  selectedIds: string[];
  onChange: (tagIds: string[]) => void;
  disabled?: boolean;
}

// Existing tags only: tags are created on the website's Tags page. Selected tags show as the
// same paper labels as on the website, colours included (shared assignTagColors).
export function TagSelect({ tags, selectedIds, onChange, disabled }: TagSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listId = useId();
  const colors = useMemo(() => assignTagColors(tags), [tags]);

  if (tags.length === 0) {
    return <p className="hint">No tags yet. Create tags on the website&rsquo;s Tags page to use them here.</p>;
  }

  const selected = tags.filter((tag) => selectedIds.includes(tag.id));
  const needle = query.trim().toLowerCase();
  const matches = tags.filter((tag) => tag.name.toLowerCase().includes(needle));
  const toggle = (id: string) =>
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);

  return (
    <div className="tag-select">
      <div className="tag-row">
        {selected.map((tag) => (
          <span key={tag.id} className="tag-label" data-tag-color={colors.get(tag.id)} title={tag.name}>
            <span className="tag-label-face">
              <span className="tag-label-hole" aria-hidden="true" />
              <span className="truncate">{tag.name}</span>
              <button
                type="button"
                className="tag-remove"
                aria-label={`Remove tag ${tag.name}`}
                disabled={disabled}
                onClick={() => toggle(tag.id)}
              >
                <XIcon />
              </button>
            </span>
          </span>
        ))}
        <button
          type="button"
          className="button button-ghost button-xs"
          aria-expanded={open}
          aria-controls={listId}
          disabled={disabled}
          onClick={() => setOpen((value) => !value)}
        >
          {selected.length ? "Edit tags" : "Add tags"}
        </button>
      </div>

      {open && (
        <div className="panel" id={listId}>
          <input
            className="field"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a tag..."
            aria-label="Find a tag"
            autoComplete="off"
            autoFocus
          />
          <ul role="listbox" aria-multiselectable="true" aria-label="Tags" className="options">
            {matches.length === 0 && <li className="hint option-empty">No matching tags.</li>}
            {matches.map((tag) => {
              const isSelected = selectedIds.includes(tag.id);
              return (
                <li key={tag.id} role="option" aria-selected={isSelected}>
                  <button type="button" className="option" disabled={disabled} onClick={() => toggle(tag.id)}>
                    <span className="option-check" aria-hidden="true">{isSelected ? "✓" : ""}</span>
                    <span className="truncate">{tag.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
