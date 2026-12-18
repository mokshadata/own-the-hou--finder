import { Title } from '@solidjs/meta';
import { query, type RouteDefinition, type RouteProps, } from '@solidjs/router';
import { createEffect, createMemo, For, Show, Errored, onSettled, createSignal, Loading,} from 'solid-js';

import { DPAProgramSummary, getMatchingPrograms } from 'own-the-hou--tools';

import { FinderDrawerProvider, FinderDrawer, FinderController, FinderDrawerPanel, useFinderDrawer } from '../components/Sidebar';
import { ListingsProvider, useListings } from '../components/ListingProvider';

import { ListingCard } from '../components/Card';
import { Filter, AgencyFilter } from '../components/Filter';
import { Map } from "../components/Mapbox";
import { DownPaymentRange } from '../components/Range';

import { points, bbox, bboxPolygon, transformScale, booleanContains, toWgs84, feature } from "@turf/turf"

import { csv, json } from "d3-fetch";

import { toTitleCase, groupPointsWithinDistance } from '../utils';

const orgReferences = {
  'Avenue CDC': 'https://avenuecdc.org/affordable-homes/for-sale/',
  'Fifth Ward CRC': 'https://www.fifthwardcrc.org/programs-services/real-estate/residential-properties-for-sale/',
  'Tejano': 'https://www.tejanocenter.org/programs-resources/supportive-housing/affordable-housing-and-community-redevelopment',
  'Habitat for Humanity': 'https://www.houstonhabitat.org/homeownership-process',
  'HCLT': 'https://www.houstonclt.org/how-to-buy',
}

// Async data loading: a query (cached per key) read through a memo — the
// surrounding <Loading> boundary (in App.tsx) shows its fallback until the
// promise settles. Swap the static JSON for any API endpoint.
const getListings = query(async () => {
  // Same-origin URLs need an explicit origin when this runs during SSR
  // (getRequestEvent() is undefined in the browser, where location wins).
  const origin = location.origin;

  const listings = await json((new URL('./data/combined-20261217--single-family.json', origin)).toString());
  const listingsWithGeocoding = await csv((new URL('./data/combined-20261217--single-family.csv', origin)).toString());

  const harrisCountyProgramLimits = await json((new URL('./data/unincorp-harris-county.geojson', origin)).toString());
  const cohProgramLimits = await json((new URL('./data/coh-city-limits.geojson', origin)).toString());

  const cohSuperNeighborhoodsProjected = await json((new URL('./data/coh-super-neighborhoods-projected.geojson', origin)).toString());

  const programBoundsGeoJSON = {
    type: 'FeatureCollection',
    features: [
      {
        ...harrisCountyProgramLimits.features[0],
        properties: {
          ...harrisCountyProgramLimits.features[0].properties,
          type: 'program-bounds',
          programs: ['County DPA'],
          boundName: 'Harris County unincorporated',
        },
        id: 100,
      },
      ...cohProgramLimits.features
        .filter((feature) => (feature.properties["ENTITY_NAM"] === "CITY OF HOUSTON"))
        .map((feature) => ({
          ...feature,
          properties: {
            ...feature.properties,
            type: 'program-bounds',
            programs: ['CoH Homebuyer', 'HCLT Homebuyer Choice Program'],
            boundName: 'City of Houston',
          }
        }))
    ],
  }

  const houses = listings
  .filter((item) => (item.statusTitle === 'For Sale'))
  .map((item) => {
    const listing = listingsWithGeocoding.find((geo) => (geo.harURL === item.harURL))

    return {
      ...item,
      latitude: listing['Geocodio Latitude'] * 1,
      longitude: listing['Geocodio Longitude'] * 1,
      houseNumber: listing['Geocodio House Number'] * 1,
      schoolDistrict: listing['Unified School District Name'],
      streetName: listing['Geocodio Street'],
      urlParts: item.harURL.split('/'),
    }
  })
  .map((item) => ({
    ...item,
    id: `${item.urlParts[item.urlParts.length - 1].split('?')[0]}` * 1,
  }))
  .map((item) => ({
    ...item,
    agencyURL: orgReferences[item.agency],
  }))

  const geoCollection = houses.map(({id, latitude, longitude, ...item}) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [longitude, latitude],
    },
    id: id,
    properties: {
      ...item,

      type: 'listing',
    },
  }))
  .map((feature) => ({
    ...feature,
    properties: {
      ...feature.properties,
      programs: getMatchingPrograms({
        coordinates: feature.geometry.coordinates, // [-95.374543, 29.850715],
        // householdSize: householdSize(),
        // annualIncome: householdIncome(),
        // coordinates: [-95.484657, 29.930173],
        houseListingPrice: feature.properties.price,
      }),//getPotentialPrograms(feature),
      neighborhood: cohSuperNeighborhoodsProjected.features.find((neigh) => (booleanContains(neigh, feature))).properties,
    }
  }))

  const groupedByNeighborhoods = Object.entries(
    Object.groupBy(geoCollection, (house) => (house.properties.neighborhood.SNBNAME))
  )
  .map(([neighborhoodName, houses]) => {
    const neighborhoodFeature = cohSuperNeighborhoodsProjected.features.find((neigh) => (neigh.properties.SNBNAME === neighborhoodName))
    return {
      ...neighborhoodFeature,
      id: `${neighborhoodFeature.id}`.padStart(6, '0').padStart(7, '1') * 1,
      properties: {
        ...neighborhoodFeature.properties,
        houses,
        count: houses.length,
        agencies: Object.entries((Object.groupBy(houses, (house) => (house.properties.agency))))
          .map(([agency, agencyHouses]) => ({
            name: agency,
            url: orgReferences[agency],
            count: agencyHouses?.length,
          })),
        type: 'neighborhood-collection',
      },
    }
  })

  const clusters = groupPointsWithinDistance({ type: 'FeatureCollection', features: geoCollection }, 1)

  const clusterFeatures = clusters
    .toSorted((a, b) => (b.length - a.length))
    .map((houses, clusterIndex) => ({
      id:`${clusterIndex}`.padStart(8, '0').padStart(9, '1') * 1,
      ...transformScale(bboxPolygon(bbox(points(houses.map((house) => (house.geometry.coordinates))))), 2),
      properties: {
        houses,
        agencies: Object.entries((Object.groupBy(houses, (house) => (house.properties.agency))))
          .map(([agency, houses]) => ({
            name: agency,
            url: orgReferences[agency],
            count: houses?.length,
          })),
        type: 'cluster',
      },
    }))

  const sortedByClusters = houses
    .map((house) => ({...house, cluster: clusterFeatures.find((cluster) => (cluster.properties.houses.map(({ id }) => (id)).includes(house.id)))}))
    .map((house) => ({...house, sortingId: `${house.cluster.id} ${house.streetName} ${(house.houseNumber + '').padStart(6, '0')}`}))
    .toSorted((a, b) => (
      a.sortingId.localeCompare(b.sortingId)
    ))

  const geoJSON = {
    type: 'FeatureCollection',
    features: [...geoCollection.toSorted((a, b) => (
      sortedByClusters.find((house) => (a.id === house.id)).sortingId.localeCompare(
        sortedByClusters.find((house) => (b.id === house.id)).sortingId
      )
    )), ...groupedByNeighborhoods, ...clusterFeatures, ...programBoundsGeoJSON.features, ],
  }

  return { houses: sortedByClusters, geoJSON}

}, 'listings');

// Starts the fetch as soon as navigation begins, before the page renders.
export const route = {
  preload: () => void getListings(),
} satisfies RouteDefinition;

export function ListingsLayout(props) {

  return (
    <ListingsProvider>
      <ListingsBody>{props.children}</ListingsBody>
    </ListingsProvider>
  );
}

export function ListingsBody(props) {
  const { listings, activeFeature, activeNeighborhood, agencyHousingCount } = useListings()

  return (
    <FinderDrawerProvider>
      <FinderDrawer
        scroll={true}
        backdrop={false}
        tabindex={-1}
        label="finder-sidebar"
        header={
          <div class="d-flex flex-column w-100">
            <nav
              class="drawer-title navbar gap-3 bg-dark p-3 pe-0 w-100"
              data-bs-theme="dark"
            >
              <a href="#" class="navbar-brand">
                <img
                  src="https://ownthehou.org/wp-content/themes/twentytwentyfive--own-the-hou/assets/images/logo-header.svg"
                  style="height: 44.9833px"
                />
                <span>Home Finder</span>
              </a>
              <FinderController />
            </nav>
            <div style={{ height: "40vh", width: "100%" }}>
              <Map
                center={{ lat: 29.749907, long: -95.358421 }}
                zoom={10}
              />
            </div>
          </div>
        }
        footer={
          <Show when={activeFeature()}>
            <div class="d-flex w-100 gap-4 px-4" role="group">
              <a
                class="btn btn-subtle theme-accent border border-2 border-accent my-4 flex-fill"
                target="_blank"
                href={activeFeature().properties.harURL}
              >
                View <strong>Listing</strong>
              </a>
              <a
                class="btn btn-subtle theme-accent border border-2 border-accent my-4 flex-fill"
                target="_blank"
                href={activeFeature().properties.agencyURL}
              >
                Go to <strong>{activeFeature().properties.agency}</strong>
              </a>
            </div>
          </Show>
        }
      >
        <Show when={activeFeature()}
          fallback={<div class="px-4 pt-4">
            <h4 class="fg-accent fw-bold">Click on a house on the list to view Down Payment Assistance details.</h4>
          </div>}
        >
          <div class="px-4 pt-4">
            <h4 class="fg-accent">
              <span class="fw-bold">
                {toTitleCase(activeFeature().properties.neighborhood.SNBNAME)}{" "}
                Neighborhood
              </span>
            </h4>
            <h4 class="mt-6 mb-6">
              {activeFeature().properties.addressLine1}
              <br />
              {activeFeature().properties.addressLine2}
            </h4>
            {activeNeighborhood().properties.agencies.map((item) => (
              <p class="mb-0">
                {item.count} house{(item.count > 1 && "s") || ""} available
                through{" "}
                <a target="_blank" href={item.url}>
                  <strong>{item.name}</strong>
                </a>
              </p>
            ))}
            <hr class="border-1 border-bottom mb-6 mt-6 border-primary" />
            <h4 class="fg-accent fw-bold">
              Down Payment Assistance Information
            </h4>
            <DownPaymentRange activeFeature={activeFeature} />
            <p class="mt-6">
              Depending on your household income, you may qualify for Down
              Payment Assistance through:
            </p>
          </div>
          <div class="accordion theme-primary mb-8">
            {activeFeature().properties.programs.map((program) => (
              <DPAProgramSummary
                program={program}
                houseListingPrice={() => activeFeature().properties.price}
                downPaymentPercentLower={() => 0.035}
                downPaymentPercentUpper={() => 0.05}
              />
            ))}
          </div>
        </Show>
      </FinderDrawer>
      <FinderDrawerPanel>
        <div class="d-flex flex-column p-4">
          <div class="intro sticky-top m-4" role="card">
            <h2 class="mb-0">Affordable Home Finder</h2>
            <p>
              Every listing on this map comes from an Own the HOU collaborative
              partner, with the down payment assistance programs that may apply
              based on where the home is located.
            </p>
            <div class="intro-footer d-flex flex-wrap">
              {/* {statusHousingCount().map((status) => (
                <Filter status={status} />
              ))} */}
              {agencyHousingCount().map((agency) => (
                <AgencyFilter agency={agency} />
              ))}
            </div>
          </div>
          {props.children}
        </div>
      </FinderDrawerPanel>
    </FinderDrawerProvider>
  );
}

export default function Listings() {
  const { listings, setListings, statusesToKeep, agenciesToKeep } = useListings()
  const fetchedListings = createMemo(() => getListings());
  createEffect(() => (fetchedListings()), (value, prev) => {
    setListings(value)
  })

  return (
    <div class="container mx-0" data-statuses={statusesToKeep().join('|')} data-agencies={agenciesToKeep().join('|')}>
      <div class="row">
        <For each={listings().geoJSON.features
          .filter((feature) => (feature.properties.statusTitle === 'For Sale'))
          .filter((feature) => (feature.properties.type === 'listing'))}>{(item, i) => (
          <ListingCard item={item}/>
        )}</For> 
      </div>
    </div>
  )
}
