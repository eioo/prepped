import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GripVertical, Trash2 } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { t } from "@/lib/i18n";
import type { Ingredient, IngredientWithId } from "./types";

interface IngredientRowProps {
  ing: IngredientWithId;
  index: number;
  onUpdate: (index: number, field: keyof Ingredient, value: string) => void;
  onRemove: (index: number) => void;
  disableRemove: boolean;
  showGroup: boolean;
  sortable?: boolean;
}

function IngredientRowFields({
  ing,
  index,
  onUpdate,
  onRemove,
  disableRemove,
  showGroup,
  dragHandleProps,
}: {
  ing: IngredientWithId;
  index: number;
  onUpdate: (index: number, field: keyof Ingredient, value: string) => void;
  onRemove: (index: number) => void;
  disableRemove: boolean;
  showGroup: boolean;
  dragHandleProps: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 min-w-0 sm:flex-1 sm:flex-nowrap">
        <button
          type="button"
          className="touch-none cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground shrink-0"
          {...dragHandleProps}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <Input
          placeholder={t("form.amount")}
          value={ing.amount}
          onChange={(e) => onUpdate(index, "amount", e.target.value)}
          className="min-w-0 flex-1 sm:w-24 sm:flex-none"
        />
        <Input
          placeholder={t("form.unit")}
          value={ing.unit}
          onChange={(e) => onUpdate(index, "unit", e.target.value)}
          className="min-w-0 flex-1 sm:w-24 sm:flex-none"
        />
        <Input
          placeholder={t("form.ingredientName")}
          value={ing.name}
          onChange={(e) => onUpdate(index, "name", e.target.value)}
          className="order-last ml-6 min-w-0 basis-[calc(100%-1.5rem)] sm:order-none sm:ml-0 sm:flex-1"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onRemove(index)}
          aria-label={t("common.delete")}
          disabled={disableRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      {showGroup && (
        <Input
          placeholder={t("form.group")}
          value={ing.group || ""}
          onChange={(e) => onUpdate(index, "group", e.target.value)}
          className="ml-6 w-[calc(100%-1.5rem)] sm:ml-0 sm:w-28"
        />
      )}
    </>
  );
}

function SortableIngredientRow(props: IngredientRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.ing._dndId,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="grid grid-cols-1 gap-2 sm:flex sm:items-center sm:gap-2"
    >
      <IngredientRowFields
        ing={props.ing}
        index={props.index}
        onUpdate={props.onUpdate}
        onRemove={props.onRemove}
        disableRemove={props.disableRemove}
        showGroup={props.showGroup}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

export default function IngredientRow({ sortable = false, ...props }: IngredientRowProps) {
  if (sortable) return <SortableIngredientRow {...props} />;

  return (
    <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center sm:gap-2">
      <IngredientRowFields
        ing={props.ing}
        index={props.index}
        onUpdate={props.onUpdate}
        onRemove={props.onRemove}
        disableRemove={props.disableRemove}
        showGroup={props.showGroup}
        dragHandleProps={{ "aria-hidden": true, tabIndex: -1 }}
      />
    </div>
  );
}
