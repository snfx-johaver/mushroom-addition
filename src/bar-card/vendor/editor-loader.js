const editorTags = [
  'mushroom-addition-bar-card-controls',
  'mushroom-addition-bar-card-feature-controls',
];
let editorsPromise;

async function ensureEditorsLoaded() {
  if (!editorsPromise) {
    editorsPromise = import('./sensor-bar-card-plus-editor.js').then((editors) => {
      const constructors = [
        editors.SensorBarCardPlusEditor,
        editors.SensorBarCardPlusFeatureEditor,
      ];
      if (constructors.some((constructor) =>
        typeof constructor !== 'function'
        || !(constructor.prototype instanceof HTMLElement),
      ) || constructors[0] === constructors[1]) {
        throw new Error('Bar Card editor modules are invalid.');
      }
      if (editorTags.some((tag, index) => {
        const existing = customElements.get(tag);
        return existing && existing !== constructors[index];
      })) {
        throw new Error('Bar Card editor custom element is already registered.');
      }
      for (let index = 0; index < editorTags.length; index++) {
        if (!customElements.get(editorTags[index])) {
          customElements.define(editorTags[index], constructors[index]);
        }
      }
    }).catch((error) => {
      editorsPromise = undefined;
      throw new Error('Unable to load the Bar Card visual editor.', { cause: error });
    });
  }
  await editorsPromise;
}

export async function createConfigEditor(tag) {
  await ensureEditorsLoaded();
  return document.createElement(tag);
}
