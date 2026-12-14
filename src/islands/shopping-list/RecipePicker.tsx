import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { addItem, removeItem, updateServings } from "@/lib/shopping-list-store";
import { Check, ChevronDown, Minus, Plus, Search, X } from "lucide-react";
import type { ShoppingListViewModel } from "./useShoppingListViewModel";

const sectionTitle = "text-2xl font-medium tracking-tight";
const countClass = "ml-2 text-base font-normal tracking-normal text-muted-foreground tabular-nums";

interface Props {
  viewModel: ShoppingListViewModel;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
}

/* ─── Recipes on the list ─── */
export default function RecipePicker({
  viewModel,
  pickerOpen,
  onTogglePicker,
  searchQuery,
  onSearchQueryChange,
}: Props) {
  const {
    hasSelectedRecipes,
    selectedRecipes,
    listItemMap,
    inListSet,
    filteredRecipes,
    recipeCount,
  } = viewModel;

  return (
    <section className="mt-14 min-w-0 lg:order-1 lg:mt-0">
      {hasSelectedRecipes && (
        <div className="mb-8">
          <h2 className={sectionTitle}>
            {t("nav.recipes")}
            <span className={countClass}>{recipeCount}</span>
          </h2>
          <ul className="mt-3 divide-y divide-border border-t border-border">
            {selectedRecipes.map((recipe) => {
              const servings = listItemMap.get(recipe.id);
              if (!servings) return null;
              const imageUrl = recipe.imageUrl
                ? recipe.imageUrl.startsWith("/")
                  ? `/api/uploads${recipe.imageUrl}`
                  : recipe.imageUrl
                : null;

              return (
                <li key={recipe.id} className="flex items-center gap-4 py-4">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt=""
                      className="size-16 shrink-0 rounded-[20px] object-cover"
                    />
                  ) : (
                    <div className="size-16 shrink-0 rounded-[20px] bg-secondary" />
                  )}
                  <div className="min-w-0 flex-1">
                    <a
                      href={`/recipes/${recipe.slug}`}
                      className="line-clamp-2 font-medium leading-snug underline-offset-4 hover:underline"
                    >
                      {recipe.title}
                    </a>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="inline-flex items-center rounded-full border border-border p-0.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-7"
                          aria-label={t("recipe.fewerServings")}
                          onClick={() => void updateServings(recipe.id, Math.max(1, servings - 1))}
                          disabled={servings <= 1}
                        >
                          <Minus className="size-3.5" />
                        </Button>
                        <span
                          className="w-7 text-center text-sm font-medium tabular-nums"
                          aria-live="polite"
                        >
                          {servings}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-7"
                          aria-label={t("recipe.moreServings")}
                          onClick={() => void updateServings(recipe.id, servings + 1)}
                        >
                          <Plus className="size-3.5" />
                        </Button>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {t("shopping.servings")}
                      </span>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                    aria-label={t("shopping.removeFromList")}
                    onClick={() => void removeItem(recipe.id)}
                  >
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Button
        variant="outline"
        onClick={onTogglePicker}
        aria-expanded={pickerOpen}
        aria-controls="recipe-picker"
      >
        {t("shopping.selectRecipes")}
        <ChevronDown className={`transition-transform ${pickerOpen ? "rotate-180" : ""}`} />
      </Button>

      {pickerOpen && (
        <div id="recipe-picker" className="mt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={t("shopping.searchRecipes")}
              aria-label={t("shopping.searchRecipes")}
              className="pl-10"
            />
          </div>

          {filteredRecipes.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">{t("recipe.noRecipes")}</p>
          ) : (
            <ul className="mt-2 max-h-80 overflow-y-auto divide-y divide-border border-b border-border">
              {filteredRecipes.map((recipe) => {
                const inList = inListSet.has(recipe.id);

                return (
                  <li key={recipe.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={inList}
                      onClick={() => {
                        if (inList) {
                          void removeItem(recipe.id);
                        } else {
                          void addItem(recipe.id, recipe.servings || 4);
                        }
                      }}
                      className="group flex w-full items-start gap-3 py-3 text-left"
                    >
                      <span
                        className={`mt-[3px] flex size-[18px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-colors ${
                          inList
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground group-hover:border-foreground"
                        }`}
                      >
                        {inList && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">{recipe.title}</span>
                      {inList && (
                        <span className="shrink-0 text-sm text-muted-foreground">
                          {listItemMap.get(recipe.id)} {t("shopping.servings")}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
