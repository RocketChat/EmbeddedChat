const LayoutBlockWithElements = (block) =>
  Boolean(block && typeof block === 'object' && Array.isArray(block.elements));

export const hasElements = (block) => LayoutBlockWithElements(block);
