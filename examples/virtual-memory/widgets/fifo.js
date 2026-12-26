// M1: a pure data reducer, with zero host imports. Frames are oldest first.
({sequence, capacity, step}) => {
  const queue = []
  let misses = 0
  let outcome = "ready"
  for (const page of sequence.slice(0, step)) {
    if (queue.includes(page)) {
      outcome = "hit"
      continue
    }
    if (queue.length === capacity) queue.shift()
    queue.push(page)
    outcome = "fault"
    misses++
  }
  return {step, queue, misses, outcome}
}
