// offset-v1. The seed is part of the question snapshot.
({seed, powers}) => {
  const index = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  const power = powers[(index >>> 8) % powers.length]
  const pageKiB = 2 ** power
  return {pageKiB, prompt: "按字节编址，" + pageKiB + " KiB 页需要几位页内偏移？", answer: power + 10}
}
