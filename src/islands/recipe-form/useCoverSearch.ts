import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import type { UnsplashPhotoResult } from "./types";

interface Options {
  title: string;
  onSelect: (photo: UnsplashPhotoResult) => void;
}

export type CoverSearch = ReturnType<typeof useCoverSearch>;

export function useCoverSearch({ title, onSelect }: Options) {
  const [coverSearchQuery, setCoverSearchQuery] = useState(title.trim());
  const [coverSearchTouched, setCoverSearchTouched] = useState(false);
  const [coverSearchResults, setCoverSearchResults] = useState<UnsplashPhotoResult[]>([]);
  const [coverSearchLoading, setCoverSearchLoading] = useState(false);
  const [coverSearchError, setCoverSearchError] = useState("");
  const [coverSearchSubmitted, setCoverSearchSubmitted] = useState(false);
  const [showCoverSearch, setShowCoverSearch] = useState(false);
  const coverSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!coverSearchTouched) {
      setCoverSearchQuery(title.trim());
    }
  }, [title, coverSearchTouched]);

  useEffect(() => {
    if (showCoverSearch) {
      coverSearchInputRef.current?.focus();
      coverSearchInputRef.current?.select();
    }
  }, [showCoverSearch]);

  function applyUnsplashSelection(photo: UnsplashPhotoResult) {
    onSelect(photo);
    setCoverSearchResults([]);
    setCoverSearchSubmitted(false);
    setCoverSearchError("");
    setShowCoverSearch(false);

    void fetch("/api/unsplash/track-download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ downloadLocation: photo.downloadLocation }),
    }).catch(() => {});
  }

  async function searchCoverPhotos() {
    const query = coverSearchQuery.trim();
    if (!query) {
      setCoverSearchSubmitted(true);
      setCoverSearchResults([]);
      setCoverSearchError(t("recipe.coverSearchEmptyQuery"));
      return;
    }

    setCoverSearchLoading(true);
    setCoverSearchSubmitted(true);
    setCoverSearchError("");

    try {
      const params = new URLSearchParams({ q: query });
      const res = await fetch(`/api/unsplash/search?${params.toString()}`);
      const data = (await res.json().catch(() => null)) as {
        results?: UnsplashPhotoResult[];
        error?: string;
      } | null;

      if (!res.ok) {
        setCoverSearchResults([]);
        setCoverSearchError(data?.error || t("recipe.coverSearchError"));
        setCoverSearchLoading(false);
        return;
      }

      setCoverSearchResults(Array.isArray(data?.results) ? data.results : []);
    } catch {
      setCoverSearchResults([]);
      setCoverSearchError(t("recipe.coverSearchError"));
    }

    setCoverSearchLoading(false);
  }

  return {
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
  };
}
