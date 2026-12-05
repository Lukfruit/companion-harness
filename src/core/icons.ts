// The core's icon set. Modules name an icon in their manifest; unknown names fall back to "box".
// Paths are 24x24 strokes.
export const icons: Record<string, string> = {
  box: "M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5l3 2",
  coins: "M9 4a6 3 0 1 0 0.01 0z M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7 M9 15v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.4-1.9-2.6-4.6-2.9",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z",
  chart: "M4 20V4 M4 20h16 M8 16l4-5 3 3 5-7",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0",
  // A framed wall mirror: flared corners, hanging loop, glass with a shine.
  mirror: "M6 3h12v18H6z M8.5 5.5h7v13h-7z M10.5 11l3-3 M10.5 14.5l4-4 M10 3a2 2 0 0 1 4 0 M4.5 4.5l1.5-1.5 M19.5 4.5l-1.5-1.5 M4.5 19.5l1.5 1.5 M19.5 19.5l-1.5 1.5",
  // A treasure chest: domed lid with two bands, a lock.
  chest: "M3.5 10.5V8.5a3.5 3.5 0 0 1 3.5-3.5h10a3.5 3.5 0 0 1 3.5 3.5v2 M3.5 10.5h17V19.5H3.5z M10.5 9.5h3v3.5h-3z M8 5.2v5.3 M16 5.2v5.3",
  // A flag on a pole: a goal.
  flag: "M5 21V4 M5 4h11l-2 4 2 4H5",
  // Two people.
  users: "M9 4a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6 M16 4.5a3.2 3.2 0 0 1 0 6.2 M18 14.3c2.1.7 3.5 2.6 3.5 5.7",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L20 20",
  settings: "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M19 12l2-1-2-4-2 .5-1.5-1.5.5-2-4-2-1 2h-2l-1-2-4 2 .5 2L5 7.5 3 7l-2 4 2 1v2l-2 1 2 4 2-.5L6.5 18 6 20l4 2 1-2h2l1 2 4-2-.5-2 1.5-1.5 2 .5 2-4-2-1z",
};

export const iconPath = (name: string) => icons[name] ?? icons.box;
