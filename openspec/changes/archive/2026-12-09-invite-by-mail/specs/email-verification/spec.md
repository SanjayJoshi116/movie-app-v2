## ADDED Requirements

### Requirement: A completed password reset verifies the address
A password reset completed through a mailed reset link SHALL mark the
account's current address verified, because the link was mailed to that
address and stops working once the address changes. The check and the flag
update SHALL happen together, so an address change committed during the
reset is never marked verified. An account without an address SHALL stay
unverified. A reset refused for any reason SHALL leave the flag as it was.

#### Scenario: Reset verifies
- **WHEN** an unverified account completes a password reset from its link
- **THEN** the account shows its address as verified

#### Scenario: Invited user is verified by setting a password
- **WHEN** a user invited by mail sets their password from the invite link
- **THEN** their address shows as verified, and no separate confirmation
  mail was needed

#### Scenario: Address changed after the link was sent
- **WHEN** the account's address changes after a reset link was mailed and
  the old link is then used
- **THEN** the reset is refused and the new address stays unverified

#### Scenario: Refused reset changes nothing
- **WHEN** a reset is refused for an invalid token or a password the rules
  reject
- **THEN** the verified flag is unchanged
