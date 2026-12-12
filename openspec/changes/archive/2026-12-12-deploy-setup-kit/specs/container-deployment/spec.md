## ADDED Requirements

### Requirement: A setup script writes the deploy's settings
The repository SHALL include a setup script that writes the backend's and the database's environment files for a new deploy. It SHALL ask only for what it cannot generate (the TMDB key, the site's host name, mail settings, the registration mode), SHALL generate the secret key, the TMDB session encryption key and the database password with a cryptographic random source, and SHALL produce values that pass the backend's production startup checks. It SHALL NOT overwrite an existing environment file, SHALL NOT print a secret, and SHALL write the files readable by their owner only where the system supports it.

#### Scenario: Fresh checkout
- **WHEN** an operator runs the setup script in a checkout without environment files and answers its questions
- **THEN** both files are written, and the stack starts with debug mode off without a configuration error

#### Scenario: Files already there
- **WHEN** an operator runs the script where `.env.docker` already exists
- **THEN** the script stops without changing either file and says which file exists

#### Scenario: Secrets stay off the screen
- **WHEN** the script finishes
- **THEN** its output names the files written and the values asked for, and contains none of the generated secrets

### Requirement: The stack can run behind automatic TLS
The repository SHALL offer an optional configuration that puts a TLS terminator in front of the web server, obtaining and renewing certificates for the configured host name automatically and redirecting plain HTTP to HTTPS. With it, the web server SHALL NOT be reachable except through the terminator, the trusted proxy count SHALL account for both proxies, and HSTS SHALL be sent on HTTPS responses. Without it, the stack SHALL behave as before.

#### Scenario: HTTPS deploy
- **WHEN** an operator starts the stack with the TLS configuration for a host name that resolves to the server
- **THEN** the site answers over HTTPS with a valid certificate and an HSTS header, and plain HTTP redirects to HTTPS

#### Scenario: Going around the terminator
- **WHEN** a client connects to the server's port that the web server used to publish
- **THEN** nothing answers there with the TLS configuration in use

#### Scenario: Client address for throttles
- **WHEN** a client signs in through the TLS terminator
- **THEN** the backend's throttles key on that client's address, not on a proxy's

### Requirement: The forwarded scheme is trusted only behind a TLS front
The backend SHALL treat a request as secure from its forwarded scheme only when the deploy turns that on explicitly, and the TLS configuration SHALL be the only shipped configuration that turns it on. The setting SHALL be off when unset.

#### Scenario: Plain deploy
- **WHEN** the stack runs without the TLS configuration and a client sends `X-Forwarded-Proto: https`
- **THEN** the backend does not treat the request as secure

#### Scenario: TLS deploy
- **WHEN** the stack runs with the TLS configuration
- **THEN** the backend treats requests that arrived over HTTPS as secure
