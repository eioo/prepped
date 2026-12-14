import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Loader2, Search } from "lucide-react";
import { t } from "@/lib/i18n";
import type { CoverSearch } from "./useCoverSearch";
import type { RecipeData } from "./types";

interface Props {
  imageUrl: string;
  imageProvider: RecipeData["imageProvider"];
  imageAuthorName: string;
  imageAuthorUrl: string;
  imageSourceUrl: string;
  coverSearch: CoverSearch;
}

export default function CoverSearchPanel({
  imageUrl,
  imageProvider,
  imageAuthorName,
  imageAuthorUrl,
  imageSourceUrl,
  coverSearch,
}: Props) {
  const {
    coverSearchInputRef,
    coverSearchQuery,
    setCoverSearchQuery,
    setCoverSearchTouched,
    coverSearchResults,
    coverSearchLoading,
    coverSearchError,
    setCoverSearchError,
    coverSearchSubmitted,
    showCoverSearch,
    setShowCoverSearch,
    applyUnsplashSelection,
    searchCoverPhotos,
  } = coverSearch;

  return !imageUrl && !showCoverSearch ? (
    <button
      type="button"
      onClick={() => setShowCoverSearch(true)}
      className="text-sm underline underline-offset-4"
    >
      {t("recipe.coverSearchTitle")}
    </button>
  ) : !imageUrl && showCoverSearch ? (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("recipe.coverSearchHelper")}</p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          ref={coverSearchInputRef}
          value={coverSearchQuery}
          onChange={(e) => {
            setCoverSearchTouched(true);
            setCoverSearchQuery(e.target.value);
            if (coverSearchError) setCoverSearchError("");
          }}
          placeholder={t("recipe.coverSearchPlaceholder")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              searchCoverPhotos();
            }
          }}
          className="flex-1"
        />
        <Button
          type="button"
          variant="outline"
          onClick={searchCoverPhotos}
          disabled={coverSearchLoading}
          className="sm:min-w-28"
        >
          {coverSearchLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          {coverSearchLoading ? t("recipe.coverSearchLoading") : t("recipe.coverSearchButton")}
        </Button>
      </div>

      {imageProvider === "unsplash" && imageAuthorName && imageAuthorUrl && imageSourceUrl && (
        <p className="text-xs text-muted-foreground">
          {t("recipe.coverPhotoBy")}{" "}
          <a
            href={imageAuthorUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            {imageAuthorName}
          </a>{" "}
          {t("recipe.onUnsplash")}{" "}
          <a
            href={imageSourceUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Unsplash
          </a>
        </p>
      )}

      {coverSearchError && <p className="text-sm text-destructive">{coverSearchError}</p>}

      {coverSearchSubmitted &&
        !coverSearchLoading &&
        !coverSearchError &&
        coverSearchResults.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("recipe.coverSearchNoResults")}</p>
        )}

      {coverSearchResults.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {coverSearchResults.map((photo) => {
            const isSelected = imageProvider === "unsplash" && imageUrl === photo.regularUrl;

            return (
              <button
                key={photo.id}
                type="button"
                onClick={() => applyUnsplashSelection(photo)}
                aria-pressed={isSelected}
                className={`overflow-hidden rounded-[20px] text-left ring-offset-2 ring-offset-background ${
                  isSelected ? "ring-2 ring-foreground" : ""
                }`}
              >
                <div className="relative aspect-[4/3] bg-secondary">
                  <img
                    src={photo.smallUrl}
                    alt={photo.alt}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  {isSelected && (
                    <div className="absolute right-2 top-2 rounded-full bg-highlight p-1 text-highlight-foreground">
                      <Check className="h-4 w-4" />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  ) : null;
}
