"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PublicWorkplaceMapPlace } from "@/domain/vacancy-rules";
import { loadGoogleMapsApi } from "./maps-api-loader";
import styles from "./map.module.css";
import vacancyStyles from "../vacancies.module.css";

type Coordinate = { lat: number; lng: number };
type MapsMap = {
  panTo: (position: Coordinate) => void;
  fitBounds: (bounds: unknown, padding?: number) => void;
  setZoom: (zoom: number) => void;
};
type MapsLibrary = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => MapsMap;
  LatLngBounds: new () => { extend: (point: Coordinate) => void };
};
type MarkerInstance = {
  map: MapsMap | null;
  position: Coordinate;
  addEventListener: (name: "gmp-click", callback: () => void) => void;
  removeEventListener: (name: "gmp-click", callback: () => void) => void;
};
type MarkerLibrary = {
  AdvancedMarkerElement: new (options: {
    map: MapsMap;
    position: Coordinate;
    title: string;
    content: HTMLElement;
    gmpClickable: boolean;
  }) => MarkerInstance;
};
type GoogleMapsApi = {
  maps?: { importLibrary: (name: "maps" | "marker") => Promise<unknown> };
};

declare global {
  interface Window {
    google?: { maps?: GoogleMapsApi["maps"] };
    gm_authFailure?: () => void;
  }
}

function mapMarkerText(place: PublicWorkplaceMapPlace) {
  const parts = [];
  if (place.hasOpenNow) parts.push(`${place.openVacancies.length} vaga${place.openVacancies.length === 1 ? "" : "s"} aberta${place.openVacancies.length === 1 ? "" : "s"}`);
  if (place.hasFrequentHistory) parts.push(`Costumam contratar · ${place.publicationsLast90Days}/90 dias`);
  return parts.join(" · ");
}

function money(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function date(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "medium" })
    .format(new Date(`${value}T12:00:00-03:00`));
}

export function GoogleWorkplaceMap({ apiKey, mapId, places, linksEnabled = true }: {
  apiKey: string;
  mapId: string;
  places: PublicWorkplaceMapPlace[];
  linksEnabled?: boolean;
}) {
  const [requested, setRequested] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(places[0]?.id ?? "");
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapsMap | null>(null);
  const markersRef = useRef<{ marker: MarkerInstance; click: () => void }[]>([]);
  const selectedPlace = places.find((place) => place.id === selectedId) ?? places[0] ?? null;

  useEffect(() => {
    if (!requested) return;
    let disposed = false;
    let authFailed = false;
    const previousFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      authFailed = true;
      previousFailure?.();
      if (!disposed) {
        setStatus("error");
        setError("O Google Maps recusou a configuração. Confira a chave, as restrições por domínio e o ID do mapa.");
      }
    };

    void (async () => {
      try {
        await loadGoogleMapsApi(apiKey);
        if (authFailed) throw new Error("O Google Maps recusou a chave ou as restrições desta configuração.");
        const googleMaps = window.google?.maps;
        if (!googleMaps?.importLibrary || disposed || !mapElement.current) throw new Error("O Google Maps não ficou disponível.");
        const [mapsResult, markerResult] = await Promise.all([
          googleMaps.importLibrary("maps"),
          googleMaps.importLibrary("marker"),
        ]);
        if (authFailed) throw new Error("O Google Maps recusou a chave ou as restrições desta configuração.");
        if (disposed || !mapElement.current) return;
        const maps = mapsResult as MapsLibrary;
        const markers = markerResult as MarkerLibrary;
        const map = new maps.Map(mapElement.current, {
          center: { lat: -22.5648, lng: -47.4014 },
          zoom: 12,
          mapId,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          clickableIcons: false,
        });
        mapRef.current = map;
        for (const place of places) {
          const content = document.createElement("span");
          content.className = `${styles.mapMarker} ${place.hasOpenNow ? styles.openMarker : styles.frequentMarker}`;
          content.textContent = mapMarkerText(place);
          const accessibleTitle = `${place.establishmentName}, ${mapMarkerText(place)}, ${place.neighborhood}, ${place.city}`;
          const marker = new markers.AdvancedMarkerElement({
            map,
            position: { lat: place.latitude, lng: place.longitude },
            title: accessibleTitle,
            content,
            gmpClickable: true,
          });
          const click = () => setSelectedId(place.id);
          marker.addEventListener("gmp-click", click);
          markersRef.current.push({ marker, click });
        }
        if (places.length === 1) {
          map.panTo({ lat: places[0].latitude, lng: places[0].longitude });
          map.setZoom(14);
        } else if (places.length > 1) {
          const bounds = new maps.LatLngBounds();
          for (const place of places) bounds.extend({ lat: place.latitude, lng: place.longitude });
          map.fitBounds(bounds, 48);
        }
        setStatus("ready");
      } catch (cause) {
        if (disposed) return;
        setStatus("error");
        setError(cause instanceof Error ? cause.message : "O mapa não pôde ser carregado.");
      }
    })();

    return () => {
      disposed = true;
      for (const { marker, click } of markersRef.current) {
        marker.removeEventListener("gmp-click", click);
        marker.map = null;
      }
      markersRef.current = [];
      mapRef.current = null;
      if (window.gm_authFailure !== previousFailure) window.gm_authFailure = previousFailure;
    };
  }, [requested, attempt, apiKey, mapId, places]);

  useEffect(() => {
    if (!mapRef.current || !selectedPlace) return;
    mapRef.current.panTo({ lat: selectedPlace.latitude, lng: selectedPlace.longitude });
  }, [selectedPlace]);

  const startMap = () => {
    setRequested(true);
    setStatus("loading");
    setError("");
    setAttempt((value) => value + 1);
  };

  return <section className={styles.explorer} aria-labelledby="map-explorer-heading">
    <div className={styles.explorerHeading}>
      <div><p className={styles.layerNote}>Localização comercial autorizada</p><h2 id="map-explorer-heading">Oportunidades por estabelecimento</h2></div>
      <p>{places.length} {places.length === 1 ? "local" : "locais"} correspondem aos filtros</p>
    </div>
    <div className={styles.mapLayout}>
      <div className={styles.mapColumn}>
        {places.length ? <>
          {status === "idle" && <div className={styles.mapPrompt}>
            <p>O Google Maps só é carregado quando você pedir. A área do mapa começa centrada em Limeira; não solicitamos sua localização.</p>
            <button className={vacancyStyles.primary} type="button" onClick={startMap}>Carregar Google Maps</button>
          </div>}
          {status === "loading" && <p className={styles.mapStatus} role="status">Carregando o mapa do Google…</p>}
          {status === "error" && <div className={styles.mapError} role="alert"><p>{error} A lista sincronizada continua disponível abaixo.</p><button className={vacancyStyles.secondary} type="button" onClick={startMap}>Tentar carregar de novo</button></div>}
          <div ref={mapElement} className={styles.mapCanvas} aria-label="Mapa interativo de estabelecimentos com localização comercial autorizada" />
        </> : <div className={styles.mapEmpty}>
          <h3>Nenhum estabelecimento para esses filtros</h3>
          <p>O mapa não exibe pontos sem localização comercial autorizada, sem coordenadas válidas ou sem vagas/histórico que atendam aos filtros.</p>
        </div>}
        <div className={styles.mapLegend} aria-label="Legenda dos marcadores">
          <span><i className={styles.openKey} aria-hidden="true" /> Vaga aberta agora</span>
          <span><i className={styles.frequentKey} aria-hidden="true" /> Costumam contratar · 3+ em 90 dias</span>
        </div>
      </div>
      <div className={styles.placeColumn}>
        <h3>Locais correspondentes <span>{places.length}</span></h3>
        {places.length ? <ul className={styles.placeList}>
          {places.map((place) => <li key={place.id}>
            <article className={`${styles.placeCard} ${selectedPlace?.id === place.id ? styles.selectedPlace : ""}`}>
              <button className={styles.selectPlace} type="button" aria-pressed={selectedPlace?.id === place.id} onClick={() => setSelectedId(place.id)}>
                <span className={styles.placeName}>{place.establishmentName}</span>
                <span className={styles.placeLocation}>{place.neighborhood} · {place.city}</span>
                <span className={styles.placeLabels}>
                  {place.hasOpenNow && <span className={styles.openLabel}>Vagas abertas agora · {place.openVacancies.length}</span>}
                  {place.hasFrequentHistory && <span className={styles.frequentLabel}>Costumam contratar · {place.publicationsLast90Days} em 90 dias</span>}
                </span>
              </button>
              {place.openVacancies.length ? <ul className={styles.openList}>
                {place.openVacancies.map((vacancy) => <li key={vacancy.id}>
                {linksEnabled ? <Link href={`/vagas/${vacancy.id}`}><strong>{vacancy.title}</strong><span>{vacancy.functionName} · {date(vacancy.workDate)} · {vacancy.startsAt.slice(0, 5)}–{vacancy.endsAt.slice(0, 5)}{vacancy.endsNextDay ? " (+1 dia)" : ""}</span><span>{money(vacancy.amountCents)}{vacancy.type === "diaria" ? " por diária" : " por período"}</span></Link> : <div className={styles.openVacancyText}><strong>{vacancy.title}</strong><span>{vacancy.functionName} · {date(vacancy.workDate)} · {vacancy.startsAt.slice(0, 5)}–{vacancy.endsAt.slice(0, 5)}{vacancy.endsNextDay ? " (+1 dia)" : ""}</span><span>{money(vacancy.amountCents)}{vacancy.type === "diaria" ? " por diária" : " por período"}</span></div>}
                </li>)}
              </ul> : <p className={styles.noOpenJobs}>Sem vaga aberta agora; o rótulo de frequência vem do histórico de publicações.</p>}
            </article>
          </li>)}
        </ul> : <p className={styles.noPlaces}>Altere os filtros para encontrar outros locais.</p>}
      </div>
    </div>
    {selectedPlace && <p className={styles.selectionStatus} role="status" aria-live="polite">Selecionado: {selectedPlace.establishmentName}, {selectedPlace.neighborhood} · {selectedPlace.city}.</p>}
  </section>;
}
