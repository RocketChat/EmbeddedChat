const LayoutBlockWithElements = (block) =>
  Boolean(block) &&
  typeof block === 'object' &&
  'elements' in block &&
  Array.isArray(block.elements);

export const hasElements = (block) => LayoutBlockWithElements(block);
