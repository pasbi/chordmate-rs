/**
 * Words that mark an addition to a title as naming the recording rather than the song:
 * "Remastered 2011", "feat. Someone", "Live at Wembley", "From the Motion Picture …".
 */
const ADDITION =
  /\b(remaster(ed)?|reissue|version|edit|mix|remix|live|mono|stereo|single|feat|featuring|with|from|bonus|deluxe|edition|anniversary|radio|acoustic|demo|original|soundtrack|recorded|take|instrumental|explicit)\b|\d{4}/i;

/**
 * The song's title without what Spotify adds about the recording, so that "Heroes - 2017
 * Remaster" and "Stay (feat. Someone)" are asked for, and count, as "Heroes" and "Stay".
 * Additions that belong to the title stay: "(Don't Fear) The Reaper".
 */
export function cleanTitle(title: string) {
  const dash = title.indexOf(" - ");
  const withoutSuffix =
    dash > 0 && ADDITION.test(title.slice(dash + 3)) ? title.slice(0, dash) : title;
  const cleaned = withoutSuffix
    .replace(/\s*[([]([^)\]]*)[)\]]/g, (bracketed: string, inner: string) =>
      ADDITION.test(inner) ? "" : bracketed
    )
    .trim();
  return cleaned === "" ? title : cleaned;
}
