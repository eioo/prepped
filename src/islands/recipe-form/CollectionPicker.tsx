import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus } from "lucide-react";
import { t } from "@/lib/i18n";
import type { NamedOption } from "./types";

interface Props {
  availableCollections: NamedOption[];
  selectedCollections: number[];
  setSelectedCollections: Dispatch<SetStateAction<number[]>>;
  newCollectionName: string;
  setNewCollectionName: Dispatch<SetStateAction<string>>;
  creatingCollection: boolean;
  createCollection: () => void;
}

export default function CollectionPicker({
  availableCollections,
  selectedCollections,
  setSelectedCollections,
  newCollectionName,
  setNewCollectionName,
  creatingCollection,
  createCollection,
}: Props) {
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-medium tracking-tight">{t("recipe.collections")}</h2>
      <div className="flex flex-wrap gap-2">
        {availableCollections.map((col) => (
          <button
            key={col.id}
            type="button"
            onClick={() =>
              setSelectedCollections((prev) =>
                prev.includes(col.id) ? prev.filter((id) => id !== col.id) : [...prev, col.id],
              )
            }
            aria-pressed={selectedCollections.includes(col.id)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
              selectedCollections.includes(col.id)
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-secondary"
            }`}
          >
            {col.name}
          </button>
        ))}
      </div>
      <div className="flex gap-2 items-center">
        <Input
          placeholder={t("form.newCollection")}
          value={newCollectionName}
          onChange={(e) => setNewCollectionName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              createCollection();
            }
          }}
          className="h-8 w-44 px-3.5 text-sm"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={createCollection}
          disabled={creatingCollection || !newCollectionName.trim()}
        >
          <Plus />
          {t("form.add")}
        </Button>
      </div>
    </div>
  );
}
