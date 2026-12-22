/**
 * Deep Cloning upto 2 levels
 * @param {*} array
 * @returns
 */
const cloneArray = (array: any[]) => {
  const newArray = [...array].map((item) =>
    item !== null && typeof item === "object" ? { ...item } : item
  );
  return newArray;
};
export default cloneArray;
