"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type TradeChoice = { trade: string; setTrade: (id: string) => void };

const TradeContext = createContext<TradeChoice | null>(null);

/**
 * One trade choice shared by the call and SMS simulations, so a visitor who
 * picked Heating sees heating in both tabs.
 */
export function TradeProvider({ initial, children }: { initial: string; children: ReactNode }) {
  const [trade, setTrade] = useState(initial);
  return <TradeContext.Provider value={{ trade, setTrade }}>{children}</TradeContext.Provider>;
}

/** The shared trade when inside a TradeProvider, a local one otherwise. */
export function useTrade(fallback: string): TradeChoice {
  const shared = useContext(TradeContext);
  const [trade, setTrade] = useState(fallback);
  return shared ?? { trade, setTrade };
}
