"use client";

import { Check } from "lucide-react";
import type { Tag } from "@knowledge-capture/shared";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

interface TagPickerProps {
  tags: Tag[];
  selectedIds: string[];
  onChange: (tagIds: string[]) => void;
  disabled?: boolean;
}

// Multi-select list of existing tags. Used to edit a capture's tags and to filter the list.
// Creating tags belongs to the later tag-management phase: it would plug in as an extra
// "Create" item here.
export function TagPicker({ tags, selectedIds, onChange, disabled }: TagPickerProps) {
  function toggle(id: string) {
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  }

  return (
    <Command>
      <CommandInput placeholder="Find a tag..." />
      <CommandList>
        <CommandEmpty>{tags.length === 0 ? "No tags yet." : "No matching tags."}</CommandEmpty>
        <CommandGroup>
          {tags.map((tag) => {
            const selected = selectedIds.includes(tag.id);
            return (
              <CommandItem
                key={tag.id}
                value={tag.name}
                disabled={disabled}
                onSelect={() => toggle(tag.id)}
              >
                <Check className={cn("size-4", selected ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                <span className="truncate">{tag.name}</span>
                {selected && <span className="sr-only">(selected)</span>}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
