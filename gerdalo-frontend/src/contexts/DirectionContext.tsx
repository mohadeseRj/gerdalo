"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { TextDirection } from "@/types/seo";
import { applyDirectionToDocument, resolveTextDirection } from "@/lib/direction";

interface DirectionContextType {
  direction: TextDirection;
  isRtl: boolean;
  setDirection: (direction: TextDirection) => void;
}

const DirectionContext = createContext<DirectionContextType>({
  direction: "rtl",
  isRtl: true,
  setDirection: () => {},
});

export function DirectionProvider({
  direction: directionProp,
  children,
}: {
  direction?: TextDirection | string | null;
  children: React.ReactNode;
}) {
  const [direction, setDirectionState] = useState<TextDirection>(() => resolveTextDirection(directionProp));

  useEffect(() => {
    setDirectionState(resolveTextDirection(directionProp));
  }, [directionProp]);

  useEffect(() => {
    applyDirectionToDocument(direction);
  }, [direction]);

  const setDirection = (value: TextDirection) => {
    setDirectionState(value);
  };

  const value: DirectionContextType = {
    direction,
    isRtl: direction === "rtl",
    setDirection,
  };

  return <DirectionContext.Provider value={value}>{children}</DirectionContext.Provider>;
}

export function useDirection() {
  return useContext(DirectionContext);
}
