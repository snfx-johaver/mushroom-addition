import { SensorBarCard } from './card/SensorBarCard.js';
import { SensorBarCardPlusFeature, supportsSensorBarFeature } from './feature/SensorBarCardPlusFeature.js';

for (const [name, element] of [
  ['mushroom-addition-bar-card', SensorBarCard],
  ['mushroom-addition-bar-card-feature', SensorBarCardPlusFeature],
]) {
  if (!customElements.get(name)) customElements.define(name, element);
}

window.customCards = window.customCards || [];
if (!window.customCards.some(card => card.type === 'mushroom-addition-bar-card')) {
  window.customCards.push({
    type: 'mushroom-addition-bar-card',
    name: 'Mushroom Addition: Bar Card',
    description: 'Mushroom-styled multi-entity bar visualizations with dynamic scales, thresholds, targets, markers, and history.',
  });
}
window.customCardFeatures = window.customCardFeatures || [];
if (!window.customCardFeatures.some(feature => feature.type === 'mushroom-addition-bar-card-feature')) {
  window.customCardFeatures.push({
    type: 'mushroom-addition-bar-card-feature',
    name: 'Bar Card',
    isSupported: supportsSensorBarFeature,
    configurable: true,
  });
}
