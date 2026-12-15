import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, ChevronDown } from "lucide-react";
import ImageUpload from "./ImageUpload";
import { t } from "@/lib/i18n";
import { normalizeImageProvider } from "@/lib/image-provider";
import IngredientsSection from "./recipe-form/IngredientsSection";
import StepsSection from "./recipe-form/StepsSection";
import CoverSearchPanel from "./recipe-form/CoverSearchPanel";
import TagPicker from "./recipe-form/TagPicker";
import CollectionPicker from "./recipe-form/CollectionPicker";
import { createOption } from "./recipe-form/create-option";
import { useCoverSearch } from "./recipe-form/useCoverSearch";
import { useRecipeSubmit } from "./recipe-form/useRecipeSubmit";
import {
  emptyCookingSupply,
  emptyIngredient,
  emptyStep,
  parseNumericInput,
  withDndId,
  withStepDndId,
  type IngredientWithId,
  type NamedOption,
  type NumericInputValue,
  type RecipeData,
  type StepWithId,
  type UnsplashPhotoResult,
} from "./recipe-form/types";

export type { RecipeData };

interface Props {
  initial?: RecipeData;
  tags?: { id: number; name: string }[];
  collections?: { id: number; name: string }[];
}

export default function RecipeForm({
  initial,
  tags: initialTags = [],
  collections: initialCollections = [],
}: Props) {
  const isEdit = !!initial?.id;

  const [title, setTitle] = useState(initial?.title || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [ingredients, setIngredients] = useState<IngredientWithId[]>(
    initial?.ingredients?.length
      ? initial.ingredients.map(withDndId)
      : [withDndId({ ...emptyIngredient })],
  );
  const [cookingSupplies, setCookingSupplies] = useState<string[]>(initial?.cookingSupplies || []);
  const [showCookingSupplies, setShowCookingSupplies] = useState(false);
  const [steps, setSteps] = useState<StepWithId[]>(
    initial?.steps?.length ? initial.steps.map(withStepDndId) : [withStepDndId(emptyStep(1))],
  );
  const [showStepDurations, setShowStepDurations] = useState(false);
  const [showGroups, setShowGroups] = useState(false);
  const [servings, setServings] = useState<NumericInputValue>(initial?.servings ?? 4);
  const [prepTime, setPrepTime] = useState<NumericInputValue>(initial?.prepTime ?? "");
  const [cookTime, setCookTime] = useState<NumericInputValue>(initial?.cookTime ?? "");
  const [difficulty, setDifficulty] = useState(initial?.difficulty || "medium");
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl || "");
  const [videoUrl, setVideoUrl] = useState(initial?.videoUrl || "");
  const [notes, setNotes] = useState(initial?.notes || "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl || "");
  const [imageProvider, setImageProvider] = useState<RecipeData["imageProvider"]>(
    normalizeImageProvider(initial?.imageProvider),
  );
  const [imageAuthorName, setImageAuthorName] = useState(initial?.imageAuthorName || "");
  const [imageAuthorUrl, setImageAuthorUrl] = useState(initial?.imageAuthorUrl || "");
  const [imageSourceUrl, setImageSourceUrl] = useState(initial?.imageSourceUrl || "");
  const [availableTags, setAvailableTags] = useState(initialTags);
  const [availableCollections, setAvailableCollections] = useState(initialCollections);
  const [selectedTags, setSelectedTags] = useState<number[]>(initial?.tagIds || []);
  const [selectedCollections, setSelectedCollections] = useState<number[]>(
    initial?.collectionIds || [],
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newCollectionName, setNewCollectionName] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  const [creatingCollection, setCreatingCollection] = useState(false);

  async function createTag() {
    const name = newTagName.trim();
    if (!name) return;
    setCreatingTag(true);
    const tag = await createOption<NamedOption>("/api/tags", name);
    if (tag) {
      setAvailableTags((prev) =>
        prev.some((existing) => existing.id === tag.id) ? prev : [...prev, tag],
      );
      setSelectedTags((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
      setNewTagName("");
    }
    setCreatingTag(false);
  }

  async function createCollection() {
    const name = newCollectionName.trim();
    if (!name) return;
    setCreatingCollection(true);
    const col = await createOption<NamedOption>("/api/collections", name);
    if (col) {
      setAvailableCollections((prev) =>
        prev.some((c) => c.id === col.id) ? prev : [...prev, col],
      );
      setSelectedCollections((prev) => (prev.includes(col.id) ? prev : [...prev, col.id]));
      setNewCollectionName("");
    }
    setCreatingCollection(false);
  }

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 640) {
      setShowGroups(true);
    }
  }, []);

  function clearImageMetadata() {
    setImageProvider(undefined);
    setImageAuthorName("");
    setImageAuthorUrl("");
    setImageSourceUrl("");
  }

  function handleUploadedImageChange(url: string) {
    setImageUrl(url);
    if (!url) {
      clearImageMetadata();
      return;
    }
    setImageProvider("upload");
    setImageAuthorName("");
    setImageAuthorUrl("");
    setImageSourceUrl("");
  }

  function applyCoverImage(photo: UnsplashPhotoResult) {
    setImageUrl(photo.regularUrl);
    setImageProvider("unsplash");
    setImageAuthorName(photo.authorName);
    setImageAuthorUrl(photo.authorUrl);
    setImageSourceUrl(photo.photoUrl);
  }

  const coverSearch = useCoverSearch({ title, onSelect: applyCoverImage });

  function updateCookingSupply(index: number, value: string) {
    const updated = [...cookingSupplies];
    updated[index] = value;
    setCookingSupplies(updated);
  }

  function addCookingSupply() {
    setCookingSupplies([...cookingSupplies, emptyCookingSupply]);
    setShowCookingSupplies(true);
  }

  function removeCookingSupply(index: number) {
    setCookingSupplies(cookingSupplies.filter((_, i) => i !== index));
  }

  const { error, saving, handleSubmit } = useRecipeSubmit({
    initial,
    title,
    description,
    ingredients,
    cookingSupplies,
    steps,
    servings,
    prepTime,
    cookTime,
    difficulty,
    imageUrl,
    imageProvider,
    imageAuthorName,
    imageAuthorUrl,
    imageSourceUrl,
    sourceUrl,
    videoUrl,
    notes,
    selectedTags,
    selectedCollections,
  });

  const cookingSuppliesCount = cookingSupplies.filter((item) => item.trim()).length;

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-12">
      {/* Title & Description */}
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">{t("form.titleRequired")}</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder={t("form.titlePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">{t("recipe.description")}</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("form.descriptionPlaceholder")}
            rows={2}
          />
        </div>
      </div>

      {/* Metadata */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="space-y-2">
          <Label htmlFor="servings">{t("recipe.servings")}</Label>
          <Input
            id="servings"
            type="number"
            min={1}
            value={servings}
            onChange={(e) => setServings(parseNumericInput(e.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="prepTime">{t("form.prepMin")}</Label>
          <Input
            id="prepTime"
            type="number"
            min={0}
            value={prepTime}
            onChange={(e) => setPrepTime(parseNumericInput(e.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cookTime">{t("form.cookMin")}</Label>
          <Input
            id="cookTime"
            type="number"
            min={0}
            value={cookTime}
            onChange={(e) => setCookTime(parseNumericInput(e.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="difficulty">{t("recipe.difficulty")}</Label>
          <div className="relative">
            <select
              id="difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
              className="h-10 w-full appearance-none rounded-full border border-input bg-transparent pl-4 pr-9 text-sm transition-colors hover:border-muted-foreground focus-visible:border-foreground"
            >
              <option value="easy">{t("recipe.easy")}</option>
              <option value="medium">{t("recipe.medium")}</option>
              <option value="hard">{t("recipe.hard")}</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>
      </div>

      <IngredientsSection
        ingredients={ingredients}
        setIngredients={setIngredients}
        showGroups={showGroups}
        setShowGroups={setShowGroups}
        isHydrated={isHydrated}
      />

      {/* Cooking Supplies */}
      <div className="border-y border-border py-5">
        <button
          type="button"
          onClick={() => setShowCookingSupplies((value) => !value)}
          className="flex w-full items-center justify-between gap-3 text-left"
          aria-expanded={showCookingSupplies}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium">
              <span>{t("recipe.cookingSupplies")}</span>
              {cookingSuppliesCount > 0 && (
                <span className="text-sm font-normal text-muted-foreground">
                  {t("recipe.cookingSuppliesCount").replace(
                    "{count}",
                    String(cookingSuppliesCount),
                  )}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{t("form.cookingSuppliesHint")}</p>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
              showCookingSupplies ? "rotate-180" : ""
            }`}
          />
        </button>

        {showCookingSupplies && (
          <div className="mt-5 space-y-3">
            {cookingSupplies.length > 0 ? (
              <div className="space-y-2">
                {cookingSupplies.map((supply, index) => (
                  <div key={`cooking-supply-${index}`} className="flex items-center gap-2">
                    <Input
                      value={supply}
                      onChange={(e) => updateCookingSupply(index, e.target.value)}
                      placeholder={t("form.cookingSupplyPlaceholder")}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeCookingSupply(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("form.cookingSuppliesEmpty")}</p>
            )}

            <Button type="button" variant="outline" size="sm" onClick={addCookingSupply}>
              <Plus />
              {t("recipe.addCookingSupply")}
            </Button>
          </div>
        )}
      </div>

      <StepsSection
        steps={steps}
        setSteps={setSteps}
        showStepDurations={showStepDurations}
        setShowStepDurations={setShowStepDurations}
        isHydrated={isHydrated}
      />

      {/* Image Upload */}
      <div className="space-y-4">
        <h2 className="text-2xl font-medium tracking-tight">{t("recipe.image")}</h2>
        <ImageUpload value={imageUrl} onChange={handleUploadedImageChange} pasteEnabled />

        <CoverSearchPanel
          imageUrl={imageUrl}
          imageProvider={imageProvider}
          imageAuthorName={imageAuthorName}
          imageAuthorUrl={imageAuthorUrl}
          imageSourceUrl={imageSourceUrl}
          coverSearch={coverSearch}
        />
      </div>

      <TagPicker
        availableTags={availableTags}
        selectedTags={selectedTags}
        setSelectedTags={setSelectedTags}
        newTagName={newTagName}
        setNewTagName={setNewTagName}
        creatingTag={creatingTag}
        createTag={createTag}
      />

      <CollectionPicker
        availableCollections={availableCollections}
        selectedCollections={selectedCollections}
        setSelectedCollections={setSelectedCollections}
        newCollectionName={newCollectionName}
        setNewCollectionName={setNewCollectionName}
        creatingCollection={creatingCollection}
        createCollection={createCollection}
      />

      {/* Source URL, Video URL & Notes */}
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="sourceUrl">{t("recipe.sourceUrl")}</Label>
          <Input
            id="sourceUrl"
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="videoUrl">{t("form.videoUrl")}</Label>
          <Input
            id="videoUrl"
            type="url"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="notes">{t("recipe.notes")}</Label>
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("form.notesPlaceholder")}
            rows={3}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-8">
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? t("form.saving") : isEdit ? t("form.updateRecipe") : t("form.createRecipe")}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={() => history.back()}>
          {t("recipe.cancel")}
        </Button>
      </div>
    </form>
  );
}
