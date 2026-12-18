import * as mapboxgl from 'mapbox-gl/esm';
import 'mapbox-gl/dist/mapbox-gl.css';

import { merge, onSettled, createEffect } from 'solid-js';
import { useListings } from './ListingProvider';

export function Map(props: {
  center: {
    long: number,
    lat: number,
  },
  zoom: number,
  agencies: Function,
}) {
  const { activeMapSelection, setActiveMapSelection, agencyHousingCount, agenciesToKeep, statusesToKeep, listings, focusClusterCoords } = useListings();
  const geojson = () => (listings().geoJSON)

  let mapElement;
  let map

  onSettled(() => {
    map = new mapboxgl.Map({
        accessToken: 'pk.eyJ1IjoicGFuZGFmdWxtYW5kYSIsImEiOiI2ZExMSUFRIn0.EReWG9JyWfuekKvxXhCQpw', // associates the map with your Mapbox account and its permissions
        container: mapElement,
        center: [props.center.long, props.center.lat], // starting position [lng, lat]. Note that lat must be set between -90 and 90
        zoom: props.zoom, // starting zoom
    });
  })

  createEffect(() => (geojson()), (value, prev) => {
    if (!map) {
      return
    }

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }));

    if (value.features.length) {
    // map.on('load', () => {
      map.addSource('houses', {
        type: 'geojson',
        data: value,
      })

      // map.addLayer({
      //   'id': 'subdivision-on-map',
      //   'type': 'fill',
      //   'source': 'houses',
      //   'filter': ['==', ['get', 'type'], 'subdivision'],
      //   'layout': {},
      //   'paint': {
      //     'fill-color': '#85625c', // blue color fill
      //     'fill-opacity': 0.5,
      //   },
      // });
      // map.addLayer({
      //   'id': 'subdivision-on-map-border',
      //   'type': 'line',
      //   'source': 'houses',
      //   'filter': ['==', ['get', 'type'], 'subdivision'],
      //   'layout': {},
      //   'paint': {
      //     'line-color': '#85625c',
      //     'line-width': 1,
      //   },
      // });
      map.addLayer({
        'id': 'program-bounds-on-map',
        'type': 'fill',
        'source': 'houses',
        'filter': ['==', ['get', 'type'], 'program-bounds'],
        'layout': {},
        'paint': {
          'fill-color': '#503aa8', // blue color fill
          'fill-opacity': 0.05,
        },
      });
      map.addLayer({
        'id': 'program-bounds-on-map-border',
        'type': 'line',
        'source': 'houses',
        'filter': ['==', ['get', 'type'], 'program-bounds'],
        'layout': {},
        'paint': {
          'line-color': '#503aa8',
          'line-width': 1,
        },
      });

      // map.addLayer({
      //   'id': 'houses-sold',
      //   'type': 'circle',
      //   'source': 'houses',
      //   'filter': ['==', ['get', 'statusTitle'], 'SOLD'],
      //   'paint': {
      //     'circle-radius': [
      //       'interpolate',
      //       ['linear'],
      //       ['zoom'],
      //       12, 4,   // At zoom level 5 or lower, radius is 2px
      //       15, 8  // At zoom level 15 or higher, radius is 20px
      //     ],
      //     'circle-color': 'transparent',  // Default color
      //     'circle-stroke-width': 1,
      //     'circle-stroke-color': 'transparent', // Color when selected
      //   },
      // });
      // map.addLayer({
      //   'id': 'houses-pending',
      //   'type': 'circle',
      //   'source': 'houses',
      //   'filter': ['==', ['get', 'statusTitle'], 'Under Contract - Pending'],
      //   'paint': {
      //     'circle-radius': [
      //       'interpolate',
      //       ['linear'],
      //       ['zoom'],
      //       12, 4,   // At zoom level 5 or lower, radius is 2px
      //       15, 8  // At zoom level 15 or higher, radius is 20px
      //     ],
      //     'circle-color': 'transparent',  // Default color
      //     'circle-stroke-width': 1,
      //     'circle-stroke-color': 'transparent', // Color when selected
      //   },
      // });

      agencyHousingCount().forEach((agency) => {
        map.addLayer({
          'id': `houses-${agency.agencySlug}`,
          'type': 'circle',
          'source': 'houses',
          'filter': ['==', ['get', 'agency'], agency.agencyName],
          'paint': {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12, 4,   // At zoom level 5 or lower, radius is 2px
              15, 8  // At zoom level 15 or higher, radius is 20px
            ],
            'circle-color': '#e86e24',  // Default color
            'circle-stroke-width': 1,
            'circle-stroke-color': '#503aa8', // Color when selected
          },
        });
      })

      map.addLayer({
        'id': 'houses-on-map-active',
        'type': 'circle',
        'source': 'houses',
        'filter': ['==', ['get', 'type'], 'listing'],
        'paint': {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12, 4,   // At zoom level 5 or lower, radius is 2px
            15, 8  // At zoom level 15 or higher, radius is 20px
          ],
          'circle-stroke-width': 0,
          'circle-color': [
              'case',
              ['==', ['feature-state', 'selected'], true],
              '#503aa8', // Color when selected
              'transparent',  // Default color
          ],
        },
      });

      agencyHousingCount().forEach((agency) => {
        map.on('mousemove', `houses-${agency.agencySlug}`, (e) => {
          if (e.features.length > 0 && document && agenciesToKeep().includes(agency.agencyName)) {
            map.getCanvas().style.cursor = 'pointer';

            setActiveMapSelection(e.features[0].id)

            document.querySelector(`[data-listing="listing-${e.features[0].id}"]`)?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            })
          }
        })
      })
      // map.on('mousemove', 'houses-for-sale', (e) => {
      //   if (e.features.length > 0 && document && statusesToKeep().includes('For Sale')) {
      //     map.getCanvas().style.cursor = 'pointer';

      //     setActiveMapSelection(e.features[0].id)

      //     document.querySelector(`[data-listing="listing-${e.features[0].id}"]`)?.scrollIntoView({
      //       behavior: 'smooth',
      //       block: 'start',
      //     })
      //   }
      // })

      // map.on('mousemove', 'houses-sold', (e) => {
      //   if (e.features.length > 0 && document && statusesToKeep().includes('SOLD')) {
      //     map.getCanvas().style.cursor = 'pointer';

      //     setActiveMapSelection(e.features[0].id)

      //     document.querySelector(`[data-listing="listing-${e.features[0].id}"]`)?.scrollIntoView({
      //       behavior: 'smooth',
      //       block: 'start',
      //     })
      //   }
      // })

      // map.on('mousemove', 'houses-pending', (e) => {
      //   if (e.features.length > 0 && document && statusesToKeep().includes('Under Contract - Pending')) {
      //     map.getCanvas().style.cursor = 'pointer';

      //     setActiveMapSelection(e.features[0].id)

      //     document.querySelector(`[data-listing="listing-${e.features[0].id}"]`)?.scrollIntoView({
      //       behavior: 'smooth',
      //       block: 'start',
      //     })
      //   }
      // })

    // })
    }
  })

  createEffect(() => (activeMapSelection()), (value, previous) => {
    if (!map) {return}

    if (previous) {
      map.setFeatureState(
        { source: 'houses', id: previous },
        { selected: false }
      );
    }

    map.setFeatureState(
      { source: 'houses', id: value },
      { selected: true }
    );
  })

  createEffect(() => (agenciesToKeep()), (value, previous) => {
    if (!map) {return}

    agencyHousingCount().forEach((agency) => {
      if (value.includes(agency.agencyName)) {
        map.setPaintProperty(`houses-${agency.agencySlug}`, 'circle-color', '#e86e24');
        map.setPaintProperty(`houses-${agency.agencySlug}`, 'circle-stroke-color', '#503aa8');
      } else {
        map.setPaintProperty(`houses-${agency.agencySlug}`, 'circle-color', 'transparent');
        map.setPaintProperty(`houses-${agency.agencySlug}`, 'circle-stroke-color', 'transparent');
      }
    })
  })
  
  createEffect(() => (focusClusterCoords()), (value, previous) => {    
    if (!map || !value.length) {return}

    map.flyTo({
      center: value,
      zoom: 14,
    })
  })

  return (
    <div
      class="col-12 h-100"
      ref={mapElement}
    ></div>
  )
}