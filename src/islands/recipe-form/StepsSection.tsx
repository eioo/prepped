import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Clock, Plus } from "lucide-react";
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
import StepRow from "./StepRow";
import { emptyStep, withStepDndId, type Step, type StepWithId } from "./types";

interface Props {
  steps: StepWithId[];
  setSteps: Dispatch<SetStateAction<StepWithId[]>>;
  showStepDurations: boolean;
  setShowStepDurations: Dispatch<SetStateAction<boolean>>;
  isHydrated: boolean;
}

export default function StepsSection({
  steps,
  setSteps,
  showStepDurations,
  setShowStepDurations,
  isHydrated,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  );

  function handleStepDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setSteps((items) => {
        const oldIndex = items.findIndex((s) => s._dndId === active.id);
        const newIndex = items.findIndex((s) => s._dndId === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }

  function updateStep(index: number, field: keyof Step, value: string | number | undefined) {
    const updated = [...steps];
    updated[index] = { ...updated[index], [field]: value };
    setSteps(updated);
  }

  function addStep() {
    setSteps([...steps, withStepDndId(emptyStep(steps.length + 1))]);
  }

  function removeStep(index: number) {
    if (steps.length <= 1) return;
    const updated = steps.filter((_, i) => i !== index);
    setSteps(updated.map((s, i) => ({ ...s, order: i + 1 })));
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-medium tracking-tight">{t("form.stepsRequired")}</h2>
      {isHydrated ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleStepDragEnd}
        >
          <SortableContext
            items={steps.map((s) => s._dndId)}
            strategy={verticalListSortingStrategy}
          >
            {steps.map((step, i) => (
              <StepRow
                sortable
                key={step._dndId}
                step={step}
                index={i}
                onUpdate={updateStep}
                onRemove={removeStep}
                disableRemove={steps.length <= 1}
                showDuration={showStepDurations}
              />
            ))}
          </SortableContext>
        </DndContext>
      ) : (
        <div className="space-y-2">
          {steps.map((step, i) => (
            <StepRow
              key={step._dndId}
              step={step}
              index={i}
              onUpdate={updateStep}
              onRemove={removeStep}
              disableRemove={steps.length <= 1}
              showDuration={showStepDurations}
            />
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addStep}>
          <Plus />
          {t("recipe.addStep")}
        </Button>
        <Button
          type="button"
          variant={showStepDurations ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setShowStepDurations((v) => !v)}
        >
          <Clock />
          {t("form.showDurations")}
        </Button>
      </div>
    </div>
  );
}
