export const Value = { value: undefined, blockId: undefined };

const isObject = (value) => Boolean(value && typeof value === 'object');

const hasInitialValue = (element) =>
  isObject(element) && 'initialValue' in element;

const hasInitialTime = (element) =>
  isObject(element) && 'initialTime' in element;

const hasInitialDate = (element) =>
  isObject(element) && 'initialDate' in element;

const hasInitialOption = (element) =>
  isObject(element) &&
  isObject(element.initialOption) &&
  'value' in element.initialOption;

const hasInitialOptions = (element) =>
  isObject(element) && Array.isArray(element.initialOptions);

export const getInitialValue = (element) => {
  if (!isObject(element)) {
    return undefined;
  }

  if (hasInitialValue(element)) {
    return element.initialValue;
  }

  if (element.type === 'plain_text_input') {
    return '';
  }

  return (
    (hasInitialTime(element) && element.initialTime) ||
    (hasInitialDate(element) && element.initialDate) ||
    (hasInitialOption(element) && element.initialOption.value) ||
    (hasInitialOptions(element) &&
      element.initialOptions
        .filter((option) => isObject(option))
        .map((option) => option.value)) ||
    undefined
  );
};
