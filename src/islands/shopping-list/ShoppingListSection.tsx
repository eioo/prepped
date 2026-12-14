import type { FormEvent, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { Check, ClipboardCopy, Plus, Trash2 } from "lucide-react";
import type { ShoppingListViewModel } from "./useShoppingListViewModel";

const sectionTitle = "text-2xl font-medium tracking-tight";
const countClass = "ml-2 text-base font-normal tracking-normal text-muted-foreground tabular-nums";

/* Renders the "Customize AI behavior in {link}" hint, splitting on {link} placeholder */
function CustomizeHint() {
  const hint = t("shopping.customizeHint");
  const linkText = t("shopping.profileLink");
  const parts = hint.split("{link}");

  return (
    <p className="text-sm text-muted-foreground">
      {parts[0]}
      <a href="/profile" className="underline underline-offset-4 hover:text-foreground">
        {linkText}
      </a>
      {parts[1]}
    </p>
  );
}

/* ─── Ingredient row — shared between organized and basic views ─── */
function IngredientRow({
  itemKey,
  amount,
  unit,
  name,
  checkedItems,
  toggleCheck,
}: {
  itemKey: string;
  amount: string;
  unit: string;
  name: string;
  checkedItems: Set<string>;
  toggleCheck: (key: string) => void;
}) {
  const checked = checkedItems.has(itemKey);
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => toggleCheck(itemKey)}
        className="group flex w-full items-start gap-3 py-3 text-left"
      >
        <span
          className={`mt-[3px] flex size-[18px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-colors ${
            checked
              ? "border-primary bg-primary text-primary-foreground"
              : "border-muted-foreground group-hover:border-foreground"
          }`}
        >
          {checked && <Check className="size-3" strokeWidth={3} />}
        </span>
        <span className={checked ? "text-muted-foreground line-through" : ""}>
          {amount && (
            <span className="font-medium tabular-nums">
              {amount}
              {unit && ` ${unit}`}{" "}
            </span>
          )}
          {name}
        </span>
      </button>
    </li>
  );
}

interface Props {
  viewModel: ShoppingListViewModel;
  copied: boolean;
  onCopy: () => void;
  manualName: string;
  onManualNameChange: (value: string) => void;
  manualNameRef: RefObject<HTMLInputElement | null>;
  onAddManualItem: (event: FormEvent<HTMLFormElement>) => void;
}

/* ─── The list: add an item, tick things off ─── */
export default function ShoppingListSection({
  viewModel,
  copied,
  onCopy,
  manualName,
  onManualNameChange,
  manualNameRef,
  onAddManualItem,
}: Props) {
  const {
    hasItems,
    merged,
    organized,
    organizing,
    organizeError,
    checkedItems,
    pendingManualItems,
    handleOrganize,
    handleClear,
    toggleCheck,
  } = viewModel;

  return (
    <section className="min-w-0 lg:order-2">
      <form onSubmit={onAddManualItem} className="flex gap-2">
        <label htmlFor="manual-item-name" className="sr-only">
          {t("shopping.manualLabel")}
        </label>
        <Input
          ref={manualNameRef}
          id="manual-item-name"
          type="text"
          value={manualName}
          onChange={(e) => onManualNameChange(e.target.value)}
          placeholder={t("shopping.manualPlaceholder")}
          className="h-12 min-w-0 flex-1 px-5 text-base"
        />
        <Button type="submit" size="lg" className="shrink-0 px-4 sm:px-6">
          <Plus />
          <span className="sr-only sm:not-sr-only">{t("shopping.addManual")}</span>
        </Button>
      </form>

      {hasItems && merged.length > 0 && (
        <div className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <h2 className={sectionTitle}>{t("shopping.ingredients")}</h2>
            <div className="-mr-2 flex items-center">
              <Button variant="ghost" size="sm" onClick={onCopy} disabled={merged.length === 0}>
                {copied ? <Check /> : <ClipboardCopy />}
                <span role="status">{copied ? t("shopping.copied") : t("shopping.copy")}</span>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void handleClear()}>
                <Trash2 />
                {t("shopping.clear")}
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOrganize}
              disabled={organizing || merged.length === 0}
            >
              {organizing ? t("shopping.organizing") : t("shopping.organize")}
            </Button>
            <CustomizeHint />
          </div>
          {organizeError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {organizeError}
            </p>
          )}

          {organized ? (
            <div className="mt-8 space-y-8">
              {organized.map((category) => {
                const checkedInCat = category.items.filter((_, i) =>
                  checkedItems.has(`${category.name}-${i}`),
                ).length;

                return (
                  <div key={category.name}>
                    <h3 className="font-medium">
                      {category.name}
                      <span className={countClass}>
                        {checkedInCat > 0 ? `${checkedInCat}/` : ""}
                        {category.items.length}
                      </span>
                    </h3>
                    <ul className="mt-2 divide-y divide-border border-t border-border">
                      {category.items.map((item, i) => {
                        const key = `${category.name}-${i}`;
                        return (
                          <IngredientRow
                            key={key}
                            itemKey={key}
                            amount={item.amount}
                            unit={item.unit}
                            name={item.name}
                            checkedItems={checkedItems}
                            toggleCheck={toggleCheck}
                          />
                        );
                      })}
                    </ul>
                  </div>
                );
              })}

              {/* Manual items appended at the bottom, unorganized */}
              {pendingManualItems.length > 0 && (
                <div>
                  <h3 className="font-medium">
                    {t("shopping.manualLabel")}
                    <span className={countClass}>{pendingManualItems.length}</span>
                  </h3>
                  <ul className="mt-2 divide-y divide-border border-t border-border">
                    {pendingManualItems.map((item) => {
                      const key = `manual-organized-${item.id}`;
                      return (
                        <IngredientRow
                          key={key}
                          itemKey={key}
                          amount={item.amount}
                          unit={item.unit}
                          name={item.name}
                          checkedItems={checkedItems}
                          toggleCheck={toggleCheck}
                        />
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <ul className="mt-6 divide-y divide-border border-t border-border">
              {merged.map((item, i) => {
                const key = `merged-${i}`;
                return (
                  <IngredientRow
                    key={key}
                    itemKey={key}
                    amount={item.amount}
                    unit={item.unit}
                    name={item.name}
                    checkedItems={checkedItems}
                    toggleCheck={toggleCheck}
                  />
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
