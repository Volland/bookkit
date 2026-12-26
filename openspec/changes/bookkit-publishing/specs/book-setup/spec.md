## ADDED Requirements

### Requirement: Shop choices

The setup SHALL have the group `kdp`, with the planned editions, paperback or Kindle or both, and KDP Select, and the group `prices`, with the price plan to start from. Both SHALL be due before the first release in a shop they concern, and `kdp` SHALL exist only when KDP is chosen. The default SHALL be both editions without KDP Select. It SHALL refuse KDP Select together with Leanpub and SHALL say why.

#### Scenario: Select and Leanpub in the wizard

- **WHEN** Leanpub is chosen and the author selects KDP Select
- **THEN** the wizard explains the exclusivity and asks for one of the two

#### Scenario: Leanpub only

- **WHEN** only Leanpub is chosen
- **THEN** no KDP question is asked
