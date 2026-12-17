import { createContext, useMemo, ReactNode } from "react";
import { useLists } from "../hooks/useLists";
import type { ListsContextType } from "../types";

export const ListsContext = createContext<ListsContextType | null>(null);

export function ListsProvider({ children }: { children: ReactNode }) {
  const {
    lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
    reloadLists, applySnapshot, removeManyFromList, setItemNote, setRanked, moveInList,
  } = useLists();

  const value = useMemo<ListsContextType>(
    () => ({
      lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
      reloadLists, applySnapshot, removeManyFromList, setItemNote, setRanked, moveInList,
    }),
    [
      lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
      reloadLists, applySnapshot, removeManyFromList, setItemNote, setRanked, moveInList,
    ]
  );

  return <ListsContext.Provider value={value}>{children}</ListsContext.Provider>;
}
