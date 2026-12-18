# data-backup Specification

## Purpose

Lets users export their whole library to a single backup file and restore it faithfully, and import titles from CSV files, with honest reporting of what each import actually saved.

## Requirements

### Requirement: A backup contains the whole library
"Export All" SHALL produce one backup file that contains:
- the watchlist: id, type, title, vote average, added time, poster
- the watched history: id, type, title, vote average, watched time, runtime, platform, poster
- all ratings: id, type, title, rating, review, rated time
- every list, including empty ones: original name, description and items
- every followed person: person id, name, profile picture path, followed time
- every show's episode progress: show id, season, episode

The backup SHALL identify its format and version.

#### Scenario: Ratings and reviews are exported
- **WHEN** a user with a rating of 8 and the review "Great, \"must\" see,\nreally" on movie 550 exports a backup
- **THEN** the backup contains that rating with the review text intact, including the quotes, comma and line break

#### Scenario: Empty list and special-character name are exported
- **WHEN** a user with an empty list named `Sci-Fi / Horror` exports a backup
- **THEN** the backup records a list named exactly `Sci-Fi / Horror` with no items

#### Scenario: Follows and episode progress survive a new account
- **WHEN** a user who follows two people and is on S02E05 of show 1396 exports a backup, and a new account imports it
- **THEN** the new account follows the same two people in the same order and is on S02E05 of show 1396

#### Scenario: Show page open during a restore
- **WHEN** a show's page is open while a backup with that show at S03E05 is restored from the profile dialog
- **THEN** the page shows S03E05 once the restore ends, without a reload

#### Scenario: Restore never overwrites progress
- **WHEN** a user who is on S03E01 of show 1396 imports a backup that has S02E05 for that show
- **THEN** their progress stays S03E01, and the import reports it as skipped

### Requirement: Restoring a backup is faithful
Importing a backup SHALL restore each entry's original timestamps (added, watched, rated), watched runtime and platform, ratings with their reviews, and list names, descriptions and empty lists. Each list SHALL keep its creation time when the backup has it, and each list item SHALL keep its added time, so lists and their items show in the same order as in the exported account. Imported watched entries SHALL count in stats on their original dates, not the import date.

#### Scenario: Round trip into an empty account
- **WHEN** a user exports a backup, and a new account imports it
- **THEN** the new account's watchlist, watched history (with watched dates, runtime and platform), ratings (with reviews) and lists (with names, descriptions and items, including empty lists) match the exported account

#### Scenario: List order survives a restore
- **WHEN** a user exports a backup with a list whose items were added on three different days, and a new account imports it
- **THEN** the restored list shows the items in the same order with the same added dates, and the lists themselves are in the same order as before

### Requirement: Restore never overwrites and is idempotent
Importing SHALL skip any watchlist entry, watched entry, rating or list item that already exists for the same title and type, leaving the existing entry unchanged, including an existing rating's value and review. Lists SHALL be matched by exact name: an existing list with that name receives the items, and no second list is created. Importing the same backup twice SHALL produce the same library as importing it once.

#### Scenario: Existing rating is kept
- **WHEN** a user who rated movie 550 a 9 imports a backup where movie 550 is rated 6
- **THEN** the rating stays 9, and the import reports it as skipped

#### Scenario: Import twice
- **WHEN** a user imports the same backup twice
- **THEN** after the second import there are no duplicate lists or entries, and the second import reports everything as skipped

### Requirement: Older backups remain importable
A backup made before this format version (no format manifest, no ratings file, no runtime/platform columns) SHALL still import its watchlist, watched history and lists. Missing data SHALL simply be absent; it SHALL NOT be treated as an error.

#### Scenario: Version 1 backup
- **WHEN** a user imports a backup containing only `watchlist.csv`, `watched.csv` and `lists/*.csv` in the old column layout
- **THEN** all of its entries are imported, list names come from the file names, and no ratings are touched

### Requirement: Import results are reported accurately
After an import, the user SHALL see how many entries were actually added, how many were skipped as already present, and how many failed, per section (watchlist, watched, ratings, lists). A failure in one section SHALL NOT prevent the other sections from being imported. The message SHALL NOT report success for entries that weren't saved, and a list that couldn't be created SHALL be reported as failed even when it has no entries.

#### Scenario: One section fails
- **WHEN** a backup import's watchlist step fails with a server error but the watched and list steps succeed
- **THEN** the watched entries and list items are saved, and the result message shows the watchlist step as failed and the actual counts for the others

#### Scenario: New list in the backup
- **WHEN** a user imports a backup containing a list that doesn't exist in their account
- **THEN** the list is created once, its items are added, and the import completes without an error

#### Scenario: Empty list can't be created
- **WHEN** a backup holds an empty list and creating it fails
- **THEN** the result reports that list as failed, not a success

### Requirement: CSV files are parsed robustly
Every CSV import SHALL correctly read fields containing quoted commas, quotes and line breaks. It SHALL accept CRLF or LF line endings, ignore a leading UTF-8 byte-order mark, and accept comma, semicolon or tab as the delimiter, detected from the header row.

#### Scenario: Semicolon-delimited file
- **WHEN** a user imports a watched CSV whose header is `id;title` with rows like `550;Fight Club`
- **THEN** the rows are recognized and imported

#### Scenario: Quoted line break
- **WHEN** a CSV row has a quoted title or review containing a line break
- **THEN** it is read as one row with the line break preserved, not split into two rows

### Requirement: Each CSV row can carry its own media type
When a CSV being imported into the watched history or a list has a `type` or `media_type` column, each row's value (`movie` or `tv`) SHALL decide that row's media type. The type selected in the import dialog SHALL apply only to rows without one. The import preview SHALL show each row's type.

#### Scenario: Mixed file
- **WHEN** a user imports a CSV with a `type` column holding `movie` for some rows and `tv` for others, with "Movies" selected
- **THEN** the `tv` rows are imported as TV shows and the `movie` rows as movies

### Requirement: Large imports and retries work
A CSV or backup import SHALL succeed for any number of rows, even beyond the per-request bulk limit, and for rows of any size the import accepts, such as reviews at the maximum length in any script. No single import request SHALL be rejected for its body size. After a failed or rejected file selection, choosing the same file again SHALL be read again.

#### Scenario: More than 500 rows
- **WHEN** a user imports a watched CSV with 1,200 valid rows
- **THEN** all 1,200 are imported, and the reported counts total 1,200

#### Scenario: Many long reviews
- **WHEN** a user restores a backup with 500 ratings, each with a 5,000-character review written in CJK characters or emoji
- **THEN** all 500 ratings and their reviews are imported, and none is reported as failed

#### Scenario: Re-select the same file
- **WHEN** a user picks a CSV that shows a parse error, fixes nothing, and picks the same file again
- **THEN** the file is read again and the error is shown again

### Requirement: Bulk imports keep supplied timestamps and refresh recommendations
The bulk watchlist, watched, rating, list-item, followed-people and episode-progress import endpoints SHALL store a supplied added/watched/rated/followed time instead of the current time, and SHALL reject a time in the future. They SHALL only create entries; existing ones are skipped. The counts they return SHALL match what was actually created, even when another request creates the same entry at the same moment. A bulk watched import that creates at least one entry SHALL schedule a refresh of that user's recommendations. A bulk rating import SHALL NOT send ratings to a connected TMDB account. Paginated reads of a user's watchlist, watched history, ratings, followed people, episode progress and lists SHALL return every entry exactly once, even when many entries share the same timestamp.

#### Scenario: Watched date preserved
- **WHEN** a client bulk-imports a watched entry with `watchedAt` of 2024-03-01T20:00:00Z
- **THEN** the stored entry's watched time is 2024-03-01T20:00:00Z

#### Scenario: Future timestamp
- **WHEN** a client bulk-imports an entry with a timestamp one day in the future
- **THEN** the request is rejected with `400` and nothing is written

#### Scenario: Imported entries page without duplicates
- **WHEN** a bulk import gives 250 watched entries the same watched time, and the client reads the watched history page by page
- **THEN** every entry appears exactly once across the pages; the same holds for the watchlist, ratings, followed people and lists

#### Scenario: Recommendations refresh after import
- **WHEN** a bulk watched import creates new watched entries
- **THEN** exactly one recommendation refresh is scheduled for that user after the import commits

#### Scenario: List item added date preserved
- **WHEN** a client bulk-adds a list item with `addedAt` of 2023-05-10T12:00:00Z
- **THEN** the stored item's added time is 2023-05-10T12:00:00Z

#### Scenario: Concurrent create of the same entry
- **WHEN** a bulk import of movie 550 runs while another request adds movie 550 to the same watchlist, and the other request's row is stored first
- **THEN** the bulk import reports movie 550 as skipped, not added

### Requirement: Watched exports keep the logged time zone
Watched history exported as CSV or inside a backup SHALL include each entry's
logged time zone. Importing such a file SHALL restore that time zone on the
imported entries. A file without the time zone column, including every
backup made before this change, SHALL still import, with no time zone on its
entries.

#### Scenario: Round trip
- **WHEN** a user exports a backup containing a watch logged in `Asia/Kolkata` and imports it into an empty account
- **THEN** the imported entry's logged time zone is `Asia/Kolkata` and it shows on the same day as before

#### Scenario: Old backup
- **WHEN** a user imports a backup whose watched file has no time zone column
- **THEN** every watched entry is imported, with no logged time zone

### Requirement: Exported CSVs can't run as spreadsheet formulas
Every CSV the app exports (watchlist, watched, ratings, lists and the backup) SHALL neutralize cells a spreadsheet would treat as a formula: values starting with `=`, `+`, `-`, `@`, a tab or a carriage return. Importing a file the app exported SHALL restore every value exactly, and files exported before this change SHALL still import unchanged.

#### Scenario: Formula-looking title
- **WHEN** a title is `=HYPERLINK("https://example.com","x")` and the user exports their watchlist and opens it in a spreadsheet
- **THEN** the cell shows the text, not a formula result

#### Scenario: Round trip
- **WHEN** a library holding titles that start with `=`, `-`, `@` and `'` is exported as a backup and imported into an empty account
- **THEN** every title is restored exactly as it was

#### Scenario: Older backup
- **WHEN** a backup made before this change contains a title starting with `'`
- **THEN** it imports with that title unchanged

### Requirement: Oversized backup files are rejected before decompression
The backup import SHALL refuse a file larger than 50 MB, or one whose entries declare an uncompressed size above 50 MB each or 200 MB in total. It SHALL do this before decompressing anything, and SHALL show a message saying the file is too large to be a backup.

#### Scenario: Zip bomb
- **WHEN** a user selects a 1 MB ZIP whose single entry expands to 2 GB
- **THEN** the import shows the too-large message, nothing is decompressed, and the tab stays responsive

#### Scenario: Normal backup
- **WHEN** a user selects a backup exported by the app
- **THEN** it is previewed and imported as before

### Requirement: Export All never saves an incomplete backup silently
"Export All" SHALL produce a file only when every part of the library it contains (watchlist, watched history, ratings, lists, followed people, episode progress) has finished loading successfully. While any part is still loading, the export SHALL NOT produce a file and SHALL say the library is still loading. If any part failed to load, the export SHALL NOT produce a file, SHALL say which data couldn't be loaded, and SHALL offer a way to load it again. If building the file fails, an error SHALL be shown.

#### Scenario: Watched history failed to load
- **WHEN** the user's watched history failed to load and they click "Export All Data (ZIP)"
- **THEN** no file is downloaded, and an error says the backup would be incomplete and offers to load the data again

#### Scenario: Episode progress failed to load
- **WHEN** loading the user's episode progress fails while they click "Export All Data (ZIP)"
- **THEN** no file is downloaded, and an error names the episode progress and offers to try again

#### Scenario: Library still loading
- **WHEN** the user opens the profile dialog while their ratings are still loading
- **THEN** the export control shows that the library is loading and produces no file until loading finishes

#### Scenario: Everything loaded
- **WHEN** every part of the library loaded and the user clicks "Export All Data (ZIP)"
- **THEN** the backup file is downloaded with the whole library

### Requirement: Exported CSVs open correctly in spreadsheet apps
Every CSV the app exports SHALL start with a UTF-8 byte order mark, so spreadsheet apps that otherwise assume a legacy encoding show non-ASCII titles correctly. Importing an exported CSV SHALL still give back the same rows.

#### Scenario: Non-ASCII title in Excel
- **WHEN** the user exports a watched history containing "Amélie" and opens the CSV in Excel on Windows
- **THEN** the title reads "Amélie"

#### Scenario: Round trip
- **WHEN** the user imports a CSV the app exported
- **THEN** the imported rows match the exported ones, with no stray character in the first column name

### Requirement: CSV import templates list only imported columns
The downloadable CSV import templates SHALL contain only columns that the CSV import reads. A column the import ignores SHALL NOT appear in a template.

#### Scenario: Downloading the movie template
- **WHEN** the user downloads the movie CSV template
- **THEN** every column in it is one the import uses

### Requirement: List imports are batched and keep file order
Restoring lists from a backup and importing a CSV into a list SHALL add items in batches (at most 500 per request), not one request per item. Rows without an added time SHALL get the import time, and the list SHALL then show them in the same order as the file.

#### Scenario: Large list restore
- **WHEN** a user restores a backup containing a list of 1,200 items
- **THEN** the items are added in 3 requests and all 1,200 are in the list

#### Scenario: CSV without dates
- **WHEN** a user imports a CSV with rows A, B, C (no dates) into an empty list
- **THEN** the list shows A, B, C in that order

### Requirement: Lists restore by their own identity
Restoring a backup SHALL add a backup list's items to an existing list only when a list with exactly that name existed before the import started. Each list in the backup SHALL otherwise become its own new list with its own description, even when two lists in the same backup share a name.

#### Scenario: Two lists with the same name
- **WHEN** a user imports a backup with two lists both named "Favorites", with different descriptions and items, into an account that has no "Favorites" list
- **THEN** the account has two "Favorites" lists, each with its own description and items

#### Scenario: Existing list receives items
- **WHEN** a user who already has a list named "Favorites" imports a backup with one "Favorites" list
- **THEN** the backup's items are added to the existing list and no second list is created

### Requirement: Poster lookups during imports respect the rate limit
Looking up posters and scores for imported rows SHALL stay within the per-user rate limit of the TMDB passthrough, leaving room for the user's other browsing. A rate-limited lookup SHALL be retried after the wait the server asks for, not dropped. When any lookup is rate-limited, no further lookups SHALL be sent until that wait has passed, from any import running in the tab. In every import (the Watched CSV import, a CSV import into a list, and a backup restore), a row whose file already gives both a poster and a score SHALL NOT be looked up, and a value the file gives SHALL be kept over the lookup's. Each title (media type and id) SHALL be looked up at most once per import, however many rows or backup sections it appears in, and every row of that title SHALL get that lookup's result. While lookups run, the import SHALL show its progress. When the import finishes, its result SHALL say how many titles were saved without a poster, counting each title once.

#### Scenario: Large CSV import
- **WHEN** a user imports a 300-row watched CSV without posters
- **THEN** every row is saved with its poster and score when TMDB has one, no lookup is abandoned because of the rate limit, and progress is shown while the lookups run

#### Scenario: Re-importing the app's own export
- **WHEN** a user imports a 900-row watched CSV exported from the Watched page, where every row has a poster and a score
- **THEN** no TMDB lookup is made, and every row is saved with the file's poster and score

#### Scenario: The Watched export imported into a list
- **WHEN** a user imports a watched CSV exported from the Watched page into one of their lists
- **THEN** no TMDB lookup is made, and every list item has the file's poster and score

#### Scenario: Some rows lack a poster or score
- **WHEN** an imported file has a poster and a score on some rows and not on others
- **THEN** only the rows missing either are looked up

#### Scenario: A lookup fails for a row that has a poster
- **WHEN** an imported row has a poster but no score, and its lookup fails
- **THEN** the row is saved with the file's poster, not without one

#### Scenario: A lookup is rate-limited
- **WHEN** a poster lookup during an import is answered with `429` and a `Retry-After` of 5 seconds
- **THEN** the lookup is retried after about 5 seconds and the row gets its poster

#### Scenario: Other lookups wait out the same 429
- **WHEN** several lookups are running and one is answered with `429` and a `Retry-After` of 5 seconds
- **THEN** no lookup request of any kind is sent for about 5 seconds, and afterwards the lookups continue without any row losing its poster to the rate limit

#### Scenario: A title TMDB doesn't know
- **WHEN** one imported row's id doesn't exist on TMDB
- **THEN** the row is still imported, and the result says 1 title has no poster

#### Scenario: The same title in several backup sections
- **WHEN** a backup without posters has one title in its watchlist, its watched history and two lists
- **THEN** that title is looked up once, all four entries get its poster, and if TMDB has no poster the result says 1 title has no poster, not 4

### Requirement: Watched CSV imports keep each row's watched time
Importing a watched-history CSV SHALL read a watched-time column (`watched_at`) and a time-zone column (`watched_tz`) when the file has them, and SHALL store each row's watched time and zone. A watched time SHALL be used only when it is an ISO 8601 date-time with a UTC offset (or `Z`), or an ISO date alone. A date alone SHALL be stored as noon UTC on that date. A row whose watched time is blank, unreadable, in any other format, or in the future SHALL be imported with the import time, without rejecting any other row of the file.

#### Scenario: Re-import the Watched page export
- **WHEN** a user exports their watched history from the Watched page and imports that CSV into an empty account
- **THEN** every entry keeps its original watched date and time zone, and Stats shows them in their original months

#### Scenario: One bad date
- **WHEN** a watched CSV has one row with a watched time in the future and 99 valid rows
- **THEN** all 100 rows are imported, the 99 with their own times and the other with the import time

#### Scenario: A non-ISO date
- **WHEN** a 300-row watched CSV has one row whose watched time is `05/01/2024` and 299 rows with ISO date-times
- **THEN** all 300 rows are imported, the 299 with their own times and the other with the import time

#### Scenario: A date without a time
- **WHEN** a watched CSV row has the watched time `2024-05-01` and no time zone, and the user's device is in a zone behind UTC
- **THEN** the entry shows as watched on 01-05-2024

### Requirement: An import ends with the session that started it
An import (backup restore, watched or watchlist CSV, list CSV) SHALL send its writes only while the session that started it is still signed in. If that session ends while the import is running, the import SHALL send no further writes and SHALL NOT show its results or reload anything in the app. Nothing from it SHALL be written to an account that signs in afterwards.

#### Scenario: Sign out and in as someone else mid-import
- **WHEN** user A starts restoring a backup, signs out while poster lookups are still running, and user B signs in in the same tab
- **THEN** no watchlist, watched, rating, list, follow or episode-progress write from A's import is sent with B's session, and B's account is unchanged

### Requirement: An import's dialog stays open while it runs
While an import is running, its dialog SHALL NOT be closable: its close button, Escape and a click outside it SHALL do nothing until the import finishes. The import SHALL show that it is still running.

#### Scenario: Try to close a running restore
- **WHEN** a user starts restoring a backup and presses Escape while the poster lookups run
- **THEN** the dialog stays open with its progress, and the restore runs once

#### Scenario: Close after it finishes
- **WHEN** the restore finishes and shows its results
- **THEN** the user can close the dialog

### Requirement: File downloads are not cut short
Every file the app offers for download (CSV exports, the backup ZIP, import templates and the calendar file) SHALL be handed to the browser in a way that lets the download finish. The temporary address of the file SHALL be released only after the download has started.

#### Scenario: Export a large watched history
- **WHEN** a user exports a watched history of several thousand entries
- **THEN** the browser saves the complete CSV file

#### Scenario: Download a calendar file
- **WHEN** a user downloads the upcoming-releases calendar
- **THEN** the browser saves the `.ics` file, and its temporary address is released afterwards

### Requirement: The Watched CSV round-trips runtime, platform and poster
The Watched page's CSV export SHALL include each watch's runtime, platform and poster, and the Watched CSV import SHALL read them back when present, so exporting and re-importing keeps them. A value the server would reject (a poster path longer than the server accepts, an out-of-range runtime, an overlong platform) SHALL be dropped for that row only, and the rest of the row and of the file SHALL be imported.

#### Scenario: Export then import
- **WHEN** a user exports Watched as CSV and imports that file into an account without those titles
- **THEN** the imported watches have the same runtime, platform and poster

#### Scenario: One oversized poster value
- **WHEN** one row of an imported Watched CSV has a 600-character `poster_path`
- **THEN** every row is imported, and that row's poster comes from the TMDB lookup instead

### Requirement: An unreadable import file is reported
When a CSV file picked for import can't be read, the import dialog SHALL say so instead of showing nothing.

#### Scenario: Read error
- **WHEN** the browser fails to read the chosen CSV file
- **THEN** the dialog shows an error saying the file couldn't be read, and nothing is imported

### Requirement: A bad value in a backup row is dropped for that row only
Restoring a backup SHALL drop, for that row only, every value the server would reject: a poster that doesn't start with `/` or is longer than 500 characters, a score outside 0–10 or not a number, a runtime that isn't a non-negative whole number, a platform longer than 100 characters, a time zone longer than 64 characters, an added, watched or rated time that isn't a valid time between 1900 and 5 minutes after the device's current time, and a review longer than 5,000 characters. A personal rating outside 0.5–10 or not on a half step SHALL NOT be restored, and the other ratings SHALL be. A title longer than 500 characters SHALL be shortened to its first 500. The rest of the row, and of the backup, SHALL be restored. A row whose poster was dropped SHALL get its poster from the lookup. A row whose time was dropped SHALL get the restore time. A backup row's score SHALL be taken from the file; a blank or dropped score SHALL be read as 0. A row that has a poster SHALL NOT be looked up for its score. A row looked up for its poster whose score is 0 SHALL be restored with the score the lookup returned, and with 0 when the lookup gives none.

#### Scenario: One oversized poster value in a backup
- **WHEN** a backup's `watched.csv` has 600 rows and one of them has a 600-character `poster_path`
- **THEN** all 600 watches are restored, and that row's poster comes from the TMDB lookup

#### Scenario: Out-of-range score in a backup
- **WHEN** a backup's `watchlist.csv` has a row with a poster and `vote_average` 11
- **THEN** that row is restored with a score of 0, no TMDB lookup is made for it, and every other row is restored as in the file

#### Scenario: Blank score on a row looked up for its poster
- **WHEN** a backup's `watchlist.csv` has a row with no `poster_path` and a blank `vote_average`, and TMDB gives that title a poster and a score of 7.8
- **THEN** the row is restored with TMDB's poster and a score of 7.8

#### Scenario: Backup score kept over the lookup
- **WHEN** a backup's `watchlist.csv` has a row with no `poster_path` and `vote_average` 6.5, and TMDB gives that title a score of 7.8
- **THEN** the row is restored with TMDB's poster and a score of 6.5

#### Scenario: One bad runtime in a backup
- **WHEN** a backup's `watched.csv` has 600 rows and one of them has `runtime_minutes` -5
- **THEN** all 600 watches are restored, and that one has no runtime

#### Scenario: Out-of-range personal rating in a backup
- **WHEN** a backup's `ratings.csv` has 3 rows and one has `user_rating` 11
- **THEN** the other 2 ratings are restored, and the result doesn't report the section as failed

#### Scenario: Oversized review in a backup
- **WHEN** a backup's `ratings.csv` has a row with a 6,000-character review
- **THEN** that rating is restored without its review, and every other rating with its own

#### Scenario: Review with many emoji in a backup
- **WHEN** a backup's `ratings.csv` has a 4,000-character review of which 1,100 characters are emoji
- **THEN** that rating is restored with its whole review

#### Scenario: Future watched time in a backup
- **WHEN** a backup's `watched.csv` has a row whose `watched_at` is next year
- **THEN** that watch is restored with the restore time, and every other row with its own

#### Scenario: Backup made on a clock slightly ahead
- **WHEN** a backup's `watchlist.csv` has a row whose `added_at` is 2 minutes after the restoring device's current time
- **THEN** that row is restored with its own added time, not the restore time

### Requirement: Imported titles longer than the server accepts are shortened
Every CSV import (the Watched CSV import, a CSV import into a list, and a backup restore) SHALL shorten a title longer than 500 characters to its first 500, instead of sending a value that would fail the whole batch. Characters SHALL be counted as the server counts them (one per Unicode code point, so an emoji is one character), and a shortened title SHALL NOT end in part of a character.

#### Scenario: Very long title in a Watched CSV
- **WHEN** a user imports a 300-row watched CSV where one row's title is 700 characters
- **THEN** all 300 rows are imported, and that row's title is its first 500 characters

#### Scenario: Emoji at the cut
- **WHEN** a backup's `watchlist.csv` has 600 rows and one row's title is 520 characters with an emoji as its 500th character
- **THEN** all 600 rows are restored, and that row's title is its first 500 characters with the whole emoji at the end

### Requirement: Import length limits count characters as the server does
Every length limit an import applies to a value before sending it (review, platform, time zone, poster, title) SHALL count Unicode code points, as the server's limits do, so a value the server accepts is never dropped or shortened because it contains emoji or other characters outside the Basic Multilingual Plane.

#### Scenario: Platform name with emoji
- **WHEN** a user imports a watched CSV whose `platform` value is 60 emoji (60 characters, 120 UTF-16 code units)
- **THEN** the row is imported with that platform

### Requirement: Bulk import counts add up to the entries sent
A bulk import response SHALL account for every entry it received: entries added, entries skipped as already present (including repeats of a title within the same request), entries ignored for having no id, and entries over the library limit. These counts SHALL add up to the number of entries sent, and the import result SHALL show each non-zero count.

#### Scenario: Chunk with repeats and missing ids
- **WHEN** a 500-entry import holds 20 entries without an id and 10 repeats of titles earlier in the same request, none already in the library
- **THEN** the response reports 470 added, 10 skipped and 20 ignored

### Requirement: A title stored without a name is shown with a fallback
A library entry stored with a blank title SHALL be shown, on its card and in its buttons' accessible names, as "Untitled (#<id>)", so the user can still tell entries apart.

#### Scenario: Imported row without a title
- **WHEN** a CSV import adds a watched row with TMDB id 603 and an empty title
- **THEN** its card reads "Untitled (#603)" and its remove button is named after that label

### Requirement: An import whose account was deleted ends cleanly
A bulk import that runs while its account is deleted SHALL be answered with an authentication error, never a server error, and SHALL store nothing.

#### Scenario: Account deleted mid-restore
- **WHEN** a user deletes their account in one tab while another tab's restore is sending a watched chunk
- **THEN** that chunk is answered 401 and no row is left behind

### Requirement: Imported times name a real moment
Every import (the Watched CSV import, a CSV import into a list, and a backup restore) SHALL treat a date or date-time whose day or time doesn't exist (30 February, 29 February outside a leap year, 31 April, hour 24, minute or second 60 or more) as unreadable, like any other time it can't read: that row SHALL get the import time and every other row SHALL keep its own.

#### Scenario: 30 February in a Watched CSV
- **WHEN** a 300-row watched CSV has one row whose `watched_at` is `2024-02-30T12:00:00Z`
- **THEN** all 300 rows are imported, that row with the import time and the others with their own times

#### Scenario: Leap day in a non-leap year in a backup
- **WHEN** a backup's `watchlist.csv` has a row whose `added_at` is `2023-02-29`
- **THEN** every row is restored, that one with the restore time

#### Scenario: A real leap day is kept
- **WHEN** a watched CSV row has `watched_at` `2024-02-29`
- **THEN** the entry is stored as watched on 29-02-2024

### Requirement: Imported ids are whole numbers the server accepts
Every import SHALL read a title id, person id, season or episode only when the cell is a whole number from 1 to 2,147,483,647, written in digits alone. A row whose id is anything else (`550x`, `1.9`, `1e9`, a value above the limit) SHALL be skipped, never imported under another id and never sent, and every other row SHALL be imported.

#### Scenario: Id with trailing text
- **WHEN** a watched CSV has a row with id `550x` and 99 valid rows
- **THEN** the 99 rows are imported and no title 550 is added for the bad row

#### Scenario: Id above the limit
- **WHEN** a 600-row watched CSV has one row with id `99999999999`
- **THEN** the other 599 rows are imported

#### Scenario: Episode number in exponent form in a backup
- **WHEN** a backup's `episode_progress.csv` has a row with episode `1e3`
- **THEN** that row isn't restored and every other show's progress is

### Requirement: Backup follows drop bad values per row
Restoring a backup SHALL apply the same per-row rules to `followed.csv` as to the other sections: a person name longer than 500 characters SHALL be shortened to its first 500 (counted as the server counts them), a profile image path SHALL be dropped when it doesn't start with `/` or is longer than 500 characters, and a followed time that isn't a valid time between 1900 and 5 minutes after the device's current time SHALL be replaced by the restore time. One bad value SHALL NOT keep any other follow or episode progress from being restored.

#### Scenario: Future followed time
- **WHEN** a backup's `followed.csv` has 600 rows and one has a `followed_at` next year
- **THEN** all 600 people are followed, that one with the restore time

#### Scenario: Oversized name
- **WHEN** a backup's `followed.csv` has a row whose name is 700 characters
- **THEN** that person is followed with the first 500 characters of the name, and every other row as in the file

#### Scenario: Bad profile path
- **WHEN** a backup's `followed.csv` has a row whose `profile_path` is `http://example.com/a.jpg`
- **THEN** that person is followed without a profile image

### Requirement: A running import holds the dialog that opened it
While an import started from Edit Profile is running, Edit Profile SHALL NOT be closable either. Escape, a click outside and its close button SHALL do nothing, so the import dialog is never closed or unmounted mid-run.

#### Scenario: Escape during a restore
- **WHEN** a user opens Import All from Backup in Edit Profile, starts the restore, and presses Escape while poster lookups run
- **THEN** both dialogs stay open, the restore runs to its results once, and Edit Profile can be closed after it finishes

### Requirement: Only the latest file pick is imported
An import dialog SHALL parse and show only the file the user picked last: a slower parse of an earlier pick SHALL be discarded. While an import runs, the dialog's file picker SHALL be disabled.

#### Scenario: Two picks in a row
- **WHEN** a user picks a large backup and then, before it finishes reading, a small one
- **THEN** the dialog shows the small backup's name and contents, and Import All restores the small backup

#### Scenario: Picking during a run
- **WHEN** an import is running
- **THEN** the dialog's file picker can't be used until it finishes

### Requirement: An unexpected import failure is reported
When an import fails for a reason other than the session ending, its dialog SHALL show an error message and SHALL return to a state where the user can try again. It SHALL NOT fail silently.

#### Scenario: Poster lookup breaks
- **WHEN** a restore fails with an unexpected error during its poster lookups
- **THEN** an error message is shown and the Import All button can be used again

### Requirement: A backup is offered beside destructive account actions
The Danger Zone of Edit Profile SHALL offer to download a full backup before
the user clears their library or deletes their account. That download SHALL
follow the same rule as Export All: when any part of the library failed to
load, no file is saved, the failed parts are named and a retry is offered.
Taking the backup SHALL NOT be required to go on.

#### Scenario: Backup before deletion
- **WHEN** a user opens the Danger Zone and chooses to download a backup
- **THEN** the same backup file as Export All is saved

#### Scenario: A part failed to load
- **WHEN** the user's ratings failed to load and they choose to download a
  backup from the Danger Zone
- **THEN** no file is saved, the notice names ratings and offers a retry

#### Scenario: Going on without a backup
- **WHEN** a user enters their password and confirms deletion without
  downloading a backup
- **THEN** the deletion proceeds

### Requirement: The backup carries the Didn't finish shelf
A backup SHALL include `didnt_finish.csv` with each shelf title's id, type, title, score, poster and the time it was added. Restoring a backup SHALL add the shelf's titles create-only, keeping their times, after the watched history is restored, so titles watched in the backup are skipped. Backups without the file SHALL restore as before. A bad value in a shelf row SHALL be dropped for that row only, by the same rules as the watchlist file.

#### Scenario: Round trip
- **WHEN** an account with 6 shelf titles is backed up and restored into an empty account
- **THEN** the same 6 titles are on the shelf with the same times

#### Scenario: Older backup
- **WHEN** a backup without `didnt_finish.csv` is restored
- **THEN** the restore succeeds and the shelf is unchanged

### Requirement: Watchlist pins survive export and restore
The Watchlist CSV export and the backup's `watchlist.csv` SHALL carry each entry's pin time in a `pinned_at` column (blank when not pinned). Importing either SHALL restore the pin time of each newly added entry. A pin time that is not a real moment or lies in the future SHALL be dropped for that row only. Files without the column SHALL import as before, unpinned. A restore SHALL NOT pin past the 50-pin limit: once it is reached, further rows are added unpinned, and the import summary SHALL say how many pins were not restored. A restore SHALL NOT change the pin of an entry that already exists.

#### Scenario: Round trip
- **WHEN** a watchlist with 4 pinned titles is exported and restored into an empty account
- **THEN** the same 4 titles are pinned, in the same pin order

#### Scenario: Older backup
- **WHEN** a backup without a `pinned_at` column is restored
- **THEN** every watchlist title is added unpinned

#### Scenario: Pin limit during restore
- **WHEN** the account has 48 pins and a restore brings 5 new pinned titles
- **THEN** 2 arrive pinned, 3 arrive unpinned, and the summary says 3 pins weren't restored

### Requirement: Backup follows keep their scope
The backup's `followed.csv` SHALL carry each follow's scope in a `scope` column. Restoring SHALL give each newly added follow that scope; a blank or unknown value SHALL restore as `all` for that row only. Backups without the column SHALL import as before, every follow at `all`. A restore SHALL NOT change the scope of a follow that already exists.

#### Scenario: Round trip
- **WHEN** a backup with one follow at `acting` is restored into an empty account
- **THEN** that follow's scope is `acting`

#### Scenario: Older backup
- **WHEN** a backup without a `scope` column is restored
- **THEN** every restored follow's scope is `all`

#### Scenario: Unknown value
- **WHEN** a row's scope reads "producing"
- **THEN** that follow is restored at `all` and the other rows keep theirs

### Requirement: The backup carries muted titles
"Export All" SHALL include the user's muted titles (id, type, title, muted time) in a `muted.csv` file. Restoring SHALL add the muted titles the account doesn't have yet and keep existing ones, within the 1,000-title limit, reporting what was skipped or over the limit like other collections. A row with a bad id or type SHALL be dropped for that row only. Backups without the file SHALL import as before.

#### Scenario: Round trip
- **WHEN** a user with 3 muted titles exports a backup and a new account imports it
- **THEN** the new account has the same 3 titles muted

#### Scenario: Older backup
- **WHEN** a backup without `muted.csv` is restored
- **THEN** the import succeeds and no titles are muted

### Requirement: The backup carries dismissed recommendations
"Export All" SHALL include the user's dismissed recommendations (id, type, title, dismissed time) in a `dismissed.csv` file. Restoring SHALL add the dismissals the account doesn't have yet and keep existing ones, within the 5,000-title limit, reporting what was skipped or over the limit like other collections. A row with a bad id or type SHALL be dropped for that row only. Backups without the file SHALL import as before.

#### Scenario: Round trip
- **WHEN** a user with 3 dismissed titles exports a backup and a new account imports it
- **THEN** the new account has the same 3 titles dismissed

#### Scenario: Older backup
- **WHEN** a backup without `dismissed.csv` is restored
- **THEN** the import succeeds and no titles are dismissed

### Requirement: A backup is compared with the library before restoring
After a backup file is read, the restore dialog SHALL compare it with the account's current data and show, for each section the backup carries (watchlist, watched, ratings, Didn't finish, each list, followed people, episode progress, titles hidden from notifications, titles hidden from For You): the entries in the backup that the account doesn't have, one row each; a count of entries the account has that the backup doesn't; and the entries in both whose rating, review or episode position differ. Entries SHALL be matched by title and media type (people by person, shows by show), and backup lists SHALL be paired with the account's lists by the same rule the restore uses. Changed entries SHALL be marked as not restorable, because a restore never updates an existing entry. A Didn't finish entry whose title the account has watched, or that the backup restores as watched, SHALL NOT be offered, because the restore would skip it. Comparing SHALL make no change to the account.

#### Scenario: Titles removed since the backup
- **WHEN** a user's backup has 40 watchlist titles, 3 of which they removed since, and they added 5 new ones
- **THEN** the dialog lists the 3 removed titles under the watchlist and says 5 were added since

#### Scenario: A changed rating
- **WHEN** the backup rates movie 550 a 6 and the account rates it a 9
- **THEN** the dialog shows movie 550 as changed, with both values, and offers no checkbox for it

#### Scenario: A list deleted since the backup
- **WHEN** the backup has a list "Noir" that the account no longer has
- **THEN** the dialog shows "Noir" as missing with all its items

#### Scenario: Shelf title already watched
- **WHEN** the backup has movie 550 on the Didn't finish shelf and the account has it watched
- **THEN** the dialog doesn't offer movie 550 under Didn't finish and doesn't count it

#### Scenario: Older backup
- **WHEN** a backup made before the Didn't finish shelf existed is compared
- **THEN** the dialog compares the sections it carries and shows no Didn't finish section

### Requirement: Restore brings back only the picked entries
Each entry the backup has and the account lacks SHALL have a checkbox, picked by default, and each section SHALL offer picking all or none. Restoring SHALL send only the picked entries, with the same values, timestamps, order and result report as a full restore. With every entry picked, the restore SHALL produce the same library as a restore without the comparison. Poster and score lookups SHALL run only for picked entries. A missing list SHALL be restored with its picked items; a missing empty list SHALL be restored when picked. Picked list items SHALL go into the account lists the comparison paired them with; a paired list deleted since the comparison SHALL be created again.

#### Scenario: Restore two of three removed titles
- **WHEN** the user unpicks one of the 3 removed watchlist titles and imports
- **THEN** the other 2 are added with their original added dates, the unpicked one is not, and the report counts 2 added

#### Scenario: Nothing picked in a section
- **WHEN** the user picks none in the ratings section and imports
- **THEN** no rating is sent and the report doesn't list ratings as failed

#### Scenario: A same-name list appears after the comparison
- **WHEN** the comparison paired backup list "Faves" with the account's "Faves", and another tab then creates a second "Faves" before the user restores
- **THEN** the picked titles are added to the list the comparison paired, not the new one, and no list is created

#### Scenario: Everything picked
- **WHEN** the user imports without changing any checkbox
- **THEN** the library ends the same as after a restore of the whole backup

### Requirement: A failed comparison doesn't block a restore
When reading the account's current data fails, the dialog SHALL say so with a Retry action, and SHALL still offer restoring the whole backup, which skips entries that already exist as before. A comparison started before the session ended SHALL be discarded.

#### Scenario: Account read fails
- **WHEN** reading the current watchlist fails while comparing
- **THEN** the dialog shows that the comparison couldn't load, with Retry, and Import restores the whole backup

#### Scenario: Retry succeeds
- **WHEN** the user presses Retry and the read succeeds
- **THEN** the comparison is shown with every missing entry picked

### Requirement: The backup carries followed studios
Export All SHALL include the user's followed studios (company id, name, logo path, follow time), and restoring a backup SHALL restore them after followed people, through the backup comparison like every other section. Rows with an invalid company id SHALL be dropped for that row only, and a backup without the file SHALL restore as before.

#### Scenario: Round trip
- **WHEN** a user who follows two studios exports a backup and restores it into an empty account
- **THEN** the account follows the same two studios

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** the restore succeeds and follows no studios

### Requirement: Watched and rated movies export for Letterboxd
The Watched page SHALL offer a Letterboxd export: a CSV whose header is `tmdbID,Title,Year,WatchedDate,Rating10,Review,Rewatch`, with one row per viewing of a watched movie and one row per rated movie that is not watched, and no TV series. `WatchedDate` SHALL be the viewing's day in its logged time zone as `yyyy-mm-dd` (the device's zone when none was logged), empty for a rated-only movie. `Rating10` SHALL be the user's score rounded to the nearest whole number from 1 to 10 (halves round up), empty when unrated. `Review` SHALL be the rating's review, empty when none. A movie with several viewings SHALL have its score and review on the earliest one only, and `Rewatch` SHALL be `true` on every later one, else empty. `Year` SHALL be the stored release year when known, else empty. Cells SHALL be written as they are, without the spreadsheet formula escape of the other exports, so Letterboxd stores a review exactly as written, and the file SHALL carry no byte order mark. If the rewatches can't be read, nothing SHALL be exported and the user SHALL be told.

#### Scenario: Watched and rated movie
- **WHEN** the user watched "Fight Club" (TMDB 550, 1999) on 2026-03-14 in `Asia/Kolkata` and rated it 8.5 with a review
- **THEN** its row is `550,Fight Club,1999,2026-03-14,9,<review>,`

#### Scenario: Watch logged near midnight in another zone
- **WHEN** a watch was logged at 2026-03-14T23:30 in `America/New_York` (2026-03-15 in UTC)
- **THEN** its `WatchedDate` is `2026-03-14`

#### Scenario: Rated but not watched
- **WHEN** the user rated a movie 6 that isn't in their watched history
- **THEN** the file has a row for it with an empty `WatchedDate` and `Rating10` 6

#### Scenario: Series left out
- **WHEN** the watched history holds a TV series
- **THEN** the Letterboxd file has no row for it

#### Scenario: No movies
- **WHEN** the user has no watched or rated movies
- **THEN** the Letterboxd entry is disabled

### Requirement: The backup carries the user's services
Export All SHALL include the user's services (provider id, name, logo path, time added), and restoring a backup SHALL add the ones missing from the account, through the backup comparison like every other section. Rows with an invalid provider id SHALL be dropped for that row only, and a backup without the file SHALL restore as before.

#### Scenario: Round trip
- **WHEN** a user with two services exports a backup and restores it into an empty account
- **THEN** the account has the same two services

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** the restore succeeds and changes no services

### Requirement: The backup keeps hidden suggestions
"Export All" SHALL include the people hidden from follow suggestions (person id, name, hidden time) in their own file, and restoring a backup SHALL add them to the account without removing any already hidden, keeping each one's hidden time. A backup without that file SHALL restore as before, and the backup's comparison with the account SHALL count hidden people like the other parts.

#### Scenario: Round trip
- **WHEN** a user who hid two actors from suggestions exports a backup and a new account restores it
- **THEN** the new account has the same two actors hidden

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** it restores as before, and no person is hidden

### Requirement: Notes are in the backup and the exports
The backup's watchlist file and each list's file SHALL carry each entry's note in a `note` column, and so SHALL the Watchlist's and a list's own CSV exports, through the same formula guard as the other text columns. Importing such a file SHALL set the note only on entries the import creates, never changing an existing entry's note. A file without the column SHALL import as before. A note over 200 characters in a file SHALL be dropped for that row only, keeping the row.

#### Scenario: Round trip
- **WHEN** a user whose watchlist title "Dune" has the note "IMAX if possible" exports a backup and a new account restores it
- **THEN** "Dune" is on the new account's watchlist with that note

#### Scenario: Existing entry keeps its note
- **WHEN** a restore brings "Dune" with the note "old" to an account whose watchlist already has "Dune" with the note "new"
- **THEN** the note stays "new"

#### Scenario: Formula-like note
- **WHEN** a note starts with "="
- **THEN** the exported cell is guarded and the note restores unchanged

### Requirement: List rankings are in the backup and the list export
The backup SHALL record whether each list is ranked and each item's rank, and restoring it SHALL recreate a ranked list in the same order. A list's own CSV export SHALL carry each item's rank when the list is ranked, and importing that file into a new list SHALL keep the order. A backup or file without ranks SHALL import as an unranked list, as before. Restoring into an existing list SHALL add the missing titles after its last rank without reordering what is there.

#### Scenario: Round trip
- **WHEN** a user with a ranked list exports a backup and a new account restores it
- **THEN** the new account has the list ranked, in the same order

#### Scenario: Older backup
- **WHEN** a backup made before this change is restored
- **THEN** its lists restore unranked, newest-added first, as before

### Requirement: The backup keeps rewatches
"Export All" SHALL include every rewatch (title id and type, watched time, time zone, runtime, platform) in its own file. Restoring SHALL add each rewatch whose title is watched in the account once the watched history is restored, skip and count the others, and SHALL NOT add a rewatch the account already has at the same time, so restoring twice changes nothing. A backup without that file SHALL restore as before, and the backup's comparison with the account SHALL count rewatches like the other parts.

#### Scenario: Round trip
- **WHEN** a user with a film watched once and rewatched twice exports a backup and a new account restores it
- **THEN** the new account shows the film watched three times, on the same days

#### Scenario: Restore twice
- **WHEN** the same backup is restored a second time
- **THEN** no rewatch is added again
