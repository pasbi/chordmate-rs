use crate::bookmark::Bookmark;
use crate::database_connection::DatabaseConnection;
use crate::release_year::{RecordingQuery, ReleaseYear, ReleaseYears};
use crate::section_anchor::SectionAnchor;
use crate::song::Song;
use crate::spotify::SpotifyClient;
use crate::spotify_track::SpotifyTrack;
use juniper::{graphql_object, FieldError, FieldResult, Value};
use log::error;
use std::sync::Arc;
use tokio_postgres::Row;

pub struct QLQuery {
    pub database_connection: DatabaseConnection,
    pub spotify_client: Arc<SpotifyClient>,
    pub release_years: ReleaseYears,
}

#[graphql_object]
impl QLQuery {
    pub async fn songs(&self) -> FieldResult<Vec<Song>> {
        let client = self.database_connection.get().await?;
        let statement = client.prepare("SELECT * FROM songs").await?;

        let rows: Vec<Row> = client.query(&statement, &[]).await?;

        rows.iter()
            .map(|row| {
                Song::from_row(row).map_err(|e| {
                    error!("Failed to parse song: {}", e);
                    FieldError::new("Failed to parse song.", Value::scalar(e.to_string()))
                })
            })
            .collect::<FieldResult<Vec<Song>>>()
    }
    async fn song(&self, id: i32) -> FieldResult<Song> {
        let client = self.database_connection.get().await?;
        let statement = client.prepare("SELECT * FROM songs WHERE id = $1").await?;
        let row = client.query_one(&statement, &[&id]).await?;
        Ok(Song::from_row(&row)?)
    }

    /// The song's bookmarks in the given Spotify track, in playback order.
    async fn bookmarks(&self, song_id: i32, spotify_track: String) -> FieldResult<Vec<Bookmark>> {
        let client = self.database_connection.get().await?;
        let statement = client
            .prepare(
                "SELECT * FROM bookmarks WHERE song_id = $1 AND spotify_track = $2 \
                 ORDER BY position_ms, id",
            )
            .await?;
        let rows = client
            .query(&statement, &[&song_id, &spotify_track])
            .await?;
        Ok(rows
            .iter()
            .map(Bookmark::from_row)
            .collect::<Result<Vec<_>, _>>()?)
    }

    /// The anchored sections of the song's sheet in the given Spotify track.
    async fn section_anchors(
        &self,
        song_id: i32,
        spotify_track: String,
    ) -> FieldResult<Vec<SectionAnchor>> {
        let client = self.database_connection.get().await?;
        let statement = client
            .prepare(
                "SELECT * FROM section_anchors WHERE song_id = $1 AND spotify_track = $2 \
                 ORDER BY position_ms, id",
            )
            .await?;
        let rows = client
            .query(&statement, &[&song_id, &spotify_track])
            .await?;
        Ok(rows
            .iter()
            .map(SectionAnchor::from_row)
            .collect::<Result<Vec<_>, _>>()?)
    }

    /// The years the given tracks' recordings first came out, for the song quiz. Tracks not
    /// asked for before are looked up at MusicBrainz, which takes a second or two per track.
    async fn release_years(
        &self,
        recordings: Vec<RecordingQuery>,
    ) -> FieldResult<Vec<ReleaseYear>> {
        self.release_years.of(recordings).await
    }

    async fn search_spotify_tracks(&self, query: String) -> FieldResult<Vec<SpotifyTrack>> {
        let json = self.spotify_client.search_tracks(&query).await?;

        let tracks = json["tracks"]["items"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .filter_map(|item| {
                Some(SpotifyTrack {
                    id: item["id"].as_str()?.to_string(),
                    name: item["name"].as_str()?.to_string(),
                    artists: item["artists"]
                        .as_array()?
                        .iter()
                        .filter_map(|a| a["name"].as_str().map(String::from))
                        .collect(),
                    preview_url: item
                        .get("preview_url")
                        .and_then(|v| v.as_str().map(String::from)),
                    album_art: item
                        .get("album")
                        .and_then(|album| album.get("images"))
                        .and_then(|images| images.as_array()?.first())
                        .and_then(|img| img.get("url"))
                        .and_then(|v| v.as_str().map(String::from)),
                })
            })
            .collect();
        Ok(tracks)
    }
}
