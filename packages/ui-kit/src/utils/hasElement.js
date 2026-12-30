const LayoutBlockWithElement = (block) =>
  Boolean(block) && typeof block === 'object' && 'element' in block;
export const hasElement = (block) => LayoutBlockWithElement(block);
