import { useRef, useState, type FormEvent } from "react";
import { t } from "@/lib/i18n";
import { formatListAsCheckboxes } from "@/lib/shopping-list";
import { addManualItem, type ShoppingListState } from "@/lib/shopping-list-store";
import RecipePicker from "./shopping-list/RecipePicker";
import ShoppingListSection from "./shopping-list/ShoppingListSection";
import {
  useShoppingListViewModel,
  type ShoppingListRecipe,
} from "./shopping-list/useShoppingListViewModel";

interface Props {
  recipes: ShoppingListRecipe[];
  initialState: ShoppingListState;
}

export default function ShoppingListPage({ recipes, initialState }: Props) {
  const [copied, setCopied] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(initialState.items.length === 0);
  const [searchQuery, setSearchQuery] = useState("");
  const [manualName, setManualName] = useState("");
  const manualNameRef = useRef<HTMLInputElement>(null);

  const viewModel = useShoppingListViewModel({ recipes, initialState, searchQuery });
  const { hasItems, hasSelectedRecipes, checkedCount, totalCount } = viewModel;

  async function handleCopy() {
    const text = formatListAsCheckboxes(
      viewModel.organized,
      viewModel.merged,
      viewModel.checkedItems,
      viewModel.pendingManualItems,
    );
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleAddManualItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!manualName.trim()) {
      manualNameRef.current?.focus();
      return;
    }

    await addManualItem(manualName);
    setManualName("");
    manualNameRef.current?.focus();
  }

  return (
    <div className="max-w-6xl mx-auto">
      <header className="mb-10">
        <h1 className="text-4xl sm:text-5xl md:text-6xl font-medium tracking-[-0.04em] leading-none">
          {t("shopping.title")}
          {hasItems && totalCount > 0 && (
            <span className="ml-2 inline-block align-middle text-xl tracking-normal text-muted-foreground tabular-nums">
              {checkedCount}/{totalCount}
            </span>
          )}
        </h1>
        {!hasItems && !hasSelectedRecipes && (
          <div className="mt-8">
            <p className="text-xl font-medium">{t("shopping.empty")}</p>
            <p className="mt-2 text-muted-foreground">{t("shopping.emptyHint")}</p>
          </div>
        )}
      </header>

      <div
        className={
          hasItems
            ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-start lg:gap-x-16"
            : "max-w-2xl"
        }
      >
        <ShoppingListSection
          viewModel={viewModel}
          copied={copied}
          onCopy={handleCopy}
          manualName={manualName}
          onManualNameChange={setManualName}
          manualNameRef={manualNameRef}
          onAddManualItem={handleAddManualItem}
        />
        <RecipePicker
          viewModel={viewModel}
          pickerOpen={pickerOpen}
          onTogglePicker={() => setPickerOpen(!pickerOpen)}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
        />
      </div>
    </div>
  );
}
