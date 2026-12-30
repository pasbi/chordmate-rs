use crate::database_connection::DatabaseConnection;
use juniper::{FieldError, FieldResult, GraphQLInputObject, GraphQLObject, Value as GraphQLValue};
use log::{info, warn};
use reqwest::{Client, StatusCode};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::env;
use std::time::Duration;
use tokio::sync::Mutex;
use tokio::time::{sleep_until, Instant};

/// MusicBrainz allows about one request per second.
const REQUEST_SPACING: Duration = Duration::from_millis(1100);
/// Codes asked for in one search request. A response holds at most 100 recordings, and one
/// code can match several of them.
const CODES_PER_REQUEST: usize = 25;
/// MusicBrainz answers 503 when it is busy, at times for several seconds on end.
const TRIES_PER_REQUEST: u32 = 8;
/// How far a recording's length may be from the track's to count as the same recording: the
/// larger of a few seconds and a share of the track's length. A remaster or another pressing
/// differs by a fade or a gap; another piece of the same name by much more.
const SAME_LENGTH_MS: i64 = 10_000;
const SAME_LENGTH_SHARE: f64 = 0.05;
const SEARCH_URL: &str = "https://musicbrainz.org/ws/2/recording";
/// MusicBrainz asks for a name and a way to reach whoever runs the program. Set the variable to
/// e.g. `MyQuiz/1.0 ( me@example.org )`.
const USER_AGENT_VARIABLE: &str = "MUSICBRAINZ_USER_AGENT";
const DEFAULT_USER_AGENT: &str = "SongQuiz/0.1 ( self-hosted )";

/// A track to find the first release of.
#[derive(GraphQLInputObject, Clone, Debug)]
pub struct RecordingQuery {
    /// The track's ISRC code, under which the year is remembered.
    pub isrc: String,
    /// The song's title without additions such as "Remastered 2011".
    pub title: String,
    pub artist: String,
    /// A year the song had come out by, e.g. that of the album the track is on.
    pub latest_year: Option<i32>,
    /// How long the track is. Tells the song from others of the same name by the same artist
    /// ("Main Title" by a film composer), which only recordings of about this length are not.
    pub duration_ms: Option<i32>,
}

/// The year the recording with this ISRC code first came out, if MusicBrainz knows it.
#[derive(GraphQLObject, Clone, Debug, PartialEq)]
pub struct ReleaseYear {
    pub isrc: String,
    pub year: Option<i32>,
}

#[derive(Deserialize)]
struct SearchResponse {
    recordings: Vec<FoundRecording>,
}

#[derive(Deserialize)]
struct ArtistCredit {
    name: String,
}

#[derive(Deserialize)]
struct FoundRecording {
    #[serde(default)]
    title: String,
    #[serde(default, rename = "artist-credit")]
    artist_credit: Vec<ArtistCredit>,
    #[serde(rename = "first-release-date")]
    first_release_date: Option<String>,
    /// In milliseconds; many old entries have none.
    length: Option<i64>,
    #[serde(default)]
    isrcs: Vec<String>,
}

impl FoundRecording {
    fn year(&self) -> Option<i32> {
        self.first_release_date.as_deref().and_then(year_of)
    }

    /// Whether this may be the recording of a track that long. Without the track's length
    /// there is nothing to tell by; a recording without a length is not taken for it, since a
    /// wrong year is worse than a late one.
    fn is_about_as_long_as(&self, duration_ms: Option<i32>) -> bool {
        let Some(duration_ms) = duration_ms.map(i64::from) else {
            return true;
        };
        let tolerance = SAME_LENGTH_MS.max((duration_ms as f64 * SAME_LENGTH_SHARE) as i64);
        self.length
            .is_some_and(|length| (length - duration_ms).abs() <= tolerance)
    }
}

/// ISRC codes are 12 letters and digits. Anything else is not sent on: the codes become part of
/// a search query.
fn is_isrc(code: &str) -> bool {
    code.len() == 12 && code.chars().all(|c| c.is_ascii_alphanumeric())
}

/// The year of a MusicBrainz date: "1975-11-21", "1975-11" or "1975".
fn year_of(date: &str) -> Option<i32> {
    date.get(..4)?.parse().ok().filter(|year| *year > 0)
}

fn earlier(a: Option<i32>, b: Option<i32>) -> Option<i32> {
    a.into_iter().chain(b).min()
}

/// The earliest year among the recordings carrying each of `codes`. MusicBrainz often has one
/// recording more than once (entered from the single and from the album, or a code reused for a
/// remaster); the earliest is when the song came out.
fn earliest_years(codes: &[String], recordings: &[FoundRecording]) -> Vec<ReleaseYear> {
    let mut years: HashMap<&str, i32> = HashMap::new();
    for recording in recordings {
        let Some(year) = recording.year() else {
            continue;
        };
        for isrc in &recording.isrcs {
            years
                .entry(isrc.as_str())
                .and_modify(|known| *known = year.min(*known))
                .or_insert(year);
        }
    }
    codes
        .iter()
        .map(|isrc| ReleaseYear {
            isrc: isrc.clone(),
            year: years.get(isrc.as_str()).copied(),
        })
        .collect()
}

/// A name reduced to its letters and digits, so that “Heroes” equals "Heroes" and Don’t equals
/// Don't.
fn plain(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

/// A text as a phrase of a search query.
fn quoted(text: &str) -> String {
    format!("\"{}\"", text.replace('\\', "\\\\").replace('"', "\\\""))
}

/// The search for recordings of a song by an artist, out by `latest_year` if given.
fn title_query(title: &str, artist: &str, latest_year: Option<i32>) -> String {
    let song = format!("recording:{} AND artist:{}", quoted(title), quoted(artist));
    match latest_year {
        Some(year) => format!("{song} AND firstreleasedate:[1000 TO {year}]"),
        None => song,
    }
}

/// The earliest year among the recordings that are this song by this artist. The search also
/// returns titles that merely contain the words, which are left out; other versions of the song
/// (live, remixes) carry the same title, and came out later than the original. Another piece
/// altogether can carry the same title too, and may be older: only recordings about as long
/// as the track (`duration_ms`) count.
fn earliest_year_of_song(
    title: &str,
    artist: &str,
    duration_ms: Option<i32>,
    recordings: &[FoundRecording],
) -> Option<i32> {
    let title = plain(title);
    let artist = plain(artist);
    recordings
        .iter()
        .filter(|recording| plain(&recording.title) == title)
        .filter(|recording| recording.is_about_as_long_as(duration_ms))
        .filter(|recording| {
            recording
                .artist_credit
                .iter()
                .any(|credit| plain(&credit.name) == artist)
        })
        .filter_map(FoundRecording::year)
        .min()
}

fn lookup_error(message: String) -> FieldError {
    FieldError::new(message, GraphQLValue::null())
}

/// Looks up release years at MusicBrainz and remembers them in the database.
pub struct ReleaseYears {
    database_connection: DatabaseConnection,
    http: Client,
    user_agent: String,
    /// When the next request may be sent. Held while a request runs, so that requests go out one
    /// at a time.
    next_request: Mutex<Instant>,
}

impl ReleaseYears {
    pub fn new(database_connection: DatabaseConnection) -> Self {
        ReleaseYears {
            database_connection,
            http: Client::new(),
            user_agent: env::var(USER_AGENT_VARIABLE)
                .unwrap_or_else(|_| DEFAULT_USER_AGENT.to_string()),
            next_request: Mutex::new(Instant::now()),
        }
    }

    /// The years of the given tracks, one entry per valid code. Tracks not yet in the database
    /// are looked up at MusicBrainz: by code, and by title and artist, since a remaster or a
    /// best-of album's track often has a code that MusicBrainz doesn't link to the original.
    /// That takes a second or two per track, more while MusicBrainz is busy.
    pub async fn of(&self, recordings: Vec<RecordingQuery>) -> FieldResult<Vec<ReleaseYear>> {
        let wanted: Vec<RecordingQuery> = recordings
            .into_iter()
            .map(|recording| RecordingQuery {
                isrc: recording.isrc.to_ascii_uppercase(),
                ..recording
            })
            .filter(|recording| is_isrc(&recording.isrc))
            .map(|recording| (recording.isrc.clone(), recording))
            .collect::<HashMap<_, _>>()
            .into_values()
            .collect();
        let codes: Vec<String> = wanted.iter().map(|r| r.isrc.clone()).collect();
        let mut known = self.load(&codes).await?;
        let known_codes: HashSet<String> = known.iter().map(|entry| entry.isrc.clone()).collect();
        let missing: Vec<RecordingQuery> = wanted
            .into_iter()
            .filter(|recording| !known_codes.contains(&recording.isrc))
            .collect();
        for recordings in missing.chunks(CODES_PER_REQUEST) {
            let found = self.look_up(recordings).await?;
            self.save(&found).await?;
            known.extend(found);
        }
        Ok(known)
    }

    async fn load(&self, isrcs: &[String]) -> FieldResult<Vec<ReleaseYear>> {
        let client = self.database_connection.get().await?;
        let rows = client
            .query(
                "SELECT isrc, year FROM release_years WHERE isrc = ANY($1)",
                &[&isrcs],
            )
            .await?;
        rows.iter()
            .map(|row| {
                Ok(ReleaseYear {
                    isrc: row.try_get("isrc")?,
                    year: row.try_get("year")?,
                })
            })
            .collect()
    }

    async fn save(&self, entries: &[ReleaseYear]) -> FieldResult<()> {
        let client = self.database_connection.get().await?;
        let isrcs: Vec<&str> = entries.iter().map(|entry| entry.isrc.as_str()).collect();
        let years: Vec<Option<i32>> = entries.iter().map(|entry| entry.year).collect();
        client
            .execute(
                "INSERT INTO release_years (isrc, year) \
                 SELECT * FROM UNNEST($1::TEXT[], $2::INTEGER[]) \
                 ON CONFLICT (isrc) DO UPDATE SET year = EXCLUDED.year",
                &[&isrcs, &years],
            )
            .await?;
        Ok(())
    }

    /// The years of `recordings` (at most CODES_PER_REQUEST), in their order: the earlier of
    /// what their codes and what their titles lead to.
    async fn look_up(&self, recordings: &[RecordingQuery]) -> FieldResult<Vec<ReleaseYear>> {
        info!("MusicBrainz: look up {} recordings", recordings.len());
        let codes: Vec<String> = recordings.iter().map(|r| r.isrc.clone()).collect();
        let code_query = codes
            .iter()
            .map(|code| format!("isrc:{code}"))
            .collect::<Vec<_>>()
            .join(" OR ");
        let by_code = earliest_years(&codes, &self.search(&code_query).await?);
        let mut found = Vec::with_capacity(recordings.len());
        for (recording, by_code) in recordings.iter().zip(by_code) {
            // Only something earlier than what is known already is of interest.
            let latest_year = earlier(by_code.year, recording.latest_year);
            let query = title_query(&recording.title, &recording.artist, latest_year);
            let by_title = earliest_year_of_song(
                &recording.title,
                &recording.artist,
                recording.duration_ms,
                &self.search(&query).await?,
            );
            found.push(ReleaseYear {
                isrc: by_code.isrc,
                year: earlier(by_code.year, by_title),
            });
        }
        Ok(found)
    }

    /// The recordings MusicBrainz finds for a search query, at most 100.
    async fn search(&self, query: &str) -> FieldResult<Vec<FoundRecording>> {
        let mut next_request = self.next_request.lock().await;
        for attempt in 1..=TRIES_PER_REQUEST {
            sleep_until(*next_request).await;
            let response = self
                .http
                .get(SEARCH_URL)
                .header(reqwest::header::USER_AGENT, &self.user_agent)
                .query(&[("query", query), ("limit", "100"), ("fmt", "json")])
                .send()
                .await;
            *next_request = Instant::now() + REQUEST_SPACING;
            let response = response.map_err(|e| lookup_error(format!("MusicBrainz: {e}")))?;
            if response.status() == StatusCode::SERVICE_UNAVAILABLE {
                warn!("MusicBrainz is busy (try {attempt} of {TRIES_PER_REQUEST})");
                continue;
            }
            if !response.status().is_success() {
                return Err(lookup_error(format!(
                    "MusicBrainz returned {}",
                    response.status()
                )));
            }
            let found: SearchResponse = response.json().await?;
            return Ok(found.recordings);
        }
        Err(lookup_error("MusicBrainz is busy.".to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn recording(date: Option<&str>, isrcs: &[&str]) -> FoundRecording {
        song("", "", date, isrcs)
    }

    fn song(title: &str, artist: &str, date: Option<&str>, isrcs: &[&str]) -> FoundRecording {
        FoundRecording {
            title: title.to_string(),
            artist_credit: vec![ArtistCredit {
                name: artist.to_string(),
            }],
            first_release_date: date.map(String::from),
            length: None,
            isrcs: isrcs.iter().map(|isrc| isrc.to_string()).collect(),
        }
    }

    fn song_of_length(
        title: &str,
        artist: &str,
        date: &str,
        length: Option<i64>,
    ) -> FoundRecording {
        FoundRecording {
            length,
            ..song(title, artist, Some(date), &[])
        }
    }

    #[test]
    fn accepts_only_isrc_codes() {
        assert!(is_isrc("GBUM71029604"));
        assert!(!is_isrc("GBUM7102960"));
        assert!(!is_isrc("GBUM7102960\""));
        assert!(!is_isrc("GBUM71029 OR"));
    }

    #[test]
    fn reads_the_year_of_dates_of_any_precision() {
        assert_eq!(year_of("1975-11-21"), Some(1975));
        assert_eq!(year_of("1975-11"), Some(1975));
        assert_eq!(year_of("1975"), Some(1975));
        assert_eq!(year_of(""), None);
        assert_eq!(year_of("????"), None);
    }

    #[test]
    fn takes_the_earliest_year_of_a_code_entered_more_than_once() {
        let codes = ["GBUM71029604".to_string(), "USWB19901214".to_string()];
        let recordings = [
            recording(Some("2024-10-29"), &["GBUM71029604"]),
            recording(Some("1975-11-21"), &["GBCEE7500015", "GBUM71029604"]),
            recording(None, &["USWB19901214"]),
        ];
        assert_eq!(
            earliest_years(&codes, &recordings),
            [
                ReleaseYear {
                    isrc: "GBUM71029604".to_string(),
                    year: Some(1975)
                },
                ReleaseYear {
                    isrc: "USWB19901214".to_string(),
                    year: None
                },
            ]
        );
    }

    #[test]
    fn asks_for_a_song_as_phrases_up_to_a_year() {
        assert_eq!(
            title_query("Say \"Yes\"", "AC\\DC", Some(2013)),
            "recording:\"Say \\\"Yes\\\"\" AND artist:\"AC\\\\DC\" AND firstreleasedate:[1000 TO 2013]"
        );
        assert_eq!(
            title_query("Heroes", "David Bowie", None),
            "recording:\"Heroes\" AND artist:\"David Bowie\""
        );
    }

    #[test]
    fn takes_the_earliest_recording_of_the_same_song_by_the_same_artist() {
        let recordings = [
            song(
                "Don’t You (Forget About Me)",
                "Simple Minds",
                Some("2013-03-25"),
                &[],
            ),
            song(
                "Don’t You (Forget About Me)",
                "Simple Minds",
                Some("1985-02-19"),
                &[],
            ),
            song("Don’t You", "Simple Minds", Some("1979"), &[]),
            song(
                "Don't You (Forget About Me)",
                "Someone Else",
                Some("1980"),
                &[],
            ),
            song("Don't You (Forget About Me)", "Simple Minds", None, &[]),
        ];
        assert_eq!(
            earliest_year_of_song(
                "Don't You (Forget About Me)",
                "simple minds",
                None,
                &recordings
            ),
            Some(1985)
        );
        assert_eq!(
            earliest_year_of_song("Alive and Kicking", "Simple Minds", None, &recordings),
            None
        );
    }

    #[test]
    fn tells_a_song_from_another_of_the_same_name_by_its_length() {
        // A film composer's every score has a "Main Title".
        let recordings = [
            song_of_length("Main Title", "John Williams", "1963", Some(190_000)),
            song_of_length("Main Title", "John Williams", "1974", Some(300_000)),
            song_of_length("Main Title", "John Williams", "1977", Some(324_026)),
            song_of_length("Main Title", "John Williams", "1997", Some(325_500)),
            song_of_length("Main Title", "John Williams", "1960", None),
        ];
        assert_eq!(
            earliest_year_of_song("Main Title", "John Williams", Some(324_226), &recordings),
            Some(1977)
        );
        assert_eq!(
            earliest_year_of_song("Main Title", "John Williams", None, &recordings),
            Some(1960)
        );
    }
}
