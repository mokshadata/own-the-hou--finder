import { createSignal, onSettled, useContext, createContext, createEffect, onCleanup } from 'solid-js';
import type { ParentProps, ParentComponent, Component, ComponentProps, Element } from 'solid-js';

import { centroid } from '@turf/turf';
import type { FeatureCollection } from 'geojson';

export interface ListingsState {
  houses: object[],
  geoJSON: FeatureCollection,
}
export type ListingsContextValue = ReturnType<typeof createListings>

export function createListings() {
  const [listings, setListings] = createSignal<ListingsState>({ houses: [], geoJSON: {type: 'FeatureCollection', features: []} })
  const [activeMapSelection, setActiveMapSelection] = createSignal()
  const [statusesToKeep, setStatusesToKeep] = createSignal(['For Sale'])
  
  const agencyHousingCount = () => (
    Object.entries(
      Object.groupBy(
        listings().geoJSON.features
        .filter((item) => (item.properties.type === 'listing'))
        .filter((item) => (item.properties.statusTitle === 'For Sale')),
        (item) => (item.properties.agency)
      )
    ).map(([agencyName, properties]) => ({
      agencyName,
      agencySlug: agencyName.replace(' ', '-'),
      count: properties?.length,
      agencyLabel: agencyName,
    }))
    .toSorted((a, b) => (b.count - a.count))
  )
  const [agenciesToKeep, setAgenciesToKeep] = createSignal(['Avenue CDC', 'Habitat for Humanity'])
  
  const activeFeature = () => (listings().geoJSON.features.find((item) => (item.id === activeMapSelection() && item.properties.type === 'listing')))
  const focusFeatureCoords = () => (activeFeature() && activeFeature().geometry.coordinates || [])

  const activeSubdivision = () => (listings().geoJSON.features.find((item) => (item.properties.type === 'subdivision' && item.properties.houses?.includes(activeMapSelection()))))
  const focusSubdivisionCoords = () => (activeSubdivision() && centroid(activeSubdivision().geometry).geometry.coordinates || [])

  const activeNeighborhood = () => (listings().geoJSON.features.find((item) => (item.properties.type === 'neighborhood-collection' && item.properties.houses?.includes(activeFeature()))))
  const focusNeighborhoodCoords = () => (activeFeature() && centroid(activeFeature().geometry).geometry.coordinates || [])
  
  const activeCluster = () => (listings().geoJSON.features.find((item) => (item.properties.type === 'cluster' && item.properties.houses?.includes(activeFeature()))))
  const focusClusterCoords = () => (activeCluster() && centroid(activeCluster().geometry).geometry.coordinates || [])

  return {
    listings, setListings,
    activeMapSelection, setActiveMapSelection,
    statusesToKeep, setStatusesToKeep,
    agenciesToKeep, setAgenciesToKeep,
    agencyHousingCount,

    activeFeature, activeSubdivision,
    focusFeatureCoords, focusSubdivisionCoords,

    activeNeighborhood, focusNeighborhoodCoords,
    activeCluster, focusClusterCoords,
  }
}

export const ListingsContext = createContext<ListingsContextValue>()

export function useListings() {
  return useContext(ListingsContext)
}

export const ListingsProvider: ParentComponent<ParentProps> = (props) => {
  return <ListingsContext value={createListings()}>{props.children}</ListingsContext>
}
