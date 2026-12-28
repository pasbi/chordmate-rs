-- The year a recording first came out, by its ISRC code, as looked up at MusicBrainz for the
-- song quiz. Spotify only knows the date of the release a track is on, which for a remaster or
-- a compilation is years after the song. Kept so that each recording is asked for only once;
-- the year is NULL where MusicBrainz doesn't know the recording.
CREATE TABLE release_years
(
    isrc TEXT PRIMARY KEY,
    year INTEGER
);
