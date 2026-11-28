// Shared look for each review source (label + bar colour).
// Colour is never the only cue: the source name is always written next to it.
export const SOURCES = [
  // Team 5 (Glowlist): retailers where the team collected real reviews
  { id: 'oliveyoung', name: 'Olive Young Global', bar: 'bg-lime-600', badge: 'bg-lime-100 text-lime-800' },
  { id: 'yesstyle', name: 'YesStyle', bar: 'bg-fuchsia-500', badge: 'bg-fuchsia-100 text-fuchsia-800' },
  { id: 'amazon', name: 'Amazon', bar: 'bg-amber-500', badge: 'bg-amber-100 text-amber-800' },
]

export function sourceStyle(name) {
  return SOURCES.find((s) => s.name === name) || { name, bar: 'bg-gray-400', badge: 'bg-gray-100 text-gray-700' }
}
