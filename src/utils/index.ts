import { distance } from "@turf/turf"

export function toTitleCase(str) {
  return str.replace(
    // /\w(\S|\/)*/g,
    /[a-zA-Z]*(\S|\/)+?/g,
    text => text.charAt(0).toUpperCase() + text.substring(1).toLowerCase()
  );
}

export function groupPointsWithinDistance(pointsFeatureCollection, maxDist, units = 'miles') {
  const features = pointsFeatureCollection.features;
  const visited = new Array(features.length).fill(false);
  const clusters = [];

  for (let i = 0; i < features.length; i++) {
    if (visited[i]) continue;

    const queue = [i];
    visited[i] = true;
    const cluster = [];

    while (queue.length > 0) {
      const currIdx = queue.shift();
      const currFeat = features[currIdx];
      cluster.push(currFeat);

      for (let j = 0; j < features.length; j++) {
        if (visited[j]) continue;
        const d = distance(currFeat, features[j], { units }); //
        if (d <= maxDist) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }

    clusters.push(cluster);
  }

  return clusters;
}