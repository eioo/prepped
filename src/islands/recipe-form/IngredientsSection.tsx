import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Layers, Plus } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { t } from "@/lib/i18n";
import IngredientRow from "./IngredientRow";
import { emptyIngredient, withDndId, type Ingredient, type IngredientWithId } from "./types";

interface Props {
  ingredients: IngredientWithId[];
  setIngredients: Dispatch<SetStateAction<IngredientWithId[]>>;
  showGroups: boolean;
  setShowGroups: Dispatch<SetStateAction<boolean>>;
  isHydrated: boolean;
}

export default function IngredientsSection({
  ingredients,
  setIngredients,
  showGroups,
  setShowGroups,
  isHydrated,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setIngredients((items) => {
        const oldIndex = items.findIndex((i) => i._dndId === active.id);
        const newIndex = items.findIndex((i) => i._dndId === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }

  function updateIngredient(index: number, field: keyof Ingredient, value: string) {
    const updated = [...ingredients];
    updated[index] = { ...updated[index], [field]: value };
    setIngredients(updated);
  }

  function addIngredient() {
    setIngredients([...ingredients, withDndId({ ...emptyIngredient })]);
  }

  function removeIngredient(index: number) {
    if (ingredients.length <= 1) return;
    setIngredients(ingredients.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-medium tracking-tight">{t("form.ingredientsRequired")}</h2>
      {isHydrated ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={ingredients.map((i) => i._dndId)}
            strategy={verticalListSortingStrategy}
          >
            {ingredients.map((ing, i) => (
              <IngredientRow
                sortable
                key={ing._dndId}
                ing={ing}
                index={i}
                onUpdate={updateIngredient}
                onRemove={removeIngredient}
                disableRemove={ingredients.length <= 1}
                showGroup={showGroups}
              />
            ))}
          </SortableContext>
        </DndContext>
      ) : (
        <div className="space-y-2">
          {ingredients.map((ing, i) => (
            <IngredientRow
              key={ing._dndId}
              ing={ing}
              index={i}
              onUpdate={updateIngredient}
              onRemove={removeIngredient}
              disableRemove={ingredients.length <= 1}
              showGroup={showGroups}
            />
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addIngredient}>
          <Plus />
          {t("recipe.addIngredient")}
        </Button>
        <Button
          type="button"
          variant={showGroups ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setShowGroups((v) => !v)}
        >
          <Layers />
          {t("form.showGroups")}
        </Button>
      </div>
    </div>
  );
}
