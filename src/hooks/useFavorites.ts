import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type FavoriteItem, type Offer } from "@/lib/api";
import { queryKeys } from "./queryKeys";

interface MutationCallbacks {
  onSuccess?: (offer: Offer) => void;
  onError?: (error: unknown, offer: Offer) => void;
  onSettled?: () => void;
}

export function useFavorites() {
  return useQuery({
    queryKey: queryKeys.favorites,
    queryFn: () => api.listFavorites(),
  });
}

/** Без оптимистичных обновлений: список меняется только после ответа API. */
export function useAddFavorite(callbacks: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (offer: Offer) => api.addFavorite(offer.id),
    onSuccess: (_data, offer) => {
      queryClient.setQueryData<FavoriteItem[]>(queryKeys.favorites, (current) =>
        current
          ? [
              { offer, saved_at: new Date().toISOString() },
              ...current.filter((item) => item.offer.id !== offer.id),
            ]
          : current,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites });
      callbacks.onSuccess?.(offer);
    },
    onError: (error, offer) => callbacks.onError?.(error, offer),
    onSettled: () => callbacks.onSettled?.(),
  });
}

export function useRemoveFavorite(callbacks: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (offer: Offer) => api.removeFavorite(offer.id),
    onSuccess: (_data, offer) => {
      queryClient.setQueryData<FavoriteItem[]>(queryKeys.favorites, (current) =>
        current ? current.filter((item) => item.offer.id !== offer.id) : current,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites });
      callbacks.onSuccess?.(offer);
    },
    onError: (error, offer) => callbacks.onError?.(error, offer),
    onSettled: () => callbacks.onSettled?.(),
  });
}
