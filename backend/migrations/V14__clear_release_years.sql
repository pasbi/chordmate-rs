-- The years so far were looked up by ISRC code alone, which misses recordings whose code
-- MusicBrainz doesn't link to the original (a best-of album's track kept the album's year).
-- They are looked up anew, now also by title and artist.
DELETE FROM release_years;
