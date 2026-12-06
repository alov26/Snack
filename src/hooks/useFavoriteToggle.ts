import { useEffect, useRef } from "react";

import { useToast } from "@/components/Toast";
import { api, ApiError, type Offer } from "@/lib/api";
import { copy } from "@/lib/copy";
import { useAddFavorite, useFavorites, useRemoveFavorite } from "./useFavorites";

/** Сохранение и удаление одной акции: подтверждение только после успешного ответа API. */
export function useFavoriteToggle(offer: Offer, searchId?: string) {
  const toast = useToast();
  const favorites = useFavorites();
  const saved =
    favorites.data?.find((item) => item.offer.id === offer.id) ??
    favorites.data?.find((item) => offer.relatedOfferIds?.includes(item.offer.id));

  const busy = useRef(false);
  const retryAdd = useRef<(target: Offer) => void>(() => {});
  const retryRemove = useRef<(target: Offer) => void>(() => {});
  const release = () => {
    busy.current = false;
  };

  const add = useAddFavorite({
    onSuccess: (saved) => {
      toast.show({ kind: "success", message: copy.toast.saved });
      void api.trackEvent("favorite_saved", {
        offer_id: saved.id,
        brand_id: saved.brand.id,
        price: saved.price,
        ...(searchId ? { search_id: searchId } : {}),
        data_mode: saved.is_demo ? "demo" : "real",
      });
    },
    onError: (error, failed) => {
      toast.show({
        kind: "error",
        message: copy.toast.saveFailed,
        action: { label: copy.common.retry, onClick: () => retryAdd.current(failed) },
      });
      void api.trackEvent("favorite_save_failed", {
        offer_id: failed.id,
        error_code: error instanceof ApiError ? error.code : "unknown",
        ...(searchId ? { search_id: searchId } : {}),
        data_mode: failed.is_demo ? "demo" : "real",
      });
    },
    onSettled: release,
  });

  const remove = useRemoveFavorite({
    onSuccess: (removed) => {
      toast.show({
        kind: "success",
        message: copy.toast.removed,
        // Отмена — обычное сохранение: успех только после ответа API.
        action: { label: copy.toast.undo, onClick: () => retryAdd.current(removed) },
      });
      void api.trackEvent("favorite_removed", {
        offer_id: removed.id,
        ...(searchId ? { search_id: searchId } : {}),
        data_mode: removed.is_demo ? "demo" : "real",
      });
    },
    onError: (_error, failed) => {
      toast.show({
        kind: "error",
        message: copy.toast.removeFailed,
        action: { label: copy.common.retry, onClick: () => retryRemove.current(failed) },
      });
    },
    onSettled: release,
  });

  const addMutate = add.mutate;
  const removeMutate = remove.mutate;

  const save = (target: Offer = offer) => {
    if (busy.current) return;
    busy.current = true;
    addMutate(target);
  };
  const unsave = (target: Offer = offer) => {
    if (busy.current) return;
    busy.current = true;
    removeMutate(target);
  };

  useEffect(() => {
    retryAdd.current = save;
    retryRemove.current = unsave;
  });

  return {
    isSaved: Boolean(saved),
    isAdding: add.isPending,
    isRemoving: remove.isPending,
    isPending: add.isPending || remove.isPending,
    save: () => save(),
    remove: () => unsave(),
    toggle: () => (saved ? unsave(saved.offer) : save()),
  };
}
