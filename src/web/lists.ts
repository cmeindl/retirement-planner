/** A copy of `list` with the fields in `changes` replaced on the item at `index`. */
export const updateAt = <T>(list: T[], index: number, changes: Partial<T>): T[] =>
  list.map((item, i) => (i === index ? { ...item, ...changes } : item))

export const removeAt = <T>(list: T[], index: number): T[] => list.filter((_, i) => i !== index)
