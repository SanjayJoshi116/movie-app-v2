## ADDED Requirements

### Requirement: A request with no answer ends within a fixed time
Every request the app sends to its own server or the TMDB proxy SHALL end with a failure when no answer arrives within a fixed time limit. The limit SHALL be longer than the longest time the server may legitimately take to answer that request, so a slow but working request is never cut short; requests that are long by nature (bulk import and removal batches, photo uploads, clearing the library, deleting the account) SHALL have a longer limit than ordinary reads and writes. A request that ends this way SHALL be treated like any request that got no answer: the user is told the server can't be reached, the action can be tried again, and nothing waits on it any longer.

#### Scenario: Connection drops during a write
- **WHEN** the user marks a title watched and the connection stalls with no answer
- **THEN** after the time limit the button stops spinning, the user sees the "Can't reach the server" message, and clicking again sends a new request instead of joining the stalled one

#### Scenario: A dialog holding for its save
- **WHEN** a rating dialog is holding while its save gets no answer
- **THEN** after the time limit the dialog stops holding, keeps what was entered and can be saved again or closed

#### Scenario: A slow but working request
- **WHEN** the server takes as long as its own longest budget to answer a request
- **THEN** the answer is received and used normally

#### Scenario: A large import batch
- **WHEN** an import sends a full batch to a slow server that answers after longer than the ordinary limit but within the long limit
- **THEN** the batch is counted as imported, not as failed

#### Scenario: A stalled page load
- **WHEN** a library page's load gets no answer
- **THEN** after the time limit the page shows its load error with Retry, never an endless skeleton
