## ADDED Requirements

### Requirement: Where to Watch puts the user's services first
Under the Streaming and Free headings, Where to Watch SHALL list the user's services before the others and mark them in a way that doesn't rely on color alone and is read out by a screen reader. Rent and Buy SHALL NOT mark any service. With no services saved, or while they load or can't be loaded, the section SHALL list the providers in their usual order with none marked.

#### Scenario: One of the user's services
- **WHEN** a user with Netflix saved opens a title streaming on Prime Video and Netflix
- **THEN** Netflix comes first under Streaming, marked as theirs

#### Scenario: Services failed to load
- **WHEN** the user's services can't be loaded
- **THEN** Where to Watch lists every provider, none marked, with no error

## MODIFIED Requirements

### Requirement: Where to Watch lists every way to watch in the US
The "Where to Watch" section SHALL list the streaming, free, rent and buy providers of the region it shows (the user's region, or the US as a fallback) under separate headings. "Free" SHALL hold the providers that show the title free or with ads, each once. A heading SHALL appear only when it has at least one provider. When neither the user's region nor the US has a provider of any kind (including when the providers data is missing or malformed), the section SHALL say the title is not available to stream, rent or buy, naming the user's region rather than saying "your region".

#### Scenario: Buy-only title
- **WHEN** a title's only providers in the shown region are under "buy"
- **THEN** the section shows a "Buy" heading with those providers and no empty "Streaming" or "Rent" heading

#### Scenario: No providers anywhere
- **WHEN** TMDB has no entry for the user's region nor for the US
- **THEN** the section says it is not available to stream, rent or buy in the user's region

#### Scenario: Free with ads
- **WHEN** a title is on Tubi with ads and on no other service in the shown region
- **THEN** the section shows a "Free" heading with Tubi
