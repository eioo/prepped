import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GripVertical, Trash2 } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { t } from "@/lib/i18n";
import { toOptionalPositiveStepDuration, type Step, type StepWithId } from "./types";

interface StepRowProps {
  step: StepWithId;
  index: number;
  onUpdate: (index: number, field: keyof Step, value: string | number | undefined) => void;
  onRemove: (index: number) => void;
  disableRemove: boolean;
  showDuration: boolean;
  sortable?: boolean;
}

function StepRowFields({
  step,
  index,
  onUpdate,
  onRemove,
  disableRemove,
  showDuration,
  dragHandleProps,
}: {
  step: StepWithId;
  index: number;
  onUpdate: (index: number, field: keyof Step, value: string | number | undefined) => void;
  onRemove: (index: number) => void;
  disableRemove: boolean;
  showDuration: boolean;
  dragHandleProps: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  return (
    <>
      <button
        type="button"
        className="touch-none cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground shrink-0 mt-2.5"
        {...dragHandleProps}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-medium">
        {index + 1}
      </span>
      <div className="flex-1 space-y-2">
        <Textarea
          placeholder={`${t("form.step")} ${index + 1}`}
          value={step.instruction}
          onChange={(e) => onUpdate(index, "instruction", e.target.value)}
          rows={2}
        />
        {showDuration && (
          <Input
            type="number"
            min={1}
            step="any"
            placeholder={t("form.durationMin")}
            value={step.duration ?? ""}
            onChange={(e) =>
              onUpdate(
                index,
                "duration",
                e.target.value === "" ? undefined : Number(e.target.value),
              )
            }
            onBlur={() =>
              onUpdate(index, "duration", toOptionalPositiveStepDuration(step.duration))
            }
            className="w-36"
          />
        )}
      </div>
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
    </>
  );
}

function SortableStepRow(props: StepRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.step._dndId,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-start gap-2">
      <StepRowFields
        step={props.step}
        index={props.index}
        onUpdate={props.onUpdate}
        onRemove={props.onRemove}
        disableRemove={props.disableRemove}
        showDuration={props.showDuration}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

export default function StepRow({ sortable = false, ...props }: StepRowProps) {
  if (sortable) return <SortableStepRow {...props} />;

  return (
    <div className="flex items-start gap-2">
      <StepRowFields
        step={props.step}
        index={props.index}
        onUpdate={props.onUpdate}
        onRemove={props.onRemove}
        disableRemove={props.disableRemove}
        showDuration={props.showDuration}
        dragHandleProps={{ "aria-hidden": true, tabIndex: -1 }}
      />
    </div>
  );
}
