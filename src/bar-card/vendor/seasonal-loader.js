let seasonalPromise;

export function loadSeasonalCompanion() {
  seasonalPromise ??= import('./sensor-bar-card-plus-seasonal.js');
  return seasonalPromise;
}
