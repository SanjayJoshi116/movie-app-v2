/** A count with its noun: "1 title", "1,234 titles". */
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
