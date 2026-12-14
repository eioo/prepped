import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus } from "lucide-react";
import { t } from "@/lib/i18n";
import type { NamedOption } from "./types";

interface Props {
  availableTags: NamedOption[];
  selectedTags: number[];
  setSelectedTags: Dispatch<SetStateAction<number[]>>;
  newTagName: string;
  setNewTagName: Dispatch<SetStateAction<string>>;
  creatingTag: boolean;
  createTag: () => void;
}

export default function TagPicker({
  availableTags,
  selectedTags,
  setSelectedTags,
  newTagName,
  setNewTagName,
  creatingTag,
  createTag,
}: Props) {
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-medium tracking-tight">{t("recipe.tags")}</h2>
      <div className="flex flex-wrap gap-2">
        {availableTags.map((tag) => (
          <button
            key={tag.id}
            type="button"
            onClick={() =>
              setSelectedTags((prev) =>
                prev.includes(tag.id) ? prev.filter((id) => id !== tag.id) : [...prev, tag.id],
              )
            }
            aria-pressed={selectedTags.includes(tag.id)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
              selectedTags.includes(tag.id)
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-secondary"
            }`}
          >
            {tag.name}
          </button>
        ))}
      </div>
      <div className="flex gap-2 items-center">
        <Input
          placeholder={t("form.newTag")}
          value={newTagName}
          onChange={(e) => setNewTagName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              createTag();
            }
          }}
          className="h-8 w-44 px-3.5 text-sm"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={createTag}
          disabled={creatingTag || !newTagName.trim()}
        >
          <Plus />
          {t("form.add")}
        </Button>
      </div>
    </div>
  );
}
