"use client";

import { useEffect, useState } from "react";

import { F1DataMapper, type MappedF1Data } from "@/lib/f1DataMapper";
import { getF1LiveDataService, type F1ConnectionStatus, type F1LiveData } from "@/lib/f1LiveDataService";

function mapped(raw: F1LiveData): MappedF1Data | null {
  try {
    return Object.keys(raw).length ? F1DataMapper.mapF1Data(raw) : null;
  } catch (error) {
    console.error("Error mapping F1 data:", error);
    return null;
  }
}

/** The F1 feed: connects when the page opens, and keeps the last data through a dropped connection. */
export function useF1Live() {
  const service = getF1LiveDataService();
  // What was kept from before, so the page isn't blank while it connects.
  const [kept] = useState(() => {
    const data = mapped(service.getCurrentData());
    const at = data && service.getLastDataTimestamp();
    return { data, updatedAt: at ? new Date(at) : null };
  });
  const [{ data, updatedAt }, setLive] = useState(kept);
  const [status, setStatus] = useState<F1ConnectionStatus>("disconnected");

  useEffect(() => {
    const onData = (raw: F1LiveData) => {
      const next = mapped(raw);
      if (next) setLive({ data: next, updatedAt: new Date() });
    };
    service.onData(onData);
    service.onStatus(setStatus);
    void service.connect();
    return () => {
      service.removeDataCallback(onData);
      service.removeStatusCallback(setStatus);
    };
  }, [service]);

  const connect = () => void service.connect();
  const disconnect = () => {
    void service.disconnect();
    setStatus("disconnected");
    setLive({ data: null, updatedAt: null });
  };

  return { data, updatedAt, status, connect, disconnect };
}
