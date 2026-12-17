import { createContext, useMemo, ReactNode } from "react";
import { useLists } from "../hooks/useLists";
import type { ListsContextType } from "../types";

export const ListsContext = createContext<ListsContextType | null>(null);

export function ListsProvider({ children }: { children: ReactNode }) {
  const {
    lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
    reloadLists, applySnapshot, removeManyFromList, setItemNote,
  } = useLists();

  const value = useMemo<ListsContextType>(
    () => ({
      lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
      reloadLists, applySnapshot, removeManyFromList, setItemNote,
    }),
    [
      lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
      reloadLists, applySnapshot, removeManyFromList, setItemNote,
    ]
  );

  return <ListsContext.Provider value={value}>{children}</ListsContext.Provider>;
}
