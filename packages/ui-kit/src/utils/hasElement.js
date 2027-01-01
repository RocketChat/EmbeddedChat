const LayoutBlockWithElement = (block) =>
  Boolean(
    block &&
      typeof block === 'object' &&
      block.element &&
      typeof block.element === 'object'
  );

export const hasElement = (block) => LayoutBlockWithElement(block);
