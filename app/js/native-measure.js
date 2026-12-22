// Measurements, sketches to scale and counts written the way Revu writes its own, and read back from Revu's.
// No DOM in here: it runs the same in the browser and in Node tests.

/** The parts of a measuring markup as Revu's own annotations, or null to write it as an ordinary markup. */
export function nativeParts() { return null; }

/** One of Revu's own measurements as a Redline record, or null if Redline has no tool that says the same. */
export function readNative() { return null; }
